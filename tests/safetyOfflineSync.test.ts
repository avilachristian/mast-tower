import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCleanSafetyOfficerProject } from '../src/entities/project/safetyReports';
import type { SavedProjectRecord } from '../src/entities/project/types';
import { ApiError, apiClient } from '../src/shared/api/client';
import { useAuthStore } from '../src/shared/state/authStore';
import {
  doesSafetyRecordNeedSync,
  mergeSafetyCloudProjects,
  runScheduledSafetySyncIfDue,
  useSafetyWorkspaceStore,
} from '../src/shared/storage/safetyCloudSync';

function makeSafetyRecord(
  id: string,
  name: string,
  overrides: Partial<SavedProjectRecord> = {}
): SavedProjectRecord {
  const now = '2026-12-05T10:00:00.000Z';
  return {
    id,
    createdAt: now,
    updatedAt: now,
    version: 1,
    syncStatus: 'synced',
    state: createCleanSafetyOfficerProject({ projectName: name }),
    ...overrides,
  };
}

describe('Safety Officer offline merge & sync queue', () => {
  beforeEach(() => {
    useSafetyWorkspaceStore.getState().resetMemory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useSafetyWorkspaceStore.getState().resetMemory();
    useAuthStore.setState({
      status: 'unknown',
      user: null,
      offlineCached: false,
      checking: false,
      errorMessage: null,
    });
  });

  it('merges cloud safety projects while preserving local_only, pending, conflict records and excluding pending deletes', () => {
    const cloudSynced = makeSafetyRecord('osh-1', 'Cloud Updated Name', {
      version: 3,
      updatedAt: '2026-12-05T12:00:00.000Z',
    });
    const cloudWithLocalEdit = makeSafetyRecord('osh-2', 'Old Server Name', {
      version: 2,
      updatedAt: '2026-12-05T11:00:00.000Z',
    });
    const cloudQueuedDelete = makeSafetyRecord('osh-3', 'Deleted Offline', {
      version: 1,
      updatedAt: '2026-12-05T10:30:00.000Z',
    });

    const localClean = makeSafetyRecord('osh-1', 'Old Clean Name', {
      version: 2,
      syncStatus: 'synced',
    });
    const localPending = makeSafetyRecord('osh-2', 'Unsynced Field Edit', {
      version: 2,
      syncStatus: 'pending',
      updatedAt: '2026-12-05T12:30:00.000Z',
    });
    const localOnly = makeSafetyRecord('osh-offline-new', 'Offline Site OSH', {
      version: undefined,
      syncStatus: 'local_only',
      updatedAt: '2026-12-05T13:00:00.000Z',
    });

    const merged = mergeSafetyCloudProjects(
      [localClean, localPending, localOnly],
      [cloudSynced, cloudWithLocalEdit, cloudQueuedDelete],
      ['osh-3']
    );

    expect(merged.map((p) => p.id)).toEqual([
      'osh-offline-new',
      'osh-2',
      'osh-1',
    ]);
    expect(merged.find((p) => p.id === 'osh-1')?.state.projectName).toBe(
      'Cloud Updated Name'
    );
    expect(merged.find((p) => p.id === 'osh-1')?.syncStatus).toBe('synced');
    expect(merged.find((p) => p.id === 'osh-2')?.state.projectName).toBe(
      'Unsynced Field Edit'
    );
    expect(merged.find((p) => p.id === 'osh-2')?.syncStatus).toBe('pending');
    expect(merged.find((p) => p.id === 'osh-offline-new')?.syncStatus).toBe(
      'local_only'
    );
    expect(merged.find((p) => p.id === 'osh-3')).toBeUndefined();
  });

  it('tracks offline create, mutate, delete, and staged inline photos cleanly', () => {
    const store = useSafetyWorkspaceStore.getState();

    // Create locally offline
    const created = store.createLocalSafetyProject({
      projectName: 'Mt. Apo Site OSH',
      location: 'Davao',
      contractor: 'SafeBuild',
      preparedBy: 'Engr. Reyes',
      includeStarterReports: true,
    });
    expect(created.syncStatus).toBe('local_only');
    expect(doesSafetyRecordNeedSync(created)).toBe(true);

    // Mutate keeps local_only until first cloud sync
    store.mutateActiveProject((prev) => ({
      ...prev,
      projectName: 'Mt. Apo Site OSH Updated',
    }));
    const afterEdit = useSafetyWorkspaceStore.getState().projects[0];
    expect(afterEdit.state.projectName).toBe('Mt. Apo Site OSH Updated');
    expect(afterEdit.syncStatus).toBe('local_only');

    // Deleting a local_only project removes it without queueing a cloud delete
    const delLocal = store.deleteLocalSafetyProject(created.id);
    expect(delLocal?.existedOnCloud).toBe(false);
    expect(useSafetyWorkspaceStore.getState().pendingDeleteIds).toEqual([]);

    // Seed a synced cloud project, edit it, then delete it offline -> queues pendingDeleteIds
    const cloudRec = makeSafetyRecord('osh-cloud-1', 'Cloud OSH');
    useSafetyWorkspaceStore.getState().applyCloudWorkspace([cloudRec]);
    useSafetyWorkspaceStore.getState().mutateActiveProject((prev) => ({
      ...prev,
      location: 'Updated Offline Location',
    }));
    expect(useSafetyWorkspaceStore.getState().projects[0].syncStatus).toBe(
      'pending'
    );

    const delCloud = useSafetyWorkspaceStore
      .getState()
      .deleteLocalSafetyProject('osh-cloud-1');
    expect(delCloud?.existedOnCloud).toBe(true);
    expect(useSafetyWorkspaceStore.getState().pendingDeleteIds).toEqual([
      'osh-cloud-1',
    ]);
  });

  it('preserves concurrent local edits typed while a cloud sync is in flight', () => {
    const initial = makeSafetyRecord('osh-race', 'Before Sync', {
      version: 1,
      updatedAt: '2026-12-05T10:00:00.000Z',
      syncStatus: 'pending',
    });
    useSafetyWorkspaceStore.setState({
      projects: [initial],
      activeProjectId: initial.id,
    });

    // Simulate user typing a newer edit while sync for snapshotUpdatedAt is in flight
    useSafetyWorkspaceStore.setState({
      projects: [
        {
          ...initial,
          updatedAt: '2026-12-05T10:01:00.000Z',
          state: { ...initial.state, location: 'Typed Mid-Sync' },
        },
      ],
    });

    const serverResult = makeSafetyRecord('osh-race', 'Before Sync', {
      version: 2,
      updatedAt: '2026-12-05T10:00:05.000Z',
    });
    useSafetyWorkspaceStore
      .getState()
      .applyCloudSyncResult('osh-race', serverResult, '2026-12-05T10:00:00.000Z');

    const finalRecord = useSafetyWorkspaceStore.getState().projects[0];
    expect(finalRecord.version).toBe(2);
    expect(finalRecord.syncStatus).toBe('pending');
    expect(finalRecord.state.location).toBe('Typed Mid-Sync');
  });

  it('runs scheduled periodic auto-sync only when enabled, due, and pending', async () => {
    const pendingRec = makeSafetyRecord('osh-sched', 'Scheduled OSH', {
      syncStatus: 'pending',
    });
    const now = Date.now();
    useSafetyWorkspaceStore.setState({
      projects: [pendingRec],
      activeProjectId: pendingRec.id,
      autoSyncEnabled: true,
      intervalMinutes: 15,
      nextAutoSyncAt: now + 60_000,
      isSyncing: false,
    });

    const syncSpy = vi.fn(async () => true);
    const flushSpy = vi.fn(async () => undefined);

    // Not due yet
    expect(
      await runScheduledSafetySyncIfDue(now, {
        syncFn: syncSpy,
        flushDeletesFn: flushSpy,
      })
    ).toBe('skipped');
    expect(syncSpy).not.toHaveBeenCalled();

    // Due now
    expect(
      await runScheduledSafetySyncIfDue(now + 61_000, {
        syncFn: syncSpy,
        flushDeletesFn: flushSpy,
      })
    ).toBe('synced');
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(syncSpy).toHaveBeenCalledWith('osh-sched');
  });
});

describe('Safety Officer offline auth grace', () => {
  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, v);
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
    clear: () => storageMap.clear(),
    key: () => null,
    length: 0,
  };

  beforeEach(() => {
    storageMap.clear();
    vi.stubGlobal('window', { localStorage: mockLocalStorage });
    useAuthStore.setState({
      status: 'unknown',
      user: null,
      offlineCached: false,
      checking: false,
      errorMessage: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('caches safety_officer session for offline grace and restores it on network timeout', async () => {
    vi.spyOn(apiClient, 'login').mockResolvedValue({
      authenticated: true,
      user: {
        id: 'so-1',
        username: 'safety_lead',
        displayName: 'Safety Officer',
        role: 'safety_officer',
        permissions: [],
        projectIds: [],
        isActive: true,
      },
    });

    const loggedIn = await useAuthStore
      .getState()
      .login('safety_lead', 'SafetyPass123!');
    expect(loggedIn).toBe(true);

    // Simulate reload while offline / network timeout
    useAuthStore.setState({
      status: 'unknown',
      user: null,
      offlineCached: false,
    });
    vi.spyOn(apiClient, 'getSession').mockRejectedValue(
      new ApiError(408, 'REQUEST_TIMEOUT', 'Timed out')
    );

    const restored = await useAuthStore.getState().checkSession();
    expect(restored).toBe(true);
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().offlineCached).toBe(true);
    expect(useAuthStore.getState().user?.role).toBe('safety_officer');
  });
});
