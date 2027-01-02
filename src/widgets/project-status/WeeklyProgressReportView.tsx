import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CalendarRange,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Eye,
  FileDown,
  ImagePlus,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  collectSharedDailyActivitiesForWeeklyRange,
  ensureSharedActivityId,
  resolveWeeklyActivityScope,
} from '@/entities/project/activityLink';
import {
  collectSharedDailyPhotosForWeeklyRange,
  ensureSharedPhotoId,
  findMatchingDailyLogsForDate,
  hasDocumentationContent,
  resolveWeeklyDocumentationScope,
} from '@/entities/project/documentationPhotoLink';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  getLatestWeeklyReport,
  resolveProjectMaterialsTracking,
} from '@/entities/project/materialsTracking';
import type {
  DocumentationPhotoScope,
  MastProjectState,
  WeekStartDay,
  WeeklyProgressReportEntry,
  WeeklyReportDocumentationItem,
} from '@/entities/project/types';
import { ProjectPhotoPickerModal } from '@/widgets/client-closeout/ProjectPhotoPickerModal';
import { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  DEFAULT_ACTIVITY_ROUTE_LOCATIONS,
  normalizeCustomActivityLocations,
} from '@/entities/project/activityLocations';
import { getLidarLocationOptions } from '@/entities/project/lidarCalculations';
import {
  WEEK_START_DAY_OPTIONS,
  adjustWeekDatesOnStartDayChange,
  cloneWeeklyReportLogHaulingConfiguration,
  cloneWeeklyReportMaterialConfiguration,
  collectActivitiesForDateFromDailyLogs,
  collectDelaysForDateFromDailyLogs,
  collectWeeklyEntriesFromDailyLogs,
  computeWeeklyActivityStats,
  computeWeeklyLogHaulingSummary,
  computeWeeklyMaterialDeliverySummary,
  createDefaultWeeklyReportDraft,
  createEmptyWeeklyDocumentation,
  findPrecedingWeeklyReportWithLogHauling,
  findPrecedingWeeklyReportWithMaterials,
  formatMaterialDeliveryPct,
  formatWeekRangeLabel,
  getIsoDateWeekday,
  getNextWeeklyReportNumber,
  getWeekMaxEndDate,
  getWeekMaxEndWeekday,
  getWeekdayShortLabel,
  groupWeeklyActivitiesByDate,
  mergeImportedWeeklyActivities,
  mergeImportedWeeklyDelays,
  normalizeLookaheadDays,
  normalizeWeeklyDelayItems,
  normalizeWeeklyLogHaulingItems,
  resolveWeekStartDay,
  sortLookaheadDaysChronologically,
  sortWeeklyReportsNewestFirst,
  syncFoundationMaterialItemsWithCentralPool,
  validateWeeklyReportDraft,
} from '@/entities/project/weeklyReport';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { usePwaStore } from '@/shared/pwa/pwaManager';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore, type MastSelectionTarget } from '@/shared/state/uiStore';
import { syncSingleProjectToCloud } from '@/shared/storage/cloudSync';
import { UnifiedMaterialsBoard } from '@/widgets/materials/UnifiedMaterialsBoard';
import { WeeklyActivitiesPerDayEditor } from './WeeklyActivitiesPerDayEditor';
import { WeeklyDelaysEditor } from './WeeklyDelaysEditor';
import { WeeklyLogHaulingEditor } from './WeeklyLogHaulingEditor';
import { WeeklyLookaheadPlanEditor } from './WeeklyLookaheadPlanEditor';
import { WeeklyProgressReportSheet } from './WeeklyProgressReportSheet';

type WeeklyReportDraft = Omit<
  WeeklyProgressReportEntry,
  'id' | 'createdAt' | 'updatedAt'
>;

type WeeklyReportSectionTab =
  | 'details'
  | 'activities'
  | 'materials'
  | 'log_hauling'
  | 'photos'
  | 'all';

const WEEKLY_SECTION_ORDER: ReadonlyArray<
  Exclude<WeeklyReportSectionTab, 'all'>
> = ['details', 'activities', 'materials', 'log_hauling', 'photos'];

function toDraft(entry: WeeklyProgressReportEntry): WeeklyReportDraft {
  const pool = (entry.centralMaterialPool ?? []).map((p) => ({ ...p }));
  const syncedMaterials = syncFoundationMaterialItemsWithCentralPool(
    (entry.materialDeliveryItems ?? []).map((m) => ({ ...m })),
    pool
  );
  return {
    weekNumber: entry.weekNumber,
    title: entry.title ?? '',
    weekStartDay: resolveWeekStartDay(entry.weekStartDay),
    weekStartDate: entry.weekStartDate,
    weekEndDate: entry.weekEndDate,
    extendToSunday: Boolean(entry.extendToSunday),
    preparedBy: entry.preparedBy ?? '',
    summaryNotes: entry.summaryNotes ?? '',
    nextWeekPlan: entry.nextWeekPlan ?? '',
    nextWeekPlanDays: (entry.nextWeekPlanDays ?? []).map((d) => ({
      ...d,
      activities: d.activities.length > 0 ? [...d.activities] : [''],
    })),
    activities: (entry.activities ?? []).map((a) => ({ ...a })),
    delayItems: (entry.delayItems ?? []).map((d) => ({ ...d })),
    centralMaterialPool: pool,
    materialDeliveryItems: syncedMaterials,
    materialDeliveryNotes: entry.materialDeliveryNotes ?? '',
    showMaterialDeliveryOnPrint: entry.showMaterialDeliveryOnPrint !== false,
    logHaulingItems: (entry.logHaulingItems ?? []).map((l) => ({ ...l })),
    logHaulingNotes: entry.logHaulingNotes ?? '',
    showLogHaulingOnPrint: entry.showLogHaulingOnPrint !== false,
    showIndividualFoundationStatusOnPrint:
      entry.showIndividualFoundationStatusOnPrint !== false,
    diagramAsOfDate: entry.diagramAsOfDate ?? '',
    disableDiagramDateTrace: Boolean(entry.disableDiagramDateTrace),
    documentationItems: (entry.documentationItems ?? []).map((d) => ({ ...d })),
  };
}

export function WeeklyProgressReportView({
  project,
  onSelectFoundation,
  onSelectMastTarget,
}: {
  project: MastProjectState;
  onSelectFoundation?: (id: string) => void;
  onSelectMastTarget?: (target: MastSelectionTarget) => void;
}) {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const addWeeklyReport = useProjectStore((s) => s.addWeeklyReport);
  const updateWeeklyReport = useProjectStore((s) => s.updateWeeklyReport);
  const deleteWeeklyReport = useProjectStore((s) => s.deleteWeeklyReport);
  const setWeeklyReportStartDay = useProjectStore(
    (s) => s.setWeeklyReportStartDay
  );
  const setWeeklyReportPrintId = useUiStore((s) => s.setWeeklyReportPrintId);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const isVerticalMast = project.projectType === 'vertical_mast';
  const isLidarProject = project.projectType === 'lidar';
  const verticalMastOverview = useMemo(
    () => (isVerticalMast ? buildVerticalMastOverviewData(project) : null),
    [isVerticalMast, project]
  );
  const lidarLocations = useMemo(
    () => (isLidarProject ? getLidarLocationOptions(project) : []),
    [isLidarProject, project]
  );

  const sortedReports = useMemo(
    () => sortWeeklyReportsNewestFirst(project.weeklyReports),
    [project.weeklyReports]
  );

  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    () => sortedReports[0]?.id ?? null
  );
  const [explicitNewDraft, setExplicitNewDraft] = useState(false);
  const [draft, setDraft] = useState<WeeklyReportDraft>(() =>
    sortedReports[0]
      ? toDraft(sortedReports[0])
      : createDefaultWeeklyReportDraft(project)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSyncingSave, setIsSyncingSave] = useState(false);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [activeSection, setActiveSection] =
    useState<WeeklyReportSectionTab>('details');
  const [showSavedHistory, setShowSavedHistory] = useState(false);
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);
  const [removedSharedPhotoIds, setRemovedSharedPhotoIds] = useState<string[]>([]);
  const [removedSharedActivityIds, setRemovedSharedActivityIds] = useState<string[]>([]);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const validationBannerRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef({ activeProjectId, selectedReportId });
  sessionRef.current = { activeProjectId, selectedReportId };

  // Reset editor selection cleanly when switching active projects
  useEffect(() => {
    const latest = sortWeeklyReportsNewestFirst(project.weeklyReports)[0] ?? null;
    setSelectedReportId(latest?.id ?? null);
    setExplicitNewDraft(false);
    setUploadingDocId(null);
    setIsSyncingSave(false);
    setDraft(latest ? toDraft(latest) : createDefaultWeeklyReportDraft(project));
    setRemovedSharedPhotoIds([]);
    setRemovedSharedActivityIds([]);
    setIsDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId]);

  // Keep clean loaded draft in sync when saved report updates externally (e.g., R2 photo URL conversion or cloud pull)
  useEffect(() => {
    if (!selectedReportId || isDirty) return;
    const saved = sortedReports.find((r) => r.id === selectedReportId);
    if (saved) {
      setDraft(toDraft(saved));
    }
  }, [sortedReports, selectedReportId, isDirty]);

  // When project state finishes hydrating from IndexedDB / Cloud Sync after initial mount,
  // automatically load the newest saved weekly report if the user hasn't started editing a new draft.
  useEffect(() => {
    if (selectedReportId || isDirty || explicitNewDraft) return;
    const latest = sortedReports[0];
    if (!latest) return;
    setSelectedReportId(latest.id);
    setDraft(toDraft(latest));
  }, [sortedReports, selectedReportId, isDirty, explicitNewDraft]);

  // If the selected report was deleted externally, recover cleanly
  useEffect(() => {
    if (!selectedReportId) return;
    const stillExists = sortedReports.some((r) => r.id === selectedReportId);
    if (!stillExists) {
      const fallback = sortedReports[0] ?? null;
      setSelectedReportId(fallback?.id ?? null);
      setExplicitNewDraft(false);
      setDraft(
        fallback ? toDraft(fallback) : createDefaultWeeklyReportDraft(project)
      );
      setIsDirty(false);
    }
  }, [selectedReportId, sortedReports, project]);

  const selectedSavedReport = useMemo(
    () => sortedReports.find((r) => r.id === selectedReportId) ?? null,
    [sortedReports, selectedReportId]
  );

  const effectiveWeekStartDay = resolveWeekStartDay(draft.weekStartDay);
  const isMondayStart = effectiveWeekStartDay === 1;

  const validation = useMemo(
    () =>
      validateWeeklyReportDraft({
        weekNumber: draft.weekNumber,
        weekStartDate: draft.weekStartDate,
        weekEndDate: draft.weekEndDate,
        extendToSunday: Boolean(draft.extendToSunday),
        weekStartDay: effectiveWeekStartDay,
      }),
    [
      draft.weekNumber,
      draft.weekStartDate,
      draft.weekEndDate,
      draft.extendToSunday,
      effectiveWeekStartDay,
    ]
  );

  const visibleWeeklyActivities = useMemo(
    () =>
      (draft.activities ?? []).filter(
        (a) => resolveWeeklyActivityScope(a) !== 'daily_only'
      ),
    [draft.activities]
  );

  const stats = useMemo(
    () => computeWeeklyActivityStats(visibleWeeklyActivities),
    [visibleWeeklyActivities]
  );

  const nonEmptyMaterialItems = useMemo(
    () =>
      (draft.materialDeliveryItems ?? []).filter(
        (m) =>
          m.materialName.trim().length > 0 ||
          (Number(m.estimatedRequiredQty) || 0) > 0 ||
          (Number(m.stockyardQty) || 0) > 0 ||
          (Number(m.siteQty) || 0) > 0
      ),
    [draft.materialDeliveryItems]
  );

  const materialSummary = useMemo(
    () => computeWeeklyMaterialDeliverySummary(nonEmptyMaterialItems),
    [nonEmptyMaterialItems]
  );

  const isLatestOrNewReport = useMemo(() => {
    const latest = getLatestWeeklyReport(project.weeklyReports);
    return !selectedReportId || !latest || selectedReportId === latest.id;
  }, [project.weeklyReports, selectedReportId]);

  const logHaulingSummary = useMemo(
    () => computeWeeklyLogHaulingSummary(draft.logHaulingItems),
    [draft.logHaulingItems]
  );

  const precedingMaterialReport = useMemo(
    () =>
      findPrecedingWeeklyReportWithMaterials(project.weeklyReports, {
        excludeId: selectedReportId,
        beforeWeekNumber: draft.weekNumber,
        beforeWeekStartDate: draft.weekStartDate,
      }),
    [
      project.weeklyReports,
      selectedReportId,
      draft.weekNumber,
      draft.weekStartDate,
    ]
  );

  const precedingLogHaulingReport = useMemo(
    () =>
      findPrecedingWeeklyReportWithLogHauling(project.weeklyReports, {
        excludeId: selectedReportId,
        beforeWeekNumber: draft.weekNumber,
        beforeWeekStartDate: draft.weekStartDate,
      }),
    [
      project.weeklyReports,
      selectedReportId,
      draft.weekNumber,
      draft.weekStartDate,
    ]
  );

  const maxEndWeekdayShort = getWeekdayShortLabel(
    getWeekMaxEndWeekday(effectiveWeekStartDay, Boolean(draft.extendToSunday))
  );

  const startDateWeekday = useMemo(
    () => getIsoDateWeekday(draft.weekStartDate),
    [draft.weekStartDate]
  );

  const endDateWeekday = useMemo(
    () => getIsoDateWeekday(draft.weekEndDate),
    [draft.weekEndDate]
  );

  const matchingDailyLogBundle = useMemo(
    () =>
      collectWeeklyEntriesFromDailyLogs(
        project.dailyLogs,
        draft.weekStartDate,
        draft.weekEndDate,
        { extendToSunday: Boolean(draft.extendToSunday) }
      ),
    [
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      draft.extendToSunday,
    ]
  );

  const matchingDailyLogCount = matchingDailyLogBundle.matchedLogCount;
  const matchingDailyLogDelayCount = matchingDailyLogBundle.delayItems.length;

  const validDelayCount = useMemo(
    () => normalizeWeeklyDelayItems(draft.delayItems).length,
    [draft.delayItems]
  );

  const customActivityLocations = useMemo(
    () =>
      normalizeCustomActivityLocations(
        project.customActivityLocations,
        project.foundations.map((f) => f.id)
      ),
    [project.customActivityLocations, project.foundations]
  );

  const livePreviewEntry = useMemo<WeeklyProgressReportEntry>(
    () => ({
      id: selectedReportId ?? 'draft-preview',
      ...draft,
      activities: visibleWeeklyActivities,
      documentationItems: (draft.documentationItems ?? []).filter(
        (d) => resolveWeeklyDocumentationScope(d) !== 'daily_only'
      ),
      createdAt: selectedSavedReport?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [selectedReportId, draft, visibleWeeklyActivities, selectedSavedReport]
  );

  const patchDraft = (patch: Partial<WeeklyReportDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const startFreshWeeklyDraft = (switchToEdit: boolean) => {
    const nextDraft = createDefaultWeeklyReportDraft(project);
    const sourceWeek = findPrecedingWeeklyReportWithMaterials(
      project.weeklyReports,
      { beforeWeekNumber: nextDraft.weekNumber }
    );
    setSelectedReportId(null);
    setExplicitNewDraft(true);
    setDraft(nextDraft);
    setRemovedSharedPhotoIds([]);
    setRemovedSharedActivityIds([]);
    setIsDirty(false);
    if (switchToEdit) {
      setMode('edit');
    }
    if (sourceWeek) {
      pushToast({
        tone: 'info',
        message: `Started Week #${nextDraft.weekNumber} with material configuration copied from Week #${sourceWeek.weekNumber}. Update quantities as needed.`,
      });
    }
  };

  const confirmDiscardIfDirty = async (): Promise<boolean> => {
    if (!isDirty) return true;
    return requestConfirm({
      tone: 'warning',
      title: 'Discard Unsaved Weekly Report Edits?',
      message:
        'You have unsaved changes in the current weekly progress report. Switching reports now will discard those edits.',
      confirmLabel: 'Discard Changes',
    });
  };

  const handleSelectSavedReport = async (id: string) => {
    if (id !== '__new__' && id === selectedReportId) return;
    if (!(await confirmDiscardIfDirty())) return;
    if (id === '__new__') {
      startFreshWeeklyDraft(false);
      return;
    }
    const found = sortedReports.find((r) => r.id === id);
    if (!found) return;
    setSelectedReportId(found.id);
    setExplicitNewDraft(false);
    setDraft(toDraft(found));
    setRemovedSharedPhotoIds([]);
    setRemovedSharedActivityIds([]);
    setIsDirty(false);
  };

  const handleStartNewWeek = async () => {
    if (!(await confirmDiscardIfDirty())) return;
    startFreshWeeklyDraft(true);
  };

  const handleCopyMaterialsFromPrecedingWeek = async () => {
    if (!precedingMaterialReport) return;
    const hasCurrentMaterials =
      (draft.centralMaterialPool?.length ?? 0) > 0 ||
      (draft.materialDeliveryItems?.length ?? 0) > 0;

    if (hasCurrentMaterials) {
      const ok = await requestConfirm({
        title: `Copy Materials from Week #${precedingMaterialReport.weekNumber}?`,
        message: `Replace this week's central sitewide materials and per-foundation material configuration with Week #${precedingMaterialReport.weekNumber}'s setup? You can update quantities afterward without affecting Week #${precedingMaterialReport.weekNumber}.`,
        confirmLabel: `Copy from Week #${precedingMaterialReport.weekNumber}`,
        tone: 'info',
      });
      if (!ok) return;
    }

    const cloned = cloneWeeklyReportMaterialConfiguration(
      precedingMaterialReport
    );
    patchDraft({
      centralMaterialPool: cloned.centralMaterialPool,
      materialDeliveryItems: cloned.materialDeliveryItems,
      showMaterialDeliveryOnPrint: cloned.showMaterialDeliveryOnPrint,
    });
    pushToast({
      tone: 'success',
      message: `Copied ${cloned.centralMaterialPool.length} central and ${cloned.materialDeliveryItems.length} foundation material row${cloned.materialDeliveryItems.length === 1 ? '' : 's'} from Week #${cloned.sourceWeekNumber}.`,
    });
  };

  const handleCopyLogHaulingFromPrecedingWeek = async () => {
    if (!precedingLogHaulingReport) return;
    const hasCurrentLogs =
      normalizeWeeklyLogHaulingItems(draft.logHaulingItems).length > 0;
    if (hasCurrentLogs) {
      const ok = await requestConfirm({
        title: `Copy Log Hauling from Week #${precedingLogHaulingReport.weekNumber}?`,
        message: `Replace this week's felled log hauling entries with Week #${precedingLogHaulingReport.weekNumber}'s rows? You can update hauled quantities afterward without changing Week #${precedingLogHaulingReport.weekNumber}.`,
        confirmLabel: `Copy from Week #${precedingLogHaulingReport.weekNumber}`,
        tone: 'info',
      });
      if (!ok) return;
    }

    const cloned = cloneWeeklyReportLogHaulingConfiguration(
      precedingLogHaulingReport
    );
    patchDraft({
      logHaulingItems: cloned.logHaulingItems,
      showLogHaulingOnPrint: cloned.showLogHaulingOnPrint,
    });
    pushToast({
      tone: 'success',
      message: `Copied ${cloned.logHaulingItems.length} log hauling ${cloned.logHaulingItems.length === 1 ? 'batch' : 'batches'} from Week #${cloned.sourceWeekNumber}.`,
    });
  };

  const handleDuplicateCurrent = () => {
    const nextWeekNo = getNextWeeklyReportNumber(project.weeklyReports);
    const stamp = Date.now().toString(36);
    setSelectedReportId(null);
    setExplicitNewDraft(true);
    setDraft((prev) => {
      const poolIdMap = new Map<string, string>();
      const nextPool = (prev.centralMaterialPool ?? []).map((p, idx) => {
        const nextId = `wpool-dup-${stamp}-${idx}`;
        poolIdMap.set(p.id, nextId);
        return { ...p, id: nextId };
      });
      return {
        ...prev,
        weekNumber: nextWeekNo,
        title: `Week ${nextWeekNo} Progress Report`,
        nextWeekPlanDays: (prev.nextWeekPlanDays ?? []).map((d, idx) => ({
          ...d,
          id: `wplan-dup-${stamp}-${idx}`,
          activities: [...d.activities],
        })),
        activities: prev.activities.map((a, idx) => ({
          ...a,
          id: `wact-dup-${stamp}-${idx}`,
          sharedActivityId: undefined,
          shareScope:
            resolveWeeklyActivityScope(a) === 'daily_only'
              ? 'shared'
              : resolveWeeklyActivityScope(a),
        })),
        delayItems: (prev.delayItems ?? []).map((d, idx) => ({
          ...d,
          id: `wdel-dup-${stamp}-${idx}`,
        })),
        centralMaterialPool: nextPool,
        materialDeliveryItems: (prev.materialDeliveryItems ?? []).map(
          (m, idx) => ({
            ...m,
            id: `wmat-dup-${stamp}-${idx}`,
            sourceMaterialId: m.sourceMaterialId
              ? poolIdMap.get(m.sourceMaterialId) ?? m.sourceMaterialId
              : undefined,
          })
        ),
        logHaulingItems: (prev.logHaulingItems ?? []).map((l, idx) => ({
          ...l,
          id: `wlog-dup-${stamp}-${idx}`,
        })),
        documentationItems: prev.documentationItems.map((d, idx) => ({
          ...d,
          id: `wdoc-dup-${stamp}-${idx}`,
        })),
        diagramAsOfDate: '',
        disableDiagramDateTrace: prev.disableDiagramDateTrace,
      };
    });
    setIsDirty(true);
    setMode('edit');
    pushToast({
      tone: 'info',
      message: `Duplicated as Week #${nextWeekNo} draft. Update the period dates and save.`,
    });
  };

  const persistCurrentDraft = (showToastMessage = true): string | null => {
    if (!validation.valid) {
      if (activeSection !== 'details' && activeSection !== 'all') {
        setActiveSection('details');
      }
      pushToast({
        tone: 'warning',
        message: validation.errors[0] || 'Please fix the highlighted fields before saving.',
      });
      validationBannerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return null;
    }

    const cleanedCentralPool = (draft.centralMaterialPool ?? []).filter(
      (p) =>
        p.materialName.trim().length > 0 ||
        (Number(p.stockyardQty) || 0) > 0 ||
        (Number(p.siteQty) || 0) > 0
    );
    const cleanedMaterialItems = syncFoundationMaterialItemsWithCentralPool(
      (draft.materialDeliveryItems ?? []).filter(
        (m) =>
          m.materialName.trim().length > 0 ||
          (Number(m.estimatedRequiredQty) || 0) > 0 ||
          (Number(m.stockyardQty) || 0) > 0 ||
          (Number(m.siteQty) || 0) > 0
      ),
      cleanedCentralPool
    );

    const cleanedPayload: WeeklyReportDraft = {
      ...draft,
      weekStartDay: effectiveWeekStartDay,
      extendToSunday: Boolean(draft.extendToSunday),
      showMaterialDeliveryOnPrint: draft.showMaterialDeliveryOnPrint !== false,
      showLogHaulingOnPrint: draft.showLogHaulingOnPrint !== false,
      showIndividualFoundationStatusOnPrint:
        draft.showIndividualFoundationStatusOnPrint !== false,
      diagramAsOfDate: draft.disableDiagramDateTrace
        ? undefined
        : draft.diagramAsOfDate?.trim() || undefined,
      disableDiagramDateTrace: Boolean(draft.disableDiagramDateTrace),
      title: draft.title?.trim() || `Week ${draft.weekNumber} Progress Report`,
      preparedBy: draft.preparedBy?.trim() || '',
      summaryNotes: draft.summaryNotes?.trim() || '',
      nextWeekPlan: draft.nextWeekPlan?.trim() || '',
      nextWeekPlanDays: sortLookaheadDaysChronologically(
        normalizeLookaheadDays(draft.nextWeekPlanDays)
      ),
      materialDeliveryNotes: draft.materialDeliveryNotes?.trim() || '',
      logHaulingNotes: draft.logHaulingNotes?.trim() || '',
      activities: groupWeeklyActivitiesByDate(
        draft.activities
          .filter(
            (a) =>
              a.description.trim().length > 0 || (a.remarks ?? '').trim().length > 0
          )
          .map((a) => ({
            ...a,
            sharedActivityId: ensureSharedActivityId(a, 'sact'),
            shareScope: resolveWeeklyActivityScope(a),
          }))
      ).flatMap((g) => g.items),
      delayItems: normalizeWeeklyDelayItems(draft.delayItems),
      centralMaterialPool: cleanedCentralPool,
      materialDeliveryItems: cleanedMaterialItems,
      logHaulingItems: normalizeWeeklyLogHaulingItems(draft.logHaulingItems),
      documentationItems: draft.documentationItems
        .filter((d) => hasDocumentationContent(d))
        .map((d) => ({
          ...d,
          sharedPhotoId: ensureSharedPhotoId(d, 'sdoc'),
          shareScope: resolveWeeklyDocumentationScope(d),
        })),
    };

    let savedId: string;
    if (selectedReportId && selectedSavedReport) {
      updateWeeklyReport(selectedReportId, cleanedPayload, {
        removedSharedPhotoIds,
        removedSharedActivityIds,
      });
      savedId = selectedReportId;
    } else {
      savedId = addWeeklyReport(cleanedPayload, {
        removedSharedPhotoIds,
        removedSharedActivityIds,
      });
      setSelectedReportId(savedId);
      setExplicitNewDraft(false);
    }

    const savedEntry = useProjectStore
      .getState()
      .project.weeklyReports?.find((r) => r.id === savedId);
    setRemovedSharedPhotoIds([]);
    setRemovedSharedActivityIds([]);
    setDraft(savedEntry ? toDraft(savedEntry) : { ...cleanedPayload });
    setIsDirty(false);

    if (showToastMessage) {
      pushToast({
        tone: 'success',
        message: `Saved Week #${cleanedPayload.weekNumber} Progress Report.`,
      });
    }

    // Also push the saved weekly report to cloud immediately when online & signed in as super_admin
    const auth = useAuthStore.getState();
    const isOnline = usePwaStore.getState().isOnline;
    const syncProjectId = activeProjectId;
    if (
      syncProjectId &&
      isOnline &&
      auth.status === 'authenticated' &&
      auth.user?.role === 'super_admin'
    ) {
      setIsSyncingSave(true);
      void syncSingleProjectToCloud(syncProjectId).finally(() => {
        if (sessionRef.current.activeProjectId === syncProjectId) {
          setIsSyncingSave(false);
        }
      });
    }

    return savedId;
  };

  const handleOpenPrintModal = () => {
    if (!selectedReportId || isDirty) {
      const savedId = persistCurrentDraft(false);
      if (!savedId) return;
      setWeeklyReportPrintId(savedId);
      return;
    }
    setWeeklyReportPrintId(selectedReportId);
  };

  const handleDeleteCurrent = async () => {
    if (!selectedReportId || !selectedSavedReport) return;
    const confirmed = await requestConfirm({
      tone: 'danger',
      title: `Delete Week #${selectedSavedReport.weekNumber} Report?`,
      message:
        'This will permanently remove this weekly progress report and its weekly activity entries from the project.',
      confirmLabel: 'Delete Report',
    });
    if (!confirmed) return;

    deleteWeeklyReport(selectedReportId);
    pushToast({
      tone: 'info',
      message: `Deleted Week #${selectedSavedReport.weekNumber} Progress Report.`,
    });
  };

  const handleImportFromDailyLogs = () => {
    if (!draft.weekStartDate || !draft.weekEndDate || draft.weekStartDate > draft.weekEndDate) {
      pushToast({
        tone: 'warning',
        message: 'Set a valid Week Start Date and Week End Date first.',
      });
      return;
    }

    const imported = collectWeeklyEntriesFromDailyLogs(
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      { extendToSunday: Boolean(draft.extendToSunday) }
    );

    if (imported.matchedLogCount === 0) {
      pushToast({
        tone: 'info',
        message: `No daily logs found between ${draft.weekStartDate} and ${draft.weekEndDate}.`,
      });
      return;
    }

    const { merged, addedCount } = mergeImportedWeeklyActivities(
      draft.activities,
      imported.activities
    );
    const { merged: mergedDelays, addedCount: addedDelayCount } =
      mergeImportedWeeklyDelays(draft.delayItems, imported.delayItems);

    const existingSharedIds = new Set(
      draft.documentationItems
        .map((d) => d.sharedPhotoId)
        .filter((id): id is string => Boolean(id))
    );
    const existingDocKeys = new Set(
      draft.documentationItems.map(
        (d) => `${d.photoDataUrl ?? ''}::${d.description.trim().toLowerCase()}`
      )
    );
    const newDocs = imported.documentationItems.filter((d) => {
      if (d.sharedPhotoId && existingSharedIds.has(d.sharedPhotoId)) return false;
      const key = `${d.photoDataUrl ?? ''}::${d.description.trim().toLowerCase()}`;
      if (existingDocKeys.has(key)) return false;
      if (d.sharedPhotoId) existingSharedIds.add(d.sharedPhotoId);
      existingDocKeys.add(key);
      return true;
    });

    if (addedCount === 0 && addedDelayCount === 0 && newDocs.length === 0) {
      pushToast({
        tone: 'info',
        message: `All entries from the ${imported.matchedLogCount} matching daily log${imported.matchedLogCount === 1 ? '' : 's'} are already in this weekly report.`,
      });
      return;
    }

    patchDraft({
      activities: merged,
      delayItems: mergedDelays,
      documentationItems: [...draft.documentationItems, ...newDocs],
    });

    const delaySummary =
      addedDelayCount > 0
        ? `, ${addedDelayCount} delay${addedDelayCount === 1 ? '' : 's'}`
        : '';
    pushToast({
      tone: 'success',
      message: `Imported ${addedCount} activit${addedCount === 1 ? 'y' : 'ies'}${delaySummary}, and ${newDocs.length} photo${newDocs.length === 1 ? '' : 's'} from ${imported.matchedLogCount} daily log${imported.matchedLogCount === 1 ? '' : 's'}.`,
    });
  };

  const handleImportDelaysOnlyFromDailyLogs = () => {
    if (
      !draft.weekStartDate ||
      !draft.weekEndDate ||
      draft.weekStartDate > draft.weekEndDate
    ) {
      pushToast({
        tone: 'warning',
        message: 'Set a valid Week Start Date and Week End Date first.',
      });
      return;
    }

    const imported = collectWeeklyEntriesFromDailyLogs(
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      { extendToSunday: Boolean(draft.extendToSunday) }
    );

    if (imported.delayItems.length === 0) {
      pushToast({
        tone: 'info',
        message: `No recorded delays found in daily logs between ${draft.weekStartDate} and ${draft.weekEndDate}.`,
      });
      return;
    }

    const { merged, addedCount } = mergeImportedWeeklyDelays(
      draft.delayItems,
      imported.delayItems
    );

    if (addedCount === 0) {
      pushToast({
        tone: 'info',
        message: 'All recorded delays from matching daily logs are already listed.',
      });
      return;
    }

    patchDraft({ delayItems: merged });
    pushToast({
      tone: 'success',
      message: `Imported ${addedCount} delay${addedCount === 1 ? '' : 's'} from matching daily logs.`,
    });
  };

  const handleImportSingleDayDelaysFromDailyLogs = (dateIso: string) => {
    const imported = collectDelaysForDateFromDailyLogs(
      project.dailyLogs,
      dateIso
    );
    if (imported.matchedLogCount === 0 || imported.delayItems.length === 0) {
      pushToast({
        tone: 'info',
        message: `No recorded delays found in daily logs for ${dateIso}.`,
      });
      return;
    }

    const { merged, addedCount } = mergeImportedWeeklyDelays(
      draft.delayItems,
      imported.delayItems
    );

    if (addedCount === 0) {
      pushToast({
        tone: 'info',
        message: `All delays from the ${dateIso} daily log are already listed.`,
      });
      return;
    }

    patchDraft({ delayItems: merged });
    pushToast({
      tone: 'success',
      message: `Imported ${addedCount} delay${addedCount === 1 ? '' : 's'} from the ${dateIso} daily log.`,
    });
  };

  const handleImportActivitiesOnlyFromDailyLogs = () => {
    if (
      !draft.weekStartDate ||
      !draft.weekEndDate ||
      draft.weekStartDate > draft.weekEndDate
    ) {
      pushToast({
        tone: 'warning',
        message: 'Set a valid Week Start Date and Week End Date first.',
      });
      return;
    }

    const imported = collectWeeklyEntriesFromDailyLogs(
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      { extendToSunday: Boolean(draft.extendToSunday) }
    );

    if (imported.matchedLogCount === 0) {
      pushToast({
        tone: 'info',
        message: `No daily logs found between ${draft.weekStartDate} and ${draft.weekEndDate}.`,
      });
      return;
    }

    const { merged, addedCount } = mergeImportedWeeklyActivities(
      draft.activities,
      imported.activities
    );

    if (addedCount === 0) {
      pushToast({
        tone: 'info',
        message: `All activities from the ${imported.matchedLogCount} matching daily log${imported.matchedLogCount === 1 ? '' : 's'} are already listed.`,
      });
      return;
    }

    patchDraft({ activities: merged });
    pushToast({
      tone: 'success',
      message: `Imported ${addedCount} activit${addedCount === 1 ? 'y' : 'ies'} from ${imported.matchedLogCount} daily log${imported.matchedLogCount === 1 ? '' : 's'} into their per-day schedules.`,
    });
  };

  const handleImportSingleDayFromDailyLogs = (dateIso: string) => {
    const imported = collectActivitiesForDateFromDailyLogs(
      project.dailyLogs,
      dateIso
    );
    if (imported.matchedLogCount === 0 || imported.activities.length === 0) {
      pushToast({
        tone: 'info',
        message: `No daily log activities found for ${dateIso}.`,
      });
      return;
    }

    const { merged, addedCount } = mergeImportedWeeklyActivities(
      draft.activities,
      imported.activities
    );

    if (addedCount === 0) {
      pushToast({
        tone: 'info',
        message: `All activities from the ${dateIso} daily log are already listed.`,
      });
      return;
    }

    patchDraft({ activities: merged });
    pushToast({
      tone: 'success',
      message: `Imported ${addedCount} activit${addedCount === 1 ? 'y' : 'ies'} from the ${dateIso} daily log.`,
    });
  };

  const handleChangeWeekStartDay = (newDay: WeekStartDay) => {
    setWeeklyReportStartDay(newDay);
    patchDraft(
      adjustWeekDatesOnStartDayChange(
        newDay,
        draft.weekStartDate,
        Boolean(draft.extendToSunday)
      )
    );
  };

  const handleToggleExtendToSunday = (checked: boolean) => {
    if (!isMondayStart) {
      patchDraft({ extendToSunday: checked });
      return;
    }
    const satEnd = getWeekMaxEndDate(draft.weekStartDate, false, 1);
    const sunEnd = getWeekMaxEndDate(draft.weekStartDate, true, 1);
    if (checked) {
      patchDraft({
        extendToSunday: true,
        ...(satEnd && sunEnd && draft.weekEndDate === satEnd
          ? { weekEndDate: sunEnd }
          : {}),
      });
    } else {
      patchDraft({
        extendToSunday: false,
        ...(satEnd &&
        sunEnd &&
        draft.weekEndDate === sunEnd &&
        satEnd >= draft.weekStartDate
          ? { weekEndDate: satEnd }
          : {}),
      });
    }
  };

  const handlePullLiveProjectInventory = async () => {
    const live = resolveProjectMaterialsTracking(project);
    if (live.centralPool.length === 0 && live.foundationItems.length === 0) {
      pushToast({
        tone: 'info',
        message: 'No live materials configured in Materials Inventory yet.',
      });
      return;
    }
    const ok = await requestConfirm({
      title: 'Load Live Project Inventory?',
      message:
        'Replace this report draft’s central source and foundation materials with the current consolidated Materials Inventory?',
      confirmLabel: 'Load Live Inventory',
      tone: 'info',
    });
    if (!ok) return;
    const cloned = cloneWeeklyReportMaterialConfiguration({
      weekNumber: draft.weekNumber,
      centralMaterialPool: live.centralPool,
      materialDeliveryItems: live.foundationItems,
      showMaterialDeliveryOnPrint: draft.showMaterialDeliveryOnPrint,
      showIndividualFoundationStatusOnPrint:
        draft.showIndividualFoundationStatusOnPrint,
    });
    patchDraft({
      centralMaterialPool: cloned.centralMaterialPool,
      materialDeliveryItems: cloned.materialDeliveryItems,
    });
    pushToast({
      tone: 'success',
      message: `Loaded ${cloned.centralMaterialPool.length} sitewide and ${cloned.materialDeliveryItems.length} foundation material rows from Live Inventory.`,
    });
  };

  const unlinkedSharedDailyActivities = useMemo(() => {
    const excludeIds = new Set<string>(removedSharedActivityIds);
    for (const act of draft.activities) {
      if (act.sharedActivityId) excludeIds.add(act.sharedActivityId);
    }
    return collectSharedDailyActivitiesForWeeklyRange(
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      Boolean(draft.extendToSunday),
      excludeIds
    );
  }, [
    project.dailyLogs,
    draft.weekStartDate,
    draft.weekEndDate,
    draft.extendToSunday,
    draft.activities,
    removedSharedActivityIds,
  ]);

  const handleSyncSharedDailyActivities = () => {
    if (unlinkedSharedDailyActivities.length === 0) return;
    const { merged, addedCount } = mergeImportedWeeklyActivities(
      draft.activities,
      unlinkedSharedDailyActivities
    );
    if (addedCount === 0) return;
    patchDraft({ activities: merged });
    pushToast({
      tone: 'success',
      message: `Linked ${addedCount} shared activit${addedCount === 1 ? 'y' : 'ies'} from matching Daily Logs.`,
    });
  };

  const unlinkedSharedDailyPhotos = useMemo(
    () =>
      collectSharedDailyPhotosForWeeklyRange(
        project.dailyLogs,
        draft.weekStartDate,
        draft.weekEndDate,
        Boolean(draft.extendToSunday),
        draft.documentationItems
      ),
    [
      project.dailyLogs,
      draft.weekStartDate,
      draft.weekEndDate,
      draft.extendToSunday,
      draft.documentationItems,
    ]
  );

  const handleSyncSharedDailyPhotos = () => {
    if (unlinkedSharedDailyPhotos.length === 0) return;
    patchDraft({
      documentationItems: [
        ...draft.documentationItems,
        ...unlinkedSharedDailyPhotos,
      ],
    });
    pushToast({
      tone: 'success',
      message: `Linked ${unlinkedSharedDailyPhotos.length} shared photo${unlinkedSharedDailyPhotos.length === 1 ? '' : 's'} from matching Daily Logs (reusing existing R2 references).`,
    });
  };

  // Documentation row handlers
  const handleAddDocRow = () => {
    patchDraft({
      documentationItems: [
        ...draft.documentationItems,
        createEmptyWeeklyDocumentation(draft.weekEndDate || draft.weekStartDate),
      ],
    });
  };

  const handleUpdateDocRow = (
    idx: number,
    patch: Partial<WeeklyReportDocumentationItem>
  ) => {
    patchDraft({
      documentationItems: draft.documentationItems.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    });
  };

  const handleRemoveDocRow = async (idx: number) => {
    const targetDoc = draft.documentationItems[idx];
    if (!targetDoc) return;

    const scope = resolveWeeklyDocumentationScope(targetDoc);
    const sharedId = targetDoc.sharedPhotoId;
    const matchedLogs = (project.dailyLogs ?? []).filter((l) =>
      (l.documentationItems ?? []).some(
        (d) => Boolean(sharedId) && d.sharedPhotoId === sharedId
      )
    );

    if (
      sharedId &&
      scope === 'shared' &&
      hasDocumentationContent(targetDoc) &&
      matchedLogs.length > 0
    ) {
      const ok = await requestConfirm({
        tone: 'danger',
        title: 'Delete Shared Photo?',
        message: `This photo is also linked in Daily Log Day #${matchedLogs[0].dayNumber} (${matchedLogs[0].date}). Deleting it will remove it from both Weekly Reports and Daily Logs. To keep it in Daily Logs only, switch its visibility to "Daily Only" instead.`,
        confirmLabel: 'Delete from Both',
      });
      if (!ok) return;
      setRemovedSharedPhotoIds((prev) =>
        prev.includes(sharedId) ? prev : [...prev, sharedId]
      );
    }

    patchDraft({
      documentationItems: draft.documentationItems.filter((_, i) => i !== idx),
    });
  };

  const handleUploadDocPhoto = async (
    docId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const capturedProjectId = activeProjectId;
    const capturedReportId = selectedReportId;
    setUploadingDocId(docId);
    try {
      const uploaded = await uploadOrStageProjectImage({
        file,
        projectId: capturedProjectId,
        category: 'weekly_report',
      });
      if (!uploaded) return;
      if (
        sessionRef.current.activeProjectId !== capturedProjectId ||
        sessionRef.current.selectedReportId !== capturedReportId
      ) {
        return;
      }
      setDraft((prev) => ({
        ...prev,
        documentationItems: prev.documentationItems.map((row) =>
          row.id === docId
            ? {
                ...row,
                photoDataUrl: uploaded.url,
                photoName: uploaded.name,
              }
            : row
        ),
      }));
      setIsDirty(true);
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to process photo upload.',
      });
    } finally {
      setUploadingDocId((curr) => (curr === docId ? null : curr));
      e.target.value = '';
    }
  };

  const validDocCount = draft.documentationItems.filter(
    (d) =>
      resolveWeeklyDocumentationScope(d) !== 'daily_only' &&
      (Boolean(d.photoDataUrl) || d.description.trim().length > 0)
  ).length;

  return (
    <div className="p-2.5 sm:p-4 max-w-7xl w-full mx-auto space-y-4">
      {/* Weekly Report Toolbar & Saved Week Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <CalendarRange className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Weekly Progress Reports</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                {sortedReports.length}
              </span>
            </div>

            <select
              aria-label="Select saved weekly progress report"
              value={selectedReportId ?? '__new__'}
              onChange={(e) => void handleSelectSavedReport(e.target.value)}
              className="w-full sm:w-auto sm:max-w-[260px] h-9 rounded-lg border border-slate-300 bg-slate-50 hover:bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              {!selectedReportId && (
                <option value="__new__">
                  Week #{draft.weekNumber} (Unsaved Draft)
                </option>
              )}
              {sortedReports.map((item) => (
                <option key={item.id} value={item.id}>
                  Week #{item.weekNumber} · {item.weekStartDate} to {item.weekEndDate}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleStartNewWeek()}
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 hover:text-sky-700 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Week</span>
            </button>

            {selectedSavedReport && (
              <>
                <button
                  type="button"
                  onClick={handleDuplicateCurrent}
                  title="Duplicate as next week's draft"
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCurrent()}
                  title="Delete this weekly report"
                  aria-label="Delete weekly report"
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-medium text-rose-600 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Inputs</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition cursor-pointer ${
                  mode === 'preview'
                    ? 'bg-white text-sky-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Report Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => persistCurrentDraft(true)}
              aria-invalid={!validation.valid || undefined}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-white text-xs font-semibold shadow-xs transition cursor-pointer ${
                validation.valid
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isSyncingSave ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {isSyncingSave
                  ? 'Saving...'
                  : selectedSavedReport
                    ? 'Save Changes'
                    : 'Save Week'}
              </span>
              {isDirty && !isSyncingSave && (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-amber-300"
                />
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenPrintModal}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Period & Activity KPI Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
            <span className="font-bold text-slate-900">
              Week #{draft.weekNumber}
            </span>
            <span>
              · {formatWeekRangeLabel(draft.weekStartDate, draft.weekEndDate)}
            </span>
            {!validation.valid && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Date Error</span>
              </span>
            )}
            {validation.valid && validation.warnings.length > 0 && (
              <span
                title={validation.warnings.join(' ')}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-800"
              >
                <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                <span>Exceeds Standard Week</span>
              </span>
            )}
            {selectedSavedReport ? (
              <span className="text-[11px] text-emerald-700 font-medium">
                {isDirty ? '· Unsaved edits' : '· Saved'}
              </span>
            ) : (
              <span className="text-[11px] text-amber-700 font-medium">
                · New Draft
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-semibold text-emerald-700">
              {stats.completed} Completed
            </span>
            <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 font-semibold text-sky-700">
              {stats.ongoing} Ongoing
            </span>
            {stats.pending > 0 && (
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                {stats.pending} Pending
              </span>
            )}
            {stats.delayed > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-semibold text-amber-800">
                {stats.delayed} Delayed
              </span>
            )}
            {validDelayCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 font-semibold text-amber-900">
                {validDelayCount} {validDelayCount === 1 ? 'Delay Logged' : 'Delays Logged'}
              </span>
            )}
            {materialSummary.itemCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 font-semibold text-indigo-700">
                Materials {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
                {draft.showMaterialDeliveryOnPrint === false ? ' (Hidden on PDF)' : ''}
              </span>
            )}
            {logHaulingSummary.itemCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                Log Hauling {formatMaterialDeliveryPct(logHaulingSummary.overallHaulingPct)}
                {draft.showLogHaulingOnPrint === false ? ' (Hidden on PDF)' : ''}
              </span>
            )}
            <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 font-semibold text-slate-700">
              {validDocCount} Doc {validDocCount === 1 ? 'Photo' : 'Photos'}
            </span>
          </div>
        </div>
      </div>

      {/* Validation Errors (Blocking) */}
      {!validation.valid && (
        <div
          ref={validationBannerRef}
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {validation.errors.map((err) => (
              <div key={err} className="font-medium">
                {err}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Period Warnings (Non-blocking — still saveable) */}
      {validation.warnings.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {validation.warnings.map((warn) => (
              <div key={warn} className="font-medium">
                {warn}
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'preview' ? (
        <div className="max-w-6xl mx-auto space-y-2.5">
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
            <div className="flex items-center gap-2 text-slate-700">
              <CalendarClock className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                <strong className="text-slate-900">Diagram Trace:</strong>{' '}
                {draft.disableDiagramDateTrace
                  ? 'Live Current Project State'
                  : `As of ${draft.diagramAsOfDate?.trim() || draft.weekEndDate || 'Week End'}`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Preview diagram trace date"
                disabled={Boolean(draft.disableDiagramDateTrace)}
                value={draft.diagramAsOfDate?.trim() || draft.weekEndDate || ''}
                onChange={(e) =>
                  patchDraft({
                    diagramAsOfDate: e.target.value,
                    disableDiagramDateTrace: false,
                  })
                }
                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() =>
                  patchDraft({
                    disableDiagramDateTrace: !draft.disableDiagramDateTrace,
                  })
                }
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                  draft.disableDiagramDateTrace
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {draft.disableDiagramDateTrace ? 'Showing Live State' : 'Switch to Live State'}
              </button>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <WeeklyProgressReportSheet
              project={project}
              report={livePreviewEntry}
              onSelectFoundation={onSelectFoundation}
              onSelectMastTarget={onSelectMastTarget}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Clean Section Navigation Tabs (keeps mobile & desktop focused on one section at a time, with optional Show All toggle) */}
          <div
            data-testid="weekly-section-tabs"
            className="rounded-xl border border-slate-200 bg-white p-2 shadow-2xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                Report Sections
              </span>
              <button
                type="button"
                data-testid="weekly-section-tab-all"
                onClick={() =>
                  setActiveSection((prev) =>
                    prev === 'all' ? 'details' : 'all'
                  )
                }
                aria-pressed={activeSection === 'all'}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11px] font-semibold transition cursor-pointer ${
                  activeSection === 'all'
                    ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3 h-3 shrink-0" />
                <span>
                  {activeSection === 'all' ? 'Showing All Sections' : 'Show All'}
                </span>
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Weekly report editor sections"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5"
            >
              {[
                {
                  id: 'details' as const,
                  num: '1',
                  label: 'Week & Plan',
                  Icon: CalendarRange,
                  badge:
                    !validation.valid
                      ? 'Fix'
                      : validation.warnings.length > 0
                        ? 'Warn'
                        : `${(draft.nextWeekPlanDays ?? []).length}d`,
                  badgeTone: !validation.valid
                    ? 'bg-rose-100 text-rose-700'
                    : validation.warnings.length > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600',
                },
                {
                  id: 'activities' as const,
                  num: '2',
                  label: 'Activities & Delays',
                  Icon: ClipboardList,
                  badge:
                    validDelayCount > 0
                      ? `${stats.total > 0 ? `${stats.completed}/${stats.total} · ` : ''}${validDelayCount}d`
                      : stats.total > 0
                        ? `${stats.completed}/${stats.total}`
                        : '0',
                  badgeTone:
                    validDelayCount > 0
                      ? 'bg-amber-100 text-amber-900'
                      : stats.total > 0 && stats.completed === stats.total
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600',
                },
                {
                  id: 'materials' as const,
                  num: '3',
                  label: 'Materials',
                  Icon: Package,
                  badge:
                    materialSummary.itemCount > 0
                      ? `${materialSummary.itemCount} · ${formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}`
                      : '0',
                  badgeTone:
                    materialSummary.itemCount > 0 &&
                    materialSummary.overallDeliveryPct >= 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600',
                },
                {
                  id: 'log_hauling' as const,
                  num: '4',
                  label: 'Log Hauling',
                  Icon: Trees,
                  badge:
                    logHaulingSummary.itemCount > 0
                      ? `${logHaulingSummary.itemCount} · ${formatMaterialDeliveryPct(logHaulingSummary.overallHaulingPct)}`
                      : '0',
                  badgeTone:
                    logHaulingSummary.itemCount > 0 &&
                    logHaulingSummary.overallHaulingPct >= 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : logHaulingSummary.itemCount > 0
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-600',
                },
                {
                  id: 'photos' as const,
                  num: '5',
                  label: 'Photos',
                  Icon: Camera,
                  badge: `${validDocCount}`,
                  badgeTone: 'bg-slate-100 text-slate-600',
                },
              ].map(({ id, num, label, Icon, badge, badgeTone }) => {
                const isSelected = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`weekly-section-tab-${id}`}
                    onClick={() => setActiveSection(id)}
                    className={`flex items-center justify-between gap-1.5 min-w-0 px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                        : activeSection === 'all'
                          ? 'bg-sky-50/40 border-sky-200/80 text-slate-800 hover:bg-sky-50'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-white' : 'text-sky-600'
                        }`}
                      />
                      <span className="text-xs font-semibold truncate">
                        <span className="opacity-75 mr-1">{num}.</span>
                        {label}
                      </span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums shrink-0 ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : badgeTone
                      }`}
                    >
                      {badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 1: Reporting Week Details */}
          {(activeSection === 'all' || activeSection === 'details') && (
          <section
            data-testid="weekly-section-panel-details"
            className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  1. Reporting Week Details
                </h3>
                <p className="text-[11px] text-slate-500">
                  Inherits the {isVerticalMast ? 'Overall Vertical Mast Status' : 'Overall Project Status'} map and summary when printed
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isVerticalMast && (
                  <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draft.showIndividualFoundationStatusOnPrint !== false}
                      onChange={(e) =>
                        patchDraft({
                          showIndividualFoundationStatusOnPrint: e.target.checked,
                        })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <Layers className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>Individual Foundation Status on PDF</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={handleImportFromDailyLogs}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 transition cursor-pointer"
                  title="Pull activities and photo documentation from Daily Logs within this week's date range"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>
                    Import from Daily Logs ({matchingDailyLogCount})
                  </span>
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                <label className="lg:col-span-2 block space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Week #
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={Number.isFinite(draft.weekNumber) && draft.weekNumber > 0 ? draft.weekNumber : ''}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      patchDraft({
                        weekNumber: Number.isFinite(val) ? val : 0,
                      });
                    }}
                    className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="lg:col-span-6 block space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Report Title
                  </span>
                  <input
                    type="text"
                    value={draft.title ?? ''}
                    onChange={(e) => patchDraft({ title: e.target.value })}
                    placeholder={`Week ${draft.weekNumber || 1} Progress Report`}
                    className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-2 lg:col-span-4 block space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Prepared By
                  </span>
                  <input
                    type="text"
                    value={draft.preparedBy ?? ''}
                    onChange={(e) => patchDraft({ preparedBy: e.target.value })}
                    placeholder="Site Engineer"
                    className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4 space-y-1">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Week Starts On
                    </span>
                    <select
                      aria-label="Week starts on"
                      value={effectiveWeekStartDay}
                      onChange={(e) =>
                        handleChangeWeekStartDay(
                          resolveWeekStartDay(Number(e.target.value))
                        )
                      }
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none cursor-pointer"
                    >
                      {WEEK_START_DAY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} ({opt.rangeHint})
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Sets the default start day for new weeks
                  </p>
                </div>

                <div className="lg:col-span-4 space-y-1">
                  <label className="block space-y-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <span>
                        Week Start Date
                        {startDateWeekday !== null
                          ? ` (${getWeekdayShortLabel(startDateWeekday)})`
                          : ''}
                      </span>
                      {!validation.valid &&
                        (!draft.weekStartDate ||
                          (draft.weekEndDate &&
                            draft.weekStartDate > draft.weekEndDate)) && (
                          <AlertCircle
                            className="w-3.5 h-3.5 text-rose-600 shrink-0"
                            aria-label="Invalid start date"
                          />
                        )}
                    </span>
                    <input
                      type="date"
                      value={draft.weekStartDate}
                      onChange={(e) =>
                        patchDraft({ weekStartDate: e.target.value })
                      }
                      className={`w-full h-9 rounded-lg border px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none ${
                        !validation.valid &&
                        (!draft.weekStartDate ||
                          (draft.weekEndDate &&
                            draft.weekStartDate > draft.weekEndDate))
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-slate-300'
                      }`}
                    />
                  </label>
                  {startDateWeekday !== null &&
                  startDateWeekday !== effectiveWeekStartDay ? (
                    <button
                      type="button"
                      onClick={() => handleChangeWeekStartDay(startDateWeekday)}
                      className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 hover:underline cursor-pointer text-left"
                    >
                      Use {getWeekdayShortLabel(startDateWeekday)}–
                      {getWeekdayShortLabel(
                        getWeekMaxEndWeekday(
                          startDateWeekday,
                          startDateWeekday !== 1
                        )
                      )}{' '}
                      week from this date
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Freely set any start date for this report
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2 lg:col-span-4 space-y-1">
                  <label className="block space-y-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <span>
                        Week End Date
                        {endDateWeekday !== null
                          ? ` (${getWeekdayShortLabel(endDateWeekday)})`
                          : ` (std. ${maxEndWeekdayShort})`}
                      </span>
                      {!validation.valid &&
                      (!draft.weekEndDate ||
                        (draft.weekStartDate &&
                          draft.weekStartDate > draft.weekEndDate)) ? (
                        <AlertCircle
                          className="w-3.5 h-3.5 text-rose-600 shrink-0"
                          aria-label="Invalid end date"
                        />
                      ) : validation.warnings.length > 0 ? (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-600 shrink-0"
                          aria-label="Reporting period warning"
                        />
                      ) : null}
                    </span>
                    <input
                      type="date"
                      value={draft.weekEndDate}
                      onChange={(e) =>
                        patchDraft({ weekEndDate: e.target.value })
                      }
                      className={`w-full h-9 rounded-lg border px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none ${
                        !validation.valid &&
                        (!draft.weekEndDate ||
                          (draft.weekStartDate &&
                            draft.weekStartDate > draft.weekEndDate))
                          ? 'border-rose-400 bg-rose-50/40'
                          : validation.warnings.length > 0
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-slate-300'
                      }`}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.extendToSunday)}
                      onChange={(e) => handleToggleExtendToSunday(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <span>
                      {isMondayStart
                        ? 'Extend to Sunday'
                        : 'Include Sunday daily logs'}
                    </span>
                  </label>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    Diagram Historical Trace Date
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {draft.disableDiagramDateTrace
                      ? 'Disabled — prints live current progress on the diagram.'
                      : `Traces 2D/3D diagrams as of ${
                          draft.diagramAsOfDate?.trim() ||
                          draft.weekEndDate ||
                          'Week End Date'
                        } using checklist stage dates.`}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Weekly report diagram snapshot date"
                    disabled={Boolean(draft.disableDiagramDateTrace)}
                    value={draft.diagramAsOfDate ?? ''}
                    onChange={(e) =>
                      patchDraft({
                        diagramAsOfDate: e.target.value,
                        disableDiagramDateTrace: false,
                      })
                    }
                    className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 disabled:opacity-50"
                  />
                  {draft.diagramAsOfDate && !draft.disableDiagramDateTrace && (
                    <button
                      type="button"
                      onClick={() => patchDraft({ diagramAsOfDate: '' })}
                      className="h-8 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      Use Week End
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.disableDiagramDateTrace)}
                      onChange={(e) =>
                        patchDraft({ disableDiagramDateTrace: e.target.checked })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                    <span>Show live current diagram</span>
                  </label>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Weekly Executive Summary (optional)
                  </span>
                  <textarea
                    rows={2}
                    value={draft.summaryNotes ?? ''}
                    onChange={(e) =>
                      patchDraft({ summaryNotes: e.target.value })
                    }
                    placeholder="Key accomplishments, weather impact, concrete pours, or erection milestones for the week..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <WeeklyLookaheadPlanEditor
                  days={draft.nextWeekPlanDays ?? []}
                  generalNotes={draft.nextWeekPlan ?? ''}
                  weekEndDate={draft.weekEndDate}
                  weekStartDay={effectiveWeekStartDay}
                  extendToSunday={Boolean(draft.extendToSunday)}
                  onChangeDays={(nextDays) =>
                    patchDraft({ nextWeekPlanDays: nextDays })
                  }
                  onChangeGeneralNotes={(notes) =>
                    patchDraft({ nextWeekPlan: notes })
                  }
                />
              </div>
            </div>
          </section>
          )}

          {/* Section 2: Activities for the Week (Per Day) & Project Delays */}
          {(activeSection === 'all' || activeSection === 'activities') && (
            <div
              data-testid="weekly-section-panel-activities"
              className="space-y-4"
            >
              <WeeklyActivitiesPerDayEditor
                activities={draft.activities}
                weekStartDate={draft.weekStartDate}
                weekEndDate={draft.weekEndDate}
                matchingDailyLogCount={matchingDailyLogCount}
                unlinkedSharedDailyCount={unlinkedSharedDailyActivities.length}
                dailyLogs={project.dailyLogs}
                foundations={project.foundations}
                isVerticalMast={isVerticalMast}
                verticalMastOverview={verticalMastOverview}
                onChangeActivities={(next) => patchDraft({ activities: next })}
                onSyncSharedDailyActivities={handleSyncSharedDailyActivities}
                onRequestRemoveSharedActivity={(sharedId) =>
                  setRemovedSharedActivityIds((prev) =>
                    prev.includes(sharedId) ? prev : [...prev, sharedId]
                  )
                }
                onImportAllFromDailyLogs={handleImportActivitiesOnlyFromDailyLogs}
                onImportDayFromDailyLogs={handleImportSingleDayFromDailyLogs}
              />

              <WeeklyDelaysEditor
                delayItems={draft.delayItems ?? []}
                weekStartDate={draft.weekStartDate}
                weekEndDate={draft.weekEndDate}
                matchingDailyLogDelayCount={matchingDailyLogDelayCount}
                dailyLogs={project.dailyLogs}
                foundations={project.foundations}
                isVerticalMast={isVerticalMast}
                verticalMastOverview={verticalMastOverview}
                onChangeDelayItems={(next) => patchDraft({ delayItems: next })}
                onImportDelaysFromDailyLogs={handleImportDelaysOnlyFromDailyLogs}
                onImportDayDelaysFromDailyLogs={
                  handleImportSingleDayDelaysFromDailyLogs
                }
              />
            </div>
          )}

          {/* Section 3: Material Delivery Progress (Per Foundation) */}
          {(activeSection === 'all' || activeSection === 'materials') && (
          <section
            data-testid="weekly-section-panel-materials"
            className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-sky-600" />
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    3. Material Delivery Progress (Per Foundation)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Track cement, sand, gravel, rebars, and custom materials for each foundation — only delivery progress % and remarks print on the PDF
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {precedingMaterialReport && (
                  <button
                    type="button"
                    data-testid="copy-preceding-materials-btn"
                    onClick={handleCopyMaterialsFromPrecedingWeek}
                    title={`Copy central source and per-foundation materials from Week #${precedingMaterialReport.weekNumber}`}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-sky-200 bg-sky-50/80 hover:bg-sky-100/80 text-[11px] font-semibold text-sky-700 transition cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy from Week #{precedingMaterialReport.weekNumber}</span>
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draft.showMaterialDeliveryOnPrint !== false}
                    onChange={(e) =>
                      patchDraft({ showMaterialDeliveryOnPrint: e.target.checked })
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                  />
                  <span>Show on PDF Print</span>
                </label>
              </div>
            </div>

            <div className="p-3 sm:p-4 space-y-3.5">
              <UnifiedMaterialsBoard
                foundations={project.foundations}
                pool={draft.centralMaterialPool ?? []}
                items={draft.materialDeliveryItems ?? []}
                onChange={({ pool, items }) =>
                  patchDraft({
                    centralMaterialPool: pool,
                    materialDeliveryItems: items,
                  })
                }
                syncStatusBadge={
                  isLatestOrNewReport ? 'Synced with Inventory on Save' : undefined
                }
                syncButtonLabel={
                  isLatestOrNewReport ? undefined : 'Pull Live Inventory'
                }
                onSyncFromInventory={
                  isLatestOrNewReport
                    ? undefined
                    : () => void handlePullLiveProjectInventory()
                }
              />

              {/* Material Delivery Notes / Remarks */}
              <div className="mt-4 pt-3 border-t border-slate-200">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Material Notes / Remarks (optional — shown on PDF print)
                  </span>
                  <textarea
                    rows={2}
                    value={draft.materialDeliveryNotes ?? ''}
                    onChange={(e) =>
                      patchDraft({ materialDeliveryNotes: e.target.value })
                    }
                    placeholder="Add delivery schedule notes, hauling constraints, supplier updates, or material remarks for this week..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>
          )}

          {/* Section 4: Log Hauling Progress (Felled Logs: Site -> Stockyard) */}
          {(activeSection === 'all' || activeSection === 'log_hauling') && (
            <WeeklyLogHaulingEditor
              items={draft.logHaulingItems ?? []}
              notes={draft.logHaulingNotes ?? ''}
              showOnPrint={draft.showLogHaulingOnPrint !== false}
              foundations={project.foundations}
              precedingWeekNumber={precedingLogHaulingReport?.weekNumber ?? null}
              onChangeItems={(next) => patchDraft({ logHaulingItems: next })}
              onChangeNotes={(notes) => patchDraft({ logHaulingNotes: notes })}
              onChangeShowOnPrint={(show) =>
                patchDraft({ showLogHaulingOnPrint: show })
              }
              onCopyFromPrecedingWeek={handleCopyLogHaulingFromPrecedingWeek}
            />
          )}

          {/* Section 5: Weekly Documentation & Photos */}
          {(activeSection === 'all' || activeSection === 'photos') && (
          <section
            data-testid="weekly-section-panel-photos"
            className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-sky-600" />
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    5. Weekly Site Documentation
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Attach site progress photos with captions, dates, and locations — printed directly on the weekly report
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unlinkedSharedDailyPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncSharedDailyPhotos}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition cursor-pointer"
                    title="Link shared photos from matching Daily Logs without duplicating R2 images"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      Sync Daily Photos ({unlinkedSharedDailyPhotos.length})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPhotoPickerOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 hover:text-sky-700 transition cursor-pointer"
                  title="Reuse an existing Daily Log or Project photo without re-uploading to R2"
                >
                  <Link2 className="w-3.5 h-3.5 text-sky-600" />
                  <span>Link Existing Photo</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddDocRow}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Documentation</span>
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4">
              <datalist id="weekly-doc-location-options">
                {DEFAULT_ACTIVITY_ROUTE_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
                {customActivityLocations.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
                {project.foundations.map((f) => (
                  <option key={f.id} value={f.id} />
                ))}
                {isLidarProject &&
                  lidarLocations.map((loc) => (
                    <option key={loc.id} value={loc.id} />
                  ))}
                {isVerticalMast &&
                  verticalMastOverview &&
                  verticalMastOverview.vm.guyLayers.map((g) => (
                    <option key={g.id} value={g.id} />
                  ))}
                {isVerticalMast &&
                  verticalMastOverview &&
                  verticalMastOverview.vm.sections.map((s) => (
                    <option key={s.id} value={s.id} />
                  ))}
              </datalist>

              {draft.documentationItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
                  <Camera className="w-6 h-6 text-slate-400 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700">
                    No weekly documentation added yet
                  </div>
                  <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                    Upload site photos directly or use &ldquo;Import from Daily Logs&rdquo; above to pull photos from this week&apos;s daily logs.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddDocRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-xs font-semibold text-sky-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Documentation Photo</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {draft.documentationItems.map((doc, idx) => {
                    const isUploading = uploadingDocId === doc.id;
                    const scope = resolveWeeklyDocumentationScope(doc);
                    const matchingDailyLogs = doc.date
                      ? findMatchingDailyLogsForDate(project.dailyLogs, doc.date)
                      : [];
                    const canMoveToDailyOnly = matchingDailyLogs.length > 0;
                    const scopeOptions: ReadonlyArray<{
                      value: DocumentationPhotoScope;
                      label: string;
                      shortLabel: string;
                    }> = [
                      {
                        value: 'shared',
                        label: 'Shared (Daily + Weekly)',
                        shortLabel: 'Shared',
                      },
                      {
                        value: 'weekly_only',
                        label: 'Weekly Report Only',
                        shortLabel: 'Weekly Only',
                      },
                      {
                        value: 'daily_only',
                        label: 'Daily Log Only',
                        shortLabel: 'Daily Only',
                      },
                    ];
                    return (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Documentation #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRemoveDocRow(idx)}
                            aria-label={`Remove documentation item ${idx + 1}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                          {/* Photo Column */}
                          <div className="sm:col-span-5 space-y-1.5">
                            {doc.photoDataUrl ? (
                              <div className="space-y-1.5">
                                <div className="h-36 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 overflow-hidden">
                                  <img
                                    src={doc.photoDataUrl}
                                    alt={
                                      doc.description ||
                                      doc.photoName ||
                                      `Weekly photo ${idx + 1}`
                                    }
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[10.5px] font-semibold text-slate-700 cursor-pointer">
                                    <ImagePlus className="w-3 h-3 text-sky-600" />
                                    <span>Replace</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) =>
                                        void handleUploadDocPhoto(doc.id, e)
                                      }
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateDocRow(idx, {
                                        photoDataUrl: undefined,
                                        photoName: undefined,
                                      })
                                    }
                                    className="px-2 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[10.5px] font-semibold text-rose-700 cursor-pointer"
                                  >
                                    Clear Photo
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label className="h-36 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-sky-50/60 hover:border-sky-300 p-3 text-center cursor-pointer transition">
                                {isUploading ? (
                                  <>
                                    <Loader2 className="w-5 h-5 text-sky-600 animate-spin" />
                                    <span className="text-[11px] font-semibold text-slate-600">
                                      Processing...
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <ImagePlus className="w-5 h-5 text-sky-600" />
                                    <span className="text-[11px] font-semibold text-sky-700">
                                      Upload Site Photo
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      JPG / PNG auto-resized
                                    </span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  aria-label={`Upload photo for documentation ${idx + 1}`}
                                  onChange={(e) =>
                                    void handleUploadDocPhoto(doc.id, e)
                                  }
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>

                          {/* Metadata & Caption Column */}
                          <div className="sm:col-span-7 space-y-2 text-xs">
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">
                                  Date
                                </span>
                                <input
                                  type="date"
                                  value={doc.date ?? ''}
                                  onChange={(e) =>
                                    handleUpdateDocRow(idx, {
                                      date: e.target.value,
                                    })
                                  }
                                  className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none"
                                />
                              </label>

                              <label className="block space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">
                                  Location
                                </span>
                                <input
                                  type="text"
                                  list="weekly-doc-location-options"
                                  value={doc.location ?? ''}
                                  onChange={(e) =>
                                    handleUpdateDocRow(idx, {
                                      location: e.target.value,
                                    })
                                  }
                                  placeholder="e.g. I-A1, PF-0"
                                  className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none"
                                />
                              </label>
                            </div>

                            <label className="block space-y-0.5">
                              <span className="text-[10px] font-bold uppercase text-slate-500">
                                Caption / Description
                              </span>
                              <textarea
                                rows={2}
                                value={doc.description}
                                onChange={(e) =>
                                  handleUpdateDocRow(idx, {
                                    description: e.target.value,
                                  })
                                }
                                placeholder="Describe what is shown in the documentation..."
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                              />
                            </label>

                            <label className="block space-y-0.5">
                              <span className="text-[10px] font-bold uppercase text-slate-500">
                                Remarks (optional)
                              </span>
                              <input
                                type="text"
                                value={doc.remarks ?? ''}
                                onChange={(e) =>
                                  handleUpdateDocRow(idx, {
                                    remarks: e.target.value,
                                  })
                                }
                                placeholder="QA/QC note, slump result, or witness remark"
                                className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                              />
                            </label>

                            {/* Visibility / Sharing Scope Control */}
                            <div className="pt-1 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <div
                                  className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[10px] font-semibold"
                                  role="group"
                                  aria-label={`Weekly photo sharing scope ${idx + 1}`}
                                >
                                  {scopeOptions.map((opt) => {
                                    const disabled =
                                      opt.value === 'daily_only' &&
                                      !canMoveToDailyOnly;
                                    const active = scope === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        disabled={disabled}
                                        title={
                                          disabled
                                            ? `No Daily Log exists for ${doc.date || 'this date'} yet. Create that Daily Log first or keep Shared.`
                                            : opt.label
                                        }
                                        onClick={() =>
                                          handleUpdateDocRow(idx, {
                                            shareScope: opt.value,
                                          })
                                        }
                                        className={`px-2 py-0.5 rounded transition ${
                                          active
                                            ? opt.value === 'shared'
                                              ? 'bg-emerald-600 text-white shadow-2xs'
                                              : opt.value === 'daily_only'
                                                ? 'bg-slate-800 text-white shadow-2xs'
                                                : 'bg-indigo-600 text-white shadow-2xs'
                                            : disabled
                                              ? 'text-slate-300 cursor-not-allowed'
                                              : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                                        }`}
                                      >
                                        {opt.shortLabel}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div className="text-[10px] font-medium text-slate-500">
                                {scope === 'shared' ? (
                                  matchingDailyLogs.length > 0 ? (
                                    <span className="text-emerald-700 font-semibold">
                                      Linked to Day #{matchingDailyLogs[0].dayNumber} ({matchingDailyLogs[0].date})
                                    </span>
                                  ) : doc.date ? (
                                    <span className="text-sky-700">
                                      Auto-links when Daily Log for {doc.date} is created
                                    </span>
                                  ) : (
                                    <span>Set a date to link with a Daily Log</span>
                                  )
                                ) : scope === 'weekly_only' ? (
                                  <span>Limited to Weekly Report</span>
                                ) : (
                                  <span className="text-slate-700 font-semibold">
                                    Moves to Day #{matchingDailyLogs[0]?.dayNumber} on Save
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
          )}

          {/* Step Navigation between Sections (shown when focusing a single section) */}
          {activeSection !== 'all' && (() => {
            const idx = WEEKLY_SECTION_ORDER.indexOf(activeSection);
            const labels: Record<Exclude<WeeklyReportSectionTab, 'all'>, string> = {
              details: '1. Week & Plan',
              activities: '2. Activities & Delays',
              materials: '3. Materials',
              log_hauling: '4. Log Hauling',
              photos: '5. Photos',
            };
            const prevId = idx > 0 ? WEEKLY_SECTION_ORDER[idx - 1] : null;
            const nextId =
              idx >= 0 && idx < WEEKLY_SECTION_ORDER.length - 1
                ? WEEKLY_SECTION_ORDER[idx + 1]
                : null;
            return (
              <div className="flex items-center justify-between gap-2">
                {prevId ? (
                  <button
                    type="button"
                    data-testid="weekly-section-prev-btn"
                    onClick={() => setActiveSection(prevId)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{labels[prevId]}</span>
                  </button>
                ) : (
                  <span />
                )}
                {nextId && (
                  <button
                    type="button"
                    data-testid="weekly-section-next-btn"
                    onClick={() => setActiveSection(nextId)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 transition cursor-pointer"
                  >
                    <span>Next: {labels[nextId]}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })()}

          {/* Bottom Save Action Bar */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <span className="font-bold text-slate-900">
                Week #{draft.weekNumber || '—'}
              </span>{' '}
              · {formatWeekRangeLabel(draft.weekStartDate, draft.weekEndDate)}
              {selectedSavedReport ? (
                <span className="ml-2 text-[11px] font-medium text-emerald-700">
                  {isSyncingSave
                    ? '· Syncing to server...'
                    : isDirty
                      ? '· Unsaved edits'
                      : '· Saved'}
                </span>
              ) : (
                <span className="ml-2 text-[11px] font-medium text-amber-700">
                  · Unsaved draft
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => persistCurrentDraft(true)}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-white text-xs font-semibold shadow-xs transition cursor-pointer ${
                  validation.valid
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {isSyncingSave ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {isSyncingSave
                    ? 'Saving...'
                    : selectedSavedReport
                      ? 'Save Changes'
                      : 'Save Week'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleOpenPrintModal}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          {/* Saved Weekly Reports History List (collapsible to keep mobile uncluttered) */}
          {sortedReports.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
              <button
                type="button"
                data-testid="toggle-saved-weekly-history"
                onClick={() => setShowSavedHistory((prev) => !prev)}
                aria-expanded={showSavedHistory}
                className="w-full px-4 py-2.5 bg-slate-50/80 hover:bg-slate-100/80 flex items-center justify-between gap-2 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 truncate">
                    Saved Weekly Progress Reports ({sortedReports.length})
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 shrink-0">
                  <span>{showSavedHistory ? 'Hide' : 'Show'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showSavedHistory ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>
              {showSavedHistory && (
              <div className="divide-y divide-slate-100 border-t border-slate-200">
                {sortedReports.map((item) => {
                  const itemStats = computeWeeklyActivityStats(item.activities);
                  const active = item.id === selectedReportId;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs transition ${
                        active ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectSavedReport(item.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            Week #{item.weekNumber}
                          </span>
                          <span className="font-medium text-slate-700 truncate">
                            {item.title?.trim() ||
                              `Week ${item.weekNumber} Progress Report`}
                          </span>
                          {active && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Editing
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {formatDateWithWeekday(item.weekStartDate)} –{' '}
                          {formatDateWithWeekday(item.weekEndDate)} ·{' '}
                          {itemStats.completed}/{itemStats.total} activities
                          completed · {item.documentationItems.length} photo
                          {item.documentationItems.length === 1 ? '' : 's'}
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.id === selectedReportId) {
                              handleOpenPrintModal();
                            } else {
                              void handleSelectSavedReport(item.id).then(() => {
                                setWeeklyReportPrintId(item.id);
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-300 text-[11px] font-semibold text-slate-700 hover:text-sky-700 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </section>
          )}
        </div>
      )}
      <ProjectPhotoPickerModal
        open={photoPickerOpen}
        project={project}
        title={`Link Photo to Week #${draft.weekNumber} (${draft.weekStartDate} – ${draft.weekEndDate})`}
        contextKind="weekly_report"
        targetDate={draft.weekEndDate || draft.weekStartDate}
        weekStartDate={draft.weekStartDate}
        weekEndDate={draft.weekEndDate}
        extendToSunday={Boolean(draft.extendToSunday)}
        onClose={() => setPhotoPickerOpen(false)}
        onSelect={(picked) => {
          const newDoc: WeeklyReportDocumentationItem = {
            id: `wdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sharedPhotoId: picked.sharedPhotoId,
            shareScope: 'shared',
            sourceDriveFileId: picked.sourceDriveFileId,
            photoDataUrl: picked.photoDataUrl,
            photoName: picked.photoName,
            date: picked.date || draft.weekEndDate || draft.weekStartDate,
            location: picked.location || '',
            description: picked.description || '',
            remarks: picked.remarks || '',
          };
          const existingIdx = draft.documentationItems.findIndex(
            (d) =>
              (newDoc.sharedPhotoId &&
                d.sharedPhotoId === newDoc.sharedPhotoId) ||
              (d.photoDataUrl && d.photoDataUrl === newDoc.photoDataUrl)
          );
          if (existingIdx >= 0) {
            patchDraft({
              documentationItems: draft.documentationItems.map((d, i) =>
                i === existingIdx ? { ...d, ...newDoc, id: d.id } : d
              ),
            });
            return;
          }
          patchDraft({
            documentationItems: [...draft.documentationItems, newDoc],
          });
        }}
      />
    </div>
  );
}
