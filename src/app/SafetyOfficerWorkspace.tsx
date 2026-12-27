import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CloudOff,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  countSafetyProjectReports,
  ensureSafetyData,
} from '@/entities/project/safetyReports';
import type {
  ReportDetailsSpec,
  SafetyOfficerWorkspaceData,
} from '@/entities/project/types';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import {
  flushSafetyLocalPersistence,
  flushSafetyPendingDeletes,
  hydrateSafetyCloudWorkspace,
  resolveSafetyConflictOverwriteCloud,
  resolveSafetyConflictUseCloud,
  startSafetyCloudSyncLifecycle,
  syncSafetyProjectToCloud,
  useSafetyWorkspaceStore,
} from '@/shared/storage/safetyCloudSync';
import { SafetyOfficerReportsView } from '@/widgets/safety-officer/SafetyOfficerReportsView';
import { R2StorageHeaderPill, R2StorageAlertBanner } from '@/widgets/storage/R2StorageStatusBadge';
import { PwaStatusBanner } from '@/widgets/pwa/PwaStatusBanner';
import { SafetyCloudSyncControls } from '@/widgets/storage/SafetyCloudSyncControls';

export function SafetyOfficerWorkspace() {
  const user = useAuthStore((s) => s.user);
  const offlineCached = useAuthStore((s) => s.offlineCached);
  const logout = useAuthStore((s) => s.logout);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const projects = useSafetyWorkspaceStore((s) => s.projects);
  const activeProjectId = useSafetyWorkspaceStore((s) => s.activeProjectId);
  const storageHydrated = useSafetyWorkspaceStore((s) => s.storageHydrated);
  const isSyncing = useSafetyWorkspaceStore((s) => s.isSyncing);
  const lastError = useSafetyWorkspaceStore((s) => s.lastError);
  const conflictProjectId = useSafetyWorkspaceStore((s) => s.conflictProjectId);
  const setActiveProjectId = useSafetyWorkspaceStore((s) => s.setActiveProjectId);
  const mutateActiveProject = useSafetyWorkspaceStore((s) => s.mutateActiveProject);
  const createLocalSafetyProject = useSafetyWorkspaceStore(
    (s) => s.createLocalSafetyProject
  );
  const deleteLocalSafetyProject = useSafetyWorkspaceStore(
    (s) => s.deleteLocalSafetyProject
  );
  const clearError = useSafetyWorkspaceStore((s) => s.clearError);
  const resetMemory = useSafetyWorkspaceStore((s) => s.resetMemory);

  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newContractor, setNewContractor] = useState('');
  const [newIncludeStarters, setNewIncludeStarters] = useState(true);
  const [creating, setCreating] = useState(false);

  const isOffline = offlineCached || !browserOnline;

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    return startSafetyCloudSyncLifecycle(user.id);
  }, [user?.id]);

  const activeRecord = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const handleUpdateSafetyData = useCallback(
    (
      updater: (
        curr: SafetyOfficerWorkspaceData
      ) => SafetyOfficerWorkspaceData
    ) => {
      mutateActiveProject((prev) => ({
        ...prev,
        safetyData: updater(ensureSafetyData(prev.safetyData)),
      }));
    },
    [mutateActiveProject]
  );

  const handleUpdateReportDetails = useCallback(
    (patch: Partial<ReportDetailsSpec>) => {
      mutateActiveProject((prev) => ({
        ...prev,
        ...(patch.projectName !== undefined
          ? { projectName: patch.projectName.trim() }
          : {}),
        ...(patch.projectLocation !== undefined
          ? { location: patch.projectLocation.trim() }
          : {}),
        ...(patch.contractor !== undefined
          ? { contractor: patch.contractor.trim() }
          : {}),
        ...(patch.preparedBy !== undefined
          ? { preparedBy: patch.preparedBy.trim() }
          : {}),
        reportDetails: {
          ...(prev.reportDetails ?? {}),
          ...patch,
        },
      }));
    },
    [mutateActiveProject]
  );

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    clearError();
    try {
      const created = createLocalSafetyProject({
        projectName: newName.trim(),
        location: newLocation.trim(),
        contractor: newContractor.trim(),
        preparedBy: user?.displayName || user?.username || '',
        includeStarterReports: newIncludeStarters,
      });
      await flushSafetyLocalPersistence();

      setCreateOpen(false);
      setNewName('');
      setNewLocation('');
      setNewContractor('');

      if (!isOffline) {
        const synced = await syncSafetyProjectToCloud(created.id, {
          silent: true,
        });
        pushToast({
          tone: synced ? 'success' : 'info',
          title: synced
            ? 'Safety Project Created & Synced'
            : 'Safety Project Saved Locally',
          message: synced
            ? `${created.state.projectName} is ready for HIRAC, SHES, TBM, and WAIR reports.`
            : `${created.state.projectName} was saved locally in IndexedDB and will sync automatically once connected.`,
        });
      } else {
        pushToast({
          tone: 'info',
          title: 'Safety Project Saved Locally (Offline)',
          message: `${created.state.projectName} is ready offline and will sync to Cloudflare D1 once you reconnect.`,
        });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteActiveProject = async () => {
    if (!activeRecord) return;
    const name =
      activeRecord.state.reportDetails?.projectName ||
      activeRecord.state.projectName;
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Safety Project?',
      message: `Permanently delete "${name}" and all its HIRAC, SHES, Toolbox Meeting, and Incident/WAIR reports?`,
      confirmLabel: 'Delete Project',
    });
    if (!ok) return;

    const deleted = deleteLocalSafetyProject(activeRecord.id);
    if (!deleted) return;
    await flushSafetyLocalPersistence();

    if (deleted.existedOnCloud && !isOffline) {
      await flushSafetyPendingDeletes();
    }

    pushToast({
      tone: 'info',
      title: 'Safety Project Deleted',
      message:
        deleted.existedOnCloud && isOffline
          ? `"${deleted.deletedName}" removed locally and queued for cloud deletion when back online.`
          : `"${deleted.deletedName}" has been removed.`,
    });
  };

  const handleSignOut = async () => {
    await flushSafetyLocalPersistence();
    resetMemory();
    await logout();
  };

  const activeCounts = activeRecord
    ? countSafetyProjectReports(activeRecord.state)
    : null;

  const effectiveConflictId =
    conflictProjectId ??
    projects.find((p) => p.syncStatus === 'conflict')?.id ??
    null;
  const conflictProject = effectiveConflictId
    ? projects.find((p) => p.id === effectiveConflictId)
    : null;

  const showInitialLoading = !storageHydrated && projects.length === 0;

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F6F2] text-neutral-900">
      {/* Safety Officer Portal Header */}
      <header className="sticky top-0 z-30 shrink-0 bg-[#F2F0EA] border-b border-stone-300 px-3 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto sm:flex-1">
          <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded whitespace-nowrap">
                Safety Officer Portal
              </span>
              <span className="text-[11px] text-slate-500 truncate">
                {user?.displayName || user?.username}
              </span>
            </div>

            {projects.length > 0 ? (
              <div className="flex items-center gap-2 mt-1 sm:mt-0.5 min-w-0">
                <select
                  aria-label="Select Safety Project"
                  value={activeRecord?.id ?? ''}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  className="w-full sm:w-auto max-w-full sm:max-w-sm min-h-10 sm:min-h-8 rounded-none border border-stone-400 bg-[#F7F6F2] px-2.5 text-xs font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none cursor-pointer truncate"
                >
                  {projects.map((p) => {
                    const label =
                      p.state.reportDetails?.projectName?.trim() ||
                      p.state.projectName?.trim() ||
                      'Untitled Safety Project';
                    const suffix =
                      p.syncStatus === 'conflict'
                        ? ' • Conflict'
                        : p.syncStatus === 'local_only'
                          ? ' • Local'
                          : p.syncStatus === 'pending'
                            ? ' • Unsynced'
                            : '';
                    return (
                      <option key={p.id} value={p.id}>
                        {label}
                        {suffix}
                      </option>
                    );
                  })}
                </select>
                {activeCounts && (
                  <span className="hidden lg:inline text-[11px] text-slate-500 shrink-0">
                    {activeCounts.hirac} HIRAC · {activeCounts.shes} SHES ·{' '}
                    {activeCounts.tbm} TBM · {activeCounts.incidents} WAIR
                  </span>
                )}
              </div>
            ) : (
              <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                OSH &amp; Safety Reporting Workspace
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>

          <SafetyCloudSyncControls />

          <div className="hidden md:block">
            <R2StorageHeaderPill showAlways readOnly />
          </div>

          <button
            type="button"
            disabled={isSyncing || isOffline}
            onClick={() => void hydrateSafetyCloudWorkspace({ manual: true })}
            title="Pull Latest Safety Projects from Cloud"
            aria-label="Pull Latest Safety Projects from Cloud"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>

          {activeRecord && (
            <button
              type="button"
              onClick={() => void handleDeleteActiveProject()}
              title="Delete Current Safety Project"
              aria-label="Delete Current Safety Project"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign Out"
            aria-label="Sign Out"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Offline Banner */}
      {isOffline && (
        <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-xs font-medium text-amber-900 flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <CloudOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              <strong>Offline Mode:</strong> All HIRAC, SHES, TBM, WAIR edits,
              new projects, and photos are saved locally and will sync
              automatically when you reconnect.
            </span>
          </div>
        </div>
      )}

      {/* Conflict Resolution Banner */}
      {conflictProject && (
        <div className="shrink-0 bg-amber-100/90 border-b border-amber-300 px-4 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Cloud Sync Conflict</strong> on{' '}
              <em>
                {conflictProject.state.reportDetails?.projectName ||
                  conflictProject.state.projectName}
              </em>
              . Another update exists on the server.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={() => void resolveSafetyConflictUseCloud(conflictProject.id)}
              className="px-2.5 py-1 rounded-md border border-amber-400 bg-white hover:bg-amber-50 text-amber-900 font-semibold cursor-pointer disabled:opacity-50"
            >
              Use Cloud Version
            </button>
            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={() => void resolveSafetyConflictOverwriteCloud(conflictProject.id)}
              className="px-2.5 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              Keep My Local Copy
            </button>
          </div>
        </div>
      )}

      {/* Alerts / Error Banner */}
      <div className="shrink-0 print:hidden">
        <R2StorageAlertBanner />
      </div>
      {lastError && !conflictProject && (
        <div className="shrink-0 bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2 print:hidden">
          <span>{lastError}</span>
          <button
            type="button"
            onClick={clearError}
            className="text-rose-700 underline font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* New Safety Project Drawer/Form */}
      {createOpen && (
        <form
          onSubmit={handleCreateProject}
          className="shrink-0 bg-emerald-50/80 border-b border-emerald-200 px-4 sm:px-6 py-3.5 text-xs print:hidden"
        >
          <div className="max-w-5xl mx-auto space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Create Safety Officer / OSH Project
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Project / Site Name *"
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="Site Location (e.g. Mt. Labo Site)"
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input
                type="text"
                value={newContractor}
                onChange={(e) => setNewContractor(e.target.value)}
                placeholder="Contractor / Company"
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newIncludeStarters}
                  onChange={(e) => setNewIncludeStarters(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>
                  Include starter HIRAC, SHES (PPE &amp; TBM), and Toolbox Meeting templates
                </span>
              </label>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {creating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {isOffline ? 'Create Offline Project' : 'Create Safety Project'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Workspace Body */}
      <main className="flex-1 min-w-0">
        {showInitialLoading ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-5 text-center space-y-2 shadow-2xs">
              <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
              <div className="text-xs font-semibold text-slate-600">
                Loading Safety Officer projects...
              </div>
            </div>
          </div>
        ) : !activeRecord ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  No Safety Officer Projects Yet
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Create your first Safety Officer project to configure Project Info and start logging HIRAC, SHES, Toolbox Meetings, and Incident/WAIR reports. Works offline too.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Safety Project
              </button>
            </div>
          </div>
        ) : (
          <SafetyOfficerReportsView
            key={activeRecord.id}
            project={activeRecord.state}
            projectId={activeRecord.id}
            onUpdateSafetyData={handleUpdateSafetyData}
            onUpdateReportDetails={handleUpdateReportDetails}
            showProjectInfoTab
          />
        )}
      </main>
      <PwaStatusBanner hasBottomNav={false} />
    </div>
  );
}
