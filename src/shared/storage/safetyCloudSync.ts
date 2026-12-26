import { create } from 'zustand';
import {
  createCleanSafetyOfficerProject,
  ensureSafetyData,
} from '@/entities/project/safetyReports';
import type {
  MastProjectState,
  SavedProjectRecord,
} from '@/entities/project/types';
import { ApiError, apiClient, R2StorageBlockedError } from '@/shared/api/client';
import { currentSessionEpoch } from '@/shared/api/sessionEpoch';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  estimateInlineImagesUsage,
  registerAdditionalStagedBytesProvider,
  replaceInlineImageUrlsInState,
  uploadInlineImagesInProjectState,
} from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useStorageQuotaStore } from '@/shared/state/storageQuotaStore';
import {
  computeNextAutoSyncAt,
  DEFAULT_SYNC_INTERVAL_MINUTES,
  doesRecordNeedSync,
  normalizeAutoSyncConfig,
  type AutoSyncConfig,
} from '@/shared/storage/cloudSync';
import {
  createCoalescedIdbWriter,
  idbGet,
  isIndexedDbAvailable,
} from '@/shared/storage/indexedDb';

const SAFETY_WORKSPACE_STORAGE_PREFIX = 'mast2-safety-workspace-v1:';
const SAFETY_AUTO_SYNC_CONFIG_KEY = 'mast2-safety-sync-config-v1';
const SCHEDULER_TICK_MS = 15_000;

export interface PersistedSafetyWorkspace {
  projects: SavedProjectRecord[];
  activeProjectId: string;
  pendingDeleteIds: string[];
  lastSyncedAt: string | null;
}

export function getSafetyWorkspaceStorageKey(userId: string): string {
  return `${SAFETY_WORKSPACE_STORAGE_PREFIX}${userId}`;
}

export function loadSafetyAutoSyncConfig(): AutoSyncConfig {
  if (typeof window === 'undefined') {
    return {
      autoSyncEnabled: true,
      intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
    };
  }
  try {
    const raw = window.localStorage.getItem(SAFETY_AUTO_SYNC_CONFIG_KEY);
    if (!raw) {
      return {
        autoSyncEnabled: true,
        intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
      };
    }
    return normalizeAutoSyncConfig(JSON.parse(raw) as Partial<AutoSyncConfig>);
  } catch {
    return {
      autoSyncEnabled: true,
      intervalMinutes: DEFAULT_SYNC_INTERVAL_MINUTES,
    };
  }
}

export function saveSafetyAutoSyncConfig(config: AutoSyncConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SAFETY_AUTO_SYNC_CONFIG_KEY,
      JSON.stringify(config)
    );
  } catch {
    // Ignore storage error
  }
}

export function normalizeSafetyProjectRecord(
  record: SavedProjectRecord
): SavedProjectRecord {
  return {
    ...record,
    state: {
      ...record.state,
      projectType: 'safety_officer',
      foundations: Array.isArray(record.state.foundations)
        ? record.state.foundations
        : [],
      safetyData: ensureSafetyData(record.state.safetyData),
    },
  };
}

export function doesSafetyRecordNeedSync(
  record: Pick<SavedProjectRecord, 'syncStatus' | 'state'> | undefined
): boolean {
  return doesRecordNeedSync(record);
}

/**
 * Merges cloud Safety Officer projects with locally cached records while
 * preserving unsynced local edits (`pending`, `conflict`, `local_only`) and
 * excluding locally queued deletions until they finish flushing to the server.
 */
export function mergeSafetyCloudProjects(
  localProjects: SavedProjectRecord[],
  cloudProjects: SavedProjectRecord[],
  pendingDeleteIds: string[] = []
): SavedProjectRecord[] {
  const deletedSet = new Set(pendingDeleteIds);
  const localById = new Map(localProjects.map((p) => [p.id, p]));
  const cloudIds = new Set<string>();
  const merged: SavedProjectRecord[] = [];

  for (const rawCloud of cloudProjects) {
    if (deletedSet.has(rawCloud.id)) continue;
    cloudIds.add(rawCloud.id);
    const local = localById.get(rawCloud.id);
    if (
      local &&
      (local.syncStatus === 'pending' ||
        local.syncStatus === 'conflict' ||
        local.syncStatus === 'local_only')
    ) {
      merged.push(normalizeSafetyProjectRecord(local));
    } else {
      merged.push({
        ...normalizeSafetyProjectRecord(rawCloud),
        syncStatus: 'synced',
      });
    }
  }

  // Keep offline-created (`local_only`) or unsynced (`pending` / `conflict`) projects
  // that are not yet present in the cloud list.
  for (const local of localProjects) {
    if (cloudIds.has(local.id) || deletedSet.has(local.id)) continue;
    if (
      local.syncStatus === 'local_only' ||
      local.syncStatus === 'pending' ||
      local.syncStatus === 'conflict'
    ) {
      merged.push(normalizeSafetyProjectRecord(local));
    }
  }

  return merged.sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
}

interface SafetyWorkspaceState {
  ownerUserId: string | null;
  projects: SavedProjectRecord[];
  activeProjectId: string;
  storageHydrated: boolean;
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

  setStatePatch: (patch: Partial<SafetyWorkspaceState>) => void;
  setActiveProjectId: (id: string) => void;
  mutateActiveProject: (
    updater: (prev: MastProjectState) => MastProjectState
  ) => void;
  createLocalSafetyProject: (options: {
    projectName: string;
    location: string;
    contractor: string;
    preparedBy: string;
    includeStarterReports: boolean;
  }) => SavedProjectRecord;
  deleteLocalSafetyProject: (projectId: string) => {
    existedOnCloud: boolean;
    deletedName: string;
  } | null;
  applyUploadedImageUrls: (
    projectId: string,
    urlMap: ReadonlyMap<string, string>
  ) => void;
  applyCloudSyncResult: (
    projectId: string,
    serverRecord: SavedProjectRecord,
    snapshotUpdatedAt?: string
  ) => void;
  markProjectSyncStatus: (
    projectId: string,
    syncStatus: SavedProjectRecord['syncStatus']
  ) => void;
  applyCloudWorkspace: (cloudProjects: SavedProjectRecord[]) => void;
  setAutoSyncConfig: (patch: Partial<AutoSyncConfig>) => void;
  resetAutoSyncSchedule: (nowMs?: number) => void;
  clearError: () => void;
  resetMemory: () => void;
}

const initialAutoSyncConfig = loadSafetyAutoSyncConfig();

let workspaceWriter: {
  userId: string;
  writer: ReturnType<typeof createCoalescedIdbWriter<PersistedSafetyWorkspace>>;
} | null = null;

function getWriterForUser(userId: string) {
  if (!workspaceWriter || workspaceWriter.userId !== userId) {
    workspaceWriter = {
      userId,
      writer: createCoalescedIdbWriter<PersistedSafetyWorkspace>(
        getSafetyWorkspaceStorageKey(userId),
        { debounceMs: 220 }
      ),
    };
  }
  return workspaceWriter.writer;
}

function enqueuePersistSafetyWorkspace(state: {
  ownerUserId: string | null;
  projects: SavedProjectRecord[];
  activeProjectId: string;
  pendingDeleteIds: string[];
  lastSyncedAt: string | null;
}): void {
  if (!state.ownerUserId || !isIndexedDbAvailable()) return;
  getWriterForUser(state.ownerUserId).enqueue({
    projects: state.projects,
    activeProjectId: state.activeProjectId,
    pendingDeleteIds: state.pendingDeleteIds,
    lastSyncedAt: state.lastSyncedAt,
  });
}

export async function flushSafetyLocalPersistence(): Promise<void> {
  if (!workspaceWriter) return;
  await workspaceWriter.writer.flush();
}

export const useSafetyWorkspaceStore = create<SafetyWorkspaceState>((set, get) => ({
  ownerUserId: null,
  projects: [],
  activeProjectId: '',
  storageHydrated: false,
  hydratedFromCloud: false,
  isSyncing: false,
  syncingProjectId: null,
  lastSyncedAt: null,
  lastError: null,
  conflictProjectId: null,
  conflictServerRecord: null,
  pendingDeleteIds: [],
  autoSyncEnabled: initialAutoSyncConfig.autoSyncEnabled,
  intervalMinutes: initialAutoSyncConfig.intervalMinutes,
  nextAutoSyncAt: initialAutoSyncConfig.autoSyncEnabled
    ? computeNextAutoSyncAt(initialAutoSyncConfig.intervalMinutes)
    : null,

  setStatePatch: (patch) => {
    set(patch);
    const next = get();
    if (
      patch.projects !== undefined ||
      patch.activeProjectId !== undefined ||
      patch.pendingDeleteIds !== undefined ||
      patch.lastSyncedAt !== undefined
    ) {
      enqueuePersistSafetyWorkspace(next);
    }
  },

  setActiveProjectId: (id) => {
    set({ activeProjectId: id });
    enqueuePersistSafetyWorkspace(get());
  },

  mutateActiveProject: (updater) => {
    const s = get();
    const active =
      s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0];
    if (!active) return;

    const updatedState: MastProjectState = {
      ...updater(active.state),
      projectType: 'safety_officer',
      foundations: Array.isArray(active.state.foundations)
        ? active.state.foundations
        : [],
      lastUpdated: todayLocalIso(),
    };
    const nextRecord: SavedProjectRecord = {
      ...active,
      state: updatedState,
      updatedAt: new Date().toISOString(),
      syncStatus:
        active.syncStatus === 'local_only' || !active.version
          ? 'local_only'
          : 'pending',
    };

    const nextProjects = s.projects.map((p) =>
      p.id === nextRecord.id ? nextRecord : p
    );
    const nextAutoSyncAt =
      s.autoSyncEnabled && s.nextAutoSyncAt === null
        ? computeNextAutoSyncAt(s.intervalMinutes)
        : s.nextAutoSyncAt;

    set({
      projects: nextProjects,
      nextAutoSyncAt,
    });
    enqueuePersistSafetyWorkspace(get());
  },

  createLocalSafetyProject: (options) => {
    const state = createCleanSafetyOfficerProject({
      projectName: options.projectName,
      location: options.location,
      contractor: options.contractor,
      preparedBy: options.preparedBy,
      includeStarterReports: options.includeStarterReports,
    });
    const now = new Date().toISOString();
    const record: SavedProjectRecord = {
      id: `osh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'local_only',
      state,
    };

    const s = get();
    const nextProjects = [record, ...s.projects];
    set({
      projects: nextProjects,
      activeProjectId: record.id,
      lastError: null,
      nextAutoSyncAt:
        s.autoSyncEnabled && s.nextAutoSyncAt === null
          ? computeNextAutoSyncAt(s.intervalMinutes)
          : s.nextAutoSyncAt,
    });
    enqueuePersistSafetyWorkspace(get());
    return record;
  },

  deleteLocalSafetyProject: (projectId) => {
    const s = get();
    const target = s.projects.find((p) => p.id === projectId);
    if (!target) return null;

    const existedOnCloud = Boolean(
      target.version && target.syncStatus !== 'local_only'
    );
    const deletedName =
      target.state.reportDetails?.projectName?.trim() ||
      target.state.projectName;
    const nextProjects = s.projects.filter((p) => p.id !== projectId);
    const nextActiveId =
      s.activeProjectId === projectId
        ? nextProjects[0]?.id ?? ''
        : s.activeProjectId;
    const nextPendingDeletes = existedOnCloud
      ? Array.from(new Set([...s.pendingDeleteIds, projectId]))
      : s.pendingDeleteIds;

    set({
      projects: nextProjects,
      activeProjectId: nextActiveId,
      pendingDeleteIds: nextPendingDeletes,
      conflictProjectId:
        s.conflictProjectId === projectId ? null : s.conflictProjectId,
      conflictServerRecord:
        s.conflictProjectId === projectId ? null : s.conflictServerRecord,
    });
    enqueuePersistSafetyWorkspace(get());
    return { existedOnCloud, deletedName };
  },

  applyUploadedImageUrls: (projectId, urlMap) => {
    if (urlMap.size === 0) return;
    const s = get();
    let anyChanged = false;
    const nextProjects = s.projects.map((p) => {
      if (p.id !== projectId) return p;
      const { nextState, replacedCount } = replaceInlineImageUrlsInState(
        p.state,
        urlMap
      );
      if (replacedCount === 0) return p;
      anyChanged = true;
      return { ...p, state: nextState };
    });
    if (!anyChanged) return;
    set({ projects: nextProjects });
    enqueuePersistSafetyWorkspace(get());
  },

  applyCloudSyncResult: (projectId, serverRecord, snapshotUpdatedAt) => {
    const s = get();
    const normalized = normalizeSafetyProjectRecord(serverRecord);
    const nextProjects = s.projects.map((p) => {
      if (p.id !== projectId) return p;
      // Preserve newer local edits typed while sync was in flight
      if (snapshotUpdatedAt && p.updatedAt !== snapshotUpdatedAt) {
        return {
          ...p,
          version: normalized.version,
          clientSettings: normalized.clientSettings ?? p.clientSettings,
          syncStatus: 'pending' as const,
        };
      }
      return {
        ...normalized,
        syncStatus: 'synced' as const,
      };
    });
    set({ projects: nextProjects });
    enqueuePersistSafetyWorkspace(get());
  },

  markProjectSyncStatus: (projectId, syncStatus) => {
    const s = get();
    const nextProjects = s.projects.map((p) =>
      p.id === projectId ? { ...p, syncStatus } : p
    );
    set({ projects: nextProjects });
    enqueuePersistSafetyWorkspace(get());
  },

  applyCloudWorkspace: (cloudProjects) => {
    const s = get();
    const merged = mergeSafetyCloudProjects(
      s.projects,
      cloudProjects,
      s.pendingDeleteIds
    );
    const nextActiveId = merged.some((p) => p.id === s.activeProjectId)
      ? s.activeProjectId
      : merged[0]?.id ?? '';
    set({
      projects: merged,
      activeProjectId: nextActiveId,
    });
    enqueuePersistSafetyWorkspace(get());
  },

  setAutoSyncConfig: (patch) => {
    const current = get();
    const next = normalizeAutoSyncConfig({
      autoSyncEnabled: patch.autoSyncEnabled ?? current.autoSyncEnabled,
      intervalMinutes: patch.intervalMinutes ?? current.intervalMinutes,
    });
    saveSafetyAutoSyncConfig(next);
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

  clearError: () => set({ lastError: null }),

  resetMemory: () =>
    set({
      ownerUserId: null,
      projects: [],
      activeProjectId: '',
      storageHydrated: false,
      hydratedFromCloud: false,
      isSyncing: false,
      syncingProjectId: null,
      lastError: null,
      conflictProjectId: null,
      conflictServerRecord: null,
      pendingDeleteIds: [],
    }),
}));

let activeDeleteFlushPromise: Promise<void> | null = null;
const inFlightSafetySyncs = new Map<string, Promise<boolean>>();
const pendingSafetyResyncQueue = new Map<string, { forceOverwrite?: boolean }>();

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

function isOnlineSafetyAuthed(): boolean {
  if (typeof window === 'undefined') return false;
  const auth = useAuthStore.getState();
  return (
    isBrowserOnline() &&
    auth.status === 'authenticated' &&
    auth.user?.role === 'safety_officer'
  );
}

let safetyHydrationGen = 0;

export async function hydrateSafetyLocalStorage(userId: string): Promise<void> {
  const store = useSafetyWorkspaceStore.getState();
  if (store.ownerUserId === userId && store.storageHydrated) return;

  const gen = ++safetyHydrationGen;
  useSafetyWorkspaceStore.setState({
    ownerUserId: userId,
    projects: [],
    activeProjectId: '',
    pendingDeleteIds: [],
    storageHydrated: false,
    hydratedFromCloud: false,
    isSyncing: false,
    syncingProjectId: null,
    lastError: null,
    conflictProjectId: null,
    conflictServerRecord: null,
  });

  try {
    if (isIndexedDbAvailable()) {
      const saved = await idbGet<Partial<PersistedSafetyWorkspace>>(
        getSafetyWorkspaceStorageKey(userId)
      );
      if (
        gen !== safetyHydrationGen ||
        useSafetyWorkspaceStore.getState().ownerUserId !== userId
      ) {
        return;
      }
      if (saved && Array.isArray(saved.projects)) {
        const validProjects = saved.projects
          .filter((p): p is SavedProjectRecord =>
            Boolean(p && p.id && p.state && typeof p.state === 'object')
          )
          .map(normalizeSafetyProjectRecord);
        const pendingDeletes = Array.isArray(saved.pendingDeleteIds)
          ? saved.pendingDeleteIds.filter((id): id is string => typeof id === 'string')
          : [];
        const activeId = validProjects.some((p) => p.id === saved.activeProjectId)
          ? saved.activeProjectId!
          : validProjects[0]?.id ?? '';
        useSafetyWorkspaceStore.setState({
          ownerUserId: userId,
          projects: validProjects,
          activeProjectId: activeId,
          pendingDeleteIds: pendingDeletes,
          lastSyncedAt:
            typeof saved.lastSyncedAt === 'string' ? saved.lastSyncedAt : null,
          storageHydrated: true,
        });
        return;
      }
    }
  } catch {
    // Ignore local read failure and continue cleanly
  }

  if (
    gen !== safetyHydrationGen ||
    useSafetyWorkspaceStore.getState().ownerUserId !== userId
  ) {
    return;
  }

  useSafetyWorkspaceStore.setState({
    ownerUserId: userId,
    projects: [],
    activeProjectId: '',
    pendingDeleteIds: [],
    storageHydrated: true,
  });
}

export async function flushSafetyPendingDeletes(): Promise<void> {
  if (!isOnlineSafetyAuthed()) return;
  if (activeDeleteFlushPromise) return activeDeleteFlushPromise;

  activeDeleteFlushPromise = (async () => {
    try {
      const pending = [...useSafetyWorkspaceStore.getState().pendingDeleteIds];
      if (pending.length === 0) return;

      const succeededIds = new Set<string>();
      for (const delId of pending) {
        try {
          const res = await apiClient.deleteSafetyProject(delId);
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
      const latestPending = useSafetyWorkspaceStore.getState().pendingDeleteIds;
      useSafetyWorkspaceStore.getState().setStatePatch({
        pendingDeleteIds: latestPending.filter((id) => !succeededIds.has(id)),
      });
    } finally {
      activeDeleteFlushPromise = null;
    }
  })();

  return activeDeleteFlushPromise;
}

async function executeSingleSafetySync(
  projectId: string,
  options: { forceOverwrite?: boolean; silent?: boolean } = {}
): Promise<boolean> {
  if (!isOnlineSafetyAuthed()) return false;

  const store = useSafetyWorkspaceStore.getState();
  const record = store.projects.find((p) => p.id === projectId);
  if (!record) return false;

  const syncEpoch = currentSessionEpoch();
  const snapshotUpdatedAt = record.updatedAt;
  store.setStatePatch({
    isSyncing: true,
    syncingProjectId: projectId,
    lastError: null,
  });

  const uploadedUrlMap = new Map<string, string>();
  let settledByBranch = false;

  try {
    const { nextState, uploadedCount } = await uploadInlineImagesInProjectState(
      projectId,
      record.state,
      uploadedUrlMap,
      { useSafetyEndpoint: true }
    );

    if (syncEpoch !== currentSessionEpoch() || !isOnlineSafetyAuthed()) {
      if (uploadedUrlMap.size > 0) {
        useSafetyWorkspaceStore
          .getState()
          .applyUploadedImageUrls(projectId, uploadedUrlMap);
      }
      return false;
    }

    const isLocalOnly = record.syncStatus === 'local_only' || !record.version;
    let savedProject: SavedProjectRecord | undefined;
    let storageStatus;

    if (isLocalOnly) {
      try {
        const res = await apiClient.createSafetyProject({
          id: record.id,
          state: nextState,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        });
        savedProject = res.project;
        storageStatus = res.storage;
      } catch (createErr) {
        if (createErr instanceof ApiError && createErr.code === 'DUPLICATE_ID') {
          const res = await apiClient.saveSafetyProject(projectId, {
            state: nextState,
            expectedVersion: options.forceOverwrite ? undefined : record.version,
          });
          savedProject = res.project;
          storageStatus = res.storage;
        } else {
          throw createErr;
        }
      }
    } else {
      try {
        const res = await apiClient.saveSafetyProject(projectId, {
          state: nextState,
          expectedVersion: options.forceOverwrite ? undefined : record.version,
        });
        savedProject = res.project;
        storageStatus = res.storage;
      } catch (putErr) {
        if (putErr instanceof ApiError && putErr.status === 404) {
          const res = await apiClient.createSafetyProject({
            id: record.id,
            state: nextState,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          });
          savedProject = res.project;
          storageStatus = res.storage;
        } else {
          throw putErr;
        }
      }
    }

    if (uploadedUrlMap.size > 0) {
      useSafetyWorkspaceStore
        .getState()
        .applyUploadedImageUrls(projectId, uploadedUrlMap);
    }
    if (savedProject) {
      useSafetyWorkspaceStore
        .getState()
        .applyCloudSyncResult(projectId, savedProject, snapshotUpdatedAt);
    }
    if (storageStatus) {
      useStorageQuotaStore.getState().applyStatus(storageStatus, true);
    }

    const afterStore = useSafetyWorkspaceStore.getState();
    const isActive = afterStore.activeProjectId === projectId;
    afterStore.setStatePatch({
      isSyncing: false,
      syncingProjectId: null,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      conflictProjectId:
        afterStore.conflictProjectId === projectId
          ? null
          : afterStore.conflictProjectId,
      conflictServerRecord:
        afterStore.conflictProjectId === projectId
          ? null
          : afterStore.conflictServerRecord,
      nextAutoSyncAt:
        isActive && afterStore.autoSyncEnabled
          ? computeNextAutoSyncAt(afterStore.intervalMinutes)
          : afterStore.nextAutoSyncAt,
    });
    settledByBranch = true;

    if (uploadedCount > 0) {
      useFeedbackStore.getState().pushToast({
        tone: 'success',
        title: 'Safety Photos Uploaded to R2',
        message: `Uploaded ${uploadedCount} staged ${uploadedCount === 1 ? 'photo' : 'photos'} to Cloudflare R2.`,
      });
    } else if (!options.silent && savedProject) {
      useFeedbackStore.getState().pushToast({
        tone: 'success',
        title: 'Safety Project Synced',
        message: `${savedProject.state.reportDetails?.projectName || savedProject.state.projectName} synced to Cloudflare D1.`,
      });
    }

    return true;
  } catch (err) {
    if (uploadedUrlMap.size > 0 && syncEpoch === currentSessionEpoch()) {
      useSafetyWorkspaceStore
        .getState()
        .applyUploadedImageUrls(projectId, uploadedUrlMap);
    }
    if (syncEpoch !== currentSessionEpoch()) return false;

    if (err instanceof R2StorageBlockedError) {
      if (err.storage) {
        useStorageQuotaStore.getState().applyStatus(err.storage, false);
      }
      useSafetyWorkspaceStore.getState().setStatePatch({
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
      useSafetyWorkspaceStore.getState().setStatePatch({
        isSyncing: false,
        syncingProjectId: null,
        lastError: err.message,
      });
      settledByBranch = true;
      useAuthStore.getState().markSessionExpired();
      return false;
    }

    if (err instanceof ApiError && err.status === 409) {
      const payload = err.payload as
        | { serverProject?: SavedProjectRecord; latestProject?: SavedProjectRecord }
        | undefined;
      const latest = payload?.serverProject ?? payload?.latestProject ?? null;
      useSafetyWorkspaceStore
        .getState()
        .markProjectSyncStatus(projectId, 'conflict');
      useSafetyWorkspaceStore.getState().setStatePatch({
        isSyncing: false,
        syncingProjectId: null,
        lastError: err.message,
        conflictProjectId: projectId,
        conflictServerRecord: latest,
      });
      settledByBranch = true;
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        title: 'Safety Sync Conflict',
        message:
          'This safety project was updated elsewhere. Review conflict to keep your local copy or load the cloud version.',
        durationMs: 7000,
      });
      return false;
    }

    useSafetyWorkspaceStore.getState().setStatePatch({
      isSyncing: false,
      syncingProjectId: null,
      lastError: err instanceof Error ? err.message : 'Safety cloud sync failed.',
    });
    settledByBranch = true;
    return false;
  } finally {
    if (!settledByBranch) {
      const st = useSafetyWorkspaceStore.getState();
      if (st.syncingProjectId === projectId) {
        st.setStatePatch({ isSyncing: false, syncingProjectId: null });
      }
    }
  }
}

export async function syncSafetyProjectToCloud(
  projectId: string,
  options: { forceOverwrite?: boolean; silent?: boolean } = {}
): Promise<boolean> {
  if (!isOnlineSafetyAuthed()) return false;

  const existing = inFlightSafetySyncs.get(projectId);
  if (existing) {
    const queued = pendingSafetyResyncQueue.get(projectId);
    pendingSafetyResyncQueue.set(projectId, {
      forceOverwrite: Boolean(queued?.forceOverwrite || options.forceOverwrite),
    });
    return existing;
  }

  const runPromise = (async (): Promise<boolean> => {
    let lastResult = await executeSingleSafetySync(projectId, options);
    while (pendingSafetyResyncQueue.has(projectId)) {
      const nextOpts = pendingSafetyResyncQueue.get(projectId)!;
      pendingSafetyResyncQueue.delete(projectId);
      if (!isOnlineSafetyAuthed()) break;
      const current = useSafetyWorkspaceStore
        .getState()
        .projects.find((p) => p.id === projectId);
      if (!current) break;
      if (doesSafetyRecordNeedSync(current) || nextOpts.forceOverwrite) {
        lastResult = await executeSingleSafetySync(projectId, {
          ...nextOpts,
          silent: true,
        });
      }
    }
    return lastResult;
  })();

  inFlightSafetySyncs.set(projectId, runPromise);
  try {
    return await runPromise;
  } finally {
    if (inFlightSafetySyncs.get(projectId) === runPromise) {
      inFlightSafetySyncs.delete(projectId);
    }
  }
}

export async function syncActiveSafetyProjectNow(): Promise<boolean> {
  if (!isOnlineSafetyAuthed()) {
    useFeedbackStore.getState().pushToast({
      tone: 'warning',
      title: 'Offline — Saved Locally',
      message:
        'Your safety reports are stored safely in local browser storage and will sync when you are back online.',
    });
    return false;
  }

  await flushSafetyPendingDeletes();

  const { activeProjectId, projects } = useSafetyWorkspaceStore.getState();
  const active = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  if (!active) return true;

  if (active.syncStatus === 'conflict') {
    useSafetyWorkspaceStore.getState().setStatePatch({ conflictProjectId: active.id });
    useFeedbackStore.getState().pushToast({
      tone: 'warning',
      title: 'Safety Sync Conflict Needs Review',
      message:
        'Review this safety conflict to keep your local copy or load the cloud version.',
      durationMs: 5000,
    });
    return false;
  }

  if (!doesSafetyRecordNeedSync(active)) {
    useSafetyWorkspaceStore.getState().resetAutoSyncSchedule();
    useFeedbackStore.getState().pushToast({
      tone: 'info',
      title: 'Already Up to Date',
      message: 'All edits and photos in this safety project are already synced.',
    });
    return true;
  }

  return syncSafetyProjectToCloud(active.id, { silent: false });
}

export async function syncAllPendingSafetyProjects(): Promise<number> {
  if (!isOnlineSafetyAuthed()) return 0;
  await flushSafetyPendingDeletes();

  const pending = useSafetyWorkspaceStore
    .getState()
    .projects.filter((p) => doesSafetyRecordNeedSync(p));
  if (pending.length === 0) {
    useSafetyWorkspaceStore.getState().resetAutoSyncSchedule();
    return 0;
  }

  let synced = 0;
  for (const proj of pending) {
    const ok = await syncSafetyProjectToCloud(proj.id, { silent: true });
    if (ok) synced += 1;
  }

  if (synced > 0) {
    useFeedbackStore.getState().pushToast({
      tone: 'success',
      title: 'Safety Projects Synced',
      message: `Synced ${synced} safety ${synced === 1 ? 'project' : 'projects'} to Cloudflare D1 & R2.`,
    });
  }
  return synced;
}

export async function hydrateSafetyCloudWorkspace(
  options: { manual?: boolean } = {}
): Promise<void> {
  if (!isOnlineSafetyAuthed()) {
    if (options.manual) {
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        title: 'Currently Offline',
        message: 'Showing your locally cached Safety Officer projects.',
      });
    }
    return;
  }

  useSafetyWorkspaceStore.getState().setStatePatch({
    isSyncing: true,
    lastError: null,
  });

  try {
    await flushSafetyPendingDeletes();
    const res = await apiClient.listSafetyProjects();
    useStorageQuotaStore.getState().applyStatus(res.storage, true);
    useSafetyWorkspaceStore.getState().applyCloudWorkspace(res.projects);

    const store = useSafetyWorkspaceStore.getState();
    store.setStatePatch({
      hydratedFromCloud: true,
      isSyncing: false,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      nextAutoSyncAt: store.autoSyncEnabled
        ? store.nextAutoSyncAt ?? computeNextAutoSyncAt(store.intervalMinutes)
        : null,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      useAuthStore.getState().markSessionExpired();
    }
    const isNetworkErr =
      !(err instanceof ApiError) || err.code === 'REQUEST_TIMEOUT';
    const hasLocalProjects =
      useSafetyWorkspaceStore.getState().projects.length > 0;
    useSafetyWorkspaceStore.getState().setStatePatch({
      isSyncing: false,
      lastError:
        isNetworkErr && hasLocalProjects
          ? null
          : err instanceof Error
            ? err.message
            : 'Unable to load Safety Officer projects from cloud.',
    });
  }
}

export async function resolveSafetyConflictUseCloud(
  targetProjectId?: string
): Promise<void> {
  const state = useSafetyWorkspaceStore.getState();
  const conflictProjectId =
    targetProjectId ??
    state.conflictProjectId ??
    state.projects.find((p) => p.syncStatus === 'conflict')?.id ??
    null;
  if (!conflictProjectId) return;

  let serverRecord =
    state.conflictProjectId === conflictProjectId
      ? state.conflictServerRecord
      : null;
  if (!serverRecord && isOnlineSafetyAuthed()) {
    try {
      const res = await apiClient.getSafetyProject(conflictProjectId);
      serverRecord = res.project;
    } catch {
      // Fall back to full pull if direct fetch fails
      await hydrateSafetyCloudWorkspace();
      return;
    }
  }
  if (!serverRecord) return;

  useSafetyWorkspaceStore
    .getState()
    .applyCloudSyncResult(conflictProjectId, serverRecord);
  useSafetyWorkspaceStore.getState().setStatePatch({
    conflictProjectId: null,
    conflictServerRecord: null,
    lastError: null,
  });
}

export async function resolveSafetyConflictOverwriteCloud(
  targetProjectId?: string
): Promise<boolean> {
  const state = useSafetyWorkspaceStore.getState();
  const conflictProjectId =
    targetProjectId ??
    state.conflictProjectId ??
    state.projects.find((p) => p.syncStatus === 'conflict')?.id ??
    null;
  if (!conflictProjectId) return false;
  return syncSafetyProjectToCloud(conflictProjectId, {
    forceOverwrite: true,
    silent: false,
  });
}

export async function runScheduledSafetySyncIfDue(
  nowMs = Date.now(),
  options?: {
    syncFn?: (projectId: string) => Promise<boolean>;
    flushDeletesFn?: () => Promise<void>;
  }
): Promise<'skipped' | 'synced'> {
  const store = useSafetyWorkspaceStore.getState();
  if (!store.autoSyncEnabled) return 'skipped';
  if (!options?.syncFn && !isOnlineSafetyAuthed()) return 'skipped';
  if (store.isSyncing) return 'skipped';

  if (store.nextAutoSyncAt === null) {
    store.resetAutoSyncSchedule(nowMs);
    return 'skipped';
  }
  if (nowMs < store.nextAutoSyncAt) {
    return 'skipped';
  }

  // Advance schedule immediately so failures/conflicts cannot spin every 15 seconds
  store.resetAutoSyncSchedule(nowMs);

  const flushDeletes = options?.flushDeletesFn ?? flushSafetyPendingDeletes;
  await flushDeletes();

  const latestStore = useSafetyWorkspaceStore.getState();
  const active =
    latestStore.projects.find((p) => p.id === latestStore.activeProjectId) ??
    latestStore.projects[0];
  if (
    !active ||
    active.syncStatus === 'conflict' ||
    !doesSafetyRecordNeedSync(active)
  ) {
    return 'skipped';
  }

  const runner =
    options?.syncFn ??
    ((id: string) => syncSafetyProjectToCloud(id, { silent: true }));
  await runner(active.id);
  return 'synced';
}

export function startSafetyCloudSyncLifecycle(userId: string): () => void {
  let active = true;

  void hydrateSafetyLocalStorage(userId).then(() => {
    if (!active) return;
    if (isOnlineSafetyAuthed()) {
      void hydrateSafetyCloudWorkspace();
    }
  });

  const intervalId = window.setInterval(() => {
    void runScheduledSafetySyncIfDue();
  }, SCHEDULER_TICK_MS);

  const handleOnline = () => {
    void useAuthStore
      .getState()
      .checkSession()
      .then((ok) => {
        if (!ok || !active) return;
        void flushSafetyPendingDeletes().then(async () => {
          if (!active) return;
          const store = useSafetyWorkspaceStore.getState();
          if (!store.hydratedFromCloud) {
            await hydrateSafetyCloudWorkspace();
          }
          // Push any pending offline edits once back online
          const hasPending = useSafetyWorkspaceStore
            .getState()
            .projects.some((p) => doesSafetyRecordNeedSync(p));
          if (hasPending) {
            await syncAllPendingSafetyProjects();
          }
        });
      });
  };

  const handlePageHide = () => {
    void flushSafetyLocalPersistence();
  };

  const unregisterQuotaProvider = registerAdditionalStagedBytesProvider(() =>
    useSafetyWorkspaceStore
      .getState()
      .projects.reduce(
        (sum, p) => sum + estimateInlineImagesUsage(p.state).estimatedBytes,
        0
      )
  );

  window.addEventListener('online', handleOnline);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handlePageHide);

  return () => {
    active = false;
    window.clearInterval(intervalId);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
    unregisterQuotaProvider();
    pendingSafetyResyncQueue.clear();
    void flushSafetyLocalPersistence().finally(() => {
      if (!active) {
        useSafetyWorkspaceStore.getState().resetMemory();
      }
    });
  };
}
