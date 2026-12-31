import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  Hammer,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { computeProjectMetrics, formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeGeneralConstructionMetrics,
  SCOPE_PACK_CATALOG,
} from '@/entities/project/generalConstruction';
import {
  computeLidarMetrics,
  type LidarMetrics,
} from '@/entities/project/lidarCalculations';
import {
  getDefaultModulesForConstructionTemplate,
  PROJECT_MODULE_CATALOG,
} from '@/entities/project/projectModules';
import { countSafetyProjectReports } from '@/entities/project/safetyReports';
import {
  countSiteSurveyProjectMetrics,
  extractInheritedMastReportDetails,
} from '@/entities/project/siteSurvey';
import type {
  ConstructionStarterTemplate,
  LidarLayoutVariant,
  ProjectModuleKey,
  ProjectSyncStatus,
  ProjectType,
  SavedProjectRecord,
  ScopePackId,
} from '@/entities/project/types';
import { LIDAR_LAYOUT_VARIANTS } from '@/entities/project/lidarBaseline';
import { resolveReportLogos } from '@/shared/assets/defaultLogos';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  computeVerticalMastMetrics,
  type VerticalMastMetrics,
} from '@/entities/project/verticalMastCalculations';
import { useAuthStore } from '@/shared/state/authStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import {
  doesRecordNeedSync,
  flushAllPendingSyncs,
} from '@/shared/storage/cloudSync';
import { ClientVisibilityModal } from '@/widgets/projects/ClientVisibilityModal';
import { PwaAppStatusBar } from '@/widgets/pwa/PwaStatusBanner';

function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mast-project'
  );
}

export function ProjectLauncherView({ onClose }: { onClose: () => void }) {
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const activeProject = useProjectStore((s) => s.project);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const duplicateProject = useProjectStore((s) => s.duplicateProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const importProjectAsNew = useProjectStore((s) => s.importProjectAsNew);
  const importWorkspaceJson = useProjectStore((s) => s.importWorkspaceJson);
  const exportWorkspaceJson = useProjectStore((s) => s.exportWorkspaceJson);
  const showAlert = useFeedbackStore((s) => s.showAlert);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const resolvedLogos = resolveReportLogos(activeProject.reportDetails?.logos);
  const hasCurrentLogos = Boolean(
    resolvedLogos.left?.dataUrl ||
      resolvedLogos.center?.dataUrl ||
      resolvedLogos.right?.dataUrl
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newReferenceNo, setNewReferenceNo] = useState('');
  const [newContractor, setNewContractor] = useState(
    activeProject.reportDetails?.contractor || activeProject.contractor
  );
  const [newPreparedBy, setNewPreparedBy] = useState(
    activeProject.reportDetails?.preparedBy || activeProject.preparedBy
  );
  const [newHeightM, setNewHeightM] = useState(String(activeProject.towerHeightM || 120));
  const [newProjectType, setNewProjectType] = useState<ProjectType>('foundation');
  const [newLidarVariant, setNewLidarVariant] = useState<LidarLayoutVariant>('pv_8');
  const [newGcTemplate, setNewGcTemplate] =
    useState<ConstructionStarterTemplate>('building');
  const [newGcScopeSummary, setNewGcScopeSummary] = useState('');
  const [newGcScopePacks, setNewGcScopePacks] = useState<ScopePackId[]>([
    'building_core',
  ]);
  const [newGcModules, setNewGcModules] = useState<ProjectModuleKey[]>(() =>
    getDefaultModulesForConstructionTemplate('building')
  );
  const [newTemplate, setNewTemplate] = useState<'clean' | 'sample'>('clean');
  const [copyLogos, setCopyLogos] = useState(hasCurrentLogos);
  const [visibilityProjectId, setVisibilityProjectId] = useState<string | null>(null);
  const [migratingCloud, setMigratingCloud] = useState(false);

  const authStatus = useAuthStore((s) => s.status);
  const authUser = useAuthStore((s) => s.user);
  const isSuperAdmin = !authUser || authUser.role === 'super_admin';
  const unsyncedCount = useMemo(
    () => projects.filter((p) => doesRecordNeedSync(p)).length,
    [projects]
  );

  const handleMigrateToCloud = async () => {
    setMigratingCloud(true);
    try {
      await flushAllPendingSyncs();
    } finally {
      setMigratingCloud(false);
    }
  };

  const importInputRef = useRef<HTMLInputElement>(null);

  const inheritedMastBranding = useMemo(
    () => extractInheritedMastReportDetails(projects, activeProjectId),
    [projects, activeProjectId]
  );

  const enrichedProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects
      .map((record) => {
        const state = record.state;
        const projectType: ProjectType = state.projectType ?? 'foundation';
        const displayName = state.reportDetails?.projectName?.trim() || state.projectName;
        const displayLocation =
          state.reportDetails?.projectLocation?.trim() || state.location;
        const displayContractor =
          state.reportDetails?.contractor?.trim() || state.contractor;
        const displayRef = state.reportDetails?.referenceNo?.trim() || '';
        const metrics = computeProjectMetrics(state);
        const mastMetrics: VerticalMastMetrics = computeVerticalMastMetrics(state);
        const lidarMetrics: LidarMetrics | null =
          projectType === 'lidar' ? computeLidarMetrics(state) : null;
        const gcMetrics =
          projectType === 'general_construction'
            ? computeGeneralConstructionMetrics(state)
            : null;
        const safetyCounts = countSafetyProjectReports(state);
        const surveyMetrics = countSiteSurveyProjectMetrics(state);
        return {
          record,
          projectType,
          displayName,
          displayLocation,
          displayContractor,
          displayRef,
          metrics,
          mastMetrics,
          lidarMetrics,
          gcMetrics,
          safetyCounts,
          surveyMetrics,
        };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.displayLocation.toLowerCase().includes(q) ||
          item.displayContractor.toLowerCase().includes(q) ||
          item.displayRef.toLowerCase().includes(q)
        );
      });
  }, [projects, searchQuery]);

  const handleSelectProjectType = (nextType: ProjectType) => {
    const defaultMastPrefix = `Guyed Mast Tower – Mast `;
    const defaultSurveyPrefix = `Site Survey – Site `;
    const defaultLidarPrefix = `PV LiDAR Station – Site `;
    const defaultGcPrefix = `General Construction – Project `;
    setNewProjectType(nextType);
    if (nextType === 'site_survey') {
      if (
        !newName.trim() ||
        newName.startsWith(defaultMastPrefix) ||
        newName.startsWith(defaultLidarPrefix) ||
        newName.startsWith(defaultGcPrefix)
      ) {
        setNewName(`${defaultSurveyPrefix}${projects.length + 1}`);
      }
      setNewContractor(inheritedMastBranding.contractor);
      setNewPreparedBy(inheritedMastBranding.preparedBy);
      setCopyLogos(true);
    } else if (nextType === 'lidar') {
      if (
        !newName.trim() ||
        newName.startsWith(defaultMastPrefix) ||
        newName.startsWith(defaultSurveyPrefix) ||
        newName.startsWith(defaultGcPrefix)
      ) {
        setNewName(`${defaultLidarPrefix}${projects.length + 1}`);
      }
    } else if (nextType === 'general_construction') {
      if (
        !newName.trim() ||
        newName.startsWith(defaultMastPrefix) ||
        newName.startsWith(defaultSurveyPrefix) ||
        newName.startsWith(defaultLidarPrefix)
      ) {
        setNewName(`${defaultGcPrefix}${projects.length + 1}`);
      }
      setNewGcTemplate('building');
      setNewGcScopePacks(['building_core']);
      setNewGcModules(getDefaultModulesForConstructionTemplate('building'));
    } else if (
      newName.startsWith(defaultSurveyPrefix) ||
      newName.startsWith(defaultLidarPrefix) ||
      newName.startsWith(defaultGcPrefix)
    ) {
      setNewName(`${defaultMastPrefix}${projects.length + 1}`);
    }
  };

  const handleSelectGcTemplate = (tpl: ConstructionStarterTemplate) => {
    setNewGcTemplate(tpl);
    setNewGcScopePacks(tpl === 'building' ? ['building_core'] : []);
    setNewGcModules(getDefaultModulesForConstructionTemplate(tpl));
  };

  const toggleGcScopePack = (packId: ScopePackId) => {
    setNewGcScopePacks((prev) =>
      prev.includes(packId)
        ? prev.filter((id) => id !== packId)
        : [...prev, packId]
    );
  };

  const toggleGcModule = (key: ProjectModuleKey) => {
    setNewGcModules((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((m) => m !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const handleOpenCreate = () => {
    setNewName(`Guyed Mast Tower – Mast ${projects.length + 1}`);
    setNewLocation('');
    setNewReferenceNo('');
    setNewContractor(activeProject.reportDetails?.contractor || activeProject.contractor);
    setNewPreparedBy(activeProject.reportDetails?.preparedBy || activeProject.preparedBy);
    setNewHeightM(String(activeProject.towerHeightM || 120));
    setNewProjectType('foundation');
    setNewLidarVariant('pv_8');
    setNewGcTemplate('building');
    setNewGcScopeSummary('');
    setNewGcScopePacks(['building_core']);
    setNewGcModules(getDefaultModulesForConstructionTemplate('building'));
    setNewTemplate('clean');
    setCopyLogos(hasCurrentLogos);
    setCreatingOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const parsedHeight = Number(newHeightM);
    createProject({
      projectType: newProjectType,
      ...(newProjectType === 'lidar' ? { lidarLayoutVariant: newLidarVariant } : {}),
      ...(newProjectType === 'general_construction'
        ? {
            generalConstructionTemplate: newGcTemplate,
            scopeSummary: newGcScopeSummary.trim() || undefined,
            initialScopePacks: newGcScopePacks,
            enabledModules: newGcModules,
          }
        : {}),
      projectName: newName.trim(),
      location: newLocation.trim() || undefined,
      referenceNo: newReferenceNo.trim() || undefined,
      contractor: newContractor.trim() || undefined,
      preparedBy: newPreparedBy.trim() || undefined,
      towerHeightM:
        Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : 120,
      template: newTemplate,
      copyLogosFromCurrent: copyLogos,
    });
    setCreatingOpen(false);
    onClose();
  };

  const handleOpenProject = (id: string) => {
    switchProject(id);
    onClose();
  };

  const handleDuplicate = (record: SavedProjectRecord, displayName: string) => {
    duplicateProject(record.id, `${displayName} (Copy)`);
    onClose();
  };

  const handleExportRecord = (record: SavedProjectRecord, displayName: string) => {
    const json = JSON.stringify(record.state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(displayName)}-${record.state.lastUpdated}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportWorkspace = () => {
    const json = exportWorkspaceJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mast-tower-workspace-backup-${todayLocalIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      let isMulti = false;
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed?.projects) || (Array.isArray(parsed) && parsed.length >= 1)) {
          isMulti = true;
        }
      } catch {
        // syntax error will throw in store import
      }

      if (isMulti) {
        const confirmed = await requestConfirm({
          title: 'Restore Workspace Archive',
          message:
            'This backup file contains multiple projects. Do you want to restore and merge these projects into your local workspace?',
          confirmLabel: 'Restore All Projects',
          tone: 'info',
        });
        if (!confirmed) return;
        const res = importWorkspaceJson(text);
        await showAlert({
          tone: 'success',
          title: 'Workspace Restored',
          message: `Successfully imported ${res.importedCount} projects into your workspace.`,
        });
        onClose();
        return;
      }

      importProjectAsNew(text);
      onClose();
    } catch (err) {
      void showAlert({
        tone: 'danger',
        title: 'Import Failed',
        message: err instanceof Error ? err.message : 'Failed to import project JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-full bg-slate-50 py-5 px-3 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Launcher Banner */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Project Browser &amp; Launcher
              </h2>
              <p className="text-xs text-slate-500">
                Switch between mast tower sites, create new clean projects, or import saved backups ({projects.length}{' '}
                {projects.length === 1 ? 'project' : 'projects'} saved locally)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span>Workspace</span>
              </button>
            )}

            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  title="Import JSON as New Project"
                  className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Upload className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
                  <span className="sm:hidden">Import JSON</span>
                  <span className="hidden sm:inline">Import JSON as New Project</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={handleExportWorkspace}
                  title="Export all projects as a backup archive"
                  className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
                  <span className="sm:hidden">Backup All</span>
                  <span className="hidden sm:inline">Backup All Projects</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Project
                </button>
              </>
            )}
          </div>
        </div>

        {/* Local-to-Cloud Sync Prompt */}
        {authStatus === 'authenticated' && unsyncedCount > 0 && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-sky-900">
              <CloudUpload className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-bold">
                  {unsyncedCount} {unsyncedCount === 1 ? 'project has' : 'projects have'} unsynced edits or staged photos
                </div>
                <div className="text-[11px] text-sky-800/90">
                  Changes stay saved locally until the auto-sync interval runs or you push them manually to D1 &amp; R2.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleMigrateToCloud()}
              disabled={migratingCloud}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
            >
              {migratingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>{migratingCloud ? 'Syncing...' : 'Sync Pending Projects'}</span>
            </button>
          </div>
        )}

        {/* Create New Project Form */}
        {creatingOpen && (
          <form
            onSubmit={handleCreateSubmit}
            className="rounded-xl border-2 border-sky-300 bg-white p-4 sm:p-5 shadow-md space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Create New Project</h3>
                <p className="text-[11px] text-slate-500">
                  {newProjectType === 'site_survey'
                    ? 'Admin-only site investigation workspace — inherits letterhead logos, Prepared By, and signatories without linking to another site.'
                    : newProjectType === 'safety_officer'
                      ? 'Dedicated OSH workspace for Safety Officers covering HIRAC, SHES, Toolbox Meetings, and Incident / WAIR reports.'
                      : 'Unified workspace with both Foundation Phase (13 pads) & Vertical Mast Phase (S01–S41 & L01–L16) — switch anytime via the Phase Toggle'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatingOpen(false)}
                className="px-2.5 py-1 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {/* Project Type Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleSelectProjectType('general_construction')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'general_construction'
                    ? 'border-neutral-950 bg-stone-50 ring-1 ring-neutral-950'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1">
                    <Hammer className="w-3.5 h-3.5 text-neutral-800 shrink-0" />
                    General Construction
                  </span>
                  {newProjectType === 'general_construction' && (
                    <span className="text-[10px] font-bold text-white bg-neutral-950 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Modular Building or Custom workspace: Gantt chart, mix-and-match Scope Packs (Drainage, Road, MEP) &amp; toggleable modules.
                </p>
              </button>
              <button
                type="button"
                onClick={() => handleSelectProjectType('foundation')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'foundation'
                    ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span>Foundation Phase</span>
                  {newProjectType === 'foundation' && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-100 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Civil Works (13 foundation pads PF-0 + anchors). Vertical Mast Phase remains ready to toggle.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProjectType('vertical_mast')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'vertical_mast'
                    ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span>Vertical Mast Phase</span>
                  {newProjectType === 'vertical_mast' && (
                    <span className="text-[10px] font-bold text-teal-700 bg-teal-100 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tower Erection (S01–S41 legs &amp; L01–L16 guys). Foundation Phase remains ready to toggle.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProjectType('lidar')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'lidar'
                    ? 'border-cyan-600 bg-cyan-50/70 ring-1 ring-cyan-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                    PV LiDAR Station
                  </span>
                  {newProjectType === 'general_construction' && (
              <div className="rounded-lg border border-stone-300 bg-[#F7F6F2] p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectGcTemplate('building')}
                    className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                      newGcTemplate === 'building'
                        ? 'border-neutral-950 bg-white ring-1 ring-neutral-950'
                        : 'border-stone-300 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="font-bold text-xs text-neutral-950">
                      Building Construction Starter
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      Pre-loads Building WBS packages, Gantt schedule, Inventory, Daily Logs, Manpower &amp; QA/QC (Hauling optional).
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGcTemplate('custom')}
                    className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                      newGcTemplate === 'custom'
                        ? 'border-neutral-950 bg-white ring-1 ring-neutral-950'
                        : 'border-stone-300 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="font-bold text-xs text-neutral-950">
                      Custom Modular Workspace
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      Start blank or combine any scope packs (Road, Drainage, Earthworks, Building) and pick exact modules below.
                    </div>
                  </button>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                    Mix &amp; Match Scope Packs (Work Packages)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SCOPE_PACK_CATALOG.map((pack) => {
                      const active = newGcScopePacks.includes(pack.id);
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => toggleGcScopePack(pack.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-md text-[11px] font-semibold cursor-pointer transition ${
                            active
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                          }`}
                        >
                          <Check className={`w-3 h-3 ${active ? 'opacity-100' : 'opacity-20'}`} />
                          <span>{pack.tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                    Enabled Workspace Modules ({newGcModules.length} selected — editable anytime)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                    {PROJECT_MODULE_CATALOG.map((mod) => {
                      const active = newGcModules.includes(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleGcModule(mod.key)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1.5 border rounded text-left text-[11px] cursor-pointer transition ${
                            active
                              ? 'border-neutral-950 bg-white font-semibold text-neutral-950'
                              : 'border-stone-300 bg-stone-100 text-neutral-500 hover:bg-white'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 shrink-0 border flex items-center justify-center ${
                              active
                                ? 'bg-neutral-950 border-neutral-950 text-white'
                                : 'bg-white border-stone-400 text-transparent'
                            }`}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </span>
                          <span className="truncate">{mod.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {newProjectType === 'lidar' && (
                    <span className="text-[10px] font-bold text-cyan-700 bg-cyan-100 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Unified 6×4m fenced PV + LiDAR compound: 8 PV footings, LiDAR plinth, 2.8m pole, PV rack &amp; LiDAR unit.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProjectType('site_survey')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'site_survey'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1">
                    <Compass className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    Site Survey Report
                  </span>
                  {newProjectType === 'site_survey' && (
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Independent admin site investigation report with situation assessment, hazard log &amp; photos, and recommendations.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProjectType('safety_officer')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newProjectType === 'safety_officer'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Safety Officer / OSH
                  </span>
                  {newProjectType === 'safety_officer' && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded shrink-0">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Dedicated OSH project for HIRAC, SHES, Toolbox Meetings, and Incident / WAIR table reports with optional photos.
                </p>
              </button>
            </div>

            {newProjectType === 'general_construction' && (
              <div className="rounded-lg border border-stone-300 bg-[#F7F6F2] p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectGcTemplate('building')}
                    className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                      newGcTemplate === 'building'
                        ? 'border-neutral-950 bg-white ring-1 ring-neutral-950'
                        : 'border-stone-300 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="font-bold text-xs text-neutral-950">
                      Building Construction Starter
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      Pre-loads Building WBS packages, Gantt schedule, Inventory, Daily Logs, Manpower &amp; QA/QC (Hauling optional).
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGcTemplate('custom')}
                    className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                      newGcTemplate === 'custom'
                        ? 'border-neutral-950 bg-white ring-1 ring-neutral-950'
                        : 'border-stone-300 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="font-bold text-xs text-neutral-950">
                      Custom Modular Workspace
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      Start blank or combine any scope packs (Road, Drainage, Earthworks, Building) and pick exact modules below.
                    </div>
                  </button>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                    Mix &amp; Match Scope Packs (Work Packages)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SCOPE_PACK_CATALOG.map((pack) => {
                      const active = newGcScopePacks.includes(pack.id);
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => toggleGcScopePack(pack.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-md text-[11px] font-semibold cursor-pointer transition ${
                            active
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                          }`}
                        >
                          <Check className={`w-3 h-3 ${active ? 'opacity-100' : 'opacity-20'}`} />
                          <span>{pack.tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                    Enabled Workspace Modules ({newGcModules.length} selected — editable anytime)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                    {PROJECT_MODULE_CATALOG.map((mod) => {
                      const active = newGcModules.includes(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleGcModule(mod.key)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1.5 border rounded text-left text-[11px] cursor-pointer transition ${
                            active
                              ? 'border-neutral-950 bg-white font-semibold text-neutral-950'
                              : 'border-stone-300 bg-stone-100 text-neutral-500 hover:bg-white'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 shrink-0 border flex items-center justify-center ${
                              active
                                ? 'bg-neutral-950 border-neutral-950 text-white'
                                : 'bg-white border-stone-400 text-transparent'
                            }`}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </span>
                          <span className="truncate">{mod.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {newProjectType === 'lidar' && (
              <div className="rounded-lg border border-cyan-200 bg-cyan-50/50 p-3 space-y-2">
                <div className="text-xs font-bold text-cyan-950">
                  PV Foundation Version (Panel Support Pads)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {LIDAR_LAYOUT_VARIANTS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewLidarVariant(opt.id)}
                      className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                        newLidarVariant === opt.id
                          ? 'border-cyan-600 bg-white ring-1 ring-cyan-600'
                          : 'border-cyan-200/80 bg-white/70 hover:bg-white'
                      }`}
                    >
                      <div className="font-bold text-xs text-slate-900">
                        {opt.shortLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {opt.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {newProjectType === 'site_survey' && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-[11px] text-indigo-900">
                <strong className="font-semibold">Shared Branding &amp; Signatories:</strong>{' '}
                Letterhead logos, Prepared By{inheritedMastBranding.preparedBy ? ` (${inheritedMastBranding.preparedBy})` : ''}, signature images, and signatories will be copied from{' '}
                {inheritedMastBranding.sourceProjectName
                  ? `"${inheritedMastBranding.sourceProjectName}"`
                  : 'your active Mast Tower project'}{' '}
                while keeping this survey site completely independent.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block">
                <span className="block font-semibold text-slate-700 mb-1">
                  Project / Site Name *
                </span>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Guyed Mast Tower – Mast 3"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-semibold text-slate-700 mb-1">
                  Site Location
                </span>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. Mt. Labo Peak, Camarines Norte"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-semibold text-slate-700 mb-1">
                  Reference / Document No.
                </span>
                <input
                  type="text"
                  value={newReferenceNo}
                  onChange={(e) => setNewReferenceNo(e.target.value)}
                  placeholder="e.g. REF-CIV-2026-003"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-semibold text-slate-700 mb-1">
                  Contractor
                </span>
                <input
                  type="text"
                  value={newContractor}
                  onChange={(e) => setNewContractor(e.target.value)}
                  placeholder="Contractor / Builder name"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-semibold text-slate-700 mb-1">
                  {newProjectType === 'safety_officer'
                    ? 'Prepared By (Safety Officer)'
                    : 'Prepared By (Site Engineer)'}
                </span>
                <input
                  type="text"
                  value={newPreparedBy}
                  onChange={(e) => setNewPreparedBy(e.target.value)}
                  placeholder={
                    newProjectType === 'safety_officer'
                      ? 'Safety Officer name'
                      : 'Lead engineer name'
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>

              {newProjectType === 'general_construction' ? (
                <label className="block">
                  <span className="block font-semibold text-slate-700 mb-1">
                    Project Scope Summary
                  </span>
                  <input
                    type="text"
                    value={newGcScopeSummary}
                    onChange={(e) => setNewGcScopeSummary(e.target.value)}
                    placeholder="e.g. 2-Storey Office + Perimeter Drainage"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              ) : (
                newProjectType !== 'safety_officer' &&
                newProjectType !== 'site_survey' &&
                newProjectType !== 'lidar' && (
                  <label className="block">
                    <span className="block font-semibold text-slate-700 mb-1">
                      Tower Height (m)
                    </span>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={newHeightM}
                      onChange={(e) => setNewHeightM(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                )
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setNewTemplate('clean')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newTemplate === 'clean'
                    ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>Clean Project Baseline</span>
                  {newTemplate === 'clean' && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-100 px-1.5 py-0.5 rounded">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {newProjectType === 'site_survey'
                    ? 'Starts with a clean Site Survey Report ready to log site situation, hazards, photos, and recommendations.'
                    : newProjectType === 'safety_officer'
                      ? 'Starts with empty HIRAC, SHES, Toolbox Meeting, and Incident / WAIR registers ready to log.'
                      : newProjectType === 'general_construction'
                        ? 'Starts selected Work Packages at 0% with empty logs, checklists, and schedules.'
                        : newProjectType === 'lidar'
                          ? `All ${newLidarVariant === 'pv_8' ? '9' : '13'} concrete footings (${newLidarVariant === 'pv_8' ? '8 PV' : '12 PV'} + 1 LiDAR plinth) & 6 systems start at 0%.`
                          : newProjectType === 'vertical_mast'
                            ? 'All 41 sections and 16 guy layers start pending (0%) with empty logs and clean checklists.'
                            : 'All 13 foundations start pending (0%) with empty daily logs and clean checklists.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setNewTemplate('sample')}
                className={`text-left rounded-lg border p-3 transition cursor-pointer ${
                  newTemplate === 'sample'
                    ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    {newProjectType === 'site_survey'
                      ? 'Sample Survey Template'
                      : newProjectType === 'safety_officer'
                        ? 'Starter OSH Templates'
                        : 'Sample Demo Data'}
                  </span>
                  {newTemplate === 'sample' && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-100 px-1.5 py-0.5 rounded">
                      Selected
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {newProjectType === 'site_survey'
                    ? 'Pre-loaded example site situation assessment, sample hazards, and pre-mobilization recommendations.'
                    : newProjectType === 'safety_officer'
                      ? 'Pre-loaded construction HIRAC risk matrix, DOLE SHES PPE checklist, and Toolbox Meeting template.'
                      : 'Pre-populated example progress, pours, and sample daily worker logs for testing.'}
                </p>
              </button>
            </div>

            {hasCurrentLogos && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={copyLogos}
                  onChange={(e) => setCopyLogos(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>Reuse uploaded report letterhead logos from current active project</span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCreatingOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-semibold cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Create &amp; Open Project
              </button>
            </div>
          </form>
        )}

        {/* Search Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects by name, location, reference no., or contractor..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none shadow-2xs"
            />
          </div>
          <div className="text-xs text-slate-500">
            Showing {enrichedProjects.length} of {projects.length}{' '}
            {projects.length === 1 ? 'project' : 'projects'}
          </div>
        </div>

        {/* Project Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {enrichedProjects.map(
            ({
              record,
              projectType,
              displayName,
              displayLocation,
              displayContractor,
              displayRef,
              metrics,
              mastMetrics,
              lidarMetrics,
              gcMetrics,
              safetyCounts,
              surveyMetrics,
            }) => {
              const isActive = record.id === activeProjectId;
              const isSafety = projectType === 'safety_officer';
              const isSiteSurvey = projectType === 'site_survey';
              const isLidar = projectType === 'lidar';
              const isGeneralConstruction = projectType === 'general_construction';
              const isStandalone = isSafety || isSiteSurvey;
              const cardProgressPct =
                isGeneralConstruction && gcMetrics
                  ? gcMetrics.overallProgressPct
                  : isLidar && lidarMetrics
                    ? lidarMetrics.overallProgressPct
                    : projectType === 'vertical_mast'
                      ? mastMetrics.overallProgressPct
                      : metrics.overallProgressPct;

              return (
                <div
                  key={record.id}
                  className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-3 transition shadow-sm ${
                    isActive
                      ? 'border-sky-500 ring-2 ring-sky-100'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                          {displayName}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.2 rounded border ${
                              isSiteSurvey
                                ? 'text-indigo-800 bg-indigo-50 border-indigo-200'
                                : isSafety
                                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                  : isGeneralConstruction
                                    ? 'text-neutral-900 bg-stone-100 border-stone-300'
                                    : isLidar
                                      ? 'text-cyan-800 bg-cyan-50 border-cyan-200'
                                      : projectType === 'vertical_mast'
                                        ? 'text-teal-700 bg-teal-50 border-teal-200'
                                        : 'text-amber-700 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {isSiteSurvey && <Compass className="w-2.5 h-2.5" />}
                            {isSafety && <ShieldCheck className="w-2.5 h-2.5" />}
                            {isGeneralConstruction && <Hammer className="w-2.5 h-2.5" />}
                            {isLidar && <Sun className="w-2.5 h-2.5" />}
                            {isSiteSurvey
                              ? 'Site Survey Report'
                              : isSafety
                                ? 'Safety Officer / OSH'
                                : isGeneralConstruction
                                  ? record.state.generalConstruction?.template === 'building'
                                    ? 'Building Construction'
                                    : 'Custom Construction'
                                  : isLidar
                                    ? 'PV LiDAR Station'
                                    : projectType === 'vertical_mast'
                                      ? 'Vertical Mast Phase'
                                      : 'Foundation Phase'}
                          </span>
                          {!isStandalone && (
                            <span className="inline-block text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded">
                              {isGeneralConstruction
                                ? `${record.state.generalConstruction?.appliedScopePacks.join(' · ') || 'Modular Scope'}`
                                : isLidar && lidarMetrics
                                  ? lidarMetrics.layoutLabel
                                  : `${record.state.towerHeightM}m Tower`}
                            </span>
                          )}
                          {displayRef && (
                            <span className="inline-block text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                              {displayRef}
                            </span>
                          )}
                          {!isStandalone && (
                            record.clientSettings?.enabled ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                                <Eye className="w-2.5 h-2.5" />
                                Visible to Client
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                                <EyeOff className="w-2.5 h-2.5" />
                                Private
                              </span>
                            )
                          )}
                          {(() => {
                            const syncState: ProjectSyncStatus = record.syncStatus ?? 'local_only';
                            if (syncState === 'synced') {
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded">
                                  <Cloud className="w-2.5 h-2.5" />
                                  Synced
                                </span>
                              );
                            }
                            if (syncState === 'pending') {
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                                  <CloudUpload className="w-2.5 h-2.5" />
                                  Pending Sync
                                </span>
                              );
                            }
                            if (syncState === 'conflict') {
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded">
                                  <CloudOff className="w-2.5 h-2.5" />
                                  Conflict
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                                <CloudOff className="w-2.5 h-2.5" />
                                Local Only
                              </span>
                            );
                          })()}
                        </div>
                      </div>

                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Active
                        </span>
                      )}
                    </div>

                    {/* Meta Info */}
                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{displayLocation || 'No location set'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{displayContractor || '—'}</span>
                      </div>
                    </div>

                    {/* Progress Bar & Counters */}
                    {isSiteSurvey ? (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">
                            Site Investigation Summary
                          </span>
                          {surveyMetrics.latestVerdict ? (
                            <span className="font-bold text-indigo-700 truncate max-w-[140px]">
                              {surveyMetrics.latestVerdict}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Draft</span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-center text-[10px] tabular-nums">
                          <div className="rounded-md bg-indigo-50/70 border border-indigo-200 py-1 px-1.5">
                            <div className="font-bold text-slate-900">
                              {surveyMetrics.reportCount}
                            </div>
                            <div className="text-slate-600">Surveys</div>
                          </div>
                          <div className="rounded-md bg-indigo-50/70 border border-indigo-200 py-1 px-1.5">
                            <div className="font-bold text-slate-900">
                              {surveyMetrics.totalHazards}
                            </div>
                            <div className="text-slate-600">Hazards</div>
                          </div>
                          <div className="rounded-md bg-indigo-50/70 border border-indigo-200 py-1 px-1.5">
                            <div className="font-bold text-rose-700">
                              {surveyMetrics.highOrCriticalHazards}
                            </div>
                            <div className="text-slate-600">High / Crit</div>
                          </div>
                        </div>
                      </div>
                    ) : isSafety ? (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">
                            OSH Safety Reports Logged
                          </span>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {safetyCounts.total}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-center text-[10px] tabular-nums">
                          <div className="rounded-md bg-emerald-50/70 border border-emerald-200 py-1 px-1.5">
                            <div className="font-bold text-slate-900">
                              {safetyCounts.hirac}
                            </div>
                            <div className="text-slate-600">HIRAC</div>
                          </div>
                          <div className="rounded-md bg-emerald-50/70 border border-emerald-200 py-1 px-1.5">
                            <div className="font-bold text-slate-900">
                              {safetyCounts.shes}
                            </div>
                            <div className="text-slate-600">SHES</div>
                          </div>
                          <div className="rounded-md bg-emerald-50/70 border border-emerald-200 py-1 px-1.5">
                            <div className="font-bold text-slate-900">
                              {safetyCounts.tbm + safetyCounts.incidents}
                            </div>
                            <div className="text-slate-600">TBM / WAIR</div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">
                            Overall Progress
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {cardProgressPct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isLidar
                                ? 'bg-cyan-600'
                                : projectType === 'vertical_mast'
                                  ? 'bg-teal-600'
                                  : 'bg-sky-600'
                            }`}
                            style={{ width: `${cardProgressPct}%` }}
                          />
                        </div>
                        {isGeneralConstruction && gcMetrics ? (
                          <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-[10px] tabular-nums">
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {gcMetrics.completedPackages}/{gcMetrics.totalPackages}
                              </div>
                              <div className="text-slate-500">Packages</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {gcMetrics.scheduledPackages}
                              </div>
                              <div className="text-slate-500">Scheduled</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {record.state.dailyLogs.length}
                              </div>
                              <div className="text-slate-500">Daily Logs</div>
                            </div>
                          </div>
                        ) : isLidar && lidarMetrics ? (
                          <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-[10px] tabular-nums">
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {lidarMetrics.completedFootings}/{lidarMetrics.totalFootings}
                              </div>
                              <div className="text-slate-500">Footings</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {lidarMetrics.commissionedSubsystems}/{lidarMetrics.totalSubsystems}
                              </div>
                              <div className="text-slate-500">Systems</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {record.state.dailyLogs.length}
                              </div>
                              <div className="text-slate-500">Daily Logs</div>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-[10px] tabular-nums">
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {metrics.completedCount}/{record.state.foundations.length}
                              </div>
                              <div className="text-slate-500">Foundations</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {mastMetrics.erectedSections}/{mastMetrics.totalSections}
                              </div>
                              <div className="text-slate-500">Mast Sec.</div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200 py-1 px-1.5">
                              <div className="font-bold text-slate-900">
                                {record.state.dailyLogs.length}
                              </div>
                              <div className="text-slate-500">Daily Logs</div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <div className="text-[10px] text-slate-400">
                      Updated {formatDateWithWeekday(record.state.lastUpdated)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenProject(record.id)}
                        className={`flex-1 min-w-[130px] min-h-10 sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          isActive
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-sky-600 hover:bg-sky-700 text-white'
                        }`}
                      >
                        {isActive ? 'Resume Workspace' : 'Open Project'}
                      </button>

                      {isSuperAdmin && !isStandalone && (
                        <button
                          type="button"
                          onClick={() => setVisibilityProjectId(record.id)}
                          title="Client Showcase visibility & sharing"
                          aria-label={`Client Showcase settings for ${displayName}`}
                          className={`shrink-0 h-10 w-10 sm:h-auto sm:w-auto inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg border cursor-pointer ${
                            record.clientSettings?.enabled
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Globe className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}

                      {isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(record, displayName)}
                            title="Duplicate project"
                            aria-label={`Duplicate ${displayName}`}
                            className="shrink-0 h-10 w-10 sm:h-auto sm:w-auto inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleExportRecord(record, displayName)}
                            title="Export project JSON backup"
                            aria-label={`Export ${displayName}`}
                            className="shrink-0 h-10 w-10 sm:h-auto sm:w-auto inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const msg =
                                projects.length === 1
                                  ? `Delete "${displayName}" and start a fresh blank project?`
                                  : `Delete project "${displayName}"? Export a JSON backup first if you still need it.`;
                              const ok = await requestConfirm({
                                tone: 'danger',
                                title: 'Delete Project?',
                                message: msg,
                                confirmLabel: 'Delete Project',
                              });
                              if (ok) {
                                deleteProject(record.id);
                              }
                            }}
                            title="Delete project"
                            aria-label={`Delete ${displayName}`}
                            className="h-10 w-10 sm:h-auto sm:w-auto inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            }
          )}

          {!isSuperAdmin && projects.length === 0 && (
            <div className="col-span-full rounded-xl border border-amber-300 bg-amber-50 p-6 text-center space-y-2">
              <div className="text-sm font-bold text-amber-950">
                No Cloud Projects Assigned Yet
              </div>
              <p className="text-xs text-amber-800 max-w-md mx-auto">
                Ask the Site Engineer / Admin to assign your account (`@{authUser?.username}`) to one or more synced projects inside Settings → Accounts &amp; Access.
              </p>
            </div>
          )}

          {/* Quick Add Project Dashed Card */}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50/50 p-6 flex flex-col items-center justify-center text-center gap-2 min-h-[240px] transition cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-full bg-slate-100 group-hover:bg-sky-100 text-slate-500 group-hover:text-sky-600 flex items-center justify-center transition">
                <Plus className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-slate-800 group-hover:text-sky-700">
                Create New Project
              </div>
              <div className="text-xs text-slate-500 max-w-[210px]">
                Start a new tower foundation &amp; reporting workspace cleanly
              </div>
            </button>
          )}
        </div>

        <div className="pb-16 sm:pb-12">
          <PwaAppStatusBar />
        </div>
      </div>

      <ClientVisibilityModal
        projectId={visibilityProjectId}
        open={visibilityProjectId !== null}
        onClose={() => setVisibilityProjectId(null)}
      />
    </div>
  );
}

