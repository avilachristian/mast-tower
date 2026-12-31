import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  Calendar,
  Camera,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileText,
  FolderKanban,
  FolderOpen,
  Layers,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RadioTower,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  resolveHaulingRateConfig,
} from '@/entities/project/haulingInventory';
import { computeGeneralConstructionMetrics } from '@/entities/project/generalConstruction';
import { resolveProjectEnabledModules } from '@/entities/project/projectModules';
import {
  computeCivilWorksPayrollPreview,
  computeHaulerPayrollPreview,
  getPayrollPeriodBounds,
  resolveManpowerRoster,
} from '@/entities/project/manpowerPayroll';
import { computeVerticalMastMetrics } from '@/entities/project/verticalMastCalculations';
import { computeLidarMetrics } from '@/entities/project/lidarCalculations';
import {
  createDefaultWeeklyReportDraft,
  sortWeeklyReportsNewestFirst,
} from '@/entities/project/weeklyReport';
import {
  canAccess,
  canAccessAnyInventorySubTab,
  canAccessAnyManpowerSubTab,
  canUploadProjectMedia,
} from '@/shared/api/access';
import { apiClient } from '@/shared/api/client';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { navigateTo } from '@/shared/lib/router';
import { usePwaStore } from '@/shared/pwa/pwaManager';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useStorageQuotaStore } from '@/shared/state/storageQuotaStore';
import { useUiStore } from '@/shared/state/uiStore';
import {
  doesRecordNeedSync,
  hydrateCloudWorkspace,
  initializeCloudSync,
  resolveConflictOverwriteCloud,
  resolveConflictUseCloud,
  syncPendingChangesForClientPreview,
  useCloudSyncStore,
} from '@/shared/storage/cloudSync';
import { PwaStatusBanner } from '@/widgets/pwa/PwaStatusBanner';
import { R2StorageAlertBanner } from '@/widgets/storage/R2StorageStatusBadge';
import type { PayrollSheetData } from '@/widgets/manpower/PayrollPrintModal';

const ProjectLauncherView = lazy(() =>
  import('@/widgets/projects/ProjectLauncherView').then((m) => ({
    default: m.ProjectLauncherView,
  }))
);
const ReportsHubPanel = lazy(() =>
  import('@/widgets/reports/ReportsHubPanel').then((m) => ({
    default: m.ReportsHubPanel,
  }))
);
const WorkspaceSettingsPanel = lazy(() =>
  import('@/widgets/settings/WorkspaceSettingsPanel').then((m) => ({
    default: m.WorkspaceSettingsPanel,
  }))
);
const ProjectFilesView = lazy(() =>
  import('@/widgets/files/ProjectFilesView').then((m) => ({
    default: m.ProjectFilesView,
  }))
);
const VerticalMastStatusView = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastStatusView').then((m) => ({
    default: m.VerticalMastStatusView,
  }))
);
const LidarStatusView = lazy(() =>
  import('@/widgets/lidar/LidarStatusView').then((m) => ({
    default: m.LidarStatusView,
  }))
);
const ProjectStatusView = lazy(() =>
  import('@/widgets/project-status/ProjectStatusView').then((m) => ({
    default: m.ProjectStatusView,
  }))
);
const SafetyOfficerReportsView = lazy(() =>
  import('@/widgets/safety-officer/SafetyOfficerReportsView').then((m) => ({
    default: m.SafetyOfficerReportsView,
  }))
);
const SiteSurveyWorkspaceView = lazy(() =>
  import('@/widgets/site-survey/SiteSurveyWorkspaceView').then((m) => ({
    default: m.SiteSurveyWorkspaceView,
  }))
);
const HaulingInventoryView = lazy(() =>
  import('@/widgets/hauling/HaulingInventoryView').then((m) => ({
    default: m.HaulingInventoryView,
  }))
);
const DailyLogsView = lazy(() =>
  import('@/widgets/daily-logs/DailyLogsView').then((m) => ({
    default: m.DailyLogsView,
  }))
);
const ManpowerView = lazy(() =>
  import('@/widgets/manpower/ManpowerView').then((m) => ({
    default: m.ManpowerView,
  }))
);
const VerticalMastInspectionView = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastInspectionView').then((m) => ({
    default: m.VerticalMastInspectionView,
  }))
);
const FoundationInspectionView = lazy(() =>
  import('@/widgets/inspection/FoundationInspectionView').then((m) => ({
    default: m.FoundationInspectionView,
  }))
);
const LidarInspectionView = lazy(() =>
  import('@/widgets/lidar/LidarInspectionView').then((m) => ({
    default: m.LidarInspectionView,
  }))
);
const GeneralConstructionStatusView = lazy(() =>
  import('@/widgets/general-construction/GeneralConstructionStatusView').then(
    (m) => ({ default: m.GeneralConstructionStatusView })
  )
);
const GeneralConstructionActivityView = lazy(() =>
  import('@/widgets/general-construction/GeneralConstructionActivityView').then(
    (m) => ({ default: m.GeneralConstructionActivityView })
  )
);
const GeneralConstructionInspectionView = lazy(() =>
  import('@/widgets/general-construction/GeneralConstructionInspectionView').then(
    (m) => ({ default: m.GeneralConstructionInspectionView })
  )
);
const GanttScheduleView = lazy(() =>
  import('@/widgets/general-construction/GanttScheduleView').then((m) => ({
    default: m.GanttScheduleView,
  }))
);
const VerticalMastActivityView = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastActivityView').then((m) => ({
    default: m.VerticalMastActivityView,
  }))
);
const LidarActivityView = lazy(() =>
  import('@/widgets/lidar/LidarActivityView').then((m) => ({
    default: m.LidarActivityView,
  }))
);
const FoundationActivityReportView = lazy(() =>
  import('@/widgets/report/FoundationActivityReportView').then((m) => ({
    default: m.FoundationActivityReportView,
  }))
);
const OverallVerticalMastStatusPrintModal = lazy(() =>
  import('@/widgets/mast-tower/OverallVerticalMastStatusPrintModal').then((m) => ({
    default: m.OverallVerticalMastStatusPrintModal,
  }))
);
const OverallLidarStatusPrintModal = lazy(() =>
  import('@/widgets/lidar/OverallLidarStatusPrintModal').then((m) => ({
    default: m.OverallLidarStatusPrintModal,
  }))
);
const OverallProjectStatusPrintModal = lazy(() =>
  import('@/widgets/project-status/OverallProjectStatusPrintModal').then((m) => ({
    default: m.OverallProjectStatusPrintModal,
  }))
);
const WeeklyProgressReportPrintModal = lazy(() =>
  import('@/widgets/project-status/WeeklyProgressReportPrintModal').then((m) => ({
    default: m.WeeklyProgressReportPrintModal,
  }))
);
const VerticalMastActivityPrintModal = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastActivityPrintModal').then((m) => ({
    default: m.VerticalMastActivityPrintModal,
  }))
);
const LidarActivityPrintModal = lazy(() =>
  import('@/widgets/lidar/LidarActivityPrintModal').then((m) => ({
    default: m.LidarActivityPrintModal,
  }))
);
const PrintableReportModal = lazy(() =>
  import('@/widgets/report/PrintableReportModal').then((m) => ({
    default: m.PrintableReportModal,
  }))
);
const VerticalMastInspectionPrintModal = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastInspectionPrintModal').then((m) => ({
    default: m.VerticalMastInspectionPrintModal,
  }))
);
const LidarInspectionPrintModal = lazy(() =>
  import('@/widgets/lidar/LidarInspectionPrintModal').then((m) => ({
    default: m.LidarInspectionPrintModal,
  }))
);
const InspectionPrintModal = lazy(() =>
  import('@/widgets/inspection/InspectionPrintModal').then((m) => ({
    default: m.InspectionPrintModal,
  }))
);
const DailyLogPrintModal = lazy(() =>
  import('@/widgets/daily-logs/DailyLogPrintModal').then((m) => ({
    default: m.DailyLogPrintModal,
  }))
);
const PayrollPrintModal = lazy(() =>
  import('@/widgets/manpower/PayrollPrintModal').then((m) => ({
    default: m.PayrollPrintModal,
  }))
);
const MaterialsReportPrintModal = lazy(() =>
  import('@/widgets/hauling/MaterialsReportPrintModal').then((m) => ({
    default: m.MaterialsReportPrintModal,
  }))
);
const HaulingReportPrintModal = lazy(() =>
  import('@/widgets/hauling/HaulingReportPrintModal').then((m) => ({
    default: m.HaulingReportPrintModal,
  }))
);
const EquipmentToolsReportPrintModal = lazy(() =>
  import('@/widgets/hauling/EquipmentToolsReportPrintModal').then((m) => ({
    default: m.EquipmentToolsReportPrintModal,
  }))
);
const VerticalMastOrderModal = lazy(() =>
  import('@/widgets/mast-tower/VerticalMastOrderModal').then((m) => ({
    default: m.VerticalMastOrderModal,
  }))
);
const ClientVisibilityModal = lazy(() =>
  import('@/widgets/projects/ClientVisibilityModal').then((m) => ({
    default: m.ClientVisibilityModal,
  }))
);
const ConflictDiffModal = lazy(() =>
  import('@/widgets/storage/ConflictDiffModal').then((m) => ({
    default: m.ConflictDiffModal,
  }))
);
const GlobalSearchModal = lazy(() =>
  import('@/widgets/search/GlobalSearchModal').then((m) => ({
    default: m.GlobalSearchModal,
  }))
);
const PhotoGalleryModal = lazy(() =>
  import('@/widgets/gallery/PhotoGalleryModal').then((m) => ({
    default: m.PhotoGalleryModal,
  }))
);
const ClientCloseoutPrintModal = lazy(() =>
  import('@/widgets/client-closeout/ClientCloseoutPrintModal').then((m) => ({
    default: m.ClientCloseoutPrintModal,
  }))
);
import type { SearchResultItem } from '@/shared/search/globalProjectSearch';

export type WorkspaceNavTabId =
  | 'project_status'
  | 'activity'
  | 'gantt_schedule'
  | 'inspection'
  | 'hauling_inventory'
  | 'daily_logs'
  | 'manpower'
  | 'safety_osh'
  | 'site_survey'
  | 'files'
  | 'reports';

export interface MobileNavItemDescriptor {
  id:
    | 'project_status'
    | 'activity'
    | 'inspection'
    | 'hauling_inventory'
    | 'daily_logs'
    | 'manpower'
    | 'files'
    | 'reports';
  mobileShortLabel: string;
  mobileTitle: string;
  Icon: typeof BarChart3;
  badge?: number;
}

export interface WorkspaceNavItemDescriptor {
  id: WorkspaceNavTabId;
  mobileShortLabel: string;
  mobileTitle: string;
  Icon: typeof BarChart3;
  badge?: number;
}

/**
 * Selects up to 4 direct mobile bottom-bar tabs so limited-access accounts
 * surface their permitted modules directly instead of burying them in More.
 */
export function selectMobileBottomNavItems(params: {
  progressTabs: ReadonlyArray<WorkspaceNavItemDescriptor>;
  canSeeFiles: boolean;
  canSeeReportsHub: boolean;
  projectFilesCount: number;
}): WorkspaceNavItemDescriptor[] {
  const { progressTabs, canSeeFiles, canSeeReportsHub, projectFilesCount } =
    params;
  const items: WorkspaceNavItemDescriptor[] = [];
  const coreIds = new Set(['project_status', 'activity', 'daily_logs']);
  const totalCandidates =
    progressTabs.length + (canSeeFiles ? 1 : 0) + (canSeeReportsHub ? 1 : 0);

  if (totalCandidates > 4) {
    for (const tab of progressTabs) {
      if (coreIds.has(tab.id)) {
        items.push(tab);
      }
    }
    for (const tab of progressTabs) {
      if (!coreIds.has(tab.id) && items.length < (canSeeReportsHub ? 3 : 4)) {
        items.push(tab);
      }
    }
    if (canSeeFiles && items.length < (canSeeReportsHub ? 3 : 4)) {
      items.push({
        id: 'files',
        mobileShortLabel: 'Files',
        mobileTitle: 'Project Files',
        Icon: FolderOpen,
        badge: projectFilesCount > 0 ? projectFilesCount : undefined,
      });
    }
    if (canSeeReportsHub && items.length < 4) {
      items.push({
        id: 'reports',
        mobileShortLabel: 'Reports',
        mobileTitle: 'Print & Client Reports',
        Icon: FileText,
      });
    }
  } else {
    for (const tab of progressTabs) {
      items.push(tab);
    }
    if (canSeeFiles && items.length < 4) {
      items.push({
        id: 'files',
        mobileShortLabel: 'Files',
        mobileTitle: 'Project Files',
        Icon: FolderOpen,
        badge: projectFilesCount > 0 ? projectFilesCount : undefined,
      });
    }
    if (canSeeReportsHub && items.length < 4) {
      items.push({
        id: 'reports',
        mobileShortLabel: 'Reports',
        mobileTitle: 'Print & Client Reports',
        Icon: FileText,
      });
    }
  }

  return items.slice(0, 4);
}

function WorkspaceTabFallback() {
  return (
    <div className="min-h-[260px] flex items-center justify-center p-6">
      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500">
        <div className="w-4 h-4 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
        <span>Loading module...</span>
      </div>
    </div>
  );
}

export function AdminWorkspace() {
  const {
    projects,
    activeProjectId,
    project,
    selectedFoundationId,
    selectFoundation,
    setProjectPhase,
    updateReportDetails,
    updateSafetyData,
    updateSiteSurveyData,
    resetCleanBaseline,
    exportProjectJson,
    importProjectJson,
  } = useProjectStore(
    useShallow((s) => ({
      projects: s.projects,
      activeProjectId: s.activeProjectId,
      project: s.project,
      selectedFoundationId: s.selectedFoundationId,
      selectFoundation: s.selectFoundation,
      setProjectPhase: s.setProjectPhase,
      updateReportDetails: s.updateReportDetails,
      updateSafetyData: s.updateSafetyData,
      updateSiteSurveyData: s.updateSiteSurveyData,
      resetCleanBaseline: s.resetCleanBaseline,
      exportProjectJson: s.exportProjectJson,
      importProjectJson: s.importProjectJson,
    }))
  );

  const authUser = useAuthStore((s) => s.user);
  const isSuperAdmin = !authUser || authUser.role === 'super_admin';
  const enabledModules = useMemo(
    () => resolveProjectEnabledModules(project),
    [project]
  );
  const isStandaloneProjectType =
    project.projectType === 'safety_officer' ||
    project.projectType === 'site_survey';
  const canSeeReportsHub =
    !isStandaloneProjectType &&
    enabledModules.has('reports_hub') &&
    (isSuperAdmin || canAccess(authUser, 'reports_hub'));
  const canSeeFiles =
    (isStandaloneProjectType || enabledModules.has('files')) &&
    (isSuperAdmin || canAccess(authUser, 'files'));
  const canSeePhotoGallery =
    isSuperAdmin || canUploadProjectMedia(authUser);
  const canSeePhaseToggle =
    isSuperAdmin ||
    canAccess(authUser, 'project_status') ||
    canAccess(authUser, 'activity') ||
    canAccess(authUser, 'inspection');
  const offlineCached = useAuthStore((s) => s.offlineCached);
  const browserOnline = usePwaStore((s) => s.isOnline);
  const logout = useAuthStore((s) => s.logout);
  const isCloudSyncing = useCloudSyncStore((s) => s.isSyncing);
  const storedConflictProjectId = useCloudSyncStore((s) => s.conflictProjectId);
  const conflictServerRecord = useCloudSyncStore((s) => s.conflictServerRecord);
  const [showConflictDiff, setShowConflictDiff] = useState(false);
  const [fetchingConflictServer, setFetchingConflictServer] = useState(false);
  const syncError = useCloudSyncStore((s) => s.lastError);
  const pendingDeleteCount = useCloudSyncStore((s) => s.pendingDeleteIds.length);
  const r2StatusLevel = useStorageQuotaStore((s) => s.status?.level);
  const [clientModalProjectId, setClientModalProjectId] = useState<string | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [openingClientView, setOpeningClientView] = useState(false);
  const activeRecord = useMemo(
    () => projects.find((p) => p.id === activeProjectId),
    [projects, activeProjectId]
  );
  const hasUnsyncedProjects = useMemo(
    () => projects.some((p) => doesRecordNeedSync(p)),
    [projects]
  );

  const conflictProjectId = useMemo(
    () =>
      storedConflictProjectId ??
      projects.find((p) => p.syncStatus === 'conflict')?.id ??
      null,
    [storedConflictProjectId, projects]
  );

  const localConflictRecord = useMemo(() => {
    if (!conflictProjectId) return null;
    const rec = projects.find((p) => p.id === conflictProjectId);
    if (!rec) return null;
    if (activeProjectId === conflictProjectId) {
      return {
        ...rec,
        state: project,
      };
    }
    return rec;
  }, [conflictProjectId, projects, activeProjectId, project]);

  const handleOpenConflictDiff = async () => {
    if (!conflictProjectId) return;
    if (conflictServerRecord) {
      setShowConflictDiff(true);
      return;
    }
    setFetchingConflictServer(true);
    try {
      const res = await apiClient.getAdminProject(conflictProjectId);
      if (res.project) {
        useCloudSyncStore.getState().setStatePatch({ conflictServerRecord: res.project });
        setShowConflictDiff(true);
      }
    } catch {
      useFeedbackStore.getState().pushToast({
        tone: 'error',
        message: 'Could not fetch server copy for comparison.',
      });
    } finally {
      setFetchingConflictServer(false);
    }
  };

  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [photoGalleryOpen, setPhotoGalleryOpen] = useState(false);
  const [photoGalleryInitialId, setPhotoGalleryInitialId] = useState<string | undefined>(undefined);

  // Global Ctrl+K / Cmd+K listener (disabled for standalone Safety / Site Survey projects)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (project.projectType === 'safety_officer' || project.projectType === 'site_survey') {
          return;
        }
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project.projectType]);

  const handleSelectSearchResult = (item: SearchResultItem) => {
    if (projectBrowserOpen) {
      setProjectBrowserOpen(false);
    }
    if (item.category === 'photos' && item.navigation.photoId) {
      setPhotoGalleryInitialId(item.navigation.photoId);
      setPhotoGalleryOpen(true);
      return;
    }
    if (isStandaloneProject) {
      return;
    }
    if (item.navigation.phase && item.navigation.phase !== (project.projectType ?? 'foundation')) {
      setProjectPhase(item.navigation.phase);
    }
    if (item.navigation.foundationId) {
      selectFoundation(item.navigation.foundationId);
    }
    if (item.navigation.mastTarget) {
      setSelectedMastTarget(item.navigation.mastTarget);
    }
    if (item.navigation.lidarTarget) {
      setSelectedLidarTarget(item.navigation.lidarTarget);
    }
    if (item.navigation.dailyLogId) {
      setPendingEditDailyLogId(item.navigation.dailyLogId);
    }
    if (item.navigation.manpowerSubTab) {
      setManpowerSubTab(item.navigation.manpowerSubTab);
    }
    if (item.navigation.manpowerMode) {
      setManpowerPaymentMode(item.navigation.manpowerMode);
    }
    if (item.navigation.haulingSubTab) {
      setHaulingInventorySubTab(item.navigation.haulingSubTab);
    }
    if (item.navigation.tab === 'project_details') {
      setSettingsSubTab('project_details');
      setActiveAppTab('settings');
      return;
    }
    setActiveAppTab(item.navigation.tab);
  };

  const {
    activeAppTab,
    setActiveAppTab,
    projectStatusSubTab,
    settingsSubTab,
    setSettingsSubTab,
    clientCloseoutPrintTarget,
    setClientCloseoutPrintTarget,
    projectBrowserOpen,
    setProjectBrowserOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    reportOpen,
    setReportOpen,
    inspectionReportOpen,
    setInspectionReportOpen,
    overallReportOpen,
    setOverallReportOpen,
    weeklyReportPrintId,
    setWeeklyReportPrintId,
    materialsReportOpen,
    materialsReportPhaseScope,
    setMaterialsReportOpen,
    haulingReportOpen,
    setHaulingReportOpen,
    equipmentReportOpen,
    setEquipmentReportOpen,
    dailyLogPrintId,
    setDailyLogPrintId,
    setPendingEditDailyLogId,
    selectedMastTarget,
    setSelectedMastTarget,
    selectedLidarTarget,
    setSelectedLidarTarget,
    manpowerPaymentMode,
    setManpowerSubTab,
    setManpowerPaymentMode,
    haulingInventorySubTab,
    setHaulingInventorySubTab,
    payrollPrintTarget,
    setPayrollPrintTarget,
    hasOrderViolation,
  } = useUiStore(
    useShallow((s) => ({
      activeAppTab: s.activeAppTab,
      setActiveAppTab: s.setActiveAppTab,
      projectStatusSubTab: s.projectStatusSubTab,
      settingsSubTab: s.settingsSubTab,
      setSettingsSubTab: s.setSettingsSubTab,
      clientCloseoutPrintTarget: s.clientCloseoutPrintTarget,
      setClientCloseoutPrintTarget: s.setClientCloseoutPrintTarget,
      projectBrowserOpen: s.projectBrowserOpen,
      setProjectBrowserOpen: s.setProjectBrowserOpen,
      sidebarCollapsed: s.sidebarCollapsed,
      setSidebarCollapsed: s.setSidebarCollapsed,
      reportOpen: s.reportOpen,
      setReportOpen: s.setReportOpen,
      inspectionReportOpen: s.inspectionReportOpen,
      setInspectionReportOpen: s.setInspectionReportOpen,
      overallReportOpen: s.overallReportOpen,
      setOverallReportOpen: s.setOverallReportOpen,
      weeklyReportPrintId: s.weeklyReportPrintId,
      setWeeklyReportPrintId: s.setWeeklyReportPrintId,
      materialsReportOpen: s.materialsReportOpen,
      materialsReportPhaseScope: s.materialsReportPhaseScope,
      setMaterialsReportOpen: s.setMaterialsReportOpen,
      haulingReportOpen: s.haulingReportOpen,
      setHaulingReportOpen: s.setHaulingReportOpen,
      equipmentReportOpen: s.equipmentReportOpen,
      setEquipmentReportOpen: s.setEquipmentReportOpen,
      dailyLogPrintId: s.dailyLogPrintId,
      setDailyLogPrintId: s.setDailyLogPrintId,
      setPendingEditDailyLogId: s.setPendingEditDailyLogId,
      selectedMastTarget: s.selectedMastTarget,
      setSelectedMastTarget: s.setSelectedMastTarget,
      selectedLidarTarget: s.selectedLidarTarget,
      setSelectedLidarTarget: s.setSelectedLidarTarget,
      manpowerPaymentMode: s.manpowerPaymentMode,
      setManpowerSubTab: s.setManpowerSubTab,
      setManpowerPaymentMode: s.setManpowerPaymentMode,
      haulingInventorySubTab: s.haulingInventorySubTab,
      setHaulingInventorySubTab: s.setHaulingInventorySubTab,
      payrollPrintTarget: s.payrollPrintTarget,
      setPayrollPrintTarget: s.setPayrollPrintTarget,
      hasOrderViolation: Boolean(
        s.mastOrderViolation || s.foundationOrderViolation
      ),
    }))
  );
  const showAlert = useFeedbackStore((s) => s.showAlert);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const isVerticalMast = project.projectType === 'vertical_mast';
  const isLidarProject = project.projectType === 'lidar';
  const isGeneralConstruction = project.projectType === 'general_construction';
  const isSafetyProject = project.projectType === 'safety_officer';
  const isSiteSurveyProject = project.projectType === 'site_survey';
  const isStandaloneProject = isSafetyProject || isSiteSurveyProject;
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const isUpdating = usePwaStore((s) => s.isUpdating);
  const applyUpdate = usePwaStore((s) => s.applyUpdate);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const teardownSync = initializeCloudSync();
    void hydrateCloudWorkspace();
    return () => {
      teardownSync();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const connected = url.searchParams.get('drive_connected');
    const driveError = url.searchParams.get('drive_error');
    if (!connected && !driveError) return;

    if (connected === '1') {
      useFeedbackStore.getState().pushToast({
        tone: 'success',
        message: 'Google Drive connected successfully.',
      });
      setProjectBrowserOpen(false);
      setSettingsSubTab('sync_storage');
      setActiveAppTab('settings');
    } else if (driveError) {
      useFeedbackStore.getState().pushToast({
        tone: 'error',
        message: `Google Drive authorization failed: ${driveError}`,
        durationMs: 6000,
      });
    }
    url.searchParams.delete('drive_connected');
    url.searchParams.delete('drive_error');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [setActiveAppTab, setProjectBrowserOpen, setSettingsSubTab]);

  const selectedFoundation = useMemo(
    () =>
      project.foundations.find((f) => f.id === selectedFoundationId) ??
      project.foundations[0],
    [project.foundations, selectedFoundationId]
  );

  const completedCount = useMemo(
    () => project.foundations.filter((f) => f.status === 'completed').length,
    [project.foundations]
  );

  const verticalMastMetrics = useMemo(
    () => computeVerticalMastMetrics(project),
    [project]
  );

  const lidarMetrics = useMemo(
    () => (isLidarProject ? computeLidarMetrics(project) : null),
    [isLidarProject, project]
  );

  const gcMetrics = useMemo(
    () => (isGeneralConstruction ? computeGeneralConstructionMetrics(project) : null),
    [isGeneralConstruction, project]
  );

  const activePrintDailyLog = useMemo(
    () =>
      dailyLogPrintId
        ? project.dailyLogs.find((l) => l.id === dailyLogPrintId) ?? project.dailyLogs[0]
        : null,
    [dailyLogPrintId, project.dailyLogs]
  );

  const activePrintWeeklyReport = useMemo(() => {
    if (!weeklyReportPrintId) return null;
    const sorted = sortWeeklyReportsNewestFirst(project.weeklyReports);
    if (weeklyReportPrintId !== '__latest__') {
      const match = sorted.find((r) => r.id === weeklyReportPrintId);
      if (match) return match;
    }
    if (sorted[0]) return sorted[0];
    const draft = createDefaultWeeklyReportDraft(project);
    return {
      id: 'draft-preview',
      ...draft,
      createdAt: '',
      updatedAt: '',
    };
  }, [weeklyReportPrintId, project]);

  const manpowerRoster = useMemo(() => resolveManpowerRoster(project), [project]);

  const activePayrollPrintData = useMemo<PayrollSheetData | null>(() => {
    if (!payrollPrintTarget) return null;
    if (payrollPrintTarget.kind === 'civil') {
      const saved = payrollPrintTarget.snapshotId
        ? project.civilPayrollHistory?.find(
            (s) => s.id === payrollPrintTarget.snapshotId
          )
        : undefined;
      if (saved) return { kind: 'civil', snapshot: saved };

      const dates = (project.civilAttendance ?? []).map((a) => a.date);
      const todayIso = todayLocalIso();
      const bounds = getPayrollPeriodBounds('overall', todayIso, dates);
      const preview = computeCivilWorksPayrollPreview(
        manpowerRoster,
        project.civilAttendance ?? [],
        bounds.startDate,
        bounds.endDate
      );
      return {
        kind: 'civil',
        snapshot: {
          id: 'live-overall',
          periodType: 'overall',
          startDate: bounds.startDate,
          endDate: bounds.endDate,
          title: bounds.label,
          items: preview.rows.filter((r) => r.daysPresent > 0),
          totalDaysWorked: preview.totalDaysWorked,
          totalGrossPayPhp: preview.totalGrossPayPhp,
          totalDeductionPhp: preview.totalDeductionPhp,
          totalNetPayPhp: preview.totalNetPayPhp,
          totalAmountPhp: preview.totalAmountPhp,
          status: 'generated',
          createdAt: new Date().toISOString(),
        },
      };
    }

    const saved = payrollPrintTarget.snapshotId
      ? project.haulerPayrollHistory?.find(
          (s) => s.id === payrollPrintTarget.snapshotId
        )
      : undefined;
    if (saved) return { kind: 'hauler', snapshot: saved };

    const dates = [
      ...project.haulingLogs.map((l) => l.date),
      ...(project.haulerPayouts ?? []).map((p) => p.date),
    ];
    const todayIso = todayLocalIso();
    const bounds = getPayrollPeriodBounds('overall', todayIso, dates);
    const rateConfig = resolveHaulingRateConfig(project);
    const preview = computeHaulerPayrollPreview(
      project.haulingLogs,
      project.haulerPayouts ?? [],
      manpowerRoster,
      bounds.startDate,
      bounds.endDate,
      'overall',
      rateConfig,
      undefined,
      project.haulerPayrollHistory
    );
    return {
      kind: 'hauler',
      snapshot: {
        id: 'live-overall',
        periodType: 'overall',
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        title: bounds.label,
        items: preview.rows,
        totalHauledKg: preview.totalHauledKg,
        totalCredits: preview.totalCredits,
        totalEarnedPhp: preview.totalEarnedPhp,
        totalDeductionPhp: preview.totalDeductionPhp,
        totalPayoutPhp: preview.totalSuggestedPayoutPhp,
        creditBlockKg: rateConfig.creditBlockKg,
        ratePerBlockPhp: rateConfig.ratePerBlockPhp,
        status: 'generated',
        createdAt: new Date().toISOString(),
      },
    };
  }, [payrollPrintTarget, project, manpowerRoster]);

  const anyPrintModalOpen =
    reportOpen ||
    inspectionReportOpen ||
    overallReportOpen ||
    Boolean(clientCloseoutPrintTarget) ||
    Boolean(activePrintWeeklyReport) ||
    materialsReportOpen ||
    haulingReportOpen ||
    equipmentReportOpen ||
    Boolean(activePrintDailyLog) ||
    Boolean(activePayrollPrintData);

  const handleExportJson = () => {
    const json = exportProjectJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const displayName =
      project.reportDetails?.projectName?.trim() || project.projectName || 'mast-project';
    const slug =
      displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'mast-project';
    a.href = url;
    a.download = `${slug}-${project.lastUpdated}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importProjectJson(text);
    } catch (err) {
      await showAlert({
        tone: 'danger',
        title: 'Import Failed',
        message: err instanceof Error ? err.message : 'Failed to import JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMoreOpen]);

  const isOffline = offlineCached || !browserOnline;
  const mobileMenuDotTone =
    conflictProjectId || r2StatusLevel === 'blocked' || syncError
      ? 'bg-rose-500'
      : isOffline ||
          hasUnsyncedProjects ||
          pendingDeleteCount > 0 ||
          r2StatusLevel === 'warning'
        ? 'bg-amber-500'
        : updateAvailable
          ? 'bg-emerald-500'
          : null;

  const syncStatusChip = conflictProjectId
    ? {
        label: 'Conflict',
        dotClass: 'bg-rose-500',
        pillClass: 'border-rose-300 bg-rose-50 text-rose-800 hover:border-rose-500',
      }
    : isCloudSyncing
      ? {
          label: 'Syncing...',
          dotClass: 'bg-sky-500 animate-pulse',
          pillClass: 'border-sky-300 bg-sky-50 text-sky-800 hover:border-sky-500',
        }
      : isOffline
        ? {
            label: 'Offline',
            dotClass: 'bg-amber-500',
            pillClass: 'border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-500',
          }
        : hasUnsyncedProjects || pendingDeleteCount > 0
          ? {
              label: 'Unsynced',
              dotClass: 'bg-amber-500',
              pillClass: 'border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-500',
            }
          : {
              label: 'Synced',
              dotClass: 'bg-emerald-500',
              pillClass: 'border-stone-400 bg-white text-neutral-800 hover:border-neutral-950',
            };

  const handleOpenReport = () => {
    if (activeAppTab === 'project_status') {
      if (projectStatusSubTab === 'weekly_report') {
        setWeeklyReportPrintId('__latest__');
      } else {
        setOverallReportOpen(true);
      }
    } else if (activeAppTab === 'hauling_inventory') {
      if (haulingInventorySubTab === 'hauling' && canAccess(authUser, 'hauling')) {
        setHaulingReportOpen(true);
      } else if (
        haulingInventorySubTab === 'equipment' &&
        canAccess(authUser, 'equipment_inventory')
      ) {
        setEquipmentReportOpen(true);
      } else if (canAccess(authUser, 'materials_inventory')) {
        setMaterialsReportOpen(true, 'active');
      } else if (canAccess(authUser, 'hauling')) {
        setHaulingReportOpen(true);
      } else if (canAccess(authUser, 'equipment_inventory')) {
        setEquipmentReportOpen(true);
      }
    } else if (activeAppTab === 'daily_logs' && project.dailyLogs[0]) {
      setDailyLogPrintId(project.dailyLogs[0].id);
    } else if (activeAppTab === 'inspection') {
      setInspectionReportOpen(true);
    } else if (activeAppTab === 'manpower') {
      setPayrollPrintTarget({
        kind: manpowerPaymentMode === 'hauler' ? 'hauler' : 'civil',
      });
    } else {
      setReportOpen(true);
    }
  };

  const handleResetAll = async () => {
    const targetProjectId = activeProjectId;
    const confirmed = await requestConfirm({
      tone: 'danger',
      title: 'Reset All Project Data?',
      message: isSiteSurveyProject
        ? 'Reset all Site Survey reports, hazards, and photos for this project? Letterhead logos and signatories will be preserved.'
        : isSafetyProject
          ? 'Reset all OSH safety reports and photos for this project?'
          : 'Reset all foundation & vertical mast progress, photos, daily logs, and material inputs?',
      confirmLabel: 'Reset All',
    });
    if (
      confirmed &&
      useAuthStore.getState().status === 'authenticated' &&
      useProjectStore.getState().activeProjectId === targetProjectId
    ) {
      resetCleanBaseline();
    }
  };

  const handleOpenClientView = async () => {
    if (openingClientView) return;
    setOpeningClientView(true);
    try {
      await syncPendingChangesForClientPreview(activeProjectId);
    } finally {
      setOpeningClientView(false);
      setMobileMoreOpen(false);
    }
    navigateTo('/');
  };

  const handleCloseProjectBrowser = () => {
    if (activeAppTab === 'settings') {
      setActiveAppTab('activity');
    }
    setProjectBrowserOpen(false);
  };

  const projectDisplayName =
    project.reportDetails?.projectName?.trim() || project.projectName;
  const activeManpowerCount = useMemo(
    () => manpowerRoster.filter((m) => m.active).length,
    [manpowerRoster]
  );

  const handleSelectPhase = (phase: 'foundation' | 'vertical_mast') => {
    setProjectPhase(phase);
    setReportOpen(false);
    setInspectionReportOpen(false);
    setOverallReportOpen(false);
    setWeeklyReportPrintId(null);
    setMaterialsReportOpen(false);
  };

  const allProgressTabs = useMemo(() => {
    const tabs: Array<WorkspaceNavItemDescriptor & { num: string; label: string }> = [];
    const hasInventory = enabledModules.has('inventory_materials');
    const hasHauling = enabledModules.has('hauling');
    const gcPkgCount = project.generalConstruction?.workPackages.length ?? 0;

    if (enabledModules.has('project_status')) {
      tabs.push({
        id: 'project_status',
        num: '01',
        label: 'Project Status',
        mobileShortLabel: 'Status',
        mobileTitle: 'Project Status',
        Icon: BarChart3,
        badge: undefined,
      });
    }

    if (enabledModules.has('work_packages')) {
      tabs.push({
        id: 'activity',
        num: '02',
        label: isGeneralConstruction
          ? 'Work Packages'
          : isLidarProject
            ? '2D Station Plan'
            : isVerticalMast
              ? '2D Erection & Layout'
              : '2D Activity',
        mobileShortLabel: isGeneralConstruction ? 'Scope' : 'Plan',
        mobileTitle: isGeneralConstruction
          ? 'Work Packages'
          : isLidarProject
            ? '2D Station Plan'
            : isVerticalMast
              ? '2D Erection & Layout'
              : '2D Activity',
        Icon: Layers,
        badge: isGeneralConstruction && gcPkgCount > 0 ? gcPkgCount : undefined,
      });
    }

    if (enabledModules.has('gantt_schedule')) {
      tabs.push({
        id: 'gantt_schedule',
        num: '03',
        label: 'Gantt Schedule',
        mobileShortLabel: 'Gantt',
        mobileTitle: 'Gantt Chart & Schedule',
        Icon: Calendar,
        badge: undefined,
      });
    }

    if (enabledModules.has('qa_inspection')) {
      tabs.push({
        id: 'inspection',
        num: '04',
        label: isGeneralConstruction
          ? 'QA/QC Inspection'
          : isLidarProject
            ? 'Station Inspection'
            : isVerticalMast
              ? 'Tower Inspection'
              : 'Foundation Inspection',
        mobileShortLabel: 'Inspect',
        mobileTitle: isGeneralConstruction
          ? 'QA/QC Inspection'
          : isLidarProject
            ? 'Station Inspection'
            : isVerticalMast
              ? 'Tower Inspection'
              : 'Foundation Inspection',
        Icon: ClipboardCheck,
        badge: undefined,
      });
    }

    if (hasInventory || hasHauling) {
      tabs.push({
        id: 'hauling_inventory',
        num: '05',
        label: hasHauling ? 'Hauling & Inventory' : 'Inventory & Materials',
        mobileShortLabel: hasHauling ? 'Hauling' : 'Stock',
        mobileTitle: hasHauling
          ? `Hauling & Inventory (${project.haulingLogs.length})`
          : 'Inventory & Materials',
        Icon: Truck,
        badge:
          hasHauling && project.haulingLogs.length > 0
            ? project.haulingLogs.length
            : undefined,
      });
    }

    if (enabledModules.has('daily_logs')) {
      tabs.push({
        id: 'daily_logs',
        num: '06',
        label: 'Daily Logs',
        mobileShortLabel: 'Logs',
        mobileTitle: `Daily Logs (${project.dailyLogs.length})`,
        Icon: ClipboardList,
        badge: project.dailyLogs.length,
      });
    }

    if (enabledModules.has('manpower')) {
      tabs.push({
        id: 'manpower',
        num: '07',
        label: 'Manpower',
        mobileShortLabel: 'Crew',
        mobileTitle: 'Manpower & Payroll',
        Icon: Users,
        badge: manpowerRoster.length > 0 ? activeManpowerCount : undefined,
      });
    }

    if (!isStandaloneProject && enabledModules.has('safety_osh')) {
      tabs.push({
        id: 'safety_osh',
        num: '08',
        label: 'Safety / OSH',
        mobileShortLabel: 'Safety',
        mobileTitle: 'Safety / OSH Reports',
        Icon: ShieldCheck,
        badge: undefined,
      });
    }

    if (!isStandaloneProject && enabledModules.has('site_survey')) {
      tabs.push({
        id: 'site_survey',
        num: '09',
        label: 'Site Survey',
        mobileShortLabel: 'Survey',
        mobileTitle: 'Site Survey & Investigation',
        Icon: Compass,
        badge: undefined,
      });
    }

    return tabs;
  }, [
    enabledModules,
    isGeneralConstruction,
    isLidarProject,
    isVerticalMast,
    isStandaloneProject,
    project.generalConstruction?.workPackages.length,
    project.haulingLogs.length,
    project.dailyLogs.length,
    manpowerRoster.length,
    activeManpowerCount,
  ]);

  const progressTabs = useMemo(() => {
    if (isSuperAdmin) return allProgressTabs;
    return allProgressTabs.filter((tab) => {
      if (tab.id === 'hauling_inventory') {
        return canAccessAnyInventorySubTab(authUser);
      }
      if (tab.id === 'manpower') {
        return canAccessAnyManpowerSubTab(authUser);
      }
      if (tab.id === 'gantt_schedule') {
        return canAccess(authUser, 'activity') || canAccess(authUser, 'project_status');
      }
      if (tab.id === 'safety_osh' || tab.id === 'site_survey') {
        return canAccess(authUser, 'project_status');
      }
      if (tab.id === 'reports') {
        return canAccess(authUser, 'reports_hub');
      }
      if (tab.id === 'files') {
        return canAccess(authUser, 'files');
      }
      return canAccess(authUser, tab.id);
    });
  }, [allProgressTabs, isSuperAdmin, authUser]);

  useEffect(() => {
    if (isStandaloneProject) return;
    if (!isSuperAdmin && projects.length === 0 && !projectBrowserOpen) {
      setProjectBrowserOpen(true);
      return;
    }
    const isAllowedTab =
      activeAppTab === 'settings' ||
      activeAppTab === 'project_details' ||
      (activeAppTab === 'reports' && canSeeReportsHub) ||
      (activeAppTab === 'files' && canSeeFiles) ||
      progressTabs.some((t) => t.id === activeAppTab);
    if (!isAllowedTab) {
      const nextTab =
        progressTabs[0]?.id ??
        (canSeeReportsHub ? 'reports' : canSeeFiles ? 'files' : 'settings');
      setActiveAppTab(nextTab);
    }
  }, [
    isSuperAdmin,
    isStandaloneProject,
    projects.length,
    projectBrowserOpen,
    setProjectBrowserOpen,
    activeAppTab,
    setActiveAppTab,
    progressTabs,
    canSeeReportsHub,
    canSeeFiles,
  ]);

  const projectFilesCount = project.projectFiles?.length ?? 0;

  const mobileNavItems = useMemo(
    () =>
      selectMobileBottomNavItems({
        progressTabs,
        canSeeFiles,
        canSeeReportsHub,
        projectFilesCount,
      }),
    [progressTabs, canSeeFiles, canSeeReportsHub, projectFilesCount]
  );

  const mobileBottomTabIdSet = useMemo(
    () => new Set(mobileNavItems.map((i) => i.id)),
    [mobileNavItems]
  );

  const mobileOverflowProgressTabs = useMemo(
    () => progressTabs.filter((t) => !mobileBottomTabIdSet.has(t.id)),
    [progressTabs, mobileBottomTabIdSet]
  );

  const isMobileMoreActive =
    activeAppTab === 'project_details' ||
    activeAppTab === 'settings' ||
    (!mobileBottomTabIdSet.has(activeAppTab) &&
      (mobileOverflowProgressTabs.some((t) => t.id === activeAppTab) ||
        activeAppTab === 'files' ||
        activeAppTab === 'reports'));

  const alertsBanner = (
    <div className="print:hidden max-w-[1440px] px-3 sm:px-6 pt-2.5 w-full mx-auto space-y-2 empty:hidden">
      <div className="rounded-xl overflow-hidden border border-stone-200 empty:hidden">
        <R2StorageAlertBanner />
      </div>

      {conflictProjectId && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Cloud Sync Conflict:</strong> Another device saved a newer version of this project while you were editing.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleOpenConflictDiff()}
              disabled={fetchingConflictServer}
              className="px-2.5 py-1 rounded-md border border-amber-400 bg-amber-100 hover:bg-amber-200 font-semibold cursor-pointer text-amber-900 disabled:opacity-50"
            >
              {fetchingConflictServer ? 'Loading...' : 'Review Differences'}
            </button>
            <button
              type="button"
              onClick={() => void resolveConflictUseCloud(conflictProjectId)}
              className="px-2.5 py-1 rounded-md border border-amber-300 bg-white hover:bg-amber-100 font-semibold cursor-pointer"
            >
              Use Cloud Copy
            </button>
            <button
              type="button"
              onClick={() => void resolveConflictOverwriteCloud(conflictProjectId)}
              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              Keep My Local Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const mainContentElement = (
    <main
      className={`flex-1 min-w-0 w-full max-w-[1440px] mx-auto ${
        !projectBrowserOpen
          ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-6'
          : 'pb-6'
      } ${anyPrintModalOpen ? 'print:hidden' : ''}`}
    >
      <Suspense fallback={<WorkspaceTabFallback />}>
        {projectBrowserOpen ? (
          <ProjectLauncherView onClose={handleCloseProjectBrowser} />
        ) : activeAppTab === 'settings' || activeAppTab === 'project_details' ? (
          <WorkspaceSettingsPanel
            activeSubTab={
              activeAppTab === 'project_details' ? 'project_details' : settingsSubTab
            }
            onChangeSubTab={(subTab) => {
              setSettingsSubTab(subTab);
              if (activeAppTab !== 'settings') {
                setActiveAppTab('settings');
              }
            }}
            isSuperAdmin={isSuperAdmin}
            isStandaloneProject={isStandaloneProject}
            project={project}
            projectDisplayName={projectDisplayName}
            onUpdateReportDetails={(patch) => updateReportDetails(patch)}
            onOpenReport={() => setReportOpen(true)}
            clientEnabled={Boolean(activeRecord?.clientSettings?.enabled)}
            onOpenClientShare={
              !isStandaloneProject
                ? () => setClientModalProjectId(activeProjectId)
                : undefined
            }
            onOpenClientView={
              !isStandaloneProject ? () => void handleOpenClientView() : undefined
            }
            openingClientView={openingClientView}
            conflictProjectId={conflictProjectId}
            fetchingConflictServer={fetchingConflictServer}
            onOpenConflictDiff={() => void handleOpenConflictDiff()}
            onExportJson={handleExportJson}
            onImportJsonClick={() => fileInputRef.current?.click()}
            onResetAll={() => void handleResetAll()}
            authUsername={authUser?.username ?? 'Admin'}
            onSignOut={() => void logout()}
            updateAvailable={updateAvailable}
            isUpdating={isUpdating}
            onApplyUpdate={() => void applyUpdate()}
            isOffline={isOffline}
            syncNeedsAttention={Boolean(mobileMenuDotTone)}
          />
        ) : activeAppTab === 'files' && canSeeFiles ? (
          <ProjectFilesView key={activeProjectId} />
        ) : isSafetyProject ? (
          <SafetyOfficerReportsView
            key={activeProjectId}
            project={project}
            projectId={activeProjectId}
            onUpdateSafetyData={updateSafetyData}
            onUpdateReportDetails={updateReportDetails}
            showProjectInfoTab
          />
        ) : isSiteSurveyProject ? (
          <SiteSurveyWorkspaceView
            key={activeProjectId}
            project={project}
            projectId={activeProjectId}
            onUpdateSiteSurveyData={updateSiteSurveyData}
            onUpdateReportDetails={updateReportDetails}
          />
        ) : activeAppTab === 'reports' && canSeeReportsHub ? (
          <ReportsHubPanel key={activeProjectId} />
        ) : activeAppTab === 'gantt_schedule' &&
          enabledModules.has('gantt_schedule') ? (
          <GanttScheduleView key={activeProjectId} />
        ) : activeAppTab === 'safety_osh' && enabledModules.has('safety_osh') ? (
          <SafetyOfficerReportsView
            key={activeProjectId}
            project={project}
            projectId={activeProjectId}
            onUpdateSafetyData={updateSafetyData}
            onUpdateReportDetails={updateReportDetails}
            showProjectInfoTab={false}
          />
        ) : activeAppTab === 'site_survey' && enabledModules.has('site_survey') ? (
          <SiteSurveyWorkspaceView
            key={activeProjectId}
            project={project}
            projectId={activeProjectId}
            onUpdateSiteSurveyData={updateSiteSurveyData}
            onUpdateReportDetails={updateReportDetails}
          />
        ) : activeAppTab === 'project_status' &&
          canAccess(authUser, 'project_status') ? (
          isGeneralConstruction ? (
            <GeneralConstructionStatusView key={activeProjectId} />
          ) : isLidarProject ? (
            <LidarStatusView key={activeProjectId} />
          ) : isVerticalMast ? (
            <VerticalMastStatusView key={activeProjectId} />
          ) : (
            <ProjectStatusView key={activeProjectId} project={project} />
          )
        ) : activeAppTab === 'hauling_inventory' &&
          (enabledModules.has('inventory_materials') ||
            enabledModules.has('hauling')) &&
          canAccessAnyInventorySubTab(authUser) ? (
          <HaulingInventoryView key={activeProjectId} />
        ) : activeAppTab === 'daily_logs' && canAccess(authUser, 'daily_logs') ? (
          <DailyLogsView
            key={activeProjectId}
            project={project}
            foundations={project.foundations}
          />
        ) : activeAppTab === 'manpower' && canAccessAnyManpowerSubTab(authUser) ? (
          <ManpowerView key={activeProjectId} />
        ) : activeAppTab === 'inspection' && canAccess(authUser, 'inspection') ? (
          isGeneralConstruction ? (
            <GeneralConstructionInspectionView key={activeProjectId} />
          ) : isLidarProject ? (
            <LidarInspectionView key={activeProjectId} />
          ) : isVerticalMast ? (
            <VerticalMastInspectionView key={activeProjectId} />
          ) : (
            selectedFoundation && (
              <FoundationInspectionView
                key={activeProjectId}
                project={project}
                selectedFoundation={selectedFoundation}
              />
            )
          )
        ) : canAccess(authUser, 'activity') ? (
          isGeneralConstruction ? (
            <GeneralConstructionActivityView key={activeProjectId} />
          ) : isLidarProject ? (
            <LidarActivityView key={activeProjectId} />
          ) : isVerticalMast ? (
            <VerticalMastActivityView key={activeProjectId} />
          ) : (
            selectedFoundation && (
              <FoundationActivityReportView
                key={activeProjectId}
                project={project}
                selectedFoundation={selectedFoundation}
              />
            )
          )
        ) : (
          <div className="max-w-xl mx-auto p-6 mt-8 border border-stone-300 bg-white text-center space-y-2">
            <h3 className="text-sm font-bold text-neutral-950">
              Limited Account Access
            </h3>
            <p className="text-xs text-neutral-600">
              Choose an available module from the navigation menu or contact your Site Engineer to enable more modules.
            </p>
          </div>
        )}
      </Suspense>
    </main>
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F6F2] text-neutral-900">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Minimal Swiss Top Bar */}
      <header className="print:hidden sticky top-0 z-30 bg-[#F2F0EA] text-neutral-900 border-b border-stone-300">
        <div className="w-full px-3 sm:px-4 min-h-13 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {projectBrowserOpen ? (
              <>
                <span className="inline-flex items-center justify-center w-8 h-8 bg-neutral-950 text-white shrink-0">
                  <FolderKanban className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-xs sm:text-sm font-bold tracking-tight text-neutral-950 truncate">
                    Project Browser
                  </h1>
                </div>
                <span className="px-1.5 py-0.5 border border-stone-300 bg-white text-[10px] font-mono font-bold text-neutral-700 shrink-0 tabular-nums">
                  {projects.length}
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setProjectBrowserOpen(true)}
                  title="Back to Project Browser"
                  aria-label="Back to Project Browser"
                  className="inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase tracking-wider cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Projects</span>
                </button>

                <h1 className="text-xs sm:text-sm font-bold tracking-tight text-neutral-950 truncate min-w-0">
                  {projectDisplayName}
                </h1>

                {isSiteSurveyProject ? (
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 border border-indigo-300 bg-indigo-50 text-[10px] font-mono font-bold uppercase text-indigo-800 shrink-0">
                    Site Survey
                  </span>
                ) : isGeneralConstruction && gcMetrics ? (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 border border-stone-300 bg-white text-[10px] font-mono text-neutral-800 shrink-0 tabular-nums">
                    <span className="font-bold">
                      {project.generalConstruction?.template === 'building'
                        ? 'Building'
                        : 'General Const.'}
                    </span>
                    <span className="text-stone-400">·</span>
                    <span>
                      WPs {gcMetrics.completedPackages}/{gcMetrics.totalPackages}
                    </span>
                    <span className="text-stone-400">·</span>
                    <span className="font-bold">{gcMetrics.overallProgressPct}%</span>
                  </span>
                ) : isLidarProject && lidarMetrics ? (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 border border-cyan-300 bg-cyan-50 text-[10px] font-mono text-cyan-900 shrink-0 tabular-nums">
                    <span className="font-bold">PV LiDAR</span>
                    <span className="text-cyan-400">·</span>
                    <span>
                      Pads {lidarMetrics.completedFootings}/{lidarMetrics.totalFootings}
                    </span>
                    <span className="text-cyan-400">·</span>
                    <span>
                      Sys {lidarMetrics.commissionedSubsystems}/{lidarMetrics.totalSubsystems}
                    </span>
                  </span>
                ) : isSafetyProject ? (
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 border border-emerald-300 bg-emerald-50 text-[10px] font-mono font-bold uppercase text-emerald-800 shrink-0">
                    Safety / OSH
                  </span>
                ) : (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 border border-stone-300 bg-white text-[10px] font-mono text-neutral-700 shrink-0 tabular-nums">
                    <span className={!isVerticalMast ? 'font-bold text-neutral-950' : ''}>
                      Found {completedCount}/{project.foundations.length}
                    </span>
                    <span className="text-stone-400">·</span>
                    <span className={isVerticalMast ? 'font-bold text-neutral-950' : ''}>
                      Mast {verticalMastMetrics ? `${verticalMastMetrics.erectedSections}/${verticalMastMetrics.totalSections}` : '0/41'}
                    </span>
                  </span>
                )}
              </>
            )}
          </div>

          {/* Minimal Right Status & Quick Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {updateAvailable && (
              <button
                type="button"
                onClick={() => void applyUpdate()}
                disabled={isUpdating}
                title="Update to newest app version"
                className="inline-flex items-center justify-center gap-1 min-h-9 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-70"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isUpdating ? 'Updating...' : 'Update'}
                </span>
              </button>
            )}

            {!projectBrowserOpen && !isStandaloneProject && (
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                aria-label="Search project"
                title="Search project (Ctrl+K)"
                className="inline-flex items-center justify-center gap-1.5 min-h-9 min-w-9 sm:min-w-0 px-2 sm:px-2.5 py-1.5 border border-stone-400 bg-white hover:border-neutral-950 text-neutral-900 text-[11px] font-mono uppercase tracking-wider cursor-pointer transition"
              >
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden lg:inline px-1 py-0.2 bg-[#F7F6F2] border border-stone-300 text-[9px] text-neutral-500">
                  Ctrl+K
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (projectBrowserOpen) {
                  setProjectBrowserOpen(false);
                }
                setSettingsSubTab('sync_storage');
                setActiveAppTab('settings');
              }}
              aria-label="Open Sync & Workspace Settings"
              title="Open Sync & Workspace Settings"
              className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 py-1.5 border text-[11px] font-mono uppercase tracking-wider cursor-pointer transition ${
                (activeAppTab === 'settings' || activeAppTab === 'project_details') &&
                !projectBrowserOpen
                  ? 'border-neutral-950 bg-neutral-950 text-white font-bold'
                  : syncStatusChip.pillClass
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${syncStatusChip.dotClass}`}
              />
              <span className="hidden sm:inline">{syncStatusChip.label}</span>
              <Settings className="w-3.5 h-3.5 shrink-0 sm:hidden" />
            </button>
          </div>
        </div>

        {/* Mobile Phase Switcher (< md) when not LiDAR/General Construction/standalone */}
        {!projectBrowserOpen &&
          !isStandaloneProject &&
          !isLidarProject &&
          !isGeneralConstruction &&
          canSeePhaseToggle && (
          <div className="md:hidden border-t border-stone-300 bg-[#F7F6F2] px-3 py-1.5">
            <div
              role="group"
              aria-label="Mobile Project Phase Toggle"
              className="grid grid-cols-2 border border-stone-400 bg-white p-0.5 text-[11px] font-mono uppercase"
            >
              <button
                type="button"
                onClick={() => handleSelectPhase('foundation')}
                className={`min-h-9 px-2.5 py-1 text-center cursor-pointer transition ${
                  !isVerticalMast
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'text-neutral-600'
                }`}
              >
                Foundation
              </button>
              <button
                type="button"
                onClick={() => handleSelectPhase('vertical_mast')}
                className={`min-h-9 px-2.5 py-1 text-center cursor-pointer transition ${
                  isVerticalMast
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'text-neutral-600'
                }`}
              >
                Vertical Mast
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Workspace Body: Minimizable Desktop/Tablet Sidebar (md+) + Main Content */}
      <div className="flex-1 flex min-w-0">
        {!projectBrowserOpen && (
          <aside
            aria-label="Workspace Navigation Sidebar"
            className={`hidden md:flex print:hidden flex-col shrink-0 sticky top-[3.3rem] h-[calc(100dvh-3.3rem)] border-r border-stone-300 bg-[#F2F0EA] transition-[width] duration-150 overflow-y-auto overflow-x-hidden ${
              sidebarCollapsed ? 'w-14' : 'w-60'
            }`}
          >
            {/* Sidebar Collapse Header */}
            <div
              className={`px-2.5 py-1.5 border-b border-stone-300 flex items-center ${
                sidebarCollapsed ? 'justify-center' : 'justify-between'
              } gap-2 shrink-0`}
            >
              {!sidebarCollapsed && (
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500 truncate">
                  Navigation
                </span>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
                className="p-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-700 hover:text-neutral-950 cursor-pointer shrink-0 transition"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Phase Selector (Foundation / Vertical Mast) */}
            {!isStandaloneProject &&
              !isLidarProject &&
              !isGeneralConstruction &&
              canSeePhaseToggle && (
              <div className="px-2 py-2 border-b border-stone-300 shrink-0">
                {sidebarCollapsed ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectPhase(isVerticalMast ? 'foundation' : 'vertical_mast')
                    }
                    title={`Active Phase: ${
                      isVerticalMast ? 'Vertical Mast' : 'Foundation'
                    } (Click to switch)`}
                    aria-label={`Active Phase: ${
                      isVerticalMast ? 'Vertical Mast' : 'Foundation'
                    }. Click to switch phase.`}
                    className="w-full py-1.5 border border-stone-400 bg-white hover:border-neutral-950 text-neutral-950 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    {isVerticalMast ? (
                      <RadioTower className="w-4 h-4" />
                    ) : (
                      <Layers className="w-4 h-4" />
                    )}
                    <span className="text-[9px] font-mono font-bold uppercase">
                      {isVerticalMast ? 'MAST' : 'FND'}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-1">
                    <div className="px-1 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                      Phase
                    </div>
                    <div
                      role="group"
                      aria-label="Project Phase Toggle"
                      className="grid grid-cols-2 border border-stone-400 bg-white p-0.5 text-[10.5px] font-mono uppercase"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectPhase('foundation')}
                        className={`px-1.5 py-1 text-center cursor-pointer transition ${
                          !isVerticalMast
                            ? 'bg-neutral-950 text-white font-bold'
                            : 'text-neutral-600 hover:text-neutral-950'
                        }`}
                      >
                        Foundation
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectPhase('vertical_mast')}
                        className={`px-1.5 py-1 text-center cursor-pointer transition ${
                          isVerticalMast
                            ? 'bg-neutral-950 text-white font-bold'
                            : 'text-neutral-600 hover:text-neutral-950'
                        }`}
                      >
                        Mast
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 flex flex-col gap-2 px-2 py-2">
              {/* Group 1: Progress */}
              {!isStandaloneProject ? (
                <section aria-label="Progress modules" className="space-y-0.5">
                  {!sidebarCollapsed && (
                    <div className="px-1.5 pb-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                      Progress
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {progressTabs.map((tab) => {
                      const active = activeAppTab === tab.id;
                      const TabIcon = tab.Icon;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveAppTab(tab.id)}
                          title={tab.label}
                          aria-label={tab.label}
                          aria-current={active ? 'page' : undefined}
                          className={`relative w-full flex items-center ${
                            sidebarCollapsed
                              ? 'justify-center px-0 py-2'
                              : 'justify-between px-2.5 py-1.5 gap-2'
                          } text-xs transition cursor-pointer ${
                            active
                              ? 'bg-neutral-950 text-white font-semibold'
                              : 'text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <TabIcon className="w-4 h-4 shrink-0" />
                            {!sidebarCollapsed && (
                              <span className="truncate">{tab.label}</span>
                            )}
                          </span>
                          {!sidebarCollapsed && tab.badge !== undefined && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums shrink-0 ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-white border border-stone-300 text-neutral-700'
                              }`}
                            >
                              {tab.badge}
                            </span>
                          )}
                          {sidebarCollapsed &&
                            tab.badge !== undefined &&
                            tab.badge > 0 && (
                              <span
                                aria-hidden="true"
                                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-sky-600"
                              />
                            )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <section aria-label="Workspace view" className="space-y-0.5">
                  {!sidebarCollapsed && (
                    <div className="px-1.5 pb-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                      Workspace
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveAppTab('activity')}
                    title={isSafetyProject ? 'Safety Reports' : 'Site Survey'}
                    className={`w-full flex items-center ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2'
                        : 'px-2.5 py-1.5 gap-2'
                    } text-xs transition cursor-pointer ${
                      activeAppTab !== 'settings' &&
                      activeAppTab !== 'project_details' &&
                      activeAppTab !== 'files'
                        ? 'bg-neutral-950 text-white font-semibold'
                        : 'text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300'
                    }`}
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <span className="truncate">
                        {isSafetyProject ? 'Safety Reports' : 'Site Survey'}
                      </span>
                    )}
                  </button>
                </section>
              )}

              {/* Group 2: Reports & Media */}
              {(canSeeReportsHub || canSeePhotoGallery || canSeeFiles) && (
              <section
                aria-label="Reports and photo gallery"
                className="space-y-0.5 pt-2 border-t border-stone-300/80"
              >
                {!sidebarCollapsed && (
                  <div className="px-1.5 pb-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    {isStandaloneProject ? 'Media' : 'Reports & Media'}
                  </div>
                )}
                {!isStandaloneProject && canSeeReportsHub && (
                  <button
                    type="button"
                    onClick={() => setActiveAppTab('reports')}
                    title="Reports Hub (All Print & Closeout Forms)"
                    aria-label="Reports Hub"
                    aria-current={activeAppTab === 'reports' ? 'page' : undefined}
                    className={`w-full flex items-center ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2'
                        : 'px-2.5 py-1.5 gap-2'
                    } text-xs transition cursor-pointer ${
                      activeAppTab === 'reports'
                        ? 'bg-neutral-950 text-white font-semibold'
                        : 'text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300'
                    }`}
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <span className="truncate">Reports Hub</span>
                    )}
                  </button>
                )}

                {canSeePhotoGallery && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoGalleryInitialId(undefined);
                      setPhotoGalleryOpen(true);
                    }}
                    title="Project Photo Gallery"
                    aria-label="Project Photo Gallery"
                    className={`w-full flex items-center ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2'
                        : 'px-2.5 py-1.5 gap-2'
                    } text-xs text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300 transition cursor-pointer`}
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <span className="truncate">Photo Gallery</span>
                    )}
                  </button>
                )}

                {canSeeFiles && (
                  <button
                    type="button"
                    onClick={() => setActiveAppTab('files')}
                    title="Project Files (Google Drive Plans, Reports & References)"
                    aria-label="Project Files"
                    aria-current={activeAppTab === 'files' ? 'page' : undefined}
                    className={`relative w-full flex items-center ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2'
                        : 'justify-between px-2.5 py-1.5 gap-2'
                    } text-xs transition cursor-pointer ${
                      activeAppTab === 'files'
                        ? 'bg-neutral-950 text-white font-semibold'
                        : 'text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FolderOpen className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate">Project Files</span>
                      )}
                    </span>
                    {!sidebarCollapsed && projectFilesCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums shrink-0 ${
                          activeAppTab === 'files'
                            ? 'bg-white/20 text-white'
                            : 'bg-white border border-stone-300 text-neutral-700'
                        }`}
                      >
                        {projectFilesCount}
                      </span>
                    )}
                  </button>
                )}
              </section>
              )}

              {/* Group 3: Settings (Sync, Project Details, Backups & Account) */}
              <section
                aria-label="Workspace settings"
                className="mt-auto space-y-0.5 pt-2 border-t border-stone-300"
              >
                {!sidebarCollapsed && (
                  <div className="px-1.5 pb-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Configuration
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setActiveAppTab('settings')}
                  title="Settings (Sync, Project Details, Backups & Account)"
                  aria-label="Settings"
                  aria-current={
                    activeAppTab === 'settings' || activeAppTab === 'project_details'
                      ? 'page'
                      : undefined
                  }
                  className={`relative w-full flex items-center ${
                    sidebarCollapsed
                      ? 'justify-center px-0 py-2'
                      : 'justify-between px-2.5 py-1.5 gap-2'
                  } text-xs transition cursor-pointer ${
                    activeAppTab === 'settings' || activeAppTab === 'project_details'
                      ? 'bg-neutral-950 text-white font-semibold'
                      : 'text-neutral-700 hover:bg-white hover:text-neutral-950 border border-transparent hover:border-stone-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Settings className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <span className="truncate">Settings</span>
                    )}
                  </span>
                  {mobileMenuDotTone && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${mobileMenuDotTone} ${
                        sidebarCollapsed ? 'absolute top-1.5 right-1.5' : ''
                      }`}
                    />
                  )}
                </button>
              </section>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          {alertsBanner}
          {mainContentElement}
        </div>
      </div>

      {/* Optimized Mobile More / Tools & Modules Sheet (< md) */}
      {mobileMoreOpen &&
        createPortal(
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end print:hidden">
            <div
              className="fixed inset-0 bg-neutral-950/50 backdrop-blur-[1px]"
              onClick={() => setMobileMoreOpen(false)}
              aria-hidden="true"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="More Modules, Tools & Settings"
              className="relative w-full max-h-[84dvh] bg-[#F7F6F2] border-t-2 border-neutral-950 shadow-2xl flex flex-col overflow-hidden safe-area-pb"
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                    Workspace Menu
                  </div>
                  <div className="text-xs font-bold text-neutral-950 truncate">
                    {projectDisplayName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMoreOpen(false)}
                  aria-label="Close workspace menu"
                  className="p-2 border border-stone-300 bg-white text-neutral-700 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {!isStandaloneProject &&
                  (mobileOverflowProgressTabs.length > 0 || isSuperAdmin) && (
                  <section className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                      Additional Modules
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {mobileOverflowProgressTabs.map((tab) => {
                          const active = activeAppTab === tab.id;
                          const TabIcon = tab.Icon;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                setActiveAppTab(tab.id);
                                setMobileMoreOpen(false);
                              }}
                              className={`min-h-11 px-3 py-2 border flex items-center justify-between gap-1.5 text-left cursor-pointer ${
                                active
                                  ? 'border-neutral-950 bg-neutral-950 text-white font-semibold'
                                  : 'border-stone-300 bg-white text-neutral-800'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <TabIcon className="w-4 h-4 shrink-0" />
                                <span className="truncate">{tab.mobileShortLabel}</span>
                              </span>
                              {tab.badge !== undefined && (
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-mono ${
                                    active
                                      ? 'bg-white/20 text-white'
                                      : 'bg-stone-100 text-neutral-700'
                                  }`}
                                >
                                  {tab.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}

                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsSubTab('project_details');
                            setActiveAppTab('settings');
                            setMobileMoreOpen(false);
                          }}
                          className={`min-h-11 px-3 py-2 border flex items-center gap-2 text-left cursor-pointer ${
                            (activeAppTab === 'settings' &&
                              settingsSubTab === 'project_details') ||
                            activeAppTab === 'project_details'
                              ? 'border-neutral-950 bg-neutral-950 text-white font-semibold'
                              : 'border-stone-300 bg-white text-neutral-800'
                          }`}
                        >
                          <Building2 className="w-4 h-4 shrink-0" />
                          <span className="truncate">Project Details</span>
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <section className="space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Media &amp; Quick Actions
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {canSeeFiles && !mobileBottomTabIdSet.has('files') && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAppTab('files');
                          setMobileMoreOpen(false);
                        }}
                        className={`min-h-11 px-3 py-2 border font-semibold inline-flex items-center justify-between gap-2 cursor-pointer ${
                          activeAppTab === 'files'
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-stone-300 bg-white text-neutral-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <FolderOpen className="w-4 h-4 shrink-0" />
                          <span className="truncate">Files</span>
                        </span>
                        {projectFilesCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono ${
                              activeAppTab === 'files'
                                ? 'bg-white/20 text-white'
                                : 'bg-stone-100 text-neutral-700'
                            }`}
                          >
                            {projectFilesCount}
                          </span>
                        )}
                      </button>
                    )}
                    {canSeeReportsHub && !mobileBottomTabIdSet.has('reports') && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAppTab('reports');
                          setMobileMoreOpen(false);
                        }}
                        className={`min-h-11 px-3 py-2 border font-semibold inline-flex items-center gap-2 cursor-pointer ${
                          activeAppTab === 'reports'
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-stone-300 bg-white text-neutral-800'
                        }`}
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">Reports Hub</span>
                      </button>
                    )}
                    {canSeePhotoGallery && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreOpen(false);
                          setPhotoGalleryInitialId(undefined);
                          setPhotoGalleryOpen(true);
                        }}
                        className="min-h-11 px-3 py-2 border border-stone-300 bg-white text-neutral-800 font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Photo Gallery</span>
                      </button>
                    )}
                    {!isStandaloneProject &&
                      activeAppTab !== 'reports' &&
                      activeAppTab !== 'files' &&
                      activeAppTab !== 'settings' &&
                      activeAppTab !== 'project_details' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMoreOpen(false);
                            handleOpenReport();
                          }}
                          className="col-span-2 min-h-11 px-3 py-2 border border-stone-300 bg-white text-neutral-800 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Printer className="w-4 h-4 shrink-0" />
                          <span>Quick Print Current View</span>
                        </button>
                      )}
                  </div>
                </section>

                <section className="space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    System &amp; Sync
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsSubTab('sync_storage');
                      setActiveAppTab('settings');
                      setMobileMoreOpen(false);
                    }}
                    className={`w-full min-h-12 px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                      activeAppTab === 'settings'
                        ? 'border-neutral-950 bg-neutral-950 text-white font-semibold'
                        : 'border-stone-300 bg-white text-neutral-900 font-semibold'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Settings className="w-4 h-4 shrink-0" />
                      <span>Sync, Backups &amp; Settings</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 border text-[10px] font-mono uppercase ${
                        activeAppTab === 'settings'
                          ? 'border-white/30 bg-white/10 text-white'
                          : syncStatusChip.pillClass
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${syncStatusChip.dotClass}`}
                      />
                      {syncStatusChip.label}
                    </span>
                  </button>
                </section>
              </div>
            </aside>
          </div>,
          document.body
        )}

      {/* Printable Overall Project Status Report Modal */}
      {overallReportOpen && (
        <Suspense fallback={null}>
          {isLidarProject ? (
            <OverallLidarStatusPrintModal
              open={overallReportOpen}
              onClose={() => setOverallReportOpen(false)}
              project={project}
            />
          ) : isVerticalMast ? (
            <OverallVerticalMastStatusPrintModal
              open={overallReportOpen}
              onClose={() => setOverallReportOpen(false)}
              project={project}
            />
          ) : (
            <OverallProjectStatusPrintModal
              open={overallReportOpen}
              onClose={() => setOverallReportOpen(false)}
              project={project}
            />
          )}
        </Suspense>
      )}

      {/* Printable Weekly Progress Report Modal */}
      {activePrintWeeklyReport && (
        <Suspense fallback={null}>
          <WeeklyProgressReportPrintModal
            open={Boolean(activePrintWeeklyReport)}
            onClose={() => setWeeklyReportPrintId(null)}
            project={project}
            report={activePrintWeeklyReport}
            onSelectReport={(id) => setWeeklyReportPrintId(id)}
          />
        </Suspense>
      )}

      {/* Printable Activity / Erection Report Modal */}
      {reportOpen && (
        <Suspense fallback={null}>
          {isLidarProject ? (
            <LidarActivityPrintModal
              open={reportOpen}
              onClose={() => setReportOpen(false)}
              project={project}
              target={selectedLidarTarget}
            />
          ) : isVerticalMast ? (
            <VerticalMastActivityPrintModal
              open={reportOpen}
              onClose={() => setReportOpen(false)}
              project={project}
              target={selectedMastTarget}
            />
          ) : (
            <PrintableReportModal
              project={project}
              onClose={() => setReportOpen(false)}
            />
          )}
        </Suspense>
      )}

      {/* Printable Inspection Report Modal */}
      {inspectionReportOpen && (
        <Suspense fallback={null}>
          {isLidarProject ? (
            <LidarInspectionPrintModal
              open={inspectionReportOpen}
              onClose={() => setInspectionReportOpen(false)}
              project={project}
              target={selectedLidarTarget}
            />
          ) : isVerticalMast ? (
            <VerticalMastInspectionPrintModal
              open={inspectionReportOpen}
              onClose={() => setInspectionReportOpen(false)}
              project={project}
              target={selectedMastTarget}
            />
          ) : (
            <InspectionPrintModal
              project={project}
              onClose={() => setInspectionReportOpen(false)}
            />
          )}
        </Suspense>
      )}

      {/* Printable Client Closeout & Handover Report Modal */}
      {clientCloseoutPrintTarget && (
        <Suspense fallback={null}>
          <ClientCloseoutPrintModal
            project={project}
            docType={clientCloseoutPrintTarget}
            onChangeDocType={(next) => setClientCloseoutPrintTarget(next)}
            onClose={() => setClientCloseoutPrintTarget(null)}
          />
        </Suspense>
      )}

      {/* Printable Daily Log Modal */}
      {activePrintDailyLog && (
        <Suspense fallback={null}>
          <DailyLogPrintModal
            project={project}
            log={activePrintDailyLog}
            onSelectLog={(id) => setDailyLogPrintId(id)}
            onClose={() => setDailyLogPrintId(null)}
          />
        </Suspense>
      )}

      {/* Printable Payroll Sheet Modal (triggered from header Report button) */}
      {activePayrollPrintData && (
        <Suspense fallback={null}>
          <PayrollPrintModal
            project={project}
            data={activePayrollPrintData}
            onClose={() => setPayrollPrintTarget(null)}
          />
        </Suspense>
      )}

      {/* Printable Materials Inventory Report Modal */}
      {materialsReportOpen && (
        <Suspense fallback={null}>
          <MaterialsReportPrintModal
            open={materialsReportOpen}
            onClose={() => setMaterialsReportOpen(false)}
            project={project}
            initialPhaseScope={materialsReportPhaseScope}
          />
        </Suspense>
      )}

      {/* Printable Hauling Log & Weight Report Modal */}
      {haulingReportOpen && (
        <Suspense fallback={null}>
          <HaulingReportPrintModal
            open={haulingReportOpen}
            onClose={() => setHaulingReportOpen(false)}
            project={project}
          />
        </Suspense>
      )}

      {/* Printable Equipment & Tools Inventory Report Modal */}
      {equipmentReportOpen && (
        <Suspense fallback={null}>
          <EquipmentToolsReportPrintModal
            open={equipmentReportOpen}
            onClose={() => setEquipmentReportOpen(false)}
            project={project}
          />
        </Suspense>
      )}

      {/* Vertical Mast Bottom-Up Erection Check Modal */}
      {hasOrderViolation && (
        <Suspense fallback={null}>
          <VerticalMastOrderModal />
        </Suspense>
      )}

      {/* Client Showcase Visibility & Sharing Modal */}
      {clientModalProjectId !== null && (
        <Suspense fallback={null}>
          <ClientVisibilityModal
            projectId={clientModalProjectId}
            open
            onClose={() => setClientModalProjectId(null)}
          />
        </Suspense>
      )}

      {/* Cloud Sync Conflict Comparison Diff Modal */}
      {showConflictDiff && conflictServerRecord && localConflictRecord && (
        <Suspense fallback={null}>
          <ConflictDiffModal
            localRecord={localConflictRecord}
            cloudRecord={conflictServerRecord}
            onUseCloud={async () => {
              setShowConflictDiff(false);
              await resolveConflictUseCloud();
            }}
            onKeepLocal={async () => {
              setShowConflictDiff(false);
              await resolveConflictOverwriteCloud();
            }}
            onClose={() => setShowConflictDiff(false)}
          />
        </Suspense>
      )}

      {/* Global Project Search Modal */}
      {globalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            project={project}
            isOpen={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            onSelectResult={handleSelectSearchResult}
            onOpenPhotoGallery={() => {
              setPhotoGalleryInitialId(undefined);
              setPhotoGalleryOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Project Photo Gallery Modal */}
      {photoGalleryOpen && (
        <Suspense fallback={null}>
          <PhotoGalleryModal
            project={project}
            isOpen={photoGalleryOpen}
            onClose={() => {
              setPhotoGalleryOpen(false);
              setPhotoGalleryInitialId(undefined);
            }}
            initialPhotoId={photoGalleryInitialId}
          />
        </Suspense>
      )}

      {/* PWA Offline / Update Notification Banner */}
      <PwaStatusBanner hasBottomNav={!projectBrowserOpen} />

      {/* Optimized Mobile Bottom Navigation Bar (5 crisp slots for standard/LiDAR, 3 for standalone) */}
      {!projectBrowserOpen && !isStandaloneProject && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="md:hidden print:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-[#F2F0EA] border-stone-300 safe-area-pb"
        >
          <div
            style={{
              gridTemplateColumns: `repeat(${mobileNavItems.length + 1}, minmax(0, 1fr))`,
            }}
            className="grid min-h-16"
          >
            {mobileNavItems.map((tab) => {
              const active = activeAppTab === tab.id;
              const TabIcon = tab.Icon;
              const showBadge = (tab.badge ?? 0) > 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveAppTab(tab.id)}
                  title={tab.mobileTitle}
                  aria-label={tab.mobileTitle}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition cursor-pointer ${
                    active
                      ? 'text-neutral-950 bg-white'
                      : 'text-neutral-600 hover:bg-stone-200/60'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 inset-x-3 h-0.5 bg-neutral-950" />
                  )}
                  <div className="relative">
                    <TabIcon className="w-5 h-5" />
                    {showBadge && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 inline-flex items-center justify-center bg-neutral-950 text-white text-[9px] font-bold leading-none">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-tight leading-none truncate max-w-full">
                    {tab.mobileShortLabel}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setMobileMoreOpen(true)}
              title="More Modules, Tools & Settings"
              aria-label="More Modules, Tools and Settings"
              aria-expanded={mobileMoreOpen}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition cursor-pointer ${
                isMobileMoreActive || mobileMoreOpen
                  ? 'text-neutral-950 bg-white'
                  : 'text-neutral-600 hover:bg-stone-200/60'
              }`}
            >
              {isMobileMoreActive && (
                <span className="absolute top-0 inset-x-3 h-0.5 bg-neutral-950" />
              )}
              <div className="relative">
                <MoreHorizontal className="w-5 h-5" />
                {mobileMenuDotTone && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2 ring-[#F2F0EA] ${mobileMenuDotTone}`}
                  />
                )}
              </div>
              <span className="text-[10px] font-mono uppercase tracking-tight leading-none">
                More
              </span>
            </button>
          </div>
        </nav>
      )}

      {!projectBrowserOpen && isStandaloneProject && (
        <nav
          aria-label="Standalone Mobile Bottom Navigation"
          className="md:hidden print:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-[#F2F0EA] border-stone-300 safe-area-pb"
        >
          <div className="grid grid-cols-4 min-h-16">
            <button
              type="button"
              onClick={() => setActiveAppTab('activity')}
              aria-current={
                activeAppTab !== 'settings' && activeAppTab !== 'files'
                  ? 'page'
                  : undefined
              }
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition cursor-pointer ${
                activeAppTab !== 'settings' && activeAppTab !== 'files'
                  ? 'text-neutral-950 bg-white'
                  : 'text-neutral-600 hover:bg-stone-200/60'
              }`}
            >
              {activeAppTab !== 'settings' && activeAppTab !== 'files' && (
                <span className="absolute top-0 inset-x-3 h-0.5 bg-neutral-950" />
              )}
              <Layers className="w-5 h-5" />
              <span className="text-[10px] font-mono uppercase tracking-tight leading-none">
                Workspace
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAppTab('files')}
              aria-current={activeAppTab === 'files' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition cursor-pointer ${
                activeAppTab === 'files'
                  ? 'text-neutral-950 bg-white'
                  : 'text-neutral-600 hover:bg-stone-200/60'
              }`}
            >
              {activeAppTab === 'files' && (
                <span className="absolute top-0 inset-x-3 h-0.5 bg-neutral-950" />
              )}
              <FolderOpen className="w-5 h-5" />
              <span className="text-[10px] font-mono uppercase tracking-tight leading-none">
                Files
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPhotoGalleryInitialId(undefined);
                setPhotoGalleryOpen(true);
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-neutral-600 hover:bg-stone-200/60 transition cursor-pointer"
            >
              <Camera className="w-5 h-5" />
              <span className="text-[10px] font-mono uppercase tracking-tight leading-none">
                Photos
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAppTab('settings')}
              aria-current={activeAppTab === 'settings' ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition cursor-pointer ${
                activeAppTab === 'settings'
                  ? 'text-neutral-950 bg-white'
                  : 'text-neutral-600 hover:bg-stone-200/60'
              }`}
            >
              {activeAppTab === 'settings' && (
                <span className="absolute top-0 inset-x-4 h-0.5 bg-neutral-950" />
              )}
              <div className="relative">
                <Settings className="w-5 h-5" />
                {mobileMenuDotTone && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2 ring-[#F2F0EA] ${mobileMenuDotTone}`}
                  />
                )}
              </div>
              <span className="text-[10px] font-mono uppercase tracking-tight leading-none">
                Settings
              </span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
