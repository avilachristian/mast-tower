import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  countSafetyProjectReports,
  createCleanSafetyOfficerProject,
  ensureSafetyData,
} from '@/entities/project/safetyReports';
import type {
  MastProjectState,
  ReportDetailsSpec,
  SafetyOfficerWorkspaceData,
  SavedProjectRecord,
} from '@/entities/project/types';
import { apiClient, ApiError } from '@/shared/api/client';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { uploadInlineImagesInProjectState } from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useStorageQuotaStore } from '@/shared/state/storageQuotaStore';
import { SafetyOfficerReportsView } from '@/widgets/safety-officer/SafetyOfficerReportsView';

export function SafetyOfficerWorkspace() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const [projects, setProjects] = useState<SavedProjectRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newContractor, setNewContractor] = useState('');
  const [newIncludeStarters, setNewIncludeStarters] = useState(true);
  const [creating, setCreating] = useState(false);

  const activeRecord = useMemo(
    () => projects.find((p) => p.id === activeId) ?? projects[0] ?? null,
    [projects, activeId]
  );

  const saveTimerRef = useRef<number | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.listSafetyProjects();
      useStorageQuotaStore.getState().applyStatus(res.storage, true);
      setProjects(res.projects);
      setActiveId((prev) =>
        res.projects.some((p) => p.id === prev)
          ? prev
          : res.projects[0]?.id ?? ''
      );
      setDirty(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Safety Officer projects.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [loadProjects]);

  const persistRecord = useCallback(
    async (record: SavedProjectRecord, silent = false) => {
      setSaving(true);
      setError('');
      try {
        const { nextState } = await uploadInlineImagesInProjectState(
          record.id,
          record.state,
          undefined,
          { useSafetyEndpoint: true }
        );
        const res = await apiClient.saveSafetyProject(record.id, {
          state: nextState,
          expectedVersion: record.version,
        });
        useStorageQuotaStore.getState().applyStatus(res.storage, true);
        setProjects((prev) =>
          prev.map((p) => (p.id === res.project.id ? res.project : p))
        );
        setDirty(false);
        setLastSavedAt(new Date().toLocaleTimeString());
        if (!silent) {
          pushToast({
            tone: 'success',
            title: 'Safety Project Saved',
            message: `${res.project.state.reportDetails?.projectName || res.project.state.projectName} synced to server.`,
          });
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'VERSION_CONFLICT') {
          setError(
            'This safety project was updated in another session. Click Reload to fetch the latest version.'
          );
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to save safety project.'
          );
        }
      } finally {
        setSaving(false);
      }
    },
    [pushToast]
  );

  const mutateActiveProject = useCallback(
    (updater: (prev: MastProjectState) => MastProjectState) => {
      if (!activeRecord) return;
      const updatedState: MastProjectState = {
        ...updater(activeRecord.state),
        projectType: 'safety_officer',
        lastUpdated: todayLocalIso(),
      };
      const updatedRecord: SavedProjectRecord = {
        ...activeRecord,
        state: updatedState,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) =>
        prev.map((p) => (p.id === updatedRecord.id ? updatedRecord : p))
      );
      setDirty(true);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void persistRecord(updatedRecord, true);
      }, 1800);
    },
    [activeRecord, persistRecord]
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
        ...(patch.projectName?.trim()
          ? { projectName: patch.projectName.trim() }
          : {}),
        ...(patch.projectLocation?.trim()
          ? { location: patch.projectLocation.trim() }
          : {}),
        ...(patch.contractor?.trim()
          ? { contractor: patch.contractor.trim() }
          : {}),
        ...(patch.preparedBy?.trim()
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
    setError('');
    try {
      const state = createCleanSafetyOfficerProject({
        projectName: newName.trim(),
        location: newLocation.trim() || 'Project Site',
        contractor: newContractor.trim() || 'Contractor',
        preparedBy: user?.displayName || user?.username || 'Safety Officer',
        includeStarterReports: newIncludeStarters,
      });
      const res = await apiClient.createSafetyProject({ state });
      useStorageQuotaStore.getState().applyStatus(res.storage, true);
      setProjects((prev) => [res.project, ...prev]);
      setActiveId(res.project.id);
      setCreateOpen(false);
      setNewName('');
      setNewLocation('');
      setNewContractor('');
      setDirty(false);
      pushToast({
        tone: 'success',
        title: 'Safety Project Created',
        message: `${state.projectName} is ready for HIRAC, SHES, TBM, and WAIR reports.`,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create safety project.'
      );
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

    try {
      const res = await apiClient.deleteSafetyProject(activeRecord.id);
      useStorageQuotaStore.getState().applyStatus(res.storage, true);
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== activeRecord.id);
        setActiveId(next[0]?.id ?? '');
        return next;
      });
      pushToast({
        tone: 'info',
        title: 'Safety Project Deleted',
        message: `"${name}" has been removed.`,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete safety project.'
      );
    }
  };

  const activeCounts = activeRecord
    ? countSafetyProjectReports(activeRecord.state)
    : null;

  return (
    <div className="min-h-dvh h-dvh flex flex-col bg-slate-50 overflow-hidden">
      {/* Safety Officer Portal Header */}
      <header className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 shadow-2xs print:hidden">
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
                  onChange={(e) => {
                    if (saveTimerRef.current !== null && activeRecord && dirty) {
                      window.clearTimeout(saveTimerRef.current);
                      void persistRecord(activeRecord, true);
                    }
                    setActiveId(e.target.value);
                  }}
                  className="w-full sm:w-auto max-w-full sm:max-w-sm h-8 sm:h-7 rounded-md border border-slate-300 bg-slate-50 px-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none cursor-pointer truncate"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.state.reportDetails?.projectName?.trim() ||
                        p.state.projectName}
                    </option>
                  ))}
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>

          {activeRecord && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistRecord(activeRecord, false)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition ${
                dirty
                  ? 'bg-sky-600 hover:bg-sky-700 text-white border-sky-600'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : dirty ? (
                <CloudUpload className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>
                {saving
                  ? 'Saving...'
                  : dirty
                    ? 'Save Changes'
                    : lastSavedAt
                      ? `Saved ${lastSavedAt}`
                      : 'Synced'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadProjects()}
            title="Reload Safety Projects"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {activeRecord && (
            <button
              type="button"
              onClick={() => void handleDeleteActiveProject()}
              title="Delete Current Safety Project"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Alerts / Error Banner */}
      {error && (
        <div className="shrink-0 bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2 print:hidden">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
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
                Create Safety Project
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Workspace Body */}
      <main className="flex-1 overflow-hidden">
        {loading ? (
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
                  Create your first Safety Officer project to configure Project Info and start logging HIRAC, SHES, Toolbox Meetings, and Incident/WAIR reports.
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
    </div>
  );
}
