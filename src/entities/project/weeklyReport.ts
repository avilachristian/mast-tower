import { formatDateWithWeekday, todayLocalIso } from '../../shared/lib/dateUtils';
import { computeCentralMaterialStatuses } from './haulingInventory';
import { FOUNDATION_SPECS, resolveFoundationSpec } from './foundationSpecs';
import type {
  DailyActivityLogEntry,
  FoundationRecord,
  MastProjectState,
  WeekStartDay,
  WeeklyProgressReportEntry,
  WeeklyReportActivityItem,
  WeeklyReportActivityStatus,
  WeeklyReportDocumentationItem,
  WeeklyReportMaterialDeliveryItem,
} from './types';

export const WEEKLY_ACTIVITY_STATUS_OPTIONS: readonly WeeklyReportActivityStatus[] = [
  'Completed',
  'Ongoing',
  'Pending',
  'Delayed',
];

export const WEEK_START_DAY_OPTIONS: readonly {
  value: WeekStartDay;
  label: string;
  shortLabel: string;
  rangeHint: string;
}[] = [
  { value: 1, label: 'Monday', shortLabel: 'Mon', rangeHint: 'Mon–Sat' },
  { value: 2, label: 'Tuesday', shortLabel: 'Tue', rangeHint: 'Tue–Mon' },
  { value: 3, label: 'Wednesday', shortLabel: 'Wed', rangeHint: 'Wed–Tue' },
  { value: 4, label: 'Thursday', shortLabel: 'Thu', rangeHint: 'Thu–Wed' },
  { value: 5, label: 'Friday', shortLabel: 'Fri', rangeHint: 'Fri–Thu' },
  { value: 6, label: 'Saturday', shortLabel: 'Sat', rangeHint: 'Sat–Fri' },
  { value: 0, label: 'Sunday', shortLabel: 'Sun', rangeHint: 'Sun–Sat' },
];

const WEEKDAY_FULL_LABELS: Record<WeekStartDay, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

const WEEKDAY_SHORT_LABELS: Record<WeekStartDay, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function resolveWeekStartDay(day: number | undefined | null): WeekStartDay {
  if (typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6) {
    return day as WeekStartDay;
  }
  return 1;
}

export function getWeekdayLabel(day: WeekStartDay): string {
  return WEEKDAY_FULL_LABELS[day];
}

export function getWeekdayShortLabel(day: WeekStartDay): string {
  return WEEKDAY_SHORT_LABELS[day];
}

export function getWeekMaxEndWeekday(
  weekStartDay: WeekStartDay = 1,
  extendToSunday = false
): WeekStartDay {
  const start = resolveWeekStartDay(weekStartDay);
  if (start === 1) {
    return extendToSunday ? 0 : 6;
  }
  return (((start + 6) % 7) as WeekStartDay);
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDateLocal(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function getIsoDateWeekday(dateIso: string): WeekStartDay | null {
  const parsed = parseIsoDateLocal(dateIso);
  if (!parsed) return null;
  return parsed.getDay() as WeekStartDay;
}

/**
 * Computes reporting week bounds containing `referenceDateIso`.
 * - When `weekStartDay === 1` (Monday, default): Monday–Saturday (or Monday–Sunday when `extendToSunday` is true).
 * - When `weekStartDay !== 1` (custom start day Tue–Sun): 7-day cycle starting on `weekStartDay`
 *   (e.g., Tuesday–Monday, Wednesday–Tuesday, Sunday–Saturday).
 */
export function getDefaultWeekBounds(
  referenceDateIso: string = todayLocalIso(),
  extendToSunday = false,
  weekStartDay: WeekStartDay = 1
): { weekStartDate: string; weekEndDate: string } {
  const resolvedStartDay = resolveWeekStartDay(weekStartDay);
  const base = parseIsoDateLocal(referenceDateIso) ?? new Date();
  const dayOfWeek = base.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToStart = -((dayOfWeek - resolvedStartDay + 7) % 7);

  const startDate = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + diffToStart
  );
  const endOffsetDays =
    resolvedStartDay === 1 ? (extendToSunday ? 6 : 5) : 6;
  const endDate = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate() + endOffsetDays
  );

  return {
    weekStartDate: formatLocalIsoDate(startDate),
    weekEndDate: formatLocalIsoDate(endDate),
  };
}

/**
 * Returns the maximum end date for the reporting week containing `dateIso`
 * (Saturday/Sunday for Monday-start weeks, or the 7th day of the cycle for custom start days).
 * Returns null if `dateIso` is invalid.
 */
export function getWeekMaxEndDate(
  dateIso: string,
  extendToSunday = false,
  weekStartDay: WeekStartDay = 1
): string | null {
  const parsed = parseIsoDateLocal(dateIso);
  if (!parsed) return null;
  return getDefaultWeekBounds(dateIso, extendToSunday, weekStartDay).weekEndDate;
}

/**
 * Returns the Saturday (ISO YYYY-MM-DD) ending the Monday-to-Saturday work week
 * for a given ISO date string. Returns null if `dateIso` is invalid.
 */
export function getSaturdayOfWeek(dateIso: string): string | null {
  return getWeekMaxEndDate(dateIso, false, 1);
}

/**
 * Updates weekStartDay and snaps weekStartDate / weekEndDate to the nearest occurrence
 * of `newStartDay` (within [-3, +3] days of `referenceStartDate`), avoiding full-week jumps.
 */
export function adjustWeekDatesOnStartDayChange(
  newStartDay: WeekStartDay,
  referenceStartDate: string = todayLocalIso(),
  _currentExtendToSunday = false
): {
  weekStartDay: WeekStartDay;
  weekStartDate: string;
  weekEndDate: string;
  extendToSunday: boolean;
} {
  const resolvedStartDay = resolveWeekStartDay(newStartDay);
  const base = parseIsoDateLocal(referenceStartDate) ?? new Date();
  const currentDay = base.getDay();
  let delta = (resolvedStartDay - currentDay + 7) % 7;
  if (delta > 3) {
    delta -= 7;
  }

  const shiftedStart = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + delta
  );
  const nextExtendToSunday = resolvedStartDay !== 1;
  const endOffsetDays = resolvedStartDay === 1 ? 5 : 6;
  const shiftedEnd = new Date(
    shiftedStart.getFullYear(),
    shiftedStart.getMonth(),
    shiftedStart.getDate() + endOffsetDays
  );

  return {
    weekStartDay: resolvedStartDay,
    weekStartDate: formatLocalIsoDate(shiftedStart),
    weekEndDate: formatLocalIsoDate(shiftedEnd),
    extendToSunday: nextExtendToSunday,
  };
}

/**
 * Keeps weekStartDate, weekEndDate, and extendToSunday consistent when the user changes
 * Week Start Date so switching to an earlier or later week never leaves the report invalid.
 */
export function adjustWeekDatesOnStartChange(
  newStartDate: string,
  currentEndDate: string,
  extendToSunday: boolean,
  weekStartDay: WeekStartDay = 1
): { weekStartDate: string; weekEndDate: string; extendToSunday: boolean } {
  const resolvedStartDay = resolveWeekStartDay(weekStartDay);
  const parsedStart = parseIsoDateLocal(newStartDate);
  if (!parsedStart) {
    return {
      weekStartDate: newStartDate,
      weekEndDate: currentEndDate,
      extendToSunday,
    };
  }

  const isMondayStart = resolvedStartDay === 1;
  const nextExtendToSunday =
    isMondayStart && parsedStart.getDay() === 0 ? true : extendToSunday;
  const maxEnd = getWeekMaxEndDate(
    newStartDate,
    isMondayStart ? nextExtendToSunday : true,
    resolvedStartDay
  );
  const parsedEnd = parseIsoDateLocal(currentEndDate);

  const endOutOfRange =
    !parsedEnd ||
    currentEndDate < newStartDate ||
    (maxEnd !== null && currentEndDate > maxEnd) ||
    (isMondayStart && !nextExtendToSunday && parsedEnd.getDay() === 0);

  return {
    weekStartDate: newStartDate,
    weekEndDate: endOutOfRange && maxEnd ? maxEnd : currentEndDate,
    extendToSunday: nextExtendToSunday,
  };
}

/**
 * Keeps weekStartDate, weekEndDate, and extendToSunday consistent when the user changes
 * Week End Date (e.g., selecting Sunday on a Monday-start week automatically enables Extend to Sunday,
 * and jumping to a different week aligns Week Start Date to that week's start day).
 */
export function adjustWeekDatesOnEndChange(
  currentStartDate: string,
  newEndDate: string,
  extendToSunday: boolean,
  weekStartDay: WeekStartDay = 1
): { weekStartDate: string; weekEndDate: string; extendToSunday: boolean } {
  const resolvedStartDay = resolveWeekStartDay(weekStartDay);
  const parsedEnd = parseIsoDateLocal(newEndDate);
  if (!parsedEnd) {
    return {
      weekStartDate: currentStartDate,
      weekEndDate: newEndDate,
      extendToSunday,
    };
  }

  const isMondayStart = resolvedStartDay === 1;
  const isSundayEnd = parsedEnd.getDay() === 0;
  const nextExtendToSunday =
    isMondayStart && isSundayEnd ? true : extendToSunday;
  const parsedStart = parseIsoDateLocal(currentStartDate);

  if (!parsedStart) {
    const bounds = getDefaultWeekBounds(
      newEndDate,
      isMondayStart ? nextExtendToSunday : true,
      resolvedStartDay
    );
    return {
      weekStartDate: bounds.weekStartDate,
      weekEndDate: newEndDate,
      extendToSunday: nextExtendToSunday,
    };
  }

  const maxEndForStart = getWeekMaxEndDate(
    currentStartDate,
    isMondayStart ? nextExtendToSunday : true,
    resolvedStartDay
  );
  if (
    newEndDate < currentStartDate ||
    (maxEndForStart !== null && newEndDate > maxEndForStart)
  ) {
    const bounds = getDefaultWeekBounds(
      newEndDate,
      isMondayStart ? nextExtendToSunday : true,
      resolvedStartDay
    );
    return {
      weekStartDate: bounds.weekStartDate,
      weekEndDate: newEndDate,
      extendToSunday: nextExtendToSunday,
    };
  }

  return {
    weekStartDate: currentStartDate,
    weekEndDate: newEndDate,
    extendToSunday: nextExtendToSunday,
  };
}

/**
 * Returns the next sequential week number for a project's weekly reports.
 */
export function getNextWeeklyReportNumber(
  reports: readonly WeeklyProgressReportEntry[] | undefined
): number {
  if (!reports || reports.length === 0) return 1;
  const maxWeek = reports.reduce(
    (max, r) => (Number.isFinite(r.weekNumber) && r.weekNumber > max ? r.weekNumber : max),
    0
  );
  return maxWeek + 1;
}

/**
 * Sorts weekly reports newest first (by weekEndDate desc, then weekNumber desc, then updatedAt desc).
 */
export function sortWeeklyReportsNewestFirst(
  reports: readonly WeeklyProgressReportEntry[] | undefined
): WeeklyProgressReportEntry[] {
  if (!reports || reports.length === 0) return [];
  return [...reports].sort((a, b) => {
    const endCmp = (b.weekEndDate || '').localeCompare(a.weekEndDate || '');
    if (endCmp !== 0) return endCmp;
    if (b.weekNumber !== a.weekNumber) return b.weekNumber - a.weekNumber;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export interface WeeklyActivityStats {
  total: number;
  completed: number;
  ongoing: number;
  pending: number;
  delayed: number;
  completionPct: number;
}

export function computeWeeklyActivityStats(
  activities: readonly WeeklyReportActivityItem[] | undefined
): WeeklyActivityStats {
  const valid = (activities ?? []).filter((a) => a.description.trim().length > 0);
  let completed = 0;
  let ongoing = 0;
  let pending = 0;
  let delayed = 0;

  for (const act of valid) {
    if (act.status === 'Completed') completed += 1;
    else if (act.status === 'Ongoing') ongoing += 1;
    else if (act.status === 'Delayed') delayed += 1;
    else pending += 1;
  }

  const total = valid.length;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    ongoing,
    pending,
    delayed,
    completionPct,
  };
}

export function formatWeekRangeLabel(startDate: string, endDate: string): string {
  const start = startDate.trim();
  const end = endDate.trim();
  if (start && end) {
    return `${formatDateWithWeekday(start)} – ${formatDateWithWeekday(end)}`;
  }
  if (start) return formatDateWithWeekday(start);
  if (end) return formatDateWithWeekday(end);
  return 'Period not set';
}

export function createEmptyWeeklyActivity(
  location = ''
): WeeklyReportActivityItem {
  return {
    id: `wact-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    location,
    description: '',
    status: 'Ongoing',
    remarks: '',
  };
}

export function createEmptyWeeklyDocumentation(
  date = ''
): WeeklyReportDocumentationItem {
  return {
    id: `wdoc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    location: '',
    description: '',
    remarks: '',
  };
}

export function createEmptyWeeklyMaterialDelivery(
  materialName = '',
  unit = 'bags',
  foundationId?: string
): WeeklyReportMaterialDeliveryItem {
  return {
    id: `wmat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    foundationId: foundationId?.trim() || undefined,
    materialName,
    unit,
    estimatedRequiredQty: 0,
    stockyardQty: 0,
    siteQty: 0,
    remarks: '',
  };
}

/**
 * Generates standard foundation materials (Cement, Sand, Gravel, Rebars) pre-populated
 * with engineering estimated required quantities for a specific foundation.
 */
export function buildFoundationStandardMaterials(
  foundation: Pick<FoundationRecord, 'id' | 'type' | 'customSpecs'>
): WeeklyReportMaterialDeliveryItem[] {
  const spec = resolveFoundationSpec(foundation.type, foundation.customSpecs);
  const stamp = Date.now().toString(36);
  const totalRebars = spec.rebarM02Count + spec.rebarM26Count;

  return [
    {
      id: `wmat-${foundation.id}-cement-${stamp}`,
      foundationId: foundation.id,
      materialName: 'Portland Cement',
      unit: 'bags',
      estimatedRequiredQty: spec.cementBags,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
    },
    {
      id: `wmat-${foundation.id}-sand-${stamp}`,
      foundationId: foundation.id,
      materialName: 'Washed Sand',
      unit: 'bags',
      estimatedRequiredQty: spec.sandBags,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
    },
    {
      id: `wmat-${foundation.id}-gravel-${stamp}`,
      foundationId: foundation.id,
      materialName: 'Crushed Gravel',
      unit: 'bags',
      estimatedRequiredQty: spec.gravelBags,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
    },
    {
      id: `wmat-${foundation.id}-rebars-${stamp}`,
      foundationId: foundation.id,
      materialName: 'Rebars',
      unit: 'pcs',
      estimatedRequiredQty: totalRebars,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
    },
  ];
}

export interface WeeklyFoundationMaterialGroup {
  /** Foundation pad ID (e.g. "PF-0"), or "" for General / Site Wide items. */
  foundationId: string;
  label: string;
  sublabel?: string;
  items: WeeklyReportMaterialDeliveryItem[];
  summary: WeeklyMaterialDeliverySummary;
}

/**
 * Groups weekly material delivery rows by foundationId in project foundation order,
 * computing per-foundation delivery progress summaries.
 */
export function groupWeeklyMaterialsByFoundation(
  items: readonly WeeklyReportMaterialDeliveryItem[] | undefined,
  foundations?: readonly Pick<FoundationRecord, 'id' | 'type' | 'sector'>[],
  options?: { includeEmpty?: boolean }
): WeeklyFoundationMaterialGroup[] {
  const source = options?.includeEmpty
    ? [...(items ?? [])]
    : (items ?? []).filter(
        (m) =>
          m.materialName.trim().length > 0 ||
          (Number(m.estimatedRequiredQty) || 0) > 0 ||
          (Number(m.stockyardQty) || 0) > 0 ||
          (Number(m.siteQty) || 0) > 0
      );

  if (source.length === 0) return [];

  const buckets = new Map<string, WeeklyReportMaterialDeliveryItem[]>();
  for (const item of source) {
    const key = item.foundationId?.trim() || '';
    const list = buckets.get(key);
    if (list) list.push(item);
    else buckets.set(key, [item]);
  }

  const foundationMap = new Map(
    (foundations ?? []).map((f, idx) => [f.id, { foundation: f, order: idx }])
  );

  const orderedKeys = [...buckets.keys()].sort((a, b) => {
    if (a === '' && b !== '') return 1;
    if (b === '' && a !== '') return -1;
    const metaA = foundationMap.get(a);
    const metaB = foundationMap.get(b);
    if (metaA && metaB) return metaA.order - metaB.order;
    if (metaA) return -1;
    if (metaB) return 1;
    return a.localeCompare(b);
  });

  return orderedKeys.map((key) => {
    const groupItems = buckets.get(key) ?? [];
    const meta = key ? foundationMap.get(key) : undefined;
    const typeLabel = meta ? FOUNDATION_SPECS[meta.foundation.type]?.label : undefined;
    return {
      foundationId: key,
      label: key || 'General / Site Wide',
      sublabel: typeLabel,
      items: groupItems,
      summary: computeWeeklyMaterialDeliverySummary(groupItems),
    };
  });
}

/**
 * Computes delivery progress percentage from Estimated Required Qty and Site Qty.
 * Rounded to 1 decimal place; returns 0 when required quantity is <= 0.
 */
export function computeMaterialDeliveryPct(
  estimatedRequiredQty: number,
  siteQty: number
): number {
  const req = Number(estimatedRequiredQty);
  const site = Number(siteQty);
  if (!Number.isFinite(req) || req <= 0 || !Number.isFinite(site) || site <= 0) {
    return 0;
  }
  return Math.round((site / req) * 1000) / 10;
}

export function formatMaterialDeliveryPct(pct: number): string {
  const safe = Number.isFinite(pct) ? Math.max(0, pct) : 0;
  return Number.isInteger(safe) ? `${safe}%` : `${safe.toFixed(1)}%`;
}

export interface WeeklyMaterialDeliverySummary {
  itemCount: number;
  totalEstimatedRequired: number;
  totalStockyardQty: number;
  totalSiteQty: number;
  overallDeliveryPct: number;
}

export function computeWeeklyMaterialDeliverySummary(
  items: readonly WeeklyReportMaterialDeliveryItem[] | undefined
): WeeklyMaterialDeliverySummary {
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const valid = (items ?? []).filter(
    (m) =>
      m.materialName.trim().length > 0 ||
      (Number(m.estimatedRequiredQty) || 0) > 0 ||
      (Number(m.stockyardQty) || 0) > 0 ||
      (Number(m.siteQty) || 0) > 0
  );

  let totalEstimatedRequired = 0;
  let totalStockyardQty = 0;
  let totalSiteQty = 0;

  for (const item of valid) {
    totalEstimatedRequired += Math.max(0, Number(item.estimatedRequiredQty) || 0);
    totalStockyardQty += Math.max(0, Number(item.stockyardQty) || 0);
    totalSiteQty += Math.max(0, Number(item.siteQty) || 0);
  }

  totalEstimatedRequired = round2(totalEstimatedRequired);
  totalStockyardQty = round2(totalStockyardQty);
  totalSiteQty = round2(totalSiteQty);

  return {
    itemCount: valid.length,
    totalEstimatedRequired,
    totalStockyardQty,
    totalSiteQty,
    overallDeliveryPct: computeMaterialDeliveryPct(
      totalEstimatedRequired,
      totalSiteQty
    ),
  };
}

/**
 * Builds WeeklyReportMaterialDeliveryItem rows from the project's live Hauling & Inventory
 * central material balances (Target Qty -> Estimated Required, Stockyard Remaining -> Stockyard Qty,
 * Total Delivered to Site -> Site Qty).
 */
export function buildMaterialDeliveryItemsFromProject(
  project: Pick<MastProjectState, 'projectType' | 'centralMaterials' | 'haulingLogs' | 'dailyLogs'>
): WeeklyReportMaterialDeliveryItem[] {
  const statuses = computeCentralMaterialStatuses(project);
  const preferredCategory =
    project.projectType === 'vertical_mast' ? 'vertical_mast' : 'foundation';
  const phaseFiltered = statuses.filter(
    (s) => s.item.category === preferredCategory || s.item.category === 'shared'
  );
  const source = phaseFiltered.length > 0 ? phaseFiltered : statuses;
  const stamp = Date.now().toString(36);

  return source.map((row, idx) => ({
    id: `wmat-inv-${row.item.id}-${stamp}-${idx}`,
    materialName: row.item.name,
    unit: row.item.unit,
    estimatedRequiredQty: Math.max(0, Number(row.item.targetQty) || 0),
    stockyardQty: Math.max(0, Number(row.stockYardRemainingQty) || 0),
    siteQty: Math.max(0, Number(row.totalDeliveredToSiteQty) || 0),
    remarks: row.item.remarks ?? '',
  }));
}

export function createDefaultWeeklyReportDraft(
  project: Pick<
    MastProjectState,
    'preparedBy' | 'reportDetails' | 'weeklyReports' | 'lastUpdated' | 'weeklyReportStartDay'
  >,
  referenceDateIso?: string
): Omit<WeeklyProgressReportEntry, 'id' | 'createdAt' | 'updatedAt'> {
  const weekNumber = getNextWeeklyReportNumber(project.weeklyReports);
  const weekStartDay = resolveWeekStartDay(project.weeklyReportStartDay);
  const extendToSunday = weekStartDay !== 1;
  const { weekStartDate, weekEndDate } = getDefaultWeekBounds(
    referenceDateIso || todayLocalIso(),
    extendToSunday,
    weekStartDay
  );
  const preparedBy =
    project.reportDetails?.preparedBy?.trim() || project.preparedBy?.trim() || '';

  return {
    weekNumber,
    title: `Week ${weekNumber} Progress Report`,
    weekStartDay,
    weekStartDate,
    weekEndDate,
    extendToSunday,
    preparedBy,
    summaryNotes: '',
    nextWeekPlan: '',
    activities: [createEmptyWeeklyActivity()],
    materialDeliveryItems: [],
    materialDeliveryNotes: '',
    showMaterialDeliveryOnPrint: true,
    showIndividualFoundationStatusOnPrint: true,
    documentationItems: [],
  };
}

export interface ImportedDailyLogsWeeklyBundle {
  matchedLogCount: number;
  activities: WeeklyReportActivityItem[];
  documentationItems: WeeklyReportDocumentationItem[];
}

/**
 * Extracts activities and documentation items from daily logs whose date lies
 * within [weekStartDate, weekEndDate] (inclusive), sorted chronologically.
 */
export function collectWeeklyEntriesFromDailyLogs(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  weekStartDate: string,
  weekEndDate: string,
  options?: { extendToSunday?: boolean }
): ImportedDailyLogsWeeklyBundle {
  const start = weekStartDate.trim();
  const end = weekEndDate.trim();
  if (!dailyLogs || dailyLogs.length === 0 || !start || !end || start > end) {
    return { matchedLogCount: 0, activities: [], documentationItems: [] };
  }

  const allowSunday = Boolean(options?.extendToSunday);
  const matched = [...dailyLogs]
    .filter((log) => {
      if (log.date < start || log.date > end) return false;
      if (allowSunday) return true;
      const parsed = parseIsoDateLocal(log.date);
      return !parsed || parsed.getDay() !== 0;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.dayNumber - b.dayNumber);

  const activities: WeeklyReportActivityItem[] = [];
  const documentationItems: WeeklyReportDocumentationItem[] = [];

  for (const log of matched) {
    const logActivities = (log.activities ?? []).filter((a) => a.description.trim().length > 0);
    if (logActivities.length > 0) {
      for (const act of logActivities) {
        activities.push({
          id: `wact-imp-${log.id}-${act.id}`,
          location: act.foundationId?.trim() || '',
          description: act.description.trim(),
          status: act.status,
          remarks: act.remarks?.trim() || `Day #${log.dayNumber} (${log.date})`,
        });
      }
    } else if (log.activitiesSummary.trim()) {
      activities.push({
        id: `wact-imp-sum-${log.id}`,
        location:
          log.foundationsWorked.length === 1
            ? log.foundationsWorked[0]
            : log.foundationsWorked.join(', '),
        description: log.activitiesSummary.trim(),
        status: 'Completed',
        remarks: `Day #${log.dayNumber} (${log.date})`,
      });
    }

    for (const doc of log.documentationItems ?? []) {
      if (!doc.photoDataUrl && !doc.description.trim()) continue;
      documentationItems.push({
        id: `wdoc-imp-${log.id}-${doc.id}`,
        photoDataUrl: doc.photoDataUrl,
        photoName: doc.photoName,
        date: log.date,
        location: log.foundationsWorked.join(', '),
        description: doc.description.trim() || `Site documentation — Day #${log.dayNumber}`,
        remarks: doc.remarks?.trim() || '',
      });
    }
  }

  return {
    matchedLogCount: matched.length,
    activities,
    documentationItems,
  };
}

export interface WeeklyReportValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateWeeklyReportDraft(draft: {
  weekNumber: number;
  weekStartDate: string;
  weekEndDate: string;
  extendToSunday?: boolean;
  weekStartDay?: WeekStartDay;
}): WeeklyReportValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const parsedStart = parseIsoDateLocal(draft.weekStartDate);
  const parsedEnd = parseIsoDateLocal(draft.weekEndDate);
  const weekStartDay = resolveWeekStartDay(draft.weekStartDay);
  const isMondayStart = weekStartDay === 1;
  const extendToSunday = Boolean(draft.extendToSunday);

  if (!Number.isInteger(draft.weekNumber) || draft.weekNumber < 1) {
    errors.push('Week number must be a whole number of at least 1.');
  }
  if (!parsedStart) {
    errors.push('Please select a valid week start date.');
  }
  if (!parsedEnd) {
    errors.push('Please select a valid week end date.');
  }
  if (parsedStart && parsedEnd && draft.weekStartDate > draft.weekEndDate) {
    errors.push('Week start date cannot be after week end date.');
  } else if (parsedStart && parsedEnd) {
    const startUtc = Date.UTC(
      parsedStart.getFullYear(),
      parsedStart.getMonth(),
      parsedStart.getDate()
    );
    const endUtc = Date.UTC(
      parsedEnd.getFullYear(),
      parsedEnd.getMonth(),
      parsedEnd.getDate()
    );
    const spanDays = Math.round((endUtc - startUtc) / 86_400_000) + 1;

    if (isMondayStart && !extendToSunday && parsedStart.getDay() === 0) {
      warnings.push(
        'Week start date falls on Sunday. Enable "Extend to Sunday" or change "Week Starts On" if this week starts on Sunday.'
      );
    }

    const mondaySundayCutoff = isMondayStart
      ? getWeekMaxEndDate(draft.weekStartDate, true, 1)
      : null;

    if (isMondayStart) {
      const maxEnd = getWeekMaxEndDate(draft.weekStartDate, extendToSunday, 1);
      if (
        !extendToSunday &&
        parsedEnd.getDay() === 0 &&
        maxEnd &&
        mondaySundayCutoff &&
        draft.weekEndDate === mondaySundayCutoff
      ) {
        warnings.push(
          `Week end date falls on Sunday (standard Mon–Sat cutoff is Saturday, ${maxEnd}). Enable "Extend to Sunday" or save as-is if intentional.`
        );
      } else if (maxEnd && draft.weekEndDate > maxEnd) {
        const cutoffDay = getWeekdayLabel(
          getWeekMaxEndWeekday(1, extendToSunday)
        );
        warnings.push(
          `Reporting period spans ${spanDays} days and exceeds the standard ${cutoffDay} (${maxEnd}) week cutoff. You can still save if intentional.`
        );
      }
    } else if (parsedStart.getDay() === weekStartDay) {
      const maxEnd = getWeekMaxEndDate(draft.weekStartDate, true, weekStartDay);
      if (maxEnd && draft.weekEndDate > maxEnd) {
        const cutoffDay = getWeekdayLabel(
          getWeekMaxEndWeekday(weekStartDay, true)
        );
        warnings.push(
          `Reporting period spans ${spanDays} days and exceeds the standard ${cutoffDay} (${maxEnd}) week cutoff. You can still save if intentional.`
        );
      }
    } else if (spanDays > 7) {
      const rollingEnd = new Date(
        parsedStart.getFullYear(),
        parsedStart.getMonth(),
        parsedStart.getDate() + 6
      );
      const rollingIso = formatLocalIsoDate(rollingEnd);
      const rollingDay = getWeekdayLabel(rollingEnd.getDay() as WeekStartDay);
      warnings.push(
        `Reporting period spans ${spanDays} days (exceeds a 7-day week ending ${rollingDay}, ${rollingIso}). You can still save if intentional.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
