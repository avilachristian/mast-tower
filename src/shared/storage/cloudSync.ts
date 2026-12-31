import {
  expandEffectivePermissions,
  type ModulePermission,
  type StaffPermission,
} from '@/shared/api/access';
import { currentSessionEpoch } from '@/shared/api/sessionEpoch';
import { create } from 'zustand';
import { ApiError, apiClient, R2StorageBlockedError } from '@/shared/api/client';
import {
  estimateInlineImagesUsage,
  uploadInlineImagesInProjectState,
} from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import {
  registerProjectSyncHooks,
  useProjectStore,
} from '@/shared/state/projectStore';
import { useStorageQuotaStore } from '@/shared/state/storageQuotaStore';
import type {
  ClientShowcaseSettings,
  MastProjectState,
  SavedProjectRecord,
} from '@/entities/project/types';
import type { ScopedStatePatch } from '@/shared/api/access';

const PENDING_DELETES_KEY = 'mast2-cloud-pending-deletes-v1';
const AUTO_SYNC_CONFIG_KEY = 'mast2-cloud-sync-config-v1';
const SCHEDULER_TICK_MS = 15_000;

export const DEFAULT_SYNC_INTERVAL_MINUTES = 30;
export const MIN_SYNC_INTERVAL_MINUTES = 1;
export const MAX_SYNC_INTERVAL_MINUTES = 240;

export interface AutoSyncConfig {
  autoSyncEnabled: boolean;
  intervalMinutes: number;
}

export function normalizeAutoSyncConfig(
  input?: Partial<AutoSyncConfig> | null
): AutoSyncConfig {
  const rawMinutes = Number(input?.intervalMinutes);
  const clampedMinutes = Number.isFinite(rawMinutes)
    ? Math.min(
      MAX_SYNC_INTERVAL_MINUTES,
      Math.max(MIN_SYNC_INTERVAL_MINUTES, Math.round(rawMinutes))
    )
    : DEFAULT_SYNC_INTERVAL_MINUTES;

  return {
    autoSyncEnabled:
      typeof input?.autoSyncEnabled === 'boolean' ? input.autoSyncEnabled : true,
    intervalMinutes: clampedMinutes,
  };
}

export function loadAutoSyncConfig(): AutoSyncConfig {
  if (typeof window === 'undefined') {
    return {
      autoSyncEnabled: true,
      intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
    };
  }
  try {
    const raw = window.localStorage.getItem(AUTO_SYNC_CONFIG_KEY);
    if (!raw) {
      return {
        autoSyncEnabled: true,
        intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AutoSyncConfig>;
    return normalizeAutoSyncConfig(parsed);
  } catch {
    return {
      autoSyncEnabled: true,
      intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
    };
  }
}

export function saveAutoSyncConfig(config: AutoSyncConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage error
  }
}

export function computeNextAutoSyncAt(
  intervalMinutes: number,
  nowMs = Date.now()
): number {
  const normalized = normalizeAutoSyncConfig({ intervalMinutes });
  return nowMs + normalized.intervalMinutes * 60_000;
}

export function doesRecordNeedSync(
  record: Pick<SavedProjectRecord, 'syncStatus' | 'state'> | undefined
): boolean {
  if (!record) return false;
  if (record.syncStatus === 'pending' || record.syncStatus === 'local_only') {
    return true;
  }
  return estimateInlineImagesUsage(record.state).count > 0;
}

function loadPendingDeletes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_DELETES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function savePendingDeletes(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage error
  }
}

interface CloudSyncState {
  hydratedFromCloud: boolean;
  isSyncing: boolean;
  syncingProjectId: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  conflictProjectId: string | null;
  conflictServerRecord: SavedProjectRecord | null;
  pendingDeleteIds: string[];
  autoSyncEnabled: boolean;
  intervalMinutes: number;
  nextAutoSyncAt: number | null;

  setStatePatch: (patch: Partial<CloudSyncState>) => void;
  setAutoSyncConfig: (patch: Partial<AutoSyncConfig>) => void;
  resetAutoSyncSchedule: (nowMs?: number) => void;
}

const initialAutoSyncConfig = loadAutoSyncConfig();

export const useCloudSyncStore = create<CloudSyncState>((set, get) => ({
  hydratedFromCloud: false,
  isSyncing: false,
  syncingProjectId: null,
  lastSyncedAt: null,
  lastError: null,
  conflictProjectId: null,
  conflictServerRecord: null,
  pendingDeleteIds: loadPendingDeletes(),
  autoSyncEnabled: initialAutoSyncConfig.autoSyncEnabled,
  intervalMinutes: initialAutoSyncConfig.intervalMinutes,
  nextAutoSyncAt: initialAutoSyncConfig.autoSyncEnabled
    ? computeNextAutoSyncAt(initialAutoSyncConfig.intervalMinutes)
    : null,

  setStatePatch: (patch) => set(patch),

  setAutoSyncConfig: (patch) => {
    const current = get();
    const next = normalizeAutoSyncConfig({
      autoSyncEnabled: patch.autoSyncEnabled ?? current.autoSyncEnabled,
      intervalMinutes: patch.intervalMinutes ?? current.intervalMinutes,
    });
    saveAutoSyncConfig(next);
    set({
      autoSyncEnabled: next.autoSyncEnabled,
      intervalMinutes: next.intervalMinutes,
      nextAutoSyncAt: next.autoSyncEnabled
        ? computeNextAutoSyncAt(next.intervalMinutes)
        : null,
    });
  },

  resetAutoSyncSchedule: (nowMs = Date.now()) => {
    const { autoSyncEnabled, intervalMinutes } = get();
    set({
      nextAutoSyncAt: autoSyncEnabled
        ? computeNextAutoSyncAt(intervalMinutes, nowMs)
        : null,
    });
  },
}));

let syncInitialized = false;
let schedulerIntervalId: number | null = null;
const activeDeleteFlushPromiseRef: { current: Promise<void> | null } = { current: null };
let activeDeleteFlushPromise: Promise<void> | null = null;
const lastSyncedStateByProjectId = new Map<string, MastProjectState>();
const inFlightProjectSyncs = new Map<string, Promise<boolean>>();
const pendingResyncQueue = new Map<string, { forceOverwrite?: boolean }>();
const inFlightVisibilityPatches = new Map<
  string,
  { settingsKey: string; promise: Promise<boolean> }
>();

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

function isSuperAdminUser(): boolean {
  return useAuthStore.getState().user?.role === 'super_admin';
}

function isOnlineAndAuthed(): boolean {
  if (typeof window === 'undefined') return false;
  const auth = useAuthStore.getState();
  const role = auth.user?.role;
  return (
    isBrowserOnline() &&
    auth.status === 'authenticated' &&
    (role === 'super_admin' || role === 'staff')
  );
}

function buildScopedPatchForSync(
  prev: MastProjectState | undefined,
  next: MastProjectState,
  permissions: readonly StaffPermission[]
): ScopedStatePatch {
  const perms: Set<ModulePermission> = expandEffectivePermissions(permissions);
  const patch: Record<string, unknown> = {
    lastUpdated: next.lastUpdated,
  };

  const maybeAttach = (key: keyof ScopedStatePatch, allowed: boolean) => {
    if (!allowed) return;
    const nextVal = next[key as keyof MastProjectState];
    if (nextVal === undefined) return;
    if (prev) {
      const prevVal = prev[key as keyof MastProjectState];
      if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) return;
    }
    patch[key] = nextVal;
  };

  const allowProgress =
    perms.has('project_status') || perms.has('activity') || perms.has('inspection');
  maybeAttach('foundations', allowProgress);
  maybeAttach('verticalMast', allowProgress);
  maybeAttach('lidar', allowProgress);
  maybeAttach('generalConstruction', allowProgress);
  maybeAttach('enabledModules', allowProgress);
  maybeAttach('weeklyReports', perms.has('project_status'));
  maybeAttach('weeklyReportStartDay', perms.has('project_status'));
  maybeAttach('dailyLogs', perms.has('daily_logs'));
  maybeAttach('haulingLogs', perms.has('hauling'));
  maybeAttach('haulingRateConfig', perms.has('payroll'));
  maybeAttach(
    'haulerRoster',
    perms.has('payroll') || perms.has('manpower_roster')
  );
  maybeAttach('haulerPayouts', perms.has('payroll'));
  maybeAttach('materialsTracking', perms.has('materials_inventory'));
  maybeAttach('centralMaterials', perms.has('materials_inventory'));
  maybeAttach('equipmentTools', perms.has('equipment_inventory'));
  maybeAttach(
    'manpowerRoster',
    perms.has('manpower_roster') || perms.has('payroll')
  );
  maybeAttach('manpowerIdConfig', perms.has('manpower_roster'));
  maybeAttach('civilAttendance', perms.has('payroll'));
  maybeAttach('civilPayrollHistory', perms.has('payroll'));
  maybeAttach('haulerPayrollHistory', perms.has('payroll'));
  maybeAttach('clientCloseout', perms.has('client_closeout'));
  maybeAttach('projectFiles', perms.has('files'));

  return patch as ScopedStatePatch;
}

export async function flushPendingDeletesOnly(): Promise<void> {
  if (!isOnlineAndAuthed() || !isSuperAdminUser()) return;
  void activeDeleteFlushPromiseRef;
  if (activeDeleteFlushPromise) return activeDeleteFlushPromise;

  activeDeleteFlushPromise = (async () => {
    try {
      const pendingDeletes = [...useCloudSyncStore.getState().pendingDeleteIds];
      if (pendingDeletes.length === 0) return;

      const succeededIds = new Set<string>();
      for (const delId of pendingDeletes) {
        try {
          const res = await apiClient.deleteAdminProject(delId);
          useStorageQuotaStore.getState().applyStatus(res.storage, false);
          succeededIds.add(delId);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            succeededIds.add(delId);
            continue;
          }
          if (err instanceof ApiError && err.status === 401) {
            useAuthStore.getState().markSessionExpired();
            break;
          }
        }
      }
      const latestPending = useCloudSyncStore.getState().pendingDeleteIds;
      const nextRemaining = latestPending.filter((id) => !succeededIds.has(id));
      savePendingDeletes(nextRemaining);
      useCloudSyncStore.getState().setStatePatch({ pendingDeleteIds: nextRemaining });
    } finally {
      activeDeleteFlushPromise = null;
    }
  })();

  return activeDeleteFlushPromise;
}

async function executeSingleProjectSync(
  projectId: string,
  options: { forceOverwrite?: boolean } = {}
): Promise<boolean> {
  if (!isOnlineAndAuthed()) return false;

  const projectStore = useProjectStore.getState();
  const record = projectStore.projects.find((p) => p.id === projectId);
  if (!record) return false;

  const syncEpoch = currentSessionEpoch();
  const snapshotUpdatedAt = record.updatedAt;
  useCloudSyncStore.getState().setStatePatch({
    isSyncing: true,
    syncingProjectId: projectId,
    lastError: null,
  });

  const uploadedUrlMap = new Map<string, string>();
  let settledByBranch = false;

  try {
    // Batch-upload any staged inline base64 photos to R2 before saving state_json to D1
    const { nextState, uploadedCount } = await uploadInlineImagesInProjectState(
      projectId,
      record.state,
      uploadedUrlMap
    );

    if (syncEpoch !== currentSessionEpoch() || !isOnlineAndAuthed()) {
      if (uploadedUrlMap.size > 0) {
        useProjectStore.getState().applyUploadedImageUrls(projectId, uploadedUrlMap);
      }
      return false;
    }
    const authUser = useAuthStore.getState().user;
    if (authUser?.role === 'staff') {
      const patch = buildScopedPatchForSync(
        lastSyncedStateByProjectId.get(projectId),
        nextState,
        authUser.permissions
      );
      const res = await apiClient.saveScopedProjectPatch(projectId, {
        expectedVersion: record.version ?? 1,
        patch,
      });
      if (uploadedUrlMap.size > 0) {
        useProjectStore.getState().applyUploadedImageUrls(projectId, uploadedUrlMap);
      }
      if (res.project) {
        lastSyncedStateByProjectId.set(projectId, res.project.state);
        useProjectStore
          .getState()
          .applyCloudSyncResult(projectId, res.project, snapshotUpdatedAt);
      }
    } else {
      const expectedVersion = options.forceOverwrite ? undefined : record.version;
      const res = await apiClient.saveAdminProject(projectId, {
        state: nextState,
        clientSettings: record.clientSettings,
        expectedVersion,
      });

      if (uploadedUrlMap.size > 0) {
        useProjectStore.getState().applyUploadedImageUrls(projectId, uploadedUrlMap);
      }
      if (res.project) {
        useProjectStore
          .getState()
          .applyCloudSyncResult(projectId, res.project, snapshotUpdatedAt);
      }
      if (res.storage) {
        useStorageQuotaStore.getState().applyStatus(res.storage, true);
      }
    }

    const syncStore = useCloudSyncStore.getState();
    const isActiveProject = useProjectStore.getState().activeProjectId === projectId;
    syncStore.setStatePatch({
      isSyncing: false,
      syncingProjectId: null,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      conflictProjectId:
        syncStore.conflictProjectId === projectId ? null : syncStore.conflictProjectId,
      conflictServerRecord:
        syncStore.conflictProjectId === projectId ? null : syncStore.conflictServerRecord,
      nextAutoSyncAt:
        isActiveProject && syncStore.autoSyncEnabled
          ? computeNextAutoSyncAt(syncStore.intervalMinutes)
          : syncStore.nextAutoSyncAt,
    });
    settledByBranch = true;

    if (uploadedCount > 0) {
      useFeedbackStore.getState().pushToast({
        tone: 'success',
        title: 'Photos Uploaded to R2',
        message: `Uploaded ${uploadedCount} staged ${uploadedCount === 1 ? 'photo' : 'photos'} to Cloudflare R2.`,
      });
    }
    return true;
  } catch (err) {
    // Preserve any photos already uploaded to R2 so a retry never creates duplicate R2 orphans
    if (uploadedUrlMap.size > 0 && syncEpoch === currentSessionEpoch()) {
      useProjectStore.getState().applyUploadedImageUrls(projectId, uploadedUrlMap);
    }
    if (syncEpoch !== currentSessionEpoch()) return false;
    if (err instanceof R2StorageBlockedError) {
      if (err.storage) {
        useStorageQuotaStore.getState().applyStatus(err.storage, false);
      }
      useCloudSyncStore.getState().setStatePatch({
        isSyncing: false,
        syncingProjectId: null,
        lastError: err.message,
      });
      settledByBranch = true;
      await useFeedbackStore.getState().showAlert({
        tone: 'danger',
        title: 'Photo Upload Blocked (R2 < 100 MB)',
        message: err.message,
      });
      return false;
    }

    if (err instanceof ApiError && err.status === 401) {
      useCloudSyncStore.getState().setStatePatch({
        isSyncing: false,
        syncingProjectId: null,
        lastError: err.message,
      });
      settledByBranch = true;
      useAuthStore.getState().markSessionExpired();
      return false;
    }

    if (err instanceof ApiError && err.status === 409) {
      const latest = (err.payload as { latestProject?: SavedProjectRecord } | undefined)
        ?.latestProject;
      useProjectStore.getState().markProjectSyncStatus(projectId, 'conflict');
      useCloudSyncStore.getState().setStatePatch({
        isSyncing: false,
        syncingProjectId: null,
        lastError: err.message,
        conflictProjectId: projectId,
        conflictServerRecord: latest ?? null,
      });
      settledByBranch = true;
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        title: 'Cloud Sync Conflict',
        message:
          'Another update exists in the cloud. Review conflict to keep your edits or load latest.',
        durationMs: 7000,
      });
      return false;
    }

    useCloudSyncStore.getState().setStatePatch({
      isSyncing: false,
      syncingProjectId: null,
      lastError: err instanceof Error ? err.message : 'Cloud sync failed.',
    });
    settledByBranch = true;
    return false;
  } finally {
    if (!settledByBranch) {
      const st = useCloudSyncStore.getState();
      if (st.syncingProjectId === projectId) {
        st.setStatePatch({ isSyncing: false, syncingProjectId: null });
      }
    }
  }
}

export async function syncSingleProjectToCloud(
  projectId: string,
  options: { forceOverwrite?: boolean } = {}
): Promise<boolean> {
  if (!isOnlineAndAuthed()) return false;

  const existing = inFlightProjectSyncs.get(projectId);
  if (existing) {
    const queued = pendingResyncQueue.get(projectId);
    pendingResyncQueue.set(projectId, {
      forceOverwrite: Boolean(queued?.forceOverwrite || options.forceOverwrite),
    });
    const firstResult = await existing;
    const followUp = inFlightProjectSyncs.get(projectId);
    if (followUp) {
      return followUp;
    }
    return firstResult;
  }

  const runLoop = (async () => {
    let currentOptions = options;
    let lastResult = false;
    while (true) {
      lastResult = await executeSingleProjectSync(projectId, currentOptions);
      const queued = pendingResyncQueue.get(projectId);
      pendingResyncQueue.delete(projectId);
      if (!queued || !lastResult) {
        break;
      }
      const latestRecord = useProjectStore
        .getState()
        .projects.find((p) => p.id === projectId);
      if (!latestRecord || (!queued.forceOverwrite && !doesRecordNeedSync(latestRecord))) {
        break;
      }
      currentOptions = queued;
    }
    return lastResult;
  })();

  inFlightProjectSyncs.set(projectId, runLoop);
  try {
    return await runLoop;
  } finally {
    if (inFlightProjectSyncs.get(projectId) === runLoop) {
      inFlightProjectSyncs.delete(projectId);
    }
  }
}

export async function syncActiveProjectNow(): Promise<boolean> {
  const feedback = useFeedbackStore.getState();

  if (!isBrowserOnline()) {
    feedback.pushToast({
      tone: 'warning',
      title: 'Currently Offline',
      message: 'Your edits stay saved locally in IndexedDB until connection returns.',
    });
    return false;
  }

  if (useAuthStore.getState().status !== 'authenticated') {
    return false;
  }

  if (useCloudSyncStore.getState().isSyncing) {
    return false;
  }

  await flushPendingDeletesOnly();

  const { activeProjectId, projects } = useProjectStore.getState();
  const active = projects.find((p) => p.id === activeProjectId);
  if (!active) return false;

  if (active.syncStatus === 'conflict') {
    useCloudSyncStore.getState().setStatePatch({ conflictProjectId: active.id });
    feedback.pushToast({
      tone: 'warning',
      title: 'Sync Conflict Needs Review',
      message: 'Review differences or choose whether to keep your local copy or use the cloud version.',
      durationMs: 5000,
    });
    return false;
  }

  if (!doesRecordNeedSync(active)) {
    useCloudSyncStore.getState().resetAutoSyncSchedule();
    feedback.pushToast({
      tone: 'info',
      title: 'Already Synced',
      message: 'Active project has no unsynced local changes.',
      durationMs: 2500,
    });
    return true;
  }

  const ok = await syncSingleProjectToCloud(active.id);
  if (ok) {
    const name = active.state.reportDetails?.projectName?.trim() || active.state.projectName;
    feedback.pushToast({
      tone: 'success',
      title: 'Active Project Synced',
      message: `"${name}" synced to Cloudflare D1.`,
      durationMs: 2800,
    });
  }
  return ok;
}

export async function flushAllPendingSyncs(): Promise<number> {
  if (!isOnlineAndAuthed()) return 0;

  await flushPendingDeletesOnly();

  const pendingProjects = useProjectStore
    .getState()
    .projects.filter((p) => doesRecordNeedSync(p));

  let syncedCount = 0;
  for (const p of pendingProjects) {
    const ok = await syncSingleProjectToCloud(p.id);
    if (ok) syncedCount += 1;
  }

  if (syncedCount > 0) {
    useFeedbackStore.getState().pushToast({
      tone: 'success',
      title: 'Cloud Sync Complete',
      message: `Synced ${syncedCount} ${syncedCount === 1 ? 'project' : 'projects'} to Cloudflare D1 & R2.`,
    });
  }

  return syncedCount;
}

export async function runScheduledActiveProjectSyncIfDue(options?: {
  nowMs?: number;
  syncFn?: (projectId: string) => Promise<boolean>;
}): Promise<'synced' | 'clean' | 'not_due' | 'disabled' | 'unavailable'> {
  const syncState = useCloudSyncStore.getState();
  if (!syncState.autoSyncEnabled) {
    return 'disabled';
  }

  if (!isBrowserOnline() || useAuthStore.getState().status !== 'authenticated') {
    return 'unavailable';
  }

  if (syncState.isSyncing) {
    return 'not_due';
  }

  const nowMs = options?.nowMs ?? Date.now();
  if (syncState.nextAutoSyncAt === null) {
    syncState.setStatePatch({
      nextAutoSyncAt: computeNextAutoSyncAt(syncState.intervalMinutes, nowMs),
    });
    return 'not_due';
  }

  if (nowMs < syncState.nextAutoSyncAt) {
    return 'not_due';
  }

  // Advance countdown right away so idle/error states never spin on 15s ticks
  syncState.setStatePatch({
    nextAutoSyncAt: computeNextAutoSyncAt(syncState.intervalMinutes, nowMs),
  });

  const { activeProjectId, projects } = useProjectStore.getState();
  const active = projects.find((p) => p.id === activeProjectId);
  if (!active || active.syncStatus === 'conflict' || !doesRecordNeedSync(active)) {
    return 'clean';
  }

  const syncRunner = options?.syncFn ?? ((id: string) => syncSingleProjectToCloud(id));
  await syncRunner(active.id);
  return 'synced';
}

export async function hydrateCloudWorkspace(): Promise<void> {
  if (!isOnlineAndAuthed()) return;
  useCloudSyncStore.getState().setStatePatch({ isSyncing: true, lastError: null });

  try {
    const authUser = useAuthStore.getState().user;
    if (authUser?.role === 'staff') {
      const listRes = await apiClient.listScopedProjects();
      const loaded = await Promise.all(
        listRes.projects.map(async (p) => {
          const detail = await apiClient.getScopedProjectState(p.id);
          lastSyncedStateByProjectId.set(p.id, detail.project.state);
          return detail.project;
        })
      );
      useProjectStore.getState().applyScopedWorkspace(loaded);
    } else {
      // Flush any queued offline deletions BEFORE pulling the server list so deleted projects do not resurrect
      await flushPendingDeletesOnly();
      const res = await apiClient.listAdminProjects();
      useStorageQuotaStore.getState().applyStatus(res.storage, true);
      const pendingDeletes = useCloudSyncStore.getState().pendingDeleteIds;
      const filteredCloud =
        pendingDeletes.length > 0
          ? res.projects.filter((p) => !pendingDeletes.includes(p.id))
          : res.projects;
      useProjectStore.getState().applyCloudWorkspace(filteredCloud);
    }

    const syncStore = useCloudSyncStore.getState();
    syncStore.setStatePatch({
      hydratedFromCloud: true,
      isSyncing: false,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      nextAutoSyncAt: syncStore.autoSyncEnabled
        ? syncStore.nextAutoSyncAt ?? computeNextAutoSyncAt(syncStore.intervalMinutes)
        : null,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      useAuthStore.getState().markSessionExpired();
    }
    useCloudSyncStore.getState().setStatePatch({
      isSyncing: false,
      lastError: err instanceof Error ? err.message : 'Unable to load cloud projects.',
    });
  }
}

export async function migrateLocalProjectsToCloud(): Promise<number> {
  if (!isOnlineAndAuthed()) return 0;
  await flushPendingDeletesOnly();

  const localProjects = useProjectStore
    .getState()
    .projects.filter((p) => doesRecordNeedSync(p));

  let migrated = 0;
  for (const proj of localProjects) {
    const ok = await syncSingleProjectToCloud(proj.id, { forceOverwrite: true });
    if (ok) migrated += 1;
  }
  if (migrated > 0) {
    useFeedbackStore.getState().pushToast({
      tone: 'success',
      title: 'Projects Synced to Cloud',
      message: `Synced ${migrated} ${migrated === 1 ? 'project' : 'projects'} to Cloudflare D1 & R2.`,
    });
  }
  return migrated;
}

export async function resolveConflictUseCloud(targetProjectId?: string): Promise<void> {
  const state = useCloudSyncStore.getState();
  const conflictProjectId =
    targetProjectId ??
    state.conflictProjectId ??
    useProjectStore.getState().projects.find((p) => p.syncStatus === 'conflict')?.id ??
    null;
  if (!conflictProjectId) return;

  let serverRecord =
    state.conflictProjectId === conflictProjectId ? state.conflictServerRecord : null;
  if (!serverRecord && isOnlineAndAuthed()) {
    try {
      if (isSuperAdminUser()) {
        const res = await apiClient.getAdminProject(conflictProjectId);
        serverRecord = res.project;
      } else {
        const res = await apiClient.getScopedProjectState(conflictProjectId);
        serverRecord = res.project;
        lastSyncedStateByProjectId.set(conflictProjectId, res.project.state);
      }
    } catch {
      await hydrateCloudWorkspace();
      return;
    }
  }
  if (!serverRecord) return;

  useProjectStore.getState().applyCloudSyncResult(conflictProjectId, serverRecord);
  useCloudSyncStore.getState().setStatePatch({
    conflictProjectId: null,
    conflictServerRecord: null,
    lastError: null,
  });
}

export async function resolveConflictOverwriteCloud(targetProjectId?: string): Promise<boolean> {
  const state = useCloudSyncStore.getState();
  const conflictProjectId =
    targetProjectId ??
    state.conflictProjectId ??
    useProjectStore.getState().projects.find((p) => p.syncStatus === 'conflict')?.id ??
    null;
  if (!conflictProjectId) return false;
  return syncSingleProjectToCloud(conflictProjectId, { forceOverwrite: true });
}

export async function syncClientVisibilityPatch(
  projectId: string,
  settings: ClientShowcaseSettings,
  hadUnsavedStateEdits = false
): Promise<boolean> {
  if (!isOnlineAndAuthed()) return false;

  const settingsKey = JSON.stringify(settings);
  const existing = inFlightVisibilityPatches.get(projectId);
  if (existing) {
    if (existing.settingsKey === settingsKey) {
      return existing.promise;
    }
    await existing.promise;
  }

  const runPromise = (async (): Promise<boolean> => {
    const record = useProjectStore.getState().projects.find((p) => p.id === projectId);
    if (!record) return false;

    // Publishing a project to the Client Showcase pushes full state + staged photos immediately
    // so clients see complete, accurate live diagrams & photos.
    if (settings.enabled) {
      return syncSingleProjectToCloud(projectId);
    }

    // If private and never uploaded to cloud yet, keep it local until next manual/scheduled sync.
    if (!record.version) {
      return true;
    }

    try {
      const snapshotUpdatedAt = record.updatedAt;
      const res = await apiClient.updateClientVisibility(projectId, settings);
      if (res.project) {
        useProjectStore
          .getState()
          .applyCloudSyncResult(
            projectId,
            { ...res.project, state: record.state },
            snapshotUpdatedAt
          );
        if (hadUnsavedStateEdits) {
          useProjectStore.getState().markProjectSyncStatus(projectId, 'pending');
        }
      }
      useCloudSyncStore.getState().setStatePatch({
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
      });
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        useAuthStore.getState().markSessionExpired();
        return false;
      }
      if (err instanceof ApiError && err.status === 409) {
        const latest = (err.payload as { latestProject?: SavedProjectRecord } | undefined)
          ?.latestProject;
        useProjectStore.getState().markProjectSyncStatus(projectId, 'conflict');
        useCloudSyncStore.getState().setStatePatch({
          lastError: err.message,
          conflictProjectId: projectId,
          conflictServerRecord: latest ?? null,
        });
        return false;
      }
      useCloudSyncStore.getState().setStatePatch({
        lastError:
          err instanceof Error ? err.message : 'Failed to update client showcase visibility.',
      });
      return false;
    }
  })();

  inFlightVisibilityPatches.set(projectId, { settingsKey, promise: runPromise });
  try {
    return await runPromise;
  } finally {
    if (inFlightVisibilityPatches.get(projectId)?.promise === runPromise) {
      inFlightVisibilityPatches.delete(projectId);
    }
  }
}

export async function syncPendingChangesForClientPreview(
  targetProjectId?: string
): Promise<boolean> {
  if (!isOnlineAndAuthed()) return false;

  await flushPendingDeletesOnly();

  const { activeProjectId, projects } = useProjectStore.getState();
  const primaryId = targetProjectId ?? activeProjectId;
  const candidateIds = new Set<string>();

  for (const record of projects) {
    const isPrimary = record.id === primaryId;
    const isEnabled = record.clientSettings?.enabled === true;
    if ((isPrimary || isEnabled) && doesRecordNeedSync(record)) {
      candidateIds.add(record.id);
    }
  }

  let allOk = true;
  for (const id of candidateIds) {
    const ok = await syncSingleProjectToCloud(id);
    if (!ok) allOk = false;
  }

  if (primaryId) {
    const inFlightVis = inFlightVisibilityPatches.get(primaryId);
    if (inFlightVis) {
      await inFlightVis.promise;
    }
  }

  return allOk;
}

let onlineHandlerRef: (() => void) | null = null;

export function initializeCloudSync(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  if (syncInitialized) return () => stopCloudSyncSchedulerForTest();
  syncInitialized = true;

  registerProjectSyncHooks({
    // Routine active-project edits and new projects stay in local IndexedDB until
    // the editable periodic interval expires or the Admin clicks the Sync button.
    onProjectMutated: () => {
      const store = useCloudSyncStore.getState();
      if (store.autoSyncEnabled && store.nextAutoSyncAt === null) {
        store.resetAutoSyncSchedule();
      }
    },
    onProjectCreated: () => {
      // Leave newly created/duplicated/imported projects staged locally until synced
    },
    onProjectDeleted: (projectId) => {
      pendingResyncQueue.delete(projectId);
      const syncState = useCloudSyncStore.getState();
      if (syncState.conflictProjectId === projectId) {
        syncState.setStatePatch({
          conflictProjectId: null,
          conflictServerRecord: null,
        });
      }

      const authState = useAuthStore.getState();
      if (authState.status !== 'authenticated' || authState.user?.role !== 'super_admin') return;

      const queuePendingDelete = () => {
        const next = Array.from(
          new Set([...useCloudSyncStore.getState().pendingDeleteIds, projectId])
        );
        savePendingDeletes(next);
        useCloudSyncStore.getState().setStatePatch({ pendingDeleteIds: next });
      };

      if (!isOnlineAndAuthed()) {
        queuePendingDelete();
        return;
      }

      const inFlight = inFlightProjectSyncs.get(projectId);
      void (inFlight ? inFlight.catch(() => false) : Promise.resolve(false))
        .then(() => apiClient.deleteAdminProject(projectId))
        .then((res) => {
          useStorageQuotaStore.getState().applyStatus(res.storage, false);
          useCloudSyncStore.getState().setStatePatch({
            lastSyncedAt: new Date().toISOString(),
          });
        })
        .catch((err) => {
          if (err instanceof ApiError && err.status === 404) return;
          queuePendingDelete();
          if (err instanceof ApiError && err.status === 401) {
            useAuthStore.getState().markSessionExpired();
          }
        });
    },
    onClientSettingsChanged: (projectId, settings, hadUnsavedStateEdits) => {
      if (useAuthStore.getState().status !== 'authenticated' || useAuthStore.getState().user?.role !== 'super_admin') return;
      void syncClientVisibilityPatch(projectId, settings, hadUnsavedStateEdits);
    },
  });

  schedulerIntervalId = window.setInterval(() => {
    void runScheduledActiveProjectSyncIfDue();
  }, SCHEDULER_TICK_MS);

  onlineHandlerRef = () => {
    void useAuthStore.getState().checkSession().then((ok) => {
      if (!ok || !syncInitialized) return;
      void flushPendingDeletesOnly().then(() => {
        if (!syncInitialized) return;
        if (!useCloudSyncStore.getState().hydratedFromCloud) {
          void hydrateCloudWorkspace();
        } else {
          void runScheduledActiveProjectSyncIfDue();
        }
      });
    });
  };
  window.addEventListener('online', onlineHandlerRef);

  return () => stopCloudSyncSchedulerForTest();
}

export function stopCloudSyncSchedulerForTest(): void {
  if (typeof window !== 'undefined') {
    if (schedulerIntervalId !== null) {
      window.clearInterval(schedulerIntervalId);
    }
    if (onlineHandlerRef) {
      window.removeEventListener('online', onlineHandlerRef);
      onlineHandlerRef = null;
    }
  }
  schedulerIntervalId = null;
  syncInitialized = false;
  registerProjectSyncHooks({});
  inFlightProjectSyncs.clear();
  pendingResyncQueue.clear();
  inFlightVisibilityPatches.clear();
}

export function clearOwnerSyncMemory() {
  pendingResyncQueue.clear();
  lastSyncedStateByProjectId.clear();
  useCloudSyncStore.setState({conflictServerRecord:null,conflictProjectId:null,syncingProjectId:null,hydratedFromCloud:false,isSyncing:false,lastError:null});
}
