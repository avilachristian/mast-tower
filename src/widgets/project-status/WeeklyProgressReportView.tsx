import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  CalendarRange,
  Camera,
  Check,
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
  Loader2,
  Package,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  Trees,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import { FOUNDATION_SPECS } from '@/entities/project/mast2Baseline';
import type {
  MastProjectState,
  WeekStartDay,
  WeeklyProgressReportEntry,
  WeeklyReportCentralMaterialPoolItem,
  WeeklyReportDocumentationItem,
  WeeklyReportMaterialDeliveryItem,
} from '@/entities/project/types';
import { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  WEEK_START_DAY_OPTIONS,
  adjustWeekDatesOnStartDayChange,
  allocateFoundationFromCentralPool,
  allocateMaterialFromCentralPool,
  buildCentralMaterialPoolFromProject,
  buildDefaultCentralMaterialPool,
  buildFoundationStandardMaterials,
  cloneWeeklyReportLogHaulingConfiguration,
  cloneWeeklyReportMaterialConfiguration,
  collectActivitiesForDateFromDailyLogs,
  collectDelaysForDateFromDailyLogs,
  collectWeeklyEntriesFromDailyLogs,
  computeCentralMaterialPoolBalances,
  computeMaterialDeliveryPct,
  computeWeeklyActivityStats,
  computeWeeklyLogHaulingSummary,
  computeWeeklyMaterialDeliverySummary,
  createDefaultWeeklyReportDraft,
  createEmptyCentralMaterialPoolItem,
  createEmptyWeeklyDocumentation,
  createEmptyWeeklyMaterialDelivery,
  findMatchingCentralPoolItem,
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
  groupWeeklyMaterialsByFoundation,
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
  type WeeklyFoundationMaterialGroup,
} from '@/entities/project/weeklyReport';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { usePwaStore } from '@/shared/pwa/pwaManager';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore, type MastSelectionTarget } from '@/shared/state/uiStore';
import { syncSingleProjectToCloud } from '@/shared/storage/cloudSync';
import { WeeklyActivitiesPerDayEditor } from './WeeklyActivitiesPerDayEditor';
import { WeeklyCentralMaterialPoolCard } from './WeeklyCentralMaterialPoolCard';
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
  const verticalMastOverview = useMemo(
    () => (isVerticalMast ? buildVerticalMastOverviewData(project) : null),
    [isVerticalMast, project]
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
  const [selectedMaterialFoundation, setSelectedMaterialFoundation] =
    useState<string>('__all__');
  const [customMaterialRowIds, setCustomMaterialRowIds] = useState<
    Record<string, boolean>
  >({});
  const validationBannerRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef({ activeProjectId, selectedReportId });
  sessionRef.current = { activeProjectId, selectedReportId };

  // Reset editor selection cleanly when switching active projects
  useEffect(() => {
    const latest = sortWeeklyReportsNewestFirst(project.weeklyReports)[0] ?? null;
    setSelectedReportId(latest?.id ?? null);
    setExplicitNewDraft(false);
    setSelectedMaterialFoundation('__all__');
    setCustomMaterialRowIds({});
    setUploadingDocId(null);
    setIsSyncingSave(false);
    setDraft(latest ? toDraft(latest) : createDefaultWeeklyReportDraft(project));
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

  const stats = useMemo(
    () => computeWeeklyActivityStats(draft.activities),
    [draft.activities]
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

  const materialGroupsAll = useMemo(
    () =>
      groupWeeklyMaterialsByFoundation(
        draft.materialDeliveryItems,
        project.foundations,
        { includeEmpty: true }
      ),
    [draft.materialDeliveryItems, project.foundations]
  );

  const centralPool = draft.centralMaterialPool ?? [];

  const centralPoolBalances = useMemo(
    () =>
      computeCentralMaterialPoolBalances(
        draft.centralMaterialPool,
        draft.materialDeliveryItems
      ),
    [draft.centralMaterialPool, draft.materialDeliveryItems]
  );

  const centralPoolBalanceById = useMemo(
    () => new Map(centralPoolBalances.map((b) => [b.poolItem.id, b])),
    [centralPoolBalances]
  );

  const namedCentralPool = useMemo(
    () => centralPool.filter((p) => p.materialName.trim().length > 0),
    [centralPool]
  );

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

  const foundationMaterialStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; pct: number }>();
    for (const group of materialGroupsAll) {
      map.set(group.foundationId, {
        count: group.summary.itemCount,
        pct: group.summary.overallDeliveryPct,
      });
    }
    return map;
  }, [materialGroupsAll]);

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

  const locationOptions = useMemo(() => {
    const known = new Set<string>();
    if (isVerticalMast && verticalMastOverview) {
      verticalMastOverview.vm.guyLayers.forEach((g) => known.add(g.id));
      verticalMastOverview.vm.sections.forEach((s) => known.add(s.id));
    }
    project.foundations.forEach((f) => known.add(f.id));
    return known;
  }, [isVerticalMast, verticalMastOverview, project.foundations]);

  const livePreviewEntry = useMemo<WeeklyProgressReportEntry>(
    () => ({
      id: selectedReportId ?? 'draft-preview',
      ...draft,
      createdAt: selectedSavedReport?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [selectedReportId, draft, selectedSavedReport]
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
    setSelectedMaterialFoundation('__all__');
    setCustomMaterialRowIds({});
    setDraft(nextDraft);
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
    setSelectedMaterialFoundation('__all__');
    setCustomMaterialRowIds({});
    setDraft(toDraft(found));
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
    setSelectedMaterialFoundation('__all__');
    setCustomMaterialRowIds({});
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
        draft.activities.filter(
          (a) =>
            a.description.trim().length > 0 || (a.remarks ?? '').trim().length > 0
        )
      ).flatMap((g) => g.items),
      delayItems: normalizeWeeklyDelayItems(draft.delayItems),
      centralMaterialPool: cleanedCentralPool,
      materialDeliveryItems: cleanedMaterialItems,
      logHaulingItems: normalizeWeeklyLogHaulingItems(draft.logHaulingItems),
      documentationItems: draft.documentationItems.filter(
        (d) =>
          Boolean(d.photoDataUrl) ||
          d.description.trim().length > 0 ||
          (d.remarks ?? '').trim().length > 0
      ),
    };

    let savedId: string;
    if (selectedReportId && selectedSavedReport) {
      updateWeeklyReport(selectedReportId, cleanedPayload);
      savedId = selectedReportId;
    } else {
      savedId = addWeeklyReport(cleanedPayload);
      setSelectedReportId(savedId);
      setExplicitNewDraft(false);
    }

    setDraft({
      ...cleanedPayload,
    });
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

    const existingDocKeys = new Set(
      draft.documentationItems.map(
        (d) => `${d.photoDataUrl ?? ''}::${d.description.trim().toLowerCase()}`
      )
    );
    const newDocs = imported.documentationItems.filter((d) => {
      const key = `${d.photoDataUrl ?? ''}::${d.description.trim().toLowerCase()}`;
      if (existingDocKeys.has(key)) return false;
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

  // Central sitewide material pool handlers
  const handleAddCentralPoolItem = () => {
    patchDraft({
      centralMaterialPool: [
        ...(draft.centralMaterialPool ?? []),
        createEmptyCentralMaterialPoolItem('', 'bags'),
      ],
    });
  };

  const handleAddStandardCentralPool = () => {
    const existing = draft.centralMaterialPool ?? [];
    const existingNames = new Set(
      existing.map((p) => p.materialName.trim().toLowerCase())
    );
    const toAdd = buildDefaultCentralMaterialPool().filter(
      (p) => !existingNames.has(p.materialName.trim().toLowerCase())
    );
    if (toAdd.length === 0) {
      pushToast({
        tone: 'info',
        message:
          'Standard sitewide materials (Cement, Sand, Gravel, Rebars) are already in the central source.',
      });
      return;
    }
    patchDraft({
      centralMaterialPool: [...existing, ...toAdd],
    });
    pushToast({
      tone: 'success',
      message: `Added ${toAdd.length} standard sitewide ${toAdd.length === 1 ? 'material' : 'materials'} to the central source.`,
    });
  };

  const handleUpdateCentralPoolItem = (
    id: string,
    patch: Partial<WeeklyReportCentralMaterialPoolItem>
  ) => {
    const prevPool = draft.centralMaterialPool ?? [];
    const nextPool = prevPool.map((p) => (p.id === id ? { ...p, ...patch } : p));
    const syncedItems =
      patch.materialName !== undefined || patch.unit !== undefined
        ? (draft.materialDeliveryItems ?? []).map((m) => {
            const isLinkedToPool =
              m.sourceMaterialId === id ||
              (Boolean(m.foundationId?.trim()) &&
                findMatchingCentralPoolItem(m, prevPool)?.id === id);
            return isLinkedToPool
              ? {
                  ...m,
                  sourceMaterialId: id,
                  ...(patch.materialName !== undefined
                    ? { materialName: patch.materialName }
                    : {}),
                  ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
                }
              : m;
          })
        : draft.materialDeliveryItems;

    patchDraft({
      centralMaterialPool: nextPool,
      ...(syncedItems !== draft.materialDeliveryItems
        ? { materialDeliveryItems: syncedItems }
        : {}),
    });
  };

  const handleRemoveCentralPoolItem = (id: string) => {
    patchDraft({
      centralMaterialPool: (draft.centralMaterialPool ?? []).filter(
        (p) => p.id !== id
      ),
      materialDeliveryItems: (draft.materialDeliveryItems ?? []).map((m) =>
        m.sourceMaterialId === id ? { ...m, sourceMaterialId: undefined } : m
      ),
    });
  };

  const handleImportProjectMaterials = () => {
    const imported = buildCentralMaterialPoolFromProject(project);
    if (imported.length === 0) {
      pushToast({
        tone: 'info',
        message: 'No project materials configured in Hauling & Inventory yet.',
      });
      return;
    }
    const existing = (draft.centralMaterialPool ?? []).filter(
      (p) =>
        p.materialName.trim().length > 0 ||
        (Number(p.stockyardQty) || 0) > 0 ||
        (Number(p.siteQty) || 0) > 0
    );
    const byName = new Map(
      existing.map((p) => [p.materialName.trim().toLowerCase(), p])
    );
    const merged: WeeklyReportCentralMaterialPoolItem[] = [...existing];
    let updatedCount = 0;
    let addedCount = 0;
    for (const imp of imported) {
      const key = imp.materialName.trim().toLowerCase();
      const found = byName.get(key);
      if (found) {
        const idx = merged.findIndex((p) => p.id === found.id);
        if (idx !== -1) {
          merged[idx] = {
            ...found,
            unit: imp.unit || found.unit,
            estimatedRequiredQty: imp.estimatedRequiredQty,
            stockyardQty: imp.stockyardQty,
            siteQty: imp.siteQty,
          };
          updatedCount += 1;
        }
      } else {
        merged.push(imp);
        addedCount += 1;
      }
    }
    patchDraft({ centralMaterialPool: merged });
    pushToast({
      tone: 'success',
      message:
        addedCount > 0 && updatedCount > 0
          ? `Added ${addedCount} and refreshed ${updatedCount} sitewide materials in the central source.`
          : addedCount > 0
            ? `Loaded ${addedCount} sitewide ${addedCount === 1 ? 'material' : 'materials'} from Hauling & Inventory into the central source.`
            : `Refreshed ${updatedCount} sitewide ${updatedCount === 1 ? 'material' : 'materials'} from Hauling & Inventory.`,
    });
  };

  // Material delivery row handlers (per-foundation aware)
  const handleAddMaterialRow = (targetFoundationId?: string) => {
    let resolvedFoundationId: string | undefined;
    if (targetFoundationId !== undefined) {
      resolvedFoundationId = targetFoundationId.trim() || undefined;
    } else if (
      selectedMaterialFoundation !== '__all__' &&
      selectedMaterialFoundation !== '__general__'
    ) {
      resolvedFoundationId = selectedMaterialFoundation;
    } else if (
      selectedMaterialFoundation === '__all__' &&
      project.foundations.length > 0
    ) {
      resolvedFoundationId = project.foundations[0].id;
      setSelectedMaterialFoundation(project.foundations[0].id);
    } else {
      resolvedFoundationId = undefined;
    }

    patchDraft({
      materialDeliveryItems: [
        ...(draft.materialDeliveryItems ?? []),
        createEmptyWeeklyMaterialDelivery('', 'bags', resolvedFoundationId),
      ],
    });
  };

  const handleAddFoundationMaterialFromPool = (
    foundationId: string,
    poolItem: WeeklyReportCentralMaterialPoolItem
  ) => {
    patchDraft({
      materialDeliveryItems: [
        ...(draft.materialDeliveryItems ?? []),
        createEmptyWeeklyMaterialDelivery(
          poolItem.materialName,
          poolItem.unit || 'bags',
          foundationId,
          poolItem.id
        ),
      ],
    });
  };

  const handleAddStandardFoundationMaterials = (foundationId: string) => {
    const foundation = project.foundations.find((f) => f.id === foundationId);
    if (!foundation) return;
    const pool = draft.centralMaterialPool ?? [];
    const standard = buildFoundationStandardMaterials(foundation, pool);
    const existing = draft.materialDeliveryItems ?? [];
    const existingPadItems = existing.filter(
      (m) => (m.foundationId?.trim() || '') === foundationId
    );
    const existingForPadNames = new Set(
      existingPadItems.map((m) => m.materialName.trim().toLowerCase())
    );
    const existingForPadPoolIds = new Set(
      existingPadItems
        .map((m) => findMatchingCentralPoolItem(m, pool)?.id)
        .filter((id): id is string => Boolean(id))
    );
    const toAdd = standard.filter((m) => {
      if (m.sourceMaterialId && existingForPadPoolIds.has(m.sourceMaterialId)) {
        return false;
      }
      return !existingForPadNames.has(m.materialName.trim().toLowerCase());
    });
    if (toAdd.length === 0) {
      pushToast({
        tone: 'info',
        message: `Standard materials (Cement, Sand, Gravel, Rebars) are already added for ${foundationId}.`,
      });
      return;
    }
    patchDraft({
      materialDeliveryItems: [...existing, ...toAdd],
    });
    pushToast({
      tone: 'success',
      message: `Added ${toAdd.length} standard ${toAdd.length === 1 ? 'material' : 'materials'} for ${foundationId}.`,
    });
  };

  const handleSelectCentralSourceForRow = (rowId: string, value: string) => {
    if (value === '__custom__') {
      setCustomMaterialRowIds((prev) => ({ ...prev, [rowId]: true }));
      handleUpdateMaterialById(rowId, {
        sourceMaterialId: undefined,
      });
      return;
    }
    if (!value) return;
    const poolItem = (draft.centralMaterialPool ?? []).find(
      (p) => p.id === value
    );
    if (!poolItem) return;
    setCustomMaterialRowIds((prev) => {
      if (!prev[rowId]) return prev;
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    handleUpdateMaterialById(rowId, {
      sourceMaterialId: poolItem.id,
      materialName: poolItem.materialName,
      unit: poolItem.unit || 'bags',
    });
  };

  const handleFillSingleMaterialFromCentral = (
    rowId: string,
    foundationLabel: string
  ) => {
    const res = allocateMaterialFromCentralPool(
      draft.materialDeliveryItems ?? [],
      draft.centralMaterialPool ?? [],
      rowId
    );

    if (res.filledQty > 0) {
      patchDraft({ materialDeliveryItems: res.items });
    }

    const unitSuffix = res.unit ? ` ${res.unit}` : '';
    const matLabel = res.poolMaterialName || 'material';
    if (res.status === 'filled') {
      pushToast({
        tone: 'success',
        message: `Filled ${res.filledQty.toLocaleString()}${unitSuffix} of ${matLabel} for ${foundationLabel} from central source (${res.freeAfter.toLocaleString()}${unitSuffix} free left).`,
      });
    } else if (res.status === 'partial') {
      pushToast({
        tone: 'warning',
        message: `Partially filled ${res.filledQty.toLocaleString()}${unitSuffix} of ${matLabel} for ${foundationLabel} — central source is now exhausted (${res.remainingNeeded.toLocaleString()}${unitSuffix} still needed).`,
      });
    } else if (res.status === 'no_free_stock') {
      pushToast({
        tone: 'warning',
        message: `No free unused ${matLabel} left in the Central Sitewide Source.`,
      });
    } else if (res.status === 'no_source') {
      pushToast({
        tone: 'info',
        message:
          'Add a matching material to the Central Sitewide Material Source above first.',
      });
    } else if (res.status === 'no_required_qty') {
      pushToast({
        tone: 'info',
        message: 'Enter a Required Qty above 0 before filling from the central source.',
      });
    } else if (res.status === 'already_full') {
      pushToast({
        tone: 'info',
        message: `On-site quantity already meets the required amount for ${foundationLabel}.`,
      });
    }
  };

  const handleFillFoundationFromCentral = (foundationId: string) => {
    const res = allocateFoundationFromCentralPool(
      draft.materialDeliveryItems ?? [],
      draft.centralMaterialPool ?? [],
      foundationId
    );
    if (res.totalFilledQty > 0) {
      patchDraft({ materialDeliveryItems: res.items });
      const parts: string[] = [];
      if (res.filledCount > 0) {
        parts.push(
          `${res.filledCount} filled to 100%`
        );
      }
      if (res.partialCount > 0) {
        parts.push(`${res.partialCount} partial (pool reached 0)`);
      }
      if (res.noFreeStockCount > 0) {
        parts.push(`${res.noFreeStockCount} skipped (0 free in central source)`);
      }
      pushToast({
        tone: res.partialCount > 0 || res.noFreeStockCount > 0 ? 'warning' : 'success',
        message: `Filled ${foundationId} from central source: ${parts.join(', ')}.`,
      });
      return;
    }

    if (res.noFreeStockCount > 0) {
      pushToast({
        tone: 'warning',
        message: `No free unused stock left in the Central Sitewide Source for ${foundationId}'s materials.`,
      });
    } else if (res.noSourceCount > 0) {
      pushToast({
        tone: 'info',
        message: `No matching materials found in the Central Sitewide Material Source for ${foundationId}.`,
      });
    } else if (res.noRequiredQtyCount > 0 && res.alreadyFullCount === 0) {
      pushToast({
        tone: 'info',
        message: `Enter Required Qty values for ${foundationId} before filling from the central source.`,
      });
    } else {
      pushToast({
        tone: 'info',
        message: `All materials for ${foundationId} are already filled to their required quantities.`,
      });
    }
  };

  const handleUpdateMaterialById = (
    id: string,
    patch: Partial<WeeklyReportMaterialDeliveryItem>
  ) => {
    patchDraft({
      materialDeliveryItems: (draft.materialDeliveryItems ?? []).map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  };

  const handleRemoveMaterialById = (id: string) => {
    patchDraft({
      materialDeliveryItems: (draft.materialDeliveryItems ?? []).filter(
        (row) => row.id !== id
      ),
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

  const handleRemoveDocRow = (idx: number) => {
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
    (d) => Boolean(d.photoDataUrl) || d.description.trim().length > 0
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
              className="h-9 rounded-lg border border-slate-300 bg-slate-50 hover:bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none cursor-pointer max-w-[260px]"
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
        <div className="max-w-6xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <WeeklyProgressReportSheet
            project={project}
            report={livePreviewEntry}
            onSelectFoundation={onSelectFoundation}
            onSelectMastTarget={onSelectMastTarget}
          />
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
              className="grid grid-cols-2 sm:grid-cols-5 gap-1.5"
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
                dailyLogs={project.dailyLogs}
                foundations={project.foundations}
                isVerticalMast={isVerticalMast}
                verticalMastOverview={verticalMastOverview}
                locationOptions={locationOptions}
                onChangeActivities={(next) => patchDraft({ activities: next })}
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
                locationOptions={locationOptions}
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
            <datalist id="weekly-foundation-material-suggestions">
              <option value="Portland Cement" />
              <option value="Washed Sand" />
              <option value="Crushed Gravel" />
              <option value="Rebars" />
              <option value="Tie Wire" />
              <option value="Phenolic Boards" />
              <option value="Anchor Bolts & Accessories" />
              <option value="Concrete Admixture" />
            </datalist>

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
                <button
                  type="button"
                  onClick={() => handleAddMaterialRow()}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Material</span>
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4 space-y-3.5">
              {/* Central Sitewide Material Pool */}
              <WeeklyCentralMaterialPoolCard
                pool={centralPool}
                balances={centralPoolBalances}
                onAddPoolItem={handleAddCentralPoolItem}
                onAddStandardPool={handleAddStandardCentralPool}
                onImportFromInventory={handleImportProjectMaterials}
                onUpdatePoolItem={handleUpdateCentralPoolItem}
                onRemovePoolItem={handleRemoveCentralPoolItem}
              />

              {/* Foundation Filter / Picker Strip */}
              {project.foundations.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Select Foundation to Monitor &amp; Configure Materials
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedMaterialFoundation('__all__')}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                        selectedMaterialFoundation === '__all__'
                          ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>All Configured</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                          selectedMaterialFoundation === '__all__'
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {materialGroupsAll.length}
                      </span>
                    </button>

                    {project.foundations.map((f) => {
                      const stat = foundationMaterialStatsMap.get(f.id);
                      const isSelected = selectedMaterialFoundation === f.id;
                      const pctBadgeColor = !stat
                        ? ''
                        : stat.pct >= 100
                          ? isSelected
                            ? 'bg-emerald-400/25 text-emerald-100'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : stat.pct >= 50
                            ? isSelected
                              ? 'bg-sky-400/25 text-sky-100'
                              : 'bg-sky-50 text-sky-700 border border-sky-200'
                            : isSelected
                              ? 'bg-amber-400/25 text-amber-100'
                              : 'bg-amber-50 text-amber-800 border border-amber-200';
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedMaterialFoundation(f.id)}
                          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                            isSelected
                              ? 'bg-sky-600 border-sky-600 text-white shadow-2xs'
                              : stat
                                ? 'bg-white border-slate-300 text-slate-800 hover:border-sky-400 hover:bg-sky-50/40'
                                : 'bg-slate-50/80 border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          <span>{f.id}</span>
                          {stat && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${pctBadgeColor}`}
                            >
                              {formatMaterialDeliveryPct(stat.pct)}
                            </span>
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setSelectedMaterialFoundation('__general__')}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                        selectedMaterialFoundation === '__general__'
                          ? 'bg-sky-600 border-sky-600 text-white shadow-2xs'
                          : foundationMaterialStatsMap.has('')
                            ? 'bg-white border-slate-300 text-slate-800 hover:border-sky-400'
                            : 'bg-slate-50/80 border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-white'
                      }`}
                    >
                      <span>General / Site Wide</span>
                      {foundationMaterialStatsMap.has('') && (
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                            selectedMaterialFoundation === '__general__'
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {foundationMaterialStatsMap.get('')?.count}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Active Foundation Cards */}
              {(() => {
                const groupsToDisplay: WeeklyFoundationMaterialGroup[] = (() => {
                  if (selectedMaterialFoundation === '__all__') {
                    return materialGroupsAll;
                  }
                  const targetKey =
                    selectedMaterialFoundation === '__general__'
                      ? ''
                      : selectedMaterialFoundation;
                  const existingGroup = materialGroupsAll.find(
                    (g) => g.foundationId === targetKey
                  );
                  if (existingGroup) return [existingGroup];
                  const foundationMeta = targetKey
                    ? project.foundations.find((f) => f.id === targetKey)
                    : undefined;
                  return [
                    {
                      foundationId: targetKey,
                      label: targetKey || 'General / Site Wide',
                      sublabel: foundationMeta
                        ? FOUNDATION_SPECS[foundationMeta.type]?.label
                        : undefined,
                      items: [],
                      summary: computeWeeklyMaterialDeliverySummary([]),
                    },
                  ];
                })();

                if (
                  selectedMaterialFoundation === '__all__' &&
                  groupsToDisplay.length === 0
                ) {
                  const firstPad = project.foundations[0];
                  return (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-2.5">
                      <Package className="w-6 h-6 text-slate-400 mx-auto" />
                      <div className="text-xs font-semibold text-slate-700">
                        No foundation materials configured yet
                      </div>
                      <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
                        Select any foundation above (e.g. {firstPad?.id ?? 'PF-0'}) to add cement, sand, gravel, rebars, or custom materials and monitor its delivery progress individually.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {firstPad && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMaterialFoundation(firstPad.id);
                              handleAddStandardFoundationMaterials(firstPad.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              Add Standard Materials for {firstPad.id}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddMaterialRow()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Custom Material</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleImportProjectMaterials}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-semibold cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Import from Inventory</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {groupsToDisplay.map((group) => {
                      const isRealFoundation = Boolean(
                        group.foundationId &&
                          project.foundations.some(
                            (f) => f.id === group.foundationId
                          )
                      );
                      const groupPct = group.summary.overallDeliveryPct;
                      const groupBadgeStyle =
                        groupPct >= 100
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : groupPct >= 50
                            ? 'bg-sky-50 border-sky-200 text-sky-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800';

                      return (
                        <div
                          key={group.foundationId || '__general__'}
                          data-testid={`material-group-${group.foundationId || 'general'}`}
                          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                        >
                          {/* Foundation Card Header */}
                          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-xs font-bold tracking-wide">
                                {group.label}
                              </span>
                              {group.sublabel && (
                                <span className="text-xs font-medium text-slate-600 truncate">
                                  {group.sublabel}
                                </span>
                              )}
                              {group.items.length > 0 && (
                                <span
                                  className={`px-2 py-0.5 rounded border text-[11px] font-bold tabular-nums ${groupBadgeStyle}`}
                                >
                                  {formatMaterialDeliveryPct(groupPct)} Delivered
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isRealFoundation &&
                                namedCentralPool.length > 0 &&
                                group.items.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleFillFoundationFromCentral(
                                        group.foundationId
                                      )
                                    }
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-2xs transition cursor-pointer"
                                    title="Check the Central Sitewide Source for free unused materials and fill on-site quantities for this foundation"
                                  >
                                    <ArrowDownToLine className="w-3 h-3" />
                                    <span>Fill All from Site</span>
                                  </button>
                                )}
                              {isRealFoundation && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddStandardFoundationMaterials(
                                      group.foundationId
                                    )
                                  }
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
                                  title="Add Cement, Sand, Gravel, and Rebars pre-filled with this foundation's estimated required quantities"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Standard Set</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddMaterialRow(group.foundationId)
                                }
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold transition cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Material</span>
                              </button>
                            </div>
                          </div>

                          {/* Quick-Select Central Source Chips */}
                          {isRealFoundation &&
                            namedCentralPool.length > 0 &&
                            (() => {
                              const alreadyLinkedIds = new Set(
                                group.items
                                  .map(
                                    (m) =>
                                      findMatchingCentralPoolItem(
                                        m,
                                        centralPool
                                      )?.id
                                  )
                                  .filter(Boolean)
                              );
                              const availablePoolChips = namedCentralPool.filter(
                                (p) => !alreadyLinkedIds.has(p.id)
                              );
                              if (availablePoolChips.length === 0) return null;
                              return (
                                <div className="px-3 py-1.5 bg-sky-50/45 border-b border-slate-200/80 flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500 mr-0.5">
                                    Select from Central:
                                  </span>
                                  {availablePoolChips.map((poolItem) => {
                                    const bal = centralPoolBalanceById.get(
                                      poolItem.id
                                    );
                                    const free =
                                      bal?.freeSiteQty ?? poolItem.siteQty;
                                    return (
                                      <button
                                        key={poolItem.id}
                                        type="button"
                                        onClick={() =>
                                          handleAddFoundationMaterialFromPool(
                                            group.foundationId,
                                            poolItem
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sky-200 bg-white hover:bg-sky-50 hover:border-sky-400 text-slate-800 font-semibold transition cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3 text-sky-600" />
                                        <span>{poolItem.materialName}</span>
                                        <span
                                          className={`text-[10px] font-bold tabular-nums ${
                                            free > 0
                                              ? 'text-emerald-700'
                                              : 'text-slate-400'
                                          }`}
                                        >
                                          ({free.toLocaleString()}{' '}
                                          {poolItem.unit?.trim() || 'free'})
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            })()}

                          {/* Foundation Card Body */}
                          {group.items.length === 0 ? (
                            <div className="p-4 text-center space-y-2 bg-slate-50/40">
                              <p className="text-xs text-slate-600">
                                No materials added for{' '}
                                <strong className="text-slate-900">
                                  {group.label}
                                </strong>{' '}
                                yet.
                                {isRealFoundation && namedCentralPool.length > 0
                                  ? ' Pick from the Central Source above, add the standard set, or add a custom material.'
                                  : ''}
                              </p>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {isRealFoundation && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddStandardFoundationMaterials(
                                        group.foundationId
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>
                                      Add Standard Set (Cement, Sand, Gravel, Rebars)
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddMaterialRow(group.foundationId)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Custom Material</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 sm:p-3">
                              {/* Mobile Stacked Material Cards */}
                              <div className="md:hidden space-y-2.5">
                                {group.items.map((mat, idx) => {
                                  const pct = computeMaterialDeliveryPct(
                                    mat.estimatedRequiredQty,
                                    mat.siteQty
                                  );
                                  const matchedPool = isRealFoundation
                                    ? findMatchingCentralPoolItem(
                                        mat,
                                        centralPool
                                      )
                                    : undefined;
                                  const poolBal = matchedPool
                                    ? centralPoolBalanceById.get(matchedPool.id)
                                    : undefined;
                                  const freeInPool = poolBal?.freeSiteQty ?? 0;
                                  const neededQty = Math.max(
                                    0,
                                    (Number(mat.estimatedRequiredQty) || 0) -
                                      (Number(mat.siteQty) || 0)
                                  );
                                  const isAlreadyFull =
                                    (Number(mat.estimatedRequiredQty) || 0) >
                                      0 && neededQty <= 0;
                                  const canFillNow =
                                    Boolean(matchedPool) &&
                                    neededQty > 0 &&
                                    freeInPool > 0;
                                  const useCentralSelect =
                                    isRealFoundation &&
                                    namedCentralPool.length > 0 &&
                                    !customMaterialRowIds[mat.id] &&
                                    (Boolean(mat.sourceMaterialId) ||
                                      Boolean(matchedPool) ||
                                      mat.materialName.trim() === '');

                                  return (
                                    <div
                                      key={mat.id}
                                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold text-slate-500">
                                          {group.label} · Material #{idx + 1}
                                        </span>
                                        <div className="flex items-center gap-2">
                                          <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800 tabular-nums">
                                            {formatMaterialDeliveryPct(pct)}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRemoveMaterialById(mat.id)
                                            }
                                            aria-label={`Remove ${group.label} material ${idx + 1}`}
                                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-3 gap-2">
                                        {useCentralSelect ? (
                                          <select
                                            value={matchedPool?.id ?? ''}
                                            onChange={(e) =>
                                              handleSelectCentralSourceForRow(
                                                mat.id,
                                                e.target.value
                                              )
                                            }
                                            className="col-span-2 h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                          >
                                            {!matchedPool && (
                                              <option value="">
                                                Select material from central...
                                              </option>
                                            )}
                                            {namedCentralPool.map((p) => {
                                              const b =
                                                centralPoolBalanceById.get(
                                                  p.id
                                                );
                                              const f =
                                                b?.freeSiteQty ?? p.siteQty;
                                              return (
                                                <option key={p.id} value={p.id}>
                                                  {p.materialName} (
                                                  {f.toLocaleString()}{' '}
                                                  {p.unit || ''} free)
                                                </option>
                                              );
                                            })}
                                            <option value="__custom__">
                                              + Custom material...
                                            </option>
                                          </select>
                                        ) : (
                                          <input
                                            type="text"
                                            list="weekly-foundation-material-suggestions"
                                            value={mat.materialName}
                                            onChange={(e) =>
                                              handleUpdateMaterialById(mat.id, {
                                                materialName: e.target.value,
                                                sourceMaterialId: undefined,
                                              })
                                            }
                                            placeholder="Material (e.g. Cement)"
                                            className="col-span-2 h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                          />
                                        )}
                                        <input
                                          type="text"
                                          value={mat.unit ?? ''}
                                          onChange={(e) =>
                                            handleUpdateMaterialById(mat.id, {
                                              unit: e.target.value,
                                            })
                                          }
                                          placeholder="Unit"
                                          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                                        />
                                      </div>
                                      <div className="grid grid-cols-3 gap-2">
                                        <label className="block space-y-0.5">
                                          <span className="text-[10px] font-bold uppercase text-slate-500">
                                            Est. Req
                                          </span>
                                          <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={mat.estimatedRequiredQty}
                                            onChange={(e) =>
                                              handleUpdateMaterialById(mat.id, {
                                                estimatedRequiredQty: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0
                                                ),
                                              })
                                            }
                                            className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 tabular-nums"
                                          />
                                        </label>
                                        <label className="block space-y-0.5">
                                          <span className="text-[10px] font-bold uppercase text-slate-500">
                                            Stockyard
                                          </span>
                                          <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={mat.stockyardQty}
                                            onChange={(e) =>
                                              handleUpdateMaterialById(mat.id, {
                                                stockyardQty: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0
                                                ),
                                              })
                                            }
                                            className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 tabular-nums"
                                          />
                                        </label>
                                        <label className="block space-y-0.5">
                                          <span className="text-[10px] font-bold uppercase text-slate-500">
                                            Site Qty
                                          </span>
                                          <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={mat.siteQty}
                                            onChange={(e) =>
                                              handleUpdateMaterialById(mat.id, {
                                                siteQty: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0
                                                ),
                                              })
                                            }
                                            className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-sky-900 tabular-nums"
                                          />
                                        </label>
                                      </div>
                                      {isRealFoundation &&
                                        namedCentralPool.length > 0 && (
                                          <div className="flex items-center justify-between gap-2 pt-0.5">
                                            <span className="text-[10.5px] text-slate-600 tabular-nums">
                                              {matchedPool ? (
                                                <>
                                                  Central{' '}
                                                  <strong className="text-slate-800">
                                                    {matchedPool.materialName}
                                                  </strong>
                                                  :{' '}
                                                  <strong
                                                    className={
                                                      freeInPool > 0
                                                        ? 'text-emerald-700'
                                                        : 'text-amber-700'
                                                    }
                                                  >
                                                    {freeInPool.toLocaleString()}{' '}
                                                    {matchedPool.unit || ''} free
                                                  </strong>
                                                </>
                                              ) : (
                                                <span className="text-slate-400">
                                                  Not linked to central source
                                                </span>
                                              )}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleFillSingleMaterialFromCentral(
                                                  mat.id,
                                                  group.label
                                                )
                                              }
                                              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                                canFillNow
                                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                  : isAlreadyFull
                                                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                                                    : 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200/70'
                                              }`}
                                            >
                                              {isAlreadyFull ? (
                                                <Check className="w-3 h-3" />
                                              ) : (
                                                <ArrowDownToLine className="w-3 h-3" />
                                              )}
                                              <span>
                                                {isAlreadyFull
                                                  ? 'Filled'
                                                  : 'Fill from Site'}
                                              </span>
                                            </button>
                                          </div>
                                        )}
                                      <input
                                        type="text"
                                        value={mat.remarks ?? ''}
                                        onChange={(e) =>
                                          handleUpdateMaterialById(mat.id, {
                                            remarks: e.target.value,
                                          })
                                        }
                                        placeholder="Remarks (optional)"
                                        className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"
                                      />
                                    </div>
                                  );
                                })}
                                <div className="rounded-lg border border-slate-200 bg-slate-100 p-2 flex items-center justify-between text-xs font-bold text-slate-900 tabular-nums">
                                  <span>
                                    {group.label}: Req{' '}
                                    {group.summary.totalEstimatedRequired.toLocaleString()}{' '}
                                    · Yard{' '}
                                    {group.summary.totalStockyardQty.toLocaleString()}{' '}
                                    · Site{' '}
                                    {group.summary.totalSiteQty.toLocaleString()}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px]">
                                    {formatMaterialDeliveryPct(groupPct)}
                                  </span>
                                </div>
                              </div>

                              {/* Desktop Table */}
                              <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 text-[10.5px] font-bold uppercase text-slate-500">
                                      <th className="py-1.5 pl-2 pr-1 w-8 text-center">
                                        #
                                      </th>
                                      <th className="py-1.5 px-1.5">Material</th>
                                      <th className="py-1.5 px-1.5 w-20 text-center">
                                        Unit
                                      </th>
                                      <th className="py-1.5 px-1.5 w-28 text-right">
                                        Est. Required Qty
                                      </th>
                                      <th className="py-1.5 px-1.5 w-24 text-right">
                                        Stockyard Qty
                                      </th>
                                      <th className="py-1.5 px-1.5 w-44 text-right">
                                        Site Qty
                                      </th>
                                      <th className="py-1.5 px-1.5 w-32 text-center">
                                        Delivery %
                                      </th>
                                      <th className="py-1.5 px-1.5 w-40">
                                        Remarks
                                      </th>
                                      <th className="py-1.5 pr-2 w-9 text-center" />
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {group.items.map((mat, idx) => {
                                      const pct = computeMaterialDeliveryPct(
                                        mat.estimatedRequiredQty,
                                        mat.siteQty
                                      );
                                      const barWidth = Math.min(
                                        100,
                                        Math.max(0, pct)
                                      );
                                      const barColor =
                                        pct >= 100
                                          ? 'bg-emerald-600'
                                          : pct >= 50
                                            ? 'bg-sky-600'
                                            : 'bg-amber-500';
                                      const matchedPool = isRealFoundation
                                        ? findMatchingCentralPoolItem(
                                            mat,
                                            centralPool
                                          )
                                        : undefined;
                                      const poolBal = matchedPool
                                        ? centralPoolBalanceById.get(
                                            matchedPool.id
                                          )
                                        : undefined;
                                      const freeInPool =
                                        poolBal?.freeSiteQty ?? 0;
                                      const neededQty = Math.max(
                                        0,
                                        (Number(mat.estimatedRequiredQty) ||
                                          0) - (Number(mat.siteQty) || 0)
                                      );
                                      const isAlreadyFull =
                                        (Number(mat.estimatedRequiredQty) ||
                                          0) > 0 && neededQty <= 0;
                                      const canFillNow =
                                        Boolean(matchedPool) &&
                                        neededQty > 0 &&
                                        freeInPool > 0;
                                      const showCentralSelect =
                                        isRealFoundation &&
                                        namedCentralPool.length > 0 &&
                                        !customMaterialRowIds[mat.id] &&
                                        (Boolean(mat.sourceMaterialId) ||
                                          Boolean(matchedPool) ||
                                          mat.materialName.trim() === '');

                                      return (
                                        <tr
                                          key={mat.id}
                                          className="hover:bg-slate-50/70"
                                        >
                                          <td className="py-1.5 pl-2 pr-1 text-center font-bold text-slate-400 tabular-nums">
                                            {idx + 1}
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <div className="space-y-0.5">
                                              {showCentralSelect ? (
                                                <select
                                                  aria-label={`${group.label} material selector ${idx + 1}`}
                                                  value={matchedPool?.id ?? ''}
                                                  onChange={(e) =>
                                                    handleSelectCentralSourceForRow(
                                                      mat.id,
                                                      e.target.value
                                                    )
                                                  }
                                                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none cursor-pointer"
                                                >
                                                  {!matchedPool && (
                                                    <option value="">
                                                      Select material from central...
                                                    </option>
                                                  )}
                                                  {namedCentralPool.map((p) => {
                                                    const b =
                                                      centralPoolBalanceById.get(
                                                        p.id
                                                      );
                                                    const f =
                                                      b?.freeSiteQty ??
                                                      p.siteQty;
                                                    return (
                                                      <option
                                                        key={p.id}
                                                        value={p.id}
                                                      >
                                                        {p.materialName} (
                                                        {f.toLocaleString()}{' '}
                                                        {p.unit || ''} free)
                                                      </option>
                                                    );
                                                  })}
                                                  <option value="__custom__">
                                                    + Custom material...
                                                  </option>
                                                </select>
                                              ) : (
                                                <input
                                                  type="text"
                                                  list="weekly-foundation-material-suggestions"
                                                  aria-label={`${group.label} material name ${idx + 1}`}
                                                  value={mat.materialName}
                                                  onChange={(e) =>
                                                    handleUpdateMaterialById(
                                                      mat.id,
                                                      {
                                                        materialName:
                                                          e.target.value,
                                                        sourceMaterialId:
                                                          undefined,
                                                      }
                                                    )
                                                  }
                                                  placeholder="e.g. Portland Cement, Washed Sand, Rebars"
                                                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                                />
                                              )}
                                              {isRealFoundation &&
                                                matchedPool && (
                                                  <div className="text-[10px] text-slate-500 pl-0.5 tabular-nums">
                                                    Central free:{' '}
                                                    <span
                                                      className={
                                                        freeInPool > 0
                                                          ? 'font-bold text-emerald-700'
                                                          : 'font-semibold text-amber-700'
                                                      }
                                                    >
                                                      {freeInPool.toLocaleString()}{' '}
                                                      {matchedPool.unit || ''}
                                                    </span>
                                                  </div>
                                                )}
                                            </div>
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="text"
                                              aria-label={`${group.label} unit for material ${idx + 1}`}
                                              value={mat.unit ?? ''}
                                              onChange={(e) =>
                                                handleUpdateMaterialById(
                                                  mat.id,
                                                  { unit: e.target.value }
                                                )
                                              }
                                              placeholder="bags"
                                              className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 text-center focus:border-sky-500 focus:outline-none"
                                            />
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="number"
                                              min={0}
                                              step="any"
                                              aria-label={`${group.label} estimated required quantity for material ${idx + 1}`}
                                              value={mat.estimatedRequiredQty}
                                              onChange={(e) =>
                                                handleUpdateMaterialById(
                                                  mat.id,
                                                  {
                                                    estimatedRequiredQty:
                                                      Math.max(
                                                        0,
                                                        Number(e.target.value) ||
                                                          0
                                                      ),
                                                  }
                                                )
                                              }
                                              className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none"
                                            />
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="number"
                                              min={0}
                                              step="any"
                                              aria-label={`${group.label} stockyard quantity for material ${idx + 1}`}
                                              value={mat.stockyardQty}
                                              onChange={(e) =>
                                                handleUpdateMaterialById(
                                                  mat.id,
                                                  {
                                                    stockyardQty: Math.max(
                                                      0,
                                                      Number(e.target.value) || 0
                                                    ),
                                                  }
                                                )
                                              }
                                              className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right text-slate-800 tabular-nums focus:border-sky-500 focus:outline-none"
                                            />
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <div className="flex items-center gap-1">
                                              <input
                                                type="number"
                                                min={0}
                                                step="any"
                                                aria-label={`${group.label} site quantity for material ${idx + 1}`}
                                                value={mat.siteQty}
                                                onChange={(e) =>
                                                  handleUpdateMaterialById(
                                                    mat.id,
                                                    {
                                                      siteQty: Math.max(
                                                        0,
                                                        Number(
                                                          e.target.value
                                                        ) || 0
                                                      ),
                                                    }
                                                  )
                                                }
                                                className="w-full min-w-[4.25rem] rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right font-semibold text-sky-800 tabular-nums focus:border-sky-500 focus:outline-none"
                                              />
                                              {isRealFoundation &&
                                                namedCentralPool.length > 0 && (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleFillSingleMaterialFromCentral(
                                                        mat.id,
                                                        group.label
                                                      )
                                                    }
                                                    aria-label={`Fill ${mat.materialName || `material ${idx + 1}`} for ${group.label} from central source`}
                                                    title={
                                                      matchedPool
                                                        ? isAlreadyFull
                                                          ? 'Already at 100% of required quantity'
                                                          : freeInPool > 0
                                                            ? `Fill up to ${Math.min(neededQty, freeInPool).toLocaleString()} ${matchedPool.unit || ''} from Central ${matchedPool.materialName} (${freeInPool.toLocaleString()} free)`
                                                            : `No free unused ${matchedPool.materialName} left in Central Source`
                                                        : 'No matching material in Central Sitewide Source'
                                                    }
                                                    className={`shrink-0 inline-flex items-center gap-1 h-[30px] px-2 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                                      canFillNow
                                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                                        : isAlreadyFull
                                                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100/70'
                                                          : 'bg-slate-100 border border-slate-200 text-slate-500 hover:bg-slate-200/70'
                                                    }`}
                                                  >
                                                    {isAlreadyFull ? (
                                                      <Check className="w-3 h-3" />
                                                    ) : (
                                                      <ArrowDownToLine className="w-3 h-3" />
                                                    )}
                                                    <span>Fill</span>
                                                  </button>
                                                )}
                                            </div>
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <div className="flex items-center gap-1.5">
                                              <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                                <div
                                                  className={`h-full transition-all ${barColor}`}
                                                  style={{
                                                    width: `${barWidth}%`,
                                                  }}
                                                />
                                              </div>
                                              <span className="font-bold text-[11px] text-slate-900 tabular-nums w-11 text-right">
                                                {formatMaterialDeliveryPct(pct)}
                                              </span>
                                            </div>
                                          </td>
                                          <td className="px-1.5 py-1.5">
                                            <input
                                              type="text"
                                              aria-label={`${group.label} remarks for material ${idx + 1}`}
                                              value={mat.remarks ?? ''}
                                              onChange={(e) =>
                                                handleUpdateMaterialById(
                                                  mat.id,
                                                  { remarks: e.target.value }
                                                )
                                              }
                                              placeholder="Delivery batch / note"
                                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                                            />
                                          </td>
                                          <td className="pr-2 py-1.5 text-center">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRemoveMaterialById(mat.id)
                                              }
                                              aria-label={`Remove ${group.label} material ${idx + 1}`}
                                              title="Remove material"
                                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                  <tfoot>
                                    <tr className="border-t border-slate-200 bg-slate-50/90 font-bold text-slate-900">
                                      <td
                                        colSpan={3}
                                        className="py-1.5 pl-2 pr-1.5 text-[11px] uppercase tracking-wider text-slate-600"
                                      >
                                        {group.label} Subtotal
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right tabular-nums">
                                        {group.summary.totalEstimatedRequired.toLocaleString()}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right tabular-nums">
                                        {group.summary.totalStockyardQty.toLocaleString()}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-right text-sky-900 tabular-nums">
                                        {group.summary.totalSiteQty.toLocaleString()}
                                      </td>
                                      <td className="py-1.5 px-1.5 text-center">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold tabular-nums">
                                          {formatMaterialDeliveryPct(groupPct)}
                                        </span>
                                      </td>
                                      <td
                                        colSpan={2}
                                        className="py-1.5 px-1.5 text-[10.5px] font-medium text-slate-500"
                                      >
                                        Auto: Site Qty ÷ Required
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Overall Summary Strip across all foundations */}
                    {materialSummary.itemCount > 0 && (
                      <div className="rounded-lg border border-slate-300 bg-slate-100/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div
                          data-testid="material-overall-summary"
                          className="font-bold uppercase tracking-wider text-[11px] text-slate-700"
                        >
                          Overall Site Material Delivery ({materialGroupsAll.length}{' '}
                          {materialGroupsAll.length === 1 ? 'Group' : 'Groups'} ·{' '}
                          {materialSummary.itemCount}{' '}
                          {materialSummary.itemCount === 1
                            ? 'Material'
                            : 'Materials'}
                          )
                        </div>
                        <div className="flex flex-wrap items-center gap-3 tabular-nums font-bold text-slate-900">
                          <span className="text-[11px] font-semibold text-slate-600">
                            Req:{' '}
                            <strong className="text-slate-900">
                              {materialSummary.totalEstimatedRequired.toLocaleString()}
                            </strong>
                          </span>
                          <span className="text-[11px] font-semibold text-slate-600">
                            Yard:{' '}
                            <strong className="text-slate-900">
                              {materialSummary.totalStockyardQty.toLocaleString()}
                            </strong>
                          </span>
                          <span className="text-[11px] font-semibold text-slate-600">
                            Site:{' '}
                            <strong className="text-sky-900">
                              {materialSummary.totalSiteQty.toLocaleString()}
                            </strong>
                          </span>
                          <span
                            data-testid="material-overall-pct"
                            className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[11px]"
                          >
                            {formatMaterialDeliveryPct(
                              materialSummary.overallDeliveryPct
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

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
              <button
                type="button"
                onClick={handleAddDocRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Documentation</span>
              </button>
            </div>

            <div className="p-3 sm:p-4">
              <datalist id="weekly-doc-location-options">
                {project.foundations.map((f) => (
                  <option key={f.id} value={f.id} />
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
                            onClick={() => handleRemoveDocRow(idx)}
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
    </div>
  );
}
