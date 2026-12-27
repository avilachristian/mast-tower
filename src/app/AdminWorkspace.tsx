import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarRange,
  Camera,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  FolderKanban,
  Globe,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  resolveHaulingRateConfig,
} from '@/entities/project/haulingInventory';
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
import {
  CloudSyncControls,
  CloudSyncPanel,
} from '@/widgets/storage/CloudSyncControls';
import {
  R2StorageAlertBanner,
  R2StorageHeaderPill,
} from '@/widgets/storage/R2StorageStatusBadge';
import type { PayrollSheetData } from '@/widgets/manpower/PayrollPrintModal';

const ProjectLauncherView = lazy(() =>
  import('@/widgets/projects/ProjectLauncherView').then((m) => ({
    default: m.ProjectLauncherView,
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
const ProjectReportDetailsPanel = lazy(() =>
  import('@/widgets/project-details/ProjectReportDetailsPanel').then((m) => ({
    default: m.ProjectReportDetailsPanel,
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
    switchProject,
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
      switchProject: s.switchProject,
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
  const offlineCached = useAuthStore((s) => s.offlineCached);
  const browserOnline = usePwaStore((s) => s.isOnline);
  const logout = useAuthStore((s) => s.logout);
  const storedConflictProjectId = useCloudSyncStore((s) => s.conflictProjectId);
  const conflictServerRecord = useCloudSyncStore((s) => s.conflictServerRecord);
  const [showConflictDiff, setShowConflictDiff] = useState(false);
  const [fetchingConflictServer, setFetchingConflictServer] = useState(false);
  const syncError = useCloudSyncStore((s) => s.lastError);
  const pendingDeleteCount = useCloudSyncStore((s) => s.pendingDeleteIds.length);
  const r2StatusLevel = useStorageQuotaStore((s) => s.status?.level);
  const [clientModalProjectId, setClientModalProjectId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportsMenuOpen, setReportsMenuOpen] = useState(false);
  const reportsMenuRef = useRef<HTMLDivElement>(null);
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
    setActiveAppTab(item.navigation.tab);
  };

  const {
    activeAppTab,
    setActiveAppTab,
    projectStatusSubTab,
    setProjectStatusSubTab,
    setActiveCloseoutDoc,
    clientCloseoutPrintTarget,
    setClientCloseoutPrintTarget,
    projectBrowserOpen,
    setProjectBrowserOpen,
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
    payrollPrintTarget,
    setPayrollPrintTarget,
    hasOrderViolation,
  } = useUiStore(
    useShallow((s) => ({
      activeAppTab: s.activeAppTab,
      setActiveAppTab: s.setActiveAppTab,
      projectStatusSubTab: s.projectStatusSubTab,
      setProjectStatusSubTab: s.setProjectStatusSubTab,
      setActiveCloseoutDoc: s.setActiveCloseoutDoc,
      clientCloseoutPrintTarget: s.clientCloseoutPrintTarget,
      setClientCloseoutPrintTarget: s.setClientCloseoutPrintTarget,
      projectBrowserOpen: s.projectBrowserOpen,
      setProjectBrowserOpen: s.setProjectBrowserOpen,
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
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!reportsMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReportsMenuOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        reportsMenuRef.current &&
        !reportsMenuRef.current.contains(e.target as Node)
      ) {
        setReportsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [reportsMenuOpen]);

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

  const handleOpenReport = () => {
    if (activeAppTab === 'project_status') {
      if (projectStatusSubTab === 'weekly_report') {
        setWeeklyReportPrintId('__latest__');
      } else {
        setOverallReportOpen(true);
      }
    } else if (activeAppTab === 'hauling_inventory') {
      setMaterialsReportOpen(true, 'active');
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
      setMobileMenuOpen(false);
    }
    navigateTo('/');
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

  const workspaceTabs = useMemo(
    () => [
      {
        id: 'project_status' as const,
        num: '01',
        label: 'Project Status',
        mobileShortLabel: 'Status',
        mobileTitle: 'Project Status',
        Icon: BarChart3,
        badge: undefined as number | undefined,
      },
      {
        id: 'activity' as const,
        num: '02',
        label: isLidarProject
          ? '2D Station Plan'
          : isVerticalMast
            ? '2D Erection & Layout'
            : '2D Activity',
        mobileShortLabel: 'Plan',
        mobileTitle: isLidarProject
          ? '2D Station Plan'
          : isVerticalMast
            ? '2D Erection & Layout'
            : '2D Activity',
        Icon: Layers,
        badge: undefined as number | undefined,
      },
      {
        id: 'inspection' as const,
        num: '03',
        label: isLidarProject
          ? 'Station Inspection'
          : isVerticalMast
            ? 'Tower Inspection'
            : 'Foundation Inspection',
        mobileShortLabel: 'Inspect',
        mobileTitle: isLidarProject
          ? 'Station Inspection'
          : isVerticalMast
            ? 'Tower Inspection'
            : 'Foundation Inspection',
        Icon: ClipboardCheck,
        badge: undefined as number | undefined,
      },
      {
        id: 'hauling_inventory' as const,
        num: '04',
        label: 'Hauling & Inventory',
        mobileShortLabel: 'Hauling',
        mobileTitle: `Hauling & Inventory (${project.haulingLogs.length})`,
        Icon: Truck,
        badge: project.haulingLogs.length > 0 ? project.haulingLogs.length : undefined,
      },
      {
        id: 'daily_logs' as const,
        num: '05',
        label: 'Daily Logs',
        mobileShortLabel: 'Logs',
        mobileTitle: `Daily Logs (${project.dailyLogs.length})`,
        Icon: ClipboardList,
        badge: project.dailyLogs.length,
      },
      {
        id: 'manpower' as const,
        num: '06',
        label: 'Manpower',
        mobileShortLabel: 'Crew',
        mobileTitle: 'Manpower & Payroll',
        Icon: Users,
        badge: manpowerRoster.length > 0 ? activeManpowerCount : undefined,
      },
      {
        id: 'project_details' as const,
        num: '07',
        label: 'Project Details',
        mobileShortLabel: 'Details',
        mobileTitle: 'Project Details',
        Icon: Building2,
        badge: undefined as number | undefined,
      },
    ],
    [
      isVerticalMast,
      isLidarProject,
      project.haulingLogs.length,
      project.dailyLogs.length,
      manpowerRoster.length,
      activeManpowerCount,
    ]
  );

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
        !projectBrowserOpen && !isStandaloneProject
          ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-6'
          : 'pb-6'
      } ${anyPrintModalOpen ? 'print:hidden' : ''}`}
    >
      <Suspense fallback={<WorkspaceTabFallback />}>
        {projectBrowserOpen ? (
          <ProjectLauncherView onClose={() => setProjectBrowserOpen(false)} />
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
        ) : activeAppTab === 'project_status' ? (
          isLidarProject ? (
            <LidarStatusView key={activeProjectId} />
          ) : isVerticalMast ? (
            <VerticalMastStatusView key={activeProjectId} />
          ) : (
            <ProjectStatusView key={activeProjectId} project={project} />
          )
        ) : activeAppTab === 'project_details' ? (
          <ProjectReportDetailsPanel
            key={activeProjectId}
            project={project}
            onChange={(patch) => updateReportDetails(patch)}
            onOpenReport={() => setReportOpen(true)}
          />
        ) : activeAppTab === 'hauling_inventory' ? (
          <HaulingInventoryView key={activeProjectId} />
        ) : activeAppTab === 'daily_logs' ? (
          <DailyLogsView
            key={activeProjectId}
            project={project}
            foundations={project.foundations}
          />
        ) : activeAppTab === 'manpower' ? (
          <ManpowerView key={activeProjectId} />
        ) : activeAppTab === 'inspection' ? (
          isLidarProject ? (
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

      {/* Unified Swiss Top Header + Horizontal Navigation (Mobile, Tablet & Laptop/Desktop) */}
      <header className="print:hidden sticky top-0 z-30 bg-[#F2F0EA] text-neutral-900 border-b border-stone-300">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 min-h-14 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setProjectBrowserOpen(!projectBrowserOpen)}
              title="Open Project Browser & Launcher"
              aria-label="Open Project Browser & Launcher"
              className={`inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 px-2.5 py-1.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer shrink-0 transition-colors ${
                projectBrowserOpen
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'bg-neutral-950 hover:bg-neutral-800 text-white'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Projects</span>
              <span className="px-1 bg-white/20 text-[10px] font-bold">
                {projects.length}
              </span>
            </button>

            {projects.length > 1 && !projectBrowserOpen ? (
              <select
                aria-label="Switch Active Project"
                value={activeProjectId}
                onChange={(e) => switchProject(e.target.value)}
                className="flex-1 min-w-0 max-w-full sm:max-w-[300px] lg:max-w-[340px] min-h-10 sm:min-h-9 truncate border border-stone-400 bg-[#F7F6F2] px-2.5 py-1.5 text-xs sm:text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.state.reportDetails?.projectName?.trim() || p.state.projectName}
                  </option>
                ))}
              </select>
            ) : (
              <h1 className="text-xs sm:text-sm font-bold tracking-tight text-neutral-950 truncate">
                {projectDisplayName}
              </h1>
            )}

            {!projectBrowserOpen && (
              isSiteSurveyProject ? (
                <span className="hidden xl:inline-flex items-center px-2 py-1 border border-indigo-300 bg-indigo-50 text-[10px] font-mono font-bold uppercase text-indigo-800 shrink-0">
                  Site Survey
                </span>
              ) : isLidarProject && lidarMetrics ? (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 border border-cyan-300 bg-cyan-50 text-[10px] font-mono text-cyan-900 shrink-0 tabular-nums">
                  <span className="font-bold">PV LiDAR</span>
                  <span className="text-cyan-400">·</span>
                  <span>
                    Footings: <strong>{lidarMetrics.completedFootings}/{lidarMetrics.totalFootings}</strong>
                  </span>
                  <span className="text-cyan-400">·</span>
                  <span>
                    Sys: <strong>{lidarMetrics.commissionedSubsystems}/{lidarMetrics.totalSubsystems}</strong>
                  </span>
                </span>
              ) : isSafetyProject ? (
                <span className="hidden xl:inline-flex items-center px-2 py-1 border border-emerald-300 bg-emerald-50 text-[10px] font-mono font-bold uppercase text-emerald-800 shrink-0">
                  Safety / OSH
                </span>
              ) : (
                <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 border border-stone-300 bg-[#F7F6F2] text-[10px] font-mono text-neutral-700 shrink-0 tabular-nums">
                  <span className={!isVerticalMast ? 'font-bold text-neutral-950' : ''}>
                    Found: {completedCount}/{project.foundations.length}
                  </span>
                  <span className="text-stone-400">·</span>
                  <span className={isVerticalMast ? 'font-bold text-neutral-950' : ''}>
                    Mast: {verticalMastMetrics ? `${verticalMastMetrics.erectedSections}/${verticalMastMetrics.totalSections}` : '0/41'} Sec
                  </span>
                </span>
              )
            )}
          </div>

          {/* Right Action Cluster (Clean & Uncluttered across Mobile, Tablet & Desktop) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {updateAvailable && (
              <button
                type="button"
                onClick={() => void applyUpdate()}
                disabled={isUpdating}
                title="Update to newest app version"
                className="hidden sm:inline-flex items-center justify-center gap-1 min-h-9 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-70"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'Updating...' : 'Update'}</span>
              </button>
            )}

            {!projectBrowserOpen && !isStandaloneProject && (
              <div ref={reportsMenuRef} className="hidden md:inline-flex relative items-center">
                <button
                  type="button"
                  onClick={handleOpenReport}
                  title="Open Report Preview for current tab"
                  aria-label="Open Report Preview"
                  className="inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase tracking-wider cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportsMenuOpen((v) => !v)}
                  aria-expanded={reportsMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Print Reports menu"
                  title="All Print Reports"
                  className="inline-flex items-center justify-center min-h-9 px-1.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 border-l border-stone-700 text-white text-[11px] cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>

                {reportsMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Print Reports"
                    className="absolute right-0 top-full mt-1.5 w-64 border border-stone-300 bg-white py-1 shadow-xl z-50 text-xs"
                  >
                    <div className="px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                      Print Reports
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setMaterialsReportOpen(true, 'active');
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 font-semibold cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
                      <span>Materials Inventory Report</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setOverallReportOpen(true);
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span>Overall Project Status Report</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setWeeklyReportPrintId('__latest__');
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 font-semibold cursor-pointer"
                    >
                      <CalendarRange className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
                      <span>Weekly Progress Report</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setReportOpen(true);
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span>
                        {isLidarProject
                          ? 'PV LiDAR Station Activity Report'
                          : isVerticalMast
                            ? 'Vertical Mast Erection Report'
                            : 'Foundation Activity Report'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setInspectionReportOpen(true);
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span>Inspection Report</span>
                    </button>
                    {project.dailyLogs.length > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setReportsMenuOpen(false);
                          setDailyLogPrintId(project.dailyLogs[0].id);
                        }}
                        className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                        <span>Daily Construction Log</span>
                      </button>
                    )}
                    <div className="my-1 border-t border-stone-200" />
                    <div className="px-3 pt-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500 flex items-center justify-between gap-2">
                      <span>Client Closeout</span>
                      <button
                        type="button"
                        onClick={() => {
                          setReportsMenuOpen(false);
                          setActiveAppTab('project_status');
                          setProjectStatusSubTab('client_closeout');
                        }}
                        className="text-sky-700 hover:underline font-sans font-semibold normal-case cursor-pointer"
                      >
                        Edit Inputs
                      </button>
                    </div>
                    {(
                      [
                        { id: 'self_check', label: 'Self-Check Report (1.0–1.6)' },
                        { id: 'punchlist', label: 'Punchlist Clearing Form' },
                        { id: 'completion_report', label: 'Civil Work Completion Report' },
                        { id: 'completion_certificate', label: 'Completion Certificate' },
                        { id: 'pat', label: 'PAT Civil Work Form' },
                      ] as const
                    ).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setReportsMenuOpen(false);
                          setActiveCloseoutDoc(doc.id);
                          setClientCloseoutPrintTarget(doc.id);
                        }}
                        className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                        <span>{doc.label}</span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-stone-200" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setPayrollPrintTarget({ kind: 'civil' });
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span>Civil Works Payroll</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportsMenuOpen(false);
                        setPayrollPrintTarget({ kind: 'hauler' });
                      }}
                      className="w-full px-3 py-1.5 text-left text-neutral-800 hover:bg-stone-100 flex items-center gap-2 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                      <span>Hauler Payroll</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isStandaloneProject && (
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                aria-label="Search project"
                title="Search project (Ctrl+K)"
                className="inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 min-w-10 sm:min-w-0 px-2.5 py-1.5 border border-stone-400 bg-white hover:border-neutral-950 text-neutral-900 text-[11px] font-mono uppercase tracking-wider transition cursor-pointer"
              >
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden lg:inline">Search</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPhotoGalleryInitialId(undefined);
                setPhotoGalleryOpen(true);
              }}
              aria-label="Open photo gallery"
              title="Project Photo Gallery"
              className="inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 min-w-10 sm:min-w-0 px-2.5 py-1.5 border border-stone-400 bg-white hover:border-neutral-950 text-neutral-900 text-[11px] font-mono uppercase tracking-wider transition cursor-pointer"
            >
              <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden xl:inline">Photos</span>
            </button>

            <div className="hidden lg:inline-flex items-center gap-1.5">
              <CloudSyncControls />
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close workspace tools drawer' : 'Open workspace tools drawer'}
              title="Workspace Tools, Cloud Sync, Export & Account"
              className="relative inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 px-2.5 py-1.5 border border-stone-400 bg-white hover:border-neutral-950 text-neutral-900 text-[11px] font-mono uppercase tracking-wider transition cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span className="hidden sm:inline">Tools</span>
              {mobileMenuDotTone && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-white ${mobileMenuDotTone}`}
                />
              )}
            </button>
          </div>
        </div>

        {/* Clean Responsive Module Navigation (Tablet md+ and Laptop/Desktop lg+) */}
        {!projectBrowserOpen && !isStandaloneProject && (
          <nav
            aria-label="Workspace modules"
            className="hidden md:block border-t border-stone-300 bg-[#F7F6F2]"
          >
            <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 text-[10.5px] xl:text-[11px] font-mono uppercase min-w-0">
                {workspaceTabs.map((tab) => {
                  const active = activeAppTab === tab.id;
                  const TabIcon = tab.Icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveAppTab(tab.id)}
                      className={`shrink-0 px-2 xl:px-2.5 py-1.5 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-neutral-950 text-white font-bold'
                          : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                      }`}
                    >
                      <TabIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        <span className="hidden 2xl:inline">{tab.num} · </span>
                        {tab.label}
                      </span>
                      {tab.badge !== undefined && (
                        <span
                          className={`px-1 text-[10px] tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-stone-100 text-neutral-700'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {!isLidarProject && (
                <div
                  role="group"
                  aria-label="Project Phase Toggle"
                  className="shrink-0 inline-flex items-center border border-stone-400 bg-white p-0.5 text-[10.5px] xl:text-[11px] font-mono uppercase ml-auto"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPhase('foundation')}
                    className={`px-2.5 py-1 text-center cursor-pointer transition whitespace-nowrap ${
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
                    className={`px-2.5 py-1 text-center cursor-pointer transition whitespace-nowrap ${
                      isVerticalMast
                        ? 'bg-neutral-950 text-white font-bold'
                        : 'text-neutral-600 hover:text-neutral-950'
                    }`}
                  >
                    Vertical Mast
                  </button>
                </div>
              )}
            </div>
          </nav>
        )}

        {/* Mobile Phase Switcher (< md) when not LiDAR/standalone */}
        {!projectBrowserOpen && !isStandaloneProject && !isLidarProject && (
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

      {alertsBanner}
      {mainContentElement}

      {/* Unified Slide-Over Workspace Tools Drawer (All Viewports: Mobile, Tablet & Desktop) */}
      {mobileMenuOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex justify-end print:hidden">
            <div
              className="fixed inset-0 bg-neutral-950/45 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Workspace Tools Drawer"
              className="relative w-[min(23rem,92vw)] h-full bg-[#F7F6F2] shadow-2xl border-l border-stone-300 flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                    Workspace Tools &amp; Reports
                  </div>
                  <div className="text-xs font-bold text-neutral-950 truncate mt-0.5">
                    {projectDisplayName}
                  </div>
                  {!projectBrowserOpen && (
                    <div className="text-[11px] font-mono text-neutral-600 mt-0.5 tabular-nums">
                      {isSiteSurveyProject
                        ? 'Site Survey Report Project'
                        : isLidarProject && lidarMetrics
                          ? `PV LiDAR: ${lidarMetrics.overallProgressPct}% · ${lidarMetrics.completedFootings}/${lidarMetrics.totalFootings} Pads · ${lidarMetrics.commissionedSubsystems}/${lidarMetrics.totalSubsystems} Sys`
                          : isSafetyProject
                            ? 'Safety Officer / OSH Project'
                            : `Foundation: ${completedCount}/${project.foundations.length} · Mast: ${
                                verticalMastMetrics
                                  ? `${verticalMastMetrics.erectedSections}/${verticalMastMetrics.totalSections}`
                                  : '0/41'
                              } Sec`}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close workspace drawer"
                  className="p-1.5 border border-stone-300 bg-white text-neutral-600 hover:text-neutral-950 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {/* Quick Search & Photos */}
                <section className="space-y-1.5">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Quick Tools
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setGlobalSearchOpen(true);
                      }}
                      className="py-2 px-2.5 border border-stone-300 bg-white hover:border-neutral-950 font-semibold text-neutral-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setPhotoGalleryInitialId(undefined);
                        setPhotoGalleryOpen(true);
                      }}
                      className="py-2 px-2.5 border border-stone-300 bg-white hover:border-neutral-950 font-semibold text-neutral-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Photo Gallery</span>
                    </button>
                  </div>
                </section>

                {/* Cloud Sync & Storage */}
                <section className="space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Cloud Sync &amp; Storage
                  </div>
                  <R2StorageHeaderPill showAlways />
                  <div className="border border-stone-300 bg-white p-3">
                    <CloudSyncPanel onActionComplete={() => setMobileMenuOpen(false)} />
                  </div>
                </section>

                {/* Client Showcase */}
                <section className="space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Client Showcase
                  </div>
                  {!projectBrowserOpen && !isStandaloneProject && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setClientModalProjectId(activeProjectId);
                      }}
                      className={`w-full py-2 px-3 border text-xs font-semibold inline-flex items-center justify-between gap-2 cursor-pointer ${
                        activeRecord?.clientSettings?.enabled
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-stone-300 bg-white text-neutral-800 hover:border-neutral-950'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Globe className="w-4 h-4 shrink-0" />
                        <span>Client Share Settings</span>
                      </span>
                      <span className="text-[10px] font-mono font-bold uppercase">
                        {activeRecord?.clientSettings?.enabled ? 'Live' : 'Private'}
                      </span>
                    </button>
                  )}

                  {(projectBrowserOpen || !isStandaloneProject) && (
                    <button
                      type="button"
                      disabled={openingClientView}
                      onClick={() => void handleOpenClientView()}
                      className="w-full py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 disabled:opacity-60 text-xs font-semibold text-neutral-800 inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {openingClientView ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      <span>
                        {openingClientView ? 'Syncing & Opening Client View...' : 'Open Client View'}
                      </span>
                    </button>
                  )}
                </section>

                {/* Printable Reports & Backups */}
                {!projectBrowserOpen && (
                  <section className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                      Print Reports &amp; Backups
                    </div>

                    {updateAvailable && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void applyUpdate();
                        }}
                        disabled={isUpdating}
                        className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                      >
                        <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                        <span>{isUpdating ? 'Updating App...' : 'Update App Version'}</span>
                      </button>
                    )}

                    {!isStandaloneProject && (
                      <div className="space-y-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setOverallReportOpen(true);
                          }}
                          className="w-full py-2 px-3 bg-neutral-950 hover:bg-neutral-800 text-white font-semibold inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Overall Status Report</span>
                          <BarChart3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setWeeklyReportPrintId('__latest__');
                          }}
                          className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 font-semibold inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Weekly Progress Report</span>
                          <CalendarRange className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setReportOpen(true);
                          }}
                          className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>
                            {isLidarProject
                              ? 'LiDAR Activity Report'
                              : isVerticalMast
                                ? 'Mast Erection Report'
                                : 'Foundation Activity Report'}
                          </span>
                          <Layers className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setInspectionReportOpen(true);
                          }}
                          className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>QA/QC Inspection Report</span>
                          <ClipboardCheck className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setMaterialsReportOpen(true, 'active');
                          }}
                          className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Materials Inventory Report</span>
                          <Package className="w-3.5 h-3.5" />
                        </button>
                        {project.dailyLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              setDailyLogPrintId(project.dailyLogs[0].id);
                            }}
                            className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span>Daily Construction Log</span>
                            <ClipboardList className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setActiveAppTab('project_status');
                            setProjectStatusSubTab('client_closeout');
                          }}
                          className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Closeout Reports (5 Client Forms)</span>
                          <FileCheck2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              setPayrollPrintTarget({ kind: 'civil' });
                            }}
                            className="py-1.5 px-2.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Users className="w-3 h-3" />
                            <span>Civil Payroll</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              setPayrollPrintTarget({ kind: 'hauler' });
                            }}
                            className="py-1.5 px-2.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Truck className="w-3 h-3" />
                            <span>Hauler Payroll</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleExportJson();
                        }}
                        className="py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import JSON</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void handleResetAll();
                      }}
                      className="w-full py-2 px-3 border border-rose-300 bg-rose-50/70 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset All Project Data</span>
                    </button>
                  </section>
                )}
              </div>

              <div className="p-3.5 border-t border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-neutral-500 font-semibold uppercase tracking-wider">
                    Signed In As
                  </div>
                  <div className="text-xs font-bold text-neutral-950 truncate">
                    {authUser?.username ?? 'Admin'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="px-3 py-2 border border-stone-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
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
      <PwaStatusBanner hasBottomNav={!projectBrowserOpen && !isStandaloneProject} />

      {/* Dedicated Mobile Bottom Navigation Bar (Swiss, Labeled & Safe-Area Aware) */}
      {!projectBrowserOpen && !isStandaloneProject && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="md:hidden print:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-[#F2F0EA] border-stone-300 safe-area-pb"
        >
          <div className="grid grid-cols-7 min-h-16">
            {workspaceTabs.map((tab) => {
              const active = activeAppTab === tab.id;
              const TabIcon = tab.Icon;
              const showBadge =
                tab.id === 'hauling_inventory' || tab.id === 'daily_logs'
                  ? (tab.badge ?? 0) > 0
                  : false;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveAppTab(tab.id)}
                  title={tab.mobileTitle}
                  aria-label={tab.mobileTitle}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 transition cursor-pointer ${
                    active
                      ? 'text-neutral-950 bg-white'
                      : 'text-neutral-600 hover:bg-stone-200/60'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 inset-x-2 h-0.5 bg-neutral-950" />
                  )}
                  <div className="relative">
                    <TabIcon className="w-5 h-5" />
                    {showBadge && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 inline-flex items-center justify-center bg-neutral-950 text-white text-[9px] font-bold leading-none">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-tight leading-none truncate max-w-full">
                    {tab.mobileShortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
