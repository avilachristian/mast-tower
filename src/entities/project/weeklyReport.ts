import { formatDateWithWeekday, todayLocalIso } from '../../shared/lib/dateUtils';
import {
  collectSharedDailyActivitiesForWeeklyRange,
  ensureSharedActivityId,
  hasActivityContent,
  resolveDailyActivityDate,
  resolveDailyActivityScope,
} from './activityLink';
import {
  collectSharedDailyPhotosForWeeklyRange,
  ensureSharedPhotoId,
  resolveDailyDocDate,
  resolveDailyDocumentationScope,
} from './documentationPhotoLink';
import { FOUNDATION_SPECS, resolveFoundationSpec } from './foundationSpecs';
import type {
  DailyActivityLogEntry,
  FoundationRecord,
  MastProjectState,
  WeekStartDay,
  WeeklyProgressReportEntry,
  WeeklyReportActivityItem,
  WeeklyReportActivityStatus,
  WeeklyReportCentralMaterialPoolItem,
  WeeklyReportDelayCategory,
  WeeklyReportDelayItem,
  WeeklyReportDocumentationItem,
  WeeklyReportLogHaulingItem,
  WeeklyReportLookaheadDay,
  WeeklyReportMaterialDeliveryItem,
} from './types';

export const WEEKLY_ACTIVITY_STATUS_OPTIONS: readonly WeeklyReportActivityStatus[] = [
  'Completed',
  'Ongoing',
  'Pending',
  'Delayed',
];

export const WEEKLY_DELAY_CATEGORY_OPTIONS: readonly WeeklyReportDelayCategory[] = [
  'Weather',
  'Materials',
  'Manpower',
  'Equipment',
  'Site Access / Logistics',
  'Permit / Client / ROW',
  'Technical / Design',
  'Safety / Other',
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
  /** Number of unique activities (deduplicated by normalized description). */
  total: number;
  /** Total non-empty activity rows across all days before deduplication. */
  entryCount: number;
  completed: number;
  ongoing: number;
  pending: number;
  delayed: number;
  completionPct: number;
}

function normalizeActivityKey(description: string | undefined): string {
  return (description ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

const ACTIVITY_STATUS_PRIORITY: Record<WeeklyReportActivityStatus, number> = {
  Completed: 4,
  Delayed: 3,
  Ongoing: 2,
  Pending: 1,
};

/**
 * Counts unique weekly activities by normalized description (case-insensitive,
 * trimmed, collapsed whitespace) so recurring multi-day activities do not pad totals.
 */
export function countUniqueWeeklyActivities(
  activities: readonly Pick<WeeklyReportActivityItem, 'description'>[] | undefined
): number {
  if (!activities || activities.length === 0) return 0;
  const seen = new Set<string>();
  for (const act of activities) {
    const key = normalizeActivityKey(act.description);
    if (key) seen.add(key);
  }
  return seen.size;
}

export function computeWeeklyActivityStats(
  activities: readonly WeeklyReportActivityItem[] | undefined
): WeeklyActivityStats {
  const valid = (activities ?? []).filter((a) => a.description.trim().length > 0);
  const deduped = new Map<string, WeeklyReportActivityItem>();

  for (const act of valid) {
    const key = normalizeActivityKey(act.description);
    const prev = deduped.get(key);
    if (!prev) {
      deduped.set(key, act);
      continue;
    }

    const candDate = (act.date ?? '').trim();
    const prevDate = (prev.date ?? '').trim();

    if (candDate !== prevDate) {
      if (candDate && (!prevDate || candDate > prevDate)) {
        deduped.set(key, act);
      }
      continue;
    }

    const candRank = ACTIVITY_STATUS_PRIORITY[act.status] ?? 0;
    const prevRank = ACTIVITY_STATUS_PRIORITY[prev.status] ?? 0;
    if (candRank >= prevRank) {
      deduped.set(key, act);
    }
  }

  let completed = 0;
  let ongoing = 0;
  let pending = 0;
  let delayed = 0;

  for (const act of deduped.values()) {
    if (act.status === 'Completed') completed += 1;
    else if (act.status === 'Ongoing') ongoing += 1;
    else if (act.status === 'Delayed') delayed += 1;
    else pending += 1;
  }

  const total = deduped.size;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    entryCount: valid.length,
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
  location = '',
  date = ''
): WeeklyReportActivityItem {
  return {
    id: `wact-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: date.trim(),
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
    shareScope: 'shared',
    date,
    location: '',
    description: '',
    remarks: '',
  };
}

export function createEmptyWeeklyMaterialDelivery(
  materialName = '',
  unit = 'bags',
  foundationId?: string,
  sourceMaterialId?: string
): WeeklyReportMaterialDeliveryItem {
  return {
    id: `wmat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    foundationId: foundationId?.trim() || undefined,
    ...(sourceMaterialId?.trim()
      ? { sourceMaterialId: sourceMaterialId.trim() }
      : {}),
    materialName,
    unit,
    estimatedRequiredQty: 0,
    stockyardQty: 0,
    siteQty: 0,
    remarks: '',
  };
}

export function createEmptyCentralMaterialPoolItem(
  materialName = '',
  unit = 'bags'
): WeeklyReportCentralMaterialPoolItem {
  return {
    id: `wpool-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    materialName,
    unit,
    estimatedRequiredQty: 0,
    stockyardQty: 0,
    siteQty: 0,
    remarks: '',
  };
}

export function buildDefaultCentralMaterialPool(): WeeklyReportCentralMaterialPoolItem[] {
  const stamp = Date.now().toString(36);
  return [
    {
      id: `wpool-cement-${stamp}`,
      materialName: 'Portland Cement',
      unit: 'bags',
      estimatedRequiredQty: 0,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
      category: 'foundation',
      haulingMaterialKey: 'cement',
      defaultKgPerUnit: 40,
    },
    {
      id: `wpool-sand-${stamp}`,
      materialName: 'Washed Sand',
      unit: 'bags',
      estimatedRequiredQty: 0,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
      category: 'foundation',
      haulingMaterialKey: 'sand',
      defaultKgPerUnit: 40,
      purchaseUnit: 'cu.m',
      unitsPerPurchaseUnit: 36,
    },
    {
      id: `wpool-gravel-${stamp}`,
      materialName: 'Crushed Gravel',
      unit: 'bags',
      estimatedRequiredQty: 0,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
      category: 'foundation',
      haulingMaterialKey: 'gravel',
      defaultKgPerUnit: 40,
      purchaseUnit: 'cu.m',
      unitsPerPurchaseUnit: 36,
    },
    {
      id: `wpool-rebars-${stamp}`,
      materialName: 'Rebars',
      unit: 'pcs',
      estimatedRequiredQty: 0,
      stockyardQty: 0,
      siteQty: 0,
      remarks: '',
      category: 'foundation',
      haulingMaterialKey: 'rebar_20mm',
    },
  ];
}

function roundQty2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

function normalizeMaterialKey(name: string | undefined): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getCanonicalMaterialFamily(name: string | undefined): string | null {
  const n = normalizeMaterialKey(name);
  if (!n) return null;
  if (n === 'cement' || n === 'portland cement' || n.includes('portland cement')) {
    return 'cement';
  }
  if (n === 'sand' || n === 'washed sand' || n === 'vibro sand') {
    return 'sand';
  }
  if (n === 'gravel' || n === 'crushed gravel' || n === 'g1 gravel') {
    return 'gravel';
  }
  if (
    n === 'rebar' ||
    n === 'rebars' ||
    n === 'deformed bar' ||
    n === 'deformed bars' ||
    n === 'reinforcing bar' ||
    n === 'reinforcing bars'
  ) {
    return 'rebar';
  }
  return null;
}

/**
 * Resolves the Central Sitewide Material Pool entry linked to a foundation material row:
 * 1) Explicit sourceMaterialId match
 * 2) Exact trimmed case-insensitive materialName match
 * 3) Unique canonical material family match (e.g. "Sand" <-> "Washed Sand")
 */
export function findMatchingCentralPoolItem(
  item: Pick<WeeklyReportMaterialDeliveryItem, 'sourceMaterialId' | 'materialName'>,
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined
): WeeklyReportCentralMaterialPoolItem | undefined {
  if (!pool || pool.length === 0) return undefined;

  if (item.sourceMaterialId?.trim()) {
    const byId = pool.find((p) => p.id === item.sourceMaterialId?.trim());
    if (byId) return byId;
  }

  const key = normalizeMaterialKey(item.materialName);
  if (!key) return undefined;

  const exact = pool.find((p) => normalizeMaterialKey(p.materialName) === key);
  if (exact) return exact;

  const family = getCanonicalMaterialFamily(key);
  if (!family) return undefined;
  const familyMatches = pool.filter(
    (p) => getCanonicalMaterialFamily(p.materialName) === family
  );
  return familyMatches.length === 1 ? familyMatches[0] : undefined;
}

/**
 * Resolves the canonical display name for a foundation material row, preferring
 * the linked/matched Central Sitewide Material Pool name (e.g. "Sand" instead of
 * a stale Standard Set label like "Washed Sand") so editor, totals, and printed
 * PDF reports stay strictly consistent with the Central Pool.
 */
export function resolveWeeklyMaterialDisplayName(
  item: Pick<
    WeeklyReportMaterialDeliveryItem,
    'foundationId' | 'sourceMaterialId' | 'materialName'
  >,
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined
): string {
  if ((item.foundationId?.trim() || item.sourceMaterialId?.trim()) && pool?.length) {
    const matched = findMatchingCentralPoolItem(item, pool);
    if (matched?.materialName.trim()) {
      return matched.materialName.trim();
    }
  }
  return item.materialName.trim() || 'Material Item';
}

/**
 * Synchronizes foundation-scoped (and explicitly linked) material rows so their
 * sourceMaterialId, materialName, and fallback unit match their Central Sitewide
 * Material Pool item. Non-pooled custom rows are left untouched.
 */
export function syncFoundationMaterialItemsWithCentralPool(
  items: readonly WeeklyReportMaterialDeliveryItem[] | undefined,
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined
): WeeklyReportMaterialDeliveryItem[] {
  if (!items || items.length === 0) return [];
  if (!pool || pool.length === 0) return items.map((m) => ({ ...m }));

  return items.map((item) => {
    if (!item.foundationId?.trim() && !item.sourceMaterialId?.trim()) {
      return { ...item };
    }
    const matched = findMatchingCentralPoolItem(item, pool);
    if (!matched) return { ...item };
    const poolName = matched.materialName.trim();
    return {
      ...item,
      sourceMaterialId: matched.id,
      materialName: poolName || item.materialName,
      unit: matched.unit?.trim() || item.unit,
    };
  });
}

export interface CentralMaterialPoolBalance {
  poolItem: WeeklyReportCentralMaterialPoolItem;
  totalSiteQty: number;
  allocatedSiteQty: number;
  freeSiteQty: number;
  overAllocatedQty: number;
  totalRequiredByFoundations: number;
  allocationCount: number;
}

/**
 * Computes live allocated vs. free/unused sitewide quantities for every item in
 * the Central Sitewide Material Pool based on all foundation material rows.
 */
export function computeCentralMaterialPoolBalances(
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined,
  items: readonly WeeklyReportMaterialDeliveryItem[] | undefined
): CentralMaterialPoolBalance[] {
  const safePool = pool ?? [];
  if (safePool.length === 0) return [];

  const allocatedByPoolId = new Map<string, number>();
  const requiredByPoolId = new Map<string, number>();
  const countByPoolId = new Map<string, number>();

  for (const item of items ?? []) {
    // Only foundation-scoped allocations draw from the central sitewide pool
    if (!item.foundationId?.trim()) continue;
    const matched = findMatchingCentralPoolItem(item, safePool);
    if (!matched) continue;
    const site = Math.max(0, Number(item.siteQty) || 0);
    const req = Math.max(0, Number(item.estimatedRequiredQty) || 0);
    allocatedByPoolId.set(
      matched.id,
      roundQty2((allocatedByPoolId.get(matched.id) ?? 0) + site)
    );
    requiredByPoolId.set(
      matched.id,
      roundQty2((requiredByPoolId.get(matched.id) ?? 0) + req)
    );
    countByPoolId.set(matched.id, (countByPoolId.get(matched.id) ?? 0) + 1);
  }

  return safePool.map((poolItem) => {
    const totalSiteQty = roundQty2(Math.max(0, Number(poolItem.siteQty) || 0));
    const allocatedSiteQty = roundQty2(allocatedByPoolId.get(poolItem.id) ?? 0);
    const freeSiteQty = roundQty2(Math.max(0, totalSiteQty - allocatedSiteQty));
    const overAllocatedQty = roundQty2(
      Math.max(0, allocatedSiteQty - totalSiteQty)
    );
    return {
      poolItem,
      totalSiteQty,
      allocatedSiteQty,
      freeSiteQty,
      overAllocatedQty,
      totalRequiredByFoundations: roundQty2(
        requiredByPoolId.get(poolItem.id) ?? 0
      ),
      allocationCount: countByPoolId.get(poolItem.id) ?? 0,
    };
  });
}

export type CentralPoolFillStatus =
  | 'filled'
  | 'partial'
  | 'already_full'
  | 'no_source'
  | 'no_free_stock'
  | 'no_required_qty'
  | 'not_found';

export interface SingleMaterialFillResult {
  items: WeeklyReportMaterialDeliveryItem[];
  status: CentralPoolFillStatus;
  filledQty: number;
  remainingNeeded: number;
  freeAfter: number;
  poolMaterialName?: string;
  unit?: string;
}

/**
 * Checks the Central Sitewide Material Pool for free unused on-site quantity
 * matching the target foundation material row, and fills up to the remaining
 * required amount (estimatedRequiredQty - siteQty).
 */
export function allocateMaterialFromCentralPool(
  items: readonly WeeklyReportMaterialDeliveryItem[],
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined,
  targetRowId: string
): SingleMaterialFillResult {
  const targetIndex = items.findIndex((m) => m.id === targetRowId);
  if (targetIndex === -1) {
    return {
      items: [...items],
      status: 'not_found',
      filledQty: 0,
      remainingNeeded: 0,
      freeAfter: 0,
    };
  }

  const target = items[targetIndex];
  if (!target.foundationId?.trim()) {
    return {
      items: [...items],
      status: 'no_source',
      filledQty: 0,
      remainingNeeded: roundQty2(
        Math.max(
          0,
          (Number(target.estimatedRequiredQty) || 0) -
            (Number(target.siteQty) || 0)
        )
      ),
      freeAfter: 0,
      unit: target.unit,
    };
  }
  const req = roundQty2(Math.max(0, Number(target.estimatedRequiredQty) || 0));
  const currentSite = roundQty2(Math.max(0, Number(target.siteQty) || 0));
  if (req <= 0) {
    return {
      items: [...items],
      status: 'no_required_qty',
      filledQty: 0,
      remainingNeeded: 0,
      freeAfter: 0,
      unit: target.unit,
    };
  }

  const needed = roundQty2(Math.max(0, req - currentSite));
  if (needed <= 0) {
    return {
      items: [...items],
      status: 'already_full',
      filledQty: 0,
      remainingNeeded: 0,
      freeAfter: 0,
      unit: target.unit,
    };
  }

  const matched = findMatchingCentralPoolItem(target, pool);
  if (!matched) {
    return {
      items: [...items],
      status: 'no_source',
      filledQty: 0,
      remainingNeeded: needed,
      freeAfter: 0,
      unit: target.unit,
    };
  }

  const balances = computeCentralMaterialPoolBalances(pool, items);
  const balance = balances.find((b) => b.poolItem.id === matched.id);
  const freeBefore = balance?.freeSiteQty ?? 0;

  if (freeBefore <= 0) {
    return {
      items: [...items],
      status: 'no_free_stock',
      filledQty: 0,
      remainingNeeded: needed,
      freeAfter: 0,
      poolMaterialName: matched.materialName,
      unit: matched.unit || target.unit,
    };
  }

  const take = roundQty2(Math.min(needed, freeBefore));
  const nextSiteQty = roundQty2(currentSite + take);
  const nextItems = items.map((row, idx) =>
    idx === targetIndex
      ? {
          ...row,
          sourceMaterialId: matched.id,
          materialName: matched.materialName.trim() || row.materialName,
          unit: matched.unit?.trim() || row.unit,
          siteQty: nextSiteQty,
        }
      : row
  );

  const remainingNeeded = roundQty2(Math.max(0, needed - take));
  const freeAfter = roundQty2(Math.max(0, freeBefore - take));

  return {
    items: nextItems,
    status: remainingNeeded <= 0 ? 'filled' : 'partial',
    filledQty: take,
    remainingNeeded,
    freeAfter,
    poolMaterialName: matched.materialName,
    unit: matched.unit || target.unit,
  };
}

export interface FoundationMaterialFillResult {
  items: WeeklyReportMaterialDeliveryItem[];
  filledCount: number;
  partialCount: number;
  noFreeStockCount: number;
  noSourceCount: number;
  alreadyFullCount: number;
  noRequiredQtyCount: number;
  totalFilledQty: number;
}

/**
 * Sequentially fills every material row belonging to a foundation pad from free
 * unused stock in the Central Sitewide Material Pool.
 */
export function allocateFoundationFromCentralPool(
  items: readonly WeeklyReportMaterialDeliveryItem[],
  pool: readonly WeeklyReportCentralMaterialPoolItem[] | undefined,
  foundationId: string
): FoundationMaterialFillResult {
  const targetKey = foundationId.trim();
  let working = [...items];
  let filledCount = 0;
  let partialCount = 0;
  let noFreeStockCount = 0;
  let noSourceCount = 0;
  let alreadyFullCount = 0;
  let noRequiredQtyCount = 0;
  let totalFilledQty = 0;

  const targetRowIds = working
    .filter((m) => (m.foundationId?.trim() || '') === targetKey)
    .map((m) => m.id);

  for (const rowId of targetRowIds) {
    const res = allocateMaterialFromCentralPool(working, pool, rowId);
    working = res.items;
    totalFilledQty = roundQty2(totalFilledQty + res.filledQty);
    if (res.status === 'filled') filledCount += 1;
    else if (res.status === 'partial') partialCount += 1;
    else if (res.status === 'no_free_stock') noFreeStockCount += 1;
    else if (res.status === 'no_source') noSourceCount += 1;
    else if (res.status === 'already_full') alreadyFullCount += 1;
    else if (res.status === 'no_required_qty') noRequiredQtyCount += 1;
  }

  return {
    items: working,
    filledCount,
    partialCount,
    noFreeStockCount,
    noSourceCount,
    alreadyFullCount,
    noRequiredQtyCount,
    totalFilledQty,
  };
}

/**
 * Generates standard foundation materials (Cement, Sand, Gravel, Rebars) pre-populated
 * with engineering estimated required quantities for a specific foundation.
 * When a Central Sitewide Material Pool is supplied, each matching standard item
 * automatically adopts the Central Pool's exact name, unit, and sourceMaterialId.
 */
export function buildFoundationStandardMaterials(
  foundation: Pick<FoundationRecord, 'id' | 'type' | 'customSpecs'>,
  centralPool?: readonly WeeklyReportCentralMaterialPoolItem[]
): WeeklyReportMaterialDeliveryItem[] {
  const spec = resolveFoundationSpec(foundation.type, foundation.customSpecs);
  const stamp = Date.now().toString(36);
  const totalRebars = spec.rebarM02Count + spec.rebarM26Count;

  const baseItems: WeeklyReportMaterialDeliveryItem[] = [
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

  return centralPool && centralPool.length > 0
    ? syncFoundationMaterialItemsWithCentralPool(baseItems, centralPool)
    : baseItems;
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
  foundations?: readonly (Pick<FoundationRecord, 'id' | 'type'> &
    Partial<Pick<FoundationRecord, 'sector'>>)[],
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
  /** Number of unique materials (deduplicated by normalized material name). */
  itemCount: number;
  /** Total number of non-empty material rows across all foundations. */
  entryCount: number;
  totalEstimatedRequired: number;
  totalStockyardQty: number;
  totalSiteQty: number;
  overallDeliveryPct: number;
}

/**
 * Counts unique materials by normalized material name (case-insensitive, trimmed,
 * collapsed whitespace) so the same material tracked across multiple foundations
 * (e.g., Cement/Sand/Gravel/Rebars on 13 pads) is counted once instead of 52 times.
 */
export function countUniqueWeeklyMaterials(
  items: readonly Pick<WeeklyReportMaterialDeliveryItem, 'id' | 'materialName'>[] | undefined
): number {
  if (!items || items.length === 0) return 0;
  const seen = new Set<string>();
  for (const item of items) {
    const key = normalizeMaterialKey(item.materialName);
    seen.add(key ? `name:${key}` : `id:${item.id}`);
  }
  return seen.size;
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
    itemCount: countUniqueWeeklyMaterials(valid),
    entryCount: valid.length,
    totalEstimatedRequired,
    totalStockyardQty,
    totalSiteQty,
    overallDeliveryPct: computeMaterialDeliveryPct(
      totalEstimatedRequired,
      totalSiteQty
    ),
  };
}

export interface ClonedWeeklyMaterialConfiguration {
  sourceWeekNumber: number;
  centralMaterialPool: WeeklyReportCentralMaterialPoolItem[];
  materialDeliveryItems: WeeklyReportMaterialDeliveryItem[];
  showMaterialDeliveryOnPrint: boolean;
  showIndividualFoundationStatusOnPrint: boolean;
}

/**
 * Finds the most recent saved weekly report that precedes the target week
 * and has at least one central pool item or per-foundation material row configured.
 */
export function findPrecedingWeeklyReportWithMaterials(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  options?: {
    excludeId?: string | null;
    beforeWeekNumber?: number;
    beforeWeekStartDate?: string;
  }
): WeeklyProgressReportEntry | null {
  if (!weeklyReports || weeklyReports.length === 0) return null;

  const excludeId = options?.excludeId ?? null;
  const beforeWeekNumber = options?.beforeWeekNumber;
  const beforeWeekStartDate = options?.beforeWeekStartDate?.trim() || '';

  const candidates = sortWeeklyReportsNewestFirst(weeklyReports).filter(
    (report) => {
      if (excludeId && report.id === excludeId) return false;
      const hasCentral = (report.centralMaterialPool?.length ?? 0) > 0;
      const hasItems = (report.materialDeliveryItems?.length ?? 0) > 0;
      return hasCentral || hasItems;
    }
  );

  if (candidates.length === 0) return null;

  const hasBoundary =
    typeof beforeWeekNumber === 'number' || beforeWeekStartDate.length > 0;
  if (!hasBoundary) {
    return candidates[0];
  }

  const strictlyPreceding = candidates.find((report) => {
    const earlierByWeek =
      typeof beforeWeekNumber === 'number' &&
      report.weekNumber < beforeWeekNumber;
    const earlierByDate =
      beforeWeekStartDate.length > 0 &&
      Boolean(report.weekStartDate) &&
      report.weekStartDate < beforeWeekStartDate;
    return earlierByWeek || earlierByDate;
  });

  return strictlyPreceding ?? null;
}

/**
 * Deep-clones a weekly report's central sitewide material pool and per-foundation
 * material configuration with fresh unique IDs and remapped sourceMaterialId links
 * so updating quantities in a succeeding week never mutates the preceding week.
 */
export function cloneWeeklyReportMaterialConfiguration(
  source: Pick<
    WeeklyProgressReportEntry,
    | 'weekNumber'
    | 'centralMaterialPool'
    | 'materialDeliveryItems'
    | 'showMaterialDeliveryOnPrint'
    | 'showIndividualFoundationStatusOnPrint'
  >
): ClonedWeeklyMaterialConfiguration {
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const poolIdMap = new Map<string, string>();

  const centralMaterialPool: WeeklyReportCentralMaterialPoolItem[] = (
    source.centralMaterialPool ?? []
  ).map((item, idx) => {
    const nextId = `wpool-carry-${stamp}-${idx}`;
    poolIdMap.set(item.id, nextId);
    return {
      ...item,
      id: nextId,
    };
  });

  const materialDeliveryItems: WeeklyReportMaterialDeliveryItem[] = (
    source.materialDeliveryItems ?? []
  ).map((item, idx) => ({
    ...item,
    id: `wmat-carry-${stamp}-${idx}`,
    sourceMaterialId: item.sourceMaterialId
      ? poolIdMap.get(item.sourceMaterialId) ?? undefined
      : undefined,
  }));

  return {
    sourceWeekNumber: source.weekNumber,
    centralMaterialPool,
    materialDeliveryItems,
    showMaterialDeliveryOnPrint: source.showMaterialDeliveryOnPrint !== false,
    showIndividualFoundationStatusOnPrint:
      source.showIndividualFoundationStatusOnPrint !== false,
  };
}

export function createDefaultWeeklyReportDraft(
  project: Pick<
    MastProjectState,
    | 'preparedBy'
    | 'reportDetails'
    | 'weeklyReports'
    | 'lastUpdated'
    | 'weeklyReportStartDay'
    | 'materialsTracking'
  > & { dailyLogs?: MastProjectState['dailyLogs'] },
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

  const trackingHasMaterials =
    (project.materialsTracking?.centralPool?.length ?? 0) > 0 ||
    (project.materialsTracking?.foundationItems?.length ?? 0) > 0;
  const precedingWithMaterials = findPrecedingWeeklyReportWithMaterials(
    project.weeklyReports,
    { beforeWeekNumber: weekNumber }
  );
  const carriedMaterials = trackingHasMaterials
    ? cloneWeeklyReportMaterialConfiguration({
        weekNumber: 0,
        centralMaterialPool: project.materialsTracking!.centralPool,
        materialDeliveryItems: project.materialsTracking!.foundationItems,
        showMaterialDeliveryOnPrint:
          precedingWithMaterials?.showMaterialDeliveryOnPrint ?? true,
        showIndividualFoundationStatusOnPrint:
          precedingWithMaterials?.showIndividualFoundationStatusOnPrint ?? true,
      })
    : precedingWithMaterials
      ? cloneWeeklyReportMaterialConfiguration(precedingWithMaterials)
      : null;

  const precedingWithLogHauling = findPrecedingWeeklyReportWithLogHauling(
    project.weeklyReports,
    { beforeWeekNumber: weekNumber }
  );
  const carriedLogHauling = precedingWithLogHauling
    ? cloneWeeklyReportLogHaulingConfiguration(precedingWithLogHauling)
    : null;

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
    nextWeekPlanDays: [],
    activities: collectSharedDailyActivitiesForWeeklyRange(
      project.dailyLogs,
      weekStartDate,
      weekEndDate,
      extendToSunday
    ),
    delayItems: [],
    centralMaterialPool: carriedMaterials?.centralMaterialPool ?? [],
    materialDeliveryItems: carriedMaterials?.materialDeliveryItems ?? [],
    materialDeliveryNotes: '',
    showMaterialDeliveryOnPrint:
      carriedMaterials?.showMaterialDeliveryOnPrint ?? true,
    logHaulingItems: carriedLogHauling?.logHaulingItems ?? [],
    logHaulingNotes: '',
    showLogHaulingOnPrint: carriedLogHauling?.showLogHaulingOnPrint ?? true,
    showIndividualFoundationStatusOnPrint:
      carriedMaterials?.showIndividualFoundationStatusOnPrint ?? true,
    documentationItems: collectSharedDailyPhotosForWeeklyRange(
      project.dailyLogs,
      weekStartDate,
      weekEndDate,
      extendToSunday
    ),
  };
}

export interface ImportedDailyLogsWeeklyBundle {
  matchedLogCount: number;
  activities: WeeklyReportActivityItem[];
  delayItems: WeeklyReportDelayItem[];
  documentationItems: WeeklyReportDocumentationItem[];
}

function isBlankDelayPlaceholder(text: string): boolean {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '')
    .trim();
  return (
    normalized.length === 0 ||
    normalized === 'none' ||
    normalized === 'n/a' ||
    normalized === 'na' ||
    normalized === 'nil' ||
    normalized === '-' ||
    normalized === 'no delays' ||
    normalized === 'no delay'
  );
}

/**
 * Extracts activities, delays, and documentation items from daily logs whose date lies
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
    return {
      matchedLogCount: 0,
      activities: [],
      delayItems: [],
      documentationItems: [],
    };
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
  const delayItems: WeeklyReportDelayItem[] = [];
  const documentationItems: WeeklyReportDocumentationItem[] = [];

  for (const log of matched) {
    const logLocation =
      log.foundationsWorked.length === 1
        ? log.foundationsWorked[0]
        : log.foundationsWorked.join(', ');

    const logActivities = (log.activities ?? []).filter(
      (a) => resolveDailyActivityScope(a) === 'shared' && hasActivityContent(a)
    );
    if (logActivities.length > 0) {
      for (const act of logActivities) {
        activities.push({
          id: `wact-imp-${log.id}-${act.id}`,
          sharedActivityId: ensureSharedActivityId(act, 'sact'),
          shareScope: 'shared',
          date: resolveDailyActivityDate(act, log.date),
          location: act.foundationId?.trim() || '',
          description: act.description.trim(),
          status: act.status,
          remarks: act.remarks?.trim() || `Day #${log.dayNumber}`,
        });
      }
    } else if (log.activitiesSummary.trim()) {
      activities.push({
        id: `wact-imp-sum-${log.id}`,
        date: log.date,
        location: logLocation,
        description: log.activitiesSummary.trim(),
        status: 'Completed',
        remarks: `Day #${log.dayNumber}`,
      });
    }

    const structuredDelays = (log.delayItems ?? []).filter(
      (d) =>
        !isBlankDelayPlaceholder(d.description ?? '') ||
        !isBlankDelayPlaceholder(d.impact ?? '')
    );
    if (structuredDelays.length > 0) {
      for (const delay of structuredDelays) {
        const desc = delay.description?.trim() || delay.impact?.trim() || '';
        if (!desc) continue;
        delayItems.push({
          id: `wdel-imp-${log.id}-${delay.id}`,
          date: log.date,
          location: logLocation,
          category: inferWeeklyDelayCategory(`${desc} ${delay.impact ?? ''}`),
          description: desc,
          impact: delay.impact?.trim() || '',
          mitigation: delay.remarks?.trim() || '',
        });
      }
    } else if (
      typeof log.issuesOrDelays === 'string' &&
      !isBlankDelayPlaceholder(log.issuesOrDelays)
    ) {
      const desc = log.issuesOrDelays.trim();
      delayItems.push({
        id: `wdel-imp-txt-${log.id}`,
        date: log.date,
        location: logLocation,
        category: inferWeeklyDelayCategory(desc),
        description: desc,
        impact: '',
        mitigation: `From Daily Log Day #${log.dayNumber}`,
      });
    }

    for (const doc of log.documentationItems ?? []) {
      if (resolveDailyDocumentationScope(doc) !== 'shared') continue;
      if (!doc.photoDataUrl && !doc.description.trim()) continue;
      documentationItems.push({
        id: `wdoc-imp-${log.id}-${doc.id}`,
        sharedPhotoId: ensureSharedPhotoId(doc, 'sdoc'),
        shareScope: 'shared',
        photoDataUrl: doc.photoDataUrl,
        photoName: doc.photoName,
        date: resolveDailyDocDate(doc, log.date),
        location: doc.location?.trim() || log.foundationsWorked.join(', '),
        description: doc.description.trim() || `Site documentation — Day #${log.dayNumber}`,
        remarks: doc.remarks?.trim() || '',
      });
    }
  }

  return {
    matchedLogCount: matched.length,
    activities,
    delayItems,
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

/* -------------------------------------------------------------------------- */
/* Next Week Plan / Lookahead (Per-Day Planned Activities)                    */
/* -------------------------------------------------------------------------- */

export function addDaysToIsoDate(dateIso: string, deltaDays: number): string {
  const parsed = parseIsoDateLocal(dateIso);
  if (!parsed || !Number.isFinite(deltaDays)) return '';
  const shifted = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate() + Math.trunc(deltaDays)
  );
  return formatLocalIsoDate(shifted);
}

/**
 * Computes the suggested next date when adding a new look-ahead day:
 * - If existing days have valid dates, returns the day after the latest scheduled date.
 * - Otherwise starts right after `weekEndDate` (skipping Sunday if `weekEndDate` is Saturday
 *   and `extendToSunday` is false, so a standard Mon–Sat week flows straight into next Monday).
 */
export function getNextLookaheadDate(
  existingDays: readonly WeeklyReportLookaheadDay[] | undefined,
  weekEndDate: string,
  extendToSunday = false,
  weekStartDay: WeekStartDay = 1
): string {
  const validDates = (existingDays ?? [])
    .map((d) => d.date.trim())
    .filter((iso) => parseIsoDateLocal(iso) !== null)
    .sort();

  if (validDates.length > 0) {
    return addDaysToIsoDate(validDates[validDates.length - 1], 1);
  }

  const parsedEnd = parseIsoDateLocal(weekEndDate);
  if (parsedEnd) {
    const endDow = parsedEnd.getDay();
    const isMondayStart = resolveWeekStartDay(weekStartDay) === 1;
    const skipSundayOffset =
      isMondayStart && !extendToSunday && endDow === 6 ? 2 : 1;
    return addDaysToIsoDate(weekEndDate, skipSundayOffset);
  }

  return addDaysToIsoDate(todayLocalIso(), 1);
}

export function createEmptyLookaheadDay(
  date = ''
): WeeklyReportLookaheadDay {
  return {
    id: `wplan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: date.trim(),
    activities: [''],
  };
}

/**
 * Generates a full week of look-ahead day entries (6 days Mon–Sat by default, or 7 days
 * when `extendToSunday` is true or a custom non-Monday start day is configured) starting
 * right after `weekEndDate`, while preserving any dates already present in `existingDays`.
 */
export function buildNextWeekLookaheadDays(
  weekEndDate: string,
  options?: {
    extendToSunday?: boolean;
    weekStartDay?: WeekStartDay;
    existingDays?: readonly WeeklyReportLookaheadDay[];
  }
): WeeklyReportLookaheadDay[] {
  const weekStartDay = resolveWeekStartDay(options?.weekStartDay);
  const includeSeventhDay =
    Boolean(options?.extendToSunday) || weekStartDay !== 1;
  const totalDays = includeSeventhDay ? 7 : 6;
  const firstDate = getNextLookaheadDate(
    undefined,
    weekEndDate,
    Boolean(options?.extendToSunday),
    weekStartDay
  );
  if (!firstDate) return [];

  const existingDateSet = new Set(
    (options?.existingDays ?? [])
      .map((d) => d.date.trim())
      .filter((iso) => iso.length > 0)
  );
  const stamp = Date.now().toString(36);
  const generated: WeeklyReportLookaheadDay[] = [];

  for (let i = 0; i < totalDays; i++) {
    const iso = addDaysToIsoDate(firstDate, i);
    if (!iso || existingDateSet.has(iso)) continue;
    generated.push({
      id: `wplan-${stamp}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      date: iso,
      activities: [''],
    });
  }

  return generated;
}

/**
 * Cleans per-day look-ahead items for saving/printing: trims strings, drops blank
 * activity entries, and omits days that have no non-empty activities.
 */
export function normalizeLookaheadDays(
  days: readonly WeeklyReportLookaheadDay[] | undefined
): WeeklyReportLookaheadDay[] {
  if (!days || days.length === 0) return [];
  const cleaned: WeeklyReportLookaheadDay[] = [];
  for (const day of days) {
    const activities = (day.activities ?? [])
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
    if (activities.length === 0) continue;
    cleaned.push({
      id: day.id,
      date: (day.date ?? '').trim(),
      activities,
    });
  }
  return cleaned;
}

/**
 * Sorts look-ahead days chronologically by valid YYYY-MM-DD date, placing undated days at the end.
 */
export function sortLookaheadDaysChronologically(
  days: readonly WeeklyReportLookaheadDay[] | undefined
): WeeklyReportLookaheadDay[] {
  if (!days || days.length <= 1) return days ? [...days] : [];
  return [...days].sort((a, b) => {
    const aValid = parseIsoDateLocal(a.date ?? '') !== null;
    const bValid = parseIsoDateLocal(b.date ?? '') !== null;
    if (aValid && bValid) return a.date.localeCompare(b.date);
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  });
}

export function countLookaheadActivities(
  days: readonly WeeklyReportLookaheadDay[] | undefined
): { dayCount: number; activityCount: number } {
  const valid = normalizeLookaheadDays(days);
  let activityCount = 0;
  for (const day of valid) {
    activityCount += day.activities.length;
  }
  return {
    dayCount: valid.length,
    activityCount,
  };
}

/* -------------------------------------------------------------------------- */
/* Weekly Activities (Per-Day Grouping & Daily Log Import Helpers)            */
/* -------------------------------------------------------------------------- */

export interface WeeklyActivityDayGroup {
  /** YYYY-MM-DD date string, or '' for undated / legacy activity entries. */
  date: string;
  items: WeeklyReportActivityItem[];
}

/**
 * Groups weekly activities chronologically by their `date` (YYYY-MM-DD), preserving
 * item order within each date and placing undated legacy items at the end.
 */
export function groupWeeklyActivitiesByDate(
  activities: readonly WeeklyReportActivityItem[] | undefined
): WeeklyActivityDayGroup[] {
  if (!activities || activities.length === 0) return [];
  const byDate = new Map<string, WeeklyReportActivityItem[]>();
  for (const item of activities) {
    const key = (item.date ?? '').trim();
    const bucket = byDate.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      byDate.set(key, [item]);
    }
  }

  const groups: WeeklyActivityDayGroup[] = Array.from(byDate.entries()).map(
    ([date, items]) => ({ date, items })
  );

  groups.sort((a, b) => {
    const aValid = parseIsoDateLocal(a.date) !== null;
    const bValid = parseIsoDateLocal(b.date) !== null;
    if (aValid && bValid) return a.date.localeCompare(b.date);
    if (aValid) return -1;
    if (bValid) return 1;
    return a.date.localeCompare(b.date);
  });

  return groups;
}

/**
 * Computes the suggested next date when clicking "+ Add Day" in Weekly Activities:
 * - If existing activities have valid dates, advances +1 day past the latest date.
 * - Otherwise starts at `weekStartDate` (or today if `weekStartDate` is invalid).
 */
export function getNextWeeklyActivityDate(
  existingActivities: readonly WeeklyReportActivityItem[] | undefined,
  weekStartDate: string
): string {
  const validDates = (existingActivities ?? [])
    .map((a) => (a.date ?? '').trim())
    .filter((iso) => parseIsoDateLocal(iso) !== null)
    .sort();

  if (validDates.length > 0) {
    return addDaysToIsoDate(validDates[validDates.length - 1], 1);
  }

  if (parseIsoDateLocal(weekStartDate)) {
    return weekStartDate.trim();
  }

  return todayLocalIso();
}

/**
 * Returns missing YYYY-MM-DD dates spanning [weekStartDate, weekEndDate] (inclusive,
 * capped at 14 days) so users can pre-create all day slots for the reporting week.
 */
export function buildWeekActivityDayDates(
  weekStartDate: string,
  weekEndDate: string,
  options?: {
    existingActivities?: readonly WeeklyReportActivityItem[];
  }
): string[] {
  const start = parseIsoDateLocal(weekStartDate);
  const end = parseIsoDateLocal(weekEndDate);
  if (!start || !end || weekStartDate > weekEndDate) return [];

  const existingDateSet = new Set(
    (options?.existingActivities ?? [])
      .map((a) => (a.date ?? '').trim())
      .filter((iso) => iso.length > 0)
  );

  const dates: string[] = [];
  const startIso = formatLocalIsoDate(start);
  const endIso = formatLocalIsoDate(end);

  for (let i = 0; i < 14; i++) {
    const iso = addDaysToIsoDate(startIso, i);
    if (!iso || iso > endIso) break;
    if (!existingDateSet.has(iso)) {
      dates.push(iso);
    }
  }

  return dates;
}

/**
 * Extracts weekly activity items for a single specific date (YYYY-MM-DD) from Daily Logs.
 */
export function collectActivitiesForDateFromDailyLogs(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  targetDateIso: string
): { matchedLogCount: number; activities: WeeklyReportActivityItem[] } {
  const target = targetDateIso.trim();
  if (!target || !parseIsoDateLocal(target)) {
    return { matchedLogCount: 0, activities: [] };
  }
  const bundle = collectWeeklyEntriesFromDailyLogs(dailyLogs, target, target, {
    extendToSunday: true,
  });
  return {
    matchedLogCount: bundle.matchedLogCount,
    activities: bundle.activities,
  };
}

/**
 * Merges newly imported activities into existing activities, dropping empty blank rows
 * on dates that receive imported items and deduplicating by (date, location, description).
 */
export function mergeImportedWeeklyActivities(
  existing: readonly WeeklyReportActivityItem[] | undefined,
  imported: readonly WeeklyReportActivityItem[]
): { merged: WeeklyReportActivityItem[]; addedCount: number } {
  const importedDates = new Set(
    imported.map((a) => (a.date ?? '').trim()).filter((d) => d.length > 0)
  );

  const keptExisting = (existing ?? []).filter((a) => {
    const hasContent =
      a.description.trim().length > 0 || (a.remarks ?? '').trim().length > 0;
    if (hasContent) return true;
    const d = (a.date ?? '').trim();
    // Drop blank undated rows and drop blank placeholders on dates receiving imports
    return d.length > 0 && !importedDates.has(d);
  });

  const makeKey = (a: WeeklyReportActivityItem) =>
    `${(a.date ?? '').trim()}::${(a.location ?? '').trim().toLowerCase()}::${a.description.trim().toLowerCase()}`;

  const seenIds = new Set(keptExisting.map((a) => a.id));
  const seenSharedIds = new Set(
    keptExisting
      .map((a) => a.sharedActivityId?.trim())
      .filter((sid): sid is string => Boolean(sid))
  );
  const seen = new Set(
    keptExisting
      .filter((a) => a.description.trim().length > 0)
      .map((a) => makeKey(a))
  );

  const uniqueIncoming: WeeklyReportActivityItem[] = [];
  for (const act of imported) {
    const key = makeKey(act);
    const sid = act.sharedActivityId?.trim();
    if (
      seenIds.has(act.id) ||
      (sid && seenSharedIds.has(sid)) ||
      seen.has(key)
    ) {
      continue;
    }
    seenIds.add(act.id);
    if (sid) seenSharedIds.add(sid);
    seen.add(key);
    uniqueIncoming.push(act);
  }

  const grouped = groupWeeklyActivitiesByDate([
    ...keptExisting,
    ...uniqueIncoming,
  ]);
  const merged = grouped.flatMap((g) => g.items);

  return {
    merged,
    addedCount: uniqueIncoming.length,
  };
}

/* -------------------------------------------------------------------------- */
/* Weekly Project Delays & Implementation Constraints                         */
/* -------------------------------------------------------------------------- */

export function createEmptyWeeklyDelay(
  date = '',
  location = '',
  category: WeeklyReportDelayCategory = 'Weather'
): WeeklyReportDelayItem {
  return {
    id: `wdel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: date.trim(),
    location: location.trim(),
    category,
    description: '',
    impact: '',
    mitigation: '',
  };
}

/**
 * Infers the most likely delay category from free-text daily log delay descriptions.
 */
export function inferWeeklyDelayCategory(
  text: string | undefined
): WeeklyReportDelayCategory {
  const value = (text ?? '').toLowerCase();
  if (
    /\b(rain|raining|rainy|typhoon|storm|wind|fog|lightning|thunder|weather|flood)\b/.test(
      value
    )
  ) {
    return 'Weather';
  }
  if (
    /\b(cement|sand|gravel|rebar|steel|bolt|material|supplier|stock|shortage|delivery|deliveries)\b/.test(
      value
    )
  ) {
    return 'Materials';
  }
  if (
    /\b(haul|hauling|road|trail|access|mud|muddy|slippery|bridge|truck|logistics|transport)\b/.test(
      value
    )
  ) {
    return 'Site Access / Logistics';
  }
  if (
    /\b(crane|mixer|vibrator|generator|winch|excavator|backhoe|equipment|machine|breakdown|repair|fuel)\b/.test(
      value
    )
  ) {
    return 'Equipment';
  }
  if (
    /\b(worker|workers|crew|manpower|absent|short-staffed|labor|labour|personnel|operator)\b/.test(
      value
    )
  ) {
    return 'Manpower';
  }
  if (
    /\b(permit|row|right of way|clearance|client|approval|owner|barangay|lgu|landowner|access pass)\b/.test(
      value
    )
  ) {
    return 'Permit / Client / ROW';
  }
  if (
    /\b(design|drawing|plan|revision|spec|specification|rework|survey|elevation|soil|geotech|engineering)\b/.test(
      value
    )
  ) {
    return 'Technical / Design';
  }
  return 'Safety / Other';
}

export function resolveWeeklyDelayCategory(
  category: string | undefined
): WeeklyReportDelayCategory {
  if (
    category &&
    (WEEKLY_DELAY_CATEGORY_OPTIONS as readonly string[]).includes(category)
  ) {
    return category as WeeklyReportDelayCategory;
  }
  return 'Safety / Other';
}

/**
 * Trims fields, drops completely empty delay rows, and sorts chronologically by date
 * (placing undated delays at the end while preserving relative order).
 */
export function normalizeWeeklyDelayItems(
  delays: readonly WeeklyReportDelayItem[] | undefined
): WeeklyReportDelayItem[] {
  if (!delays || delays.length === 0) return [];
  const cleaned: WeeklyReportDelayItem[] = [];
  for (const item of delays) {
    const description = (item.description ?? '').trim();
    const impact = (item.impact ?? '').trim();
    const mitigation = (item.mitigation ?? '').trim();
    if (!description && !impact && !mitigation) continue;
    cleaned.push({
      id: item.id,
      date: (item.date ?? '').trim() || undefined,
      location: (item.location ?? '').trim() || undefined,
      category: resolveWeeklyDelayCategory(item.category),
      description,
      impact: impact || undefined,
      mitigation: mitigation || undefined,
    });
  }

  return cleaned.sort((a, b) => {
    const aDate = a.date ?? '';
    const bDate = b.date ?? '';
    const aValid = parseIsoDateLocal(aDate) !== null;
    const bValid = parseIsoDateLocal(bDate) !== null;
    if (aValid && bValid) return aDate.localeCompare(bDate);
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  });
}

export interface WeeklyDelayDayGroup {
  /** YYYY-MM-DD date string, or '' for undated / general delay entries. */
  date: string;
  items: WeeklyReportDelayItem[];
}

/**
 * Groups weekly delays chronologically by their `date` (YYYY-MM-DD), preserving
 * item order within each date (multiple delays per day) and placing undated items last.
 */
export function groupWeeklyDelaysByDate(
  delays: readonly WeeklyReportDelayItem[] | undefined
): WeeklyDelayDayGroup[] {
  if (!delays || delays.length === 0) return [];
  const byDate = new Map<string, WeeklyReportDelayItem[]>();
  for (const item of delays) {
    const key = (item.date ?? '').trim();
    const bucket = byDate.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      byDate.set(key, [item]);
    }
  }

  const groups: WeeklyDelayDayGroup[] = Array.from(byDate.entries()).map(
    ([date, items]) => ({ date, items })
  );

  groups.sort((a, b) => {
    const aValid = parseIsoDateLocal(a.date) !== null;
    const bValid = parseIsoDateLocal(b.date) !== null;
    if (aValid && bValid) return a.date.localeCompare(b.date);
    if (aValid) return -1;
    if (bValid) return 1;
    return a.date.localeCompare(b.date);
  });

  return groups;
}

/**
 * Computes the suggested next date when clicking "+ Add Day" in Weekly Delays:
 * - If existing delays have valid dates, advances +1 day past the latest date.
 * - Otherwise starts at `weekStartDate` (or today if `weekStartDate` is invalid).
 */
export function getNextWeeklyDelayDate(
  existingDelays: readonly WeeklyReportDelayItem[] | undefined,
  weekStartDate: string
): string {
  const validDates = (existingDelays ?? [])
    .map((d) => (d.date ?? '').trim())
    .filter((iso) => parseIsoDateLocal(iso) !== null)
    .sort();

  if (validDates.length > 0) {
    return addDaysToIsoDate(validDates[validDates.length - 1], 1);
  }

  if (parseIsoDateLocal(weekStartDate)) {
    return weekStartDate.trim();
  }

  return todayLocalIso();
}

/**
 * Returns missing YYYY-MM-DD dates spanning [weekStartDate, weekEndDate] (inclusive,
 * capped at 14 days) so users can pre-create delay day slots for the reporting week.
 */
export function buildWeekDelayDayDates(
  weekStartDate: string,
  weekEndDate: string,
  options?: {
    existingDelays?: readonly WeeklyReportDelayItem[];
  }
): string[] {
  const start = parseIsoDateLocal(weekStartDate);
  const end = parseIsoDateLocal(weekEndDate);
  if (!start || !end || weekStartDate > weekEndDate) return [];

  const existingDateSet = new Set(
    (options?.existingDelays ?? [])
      .map((d) => (d.date ?? '').trim())
      .filter((iso) => iso.length > 0)
  );

  const dates: string[] = [];
  const startIso = formatLocalIsoDate(start);
  const endIso = formatLocalIsoDate(end);

  for (let i = 0; i < 14; i++) {
    const iso = addDaysToIsoDate(startIso, i);
    if (!iso || iso > endIso) break;
    if (!existingDateSet.has(iso)) {
      dates.push(iso);
    }
  }

  return dates;
}

/**
 * Extracts weekly delay items for a single specific date (YYYY-MM-DD) from Daily Logs.
 */
export function collectDelaysForDateFromDailyLogs(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  targetDateIso: string
): { matchedLogCount: number; delayItems: WeeklyReportDelayItem[] } {
  const target = targetDateIso.trim();
  if (!target || !parseIsoDateLocal(target)) {
    return { matchedLogCount: 0, delayItems: [] };
  }
  const bundle = collectWeeklyEntriesFromDailyLogs(dailyLogs, target, target, {
    extendToSunday: true,
  });
  return {
    matchedLogCount: bundle.matchedLogCount,
    delayItems: bundle.delayItems,
  };
}

/**
 * Merges imported delays from daily logs into existing weekly delays, dropping empty
 * placeholders on dates receiving imports and deduplicating by (date, normalized description).
 */
export function mergeImportedWeeklyDelays(
  existing: readonly WeeklyReportDelayItem[] | undefined,
  imported: readonly WeeklyReportDelayItem[]
): { merged: WeeklyReportDelayItem[]; addedCount: number } {
  const importedDates = new Set(
    imported.map((d) => (d.date ?? '').trim()).filter((d) => d.length > 0)
  );

  const keptExisting = (existing ?? []).filter((d) => {
    const hasContent =
      (d.description ?? '').trim().length > 0 ||
      (d.impact ?? '').trim().length > 0 ||
      (d.mitigation ?? '').trim().length > 0;
    if (hasContent) return true;
    const dateKey = (d.date ?? '').trim();
    return dateKey.length > 0 && !importedDates.has(dateKey);
  });

  const makeKey = (d: WeeklyReportDelayItem) =>
    `${(d.date ?? '').trim()}::${(d.description ?? '').trim().toLowerCase().replace(/\s+/g, ' ')}`;

  const seenIds = new Set(keptExisting.map((d) => d.id));
  const seen = new Set(
    keptExisting
      .filter(
        (d) =>
          (d.description ?? '').trim().length > 0 ||
          (d.impact ?? '').trim().length > 0 ||
          (d.mitigation ?? '').trim().length > 0
      )
      .map(makeKey)
  );
  const uniqueIncoming: WeeklyReportDelayItem[] = [];

  for (const item of imported) {
    const key = makeKey(item);
    if (seenIds.has(item.id) || seen.has(key)) continue;
    seenIds.add(item.id);
    seen.add(key);
    uniqueIncoming.push(item);
  }

  const grouped = groupWeeklyDelaysByDate([...keptExisting, ...uniqueIncoming]);

  return {
    merged: grouped.flatMap((g) => g.items),
    addedCount: uniqueIncoming.length,
  };
}

// ============================================================================
// Log Hauling Progress (Felled Logs on Site -> Hauled to Stockyard)
// ============================================================================

export const WEEKLY_LOG_HAULING_UNIT_OPTIONS: readonly string[] = [
  'logs',
  'pcs',
  'cu.m',
  'bd.ft',
  'loads',
];

export function createEmptyWeeklyLogHaulingItem(
  logDescription = '',
  unit = 'logs',
  location = ''
): WeeklyReportLogHaulingItem {
  return {
    id: `wlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    location: location.trim() || undefined,
    logDescription,
    unit: unit.trim() || 'logs',
    felledSiteQty: 0,
    hauledToStockyardQty: 0,
    remarks: '',
  };
}

/**
 * Computes log hauling progress percentage from Felled Logs on Site to Stockyard.
 * Formula: Hauled to Stockyard Qty ÷ Felled on Site Qty × 100 (rounded to 1 decimal).
 */
export function computeLogHaulingPct(
  felledSiteQty: number,
  hauledToStockyardQty: number
): number {
  const felled = Number(felledSiteQty);
  const hauled = Number(hauledToStockyardQty);
  if (!Number.isFinite(felled) || felled <= 0 || !Number.isFinite(hauled) || hauled <= 0) {
    return 0;
  }
  return Math.round((hauled / felled) * 1000) / 10;
}

/**
 * Computes remaining felled logs still on site awaiting hauling to the stockyard.
 */
export function computeLogRemainingOnSiteQty(
  felledSiteQty: number,
  hauledToStockyardQty: number
): number {
  const felled = Math.max(0, Number(felledSiteQty) || 0);
  const hauled = Math.max(0, Number(hauledToStockyardQty) || 0);
  return roundQty2(Math.max(0, felled - hauled));
}

export function normalizeWeeklyLogHaulingItems(
  items: readonly WeeklyReportLogHaulingItem[] | undefined
): WeeklyReportLogHaulingItem[] {
  if (!items || items.length === 0) return [];
  const cleaned: WeeklyReportLogHaulingItem[] = [];
  for (const item of items) {
    const logDescription = (item.logDescription ?? '').trim();
    const felledSiteQty = roundQty2(Math.max(0, Number(item.felledSiteQty) || 0));
    const hauledToStockyardQty = roundQty2(
      Math.max(0, Number(item.hauledToStockyardQty) || 0)
    );
    const remarks = (item.remarks ?? '').trim();
    if (
      !logDescription &&
      felledSiteQty <= 0 &&
      hauledToStockyardQty <= 0 &&
      !remarks
    ) {
      continue;
    }
    cleaned.push({
      id: item.id,
      location: (item.location ?? '').trim() || undefined,
      logDescription,
      unit: (item.unit ?? '').trim() || 'logs',
      felledSiteQty,
      hauledToStockyardQty,
      remarks: remarks || undefined,
    });
  }
  return cleaned;
}

export interface WeeklyLogHaulingSummary {
  itemCount: number;
  totalFelledSiteQty: number;
  totalHauledToStockyardQty: number;
  totalRemainingOnSiteQty: number;
  overallHaulingPct: number;
}

export function computeWeeklyLogHaulingSummary(
  items: readonly WeeklyReportLogHaulingItem[] | undefined
): WeeklyLogHaulingSummary {
  const valid = normalizeWeeklyLogHaulingItems(items);
  let totalFelledSiteQty = 0;
  let totalHauledToStockyardQty = 0;
  let totalRemainingOnSiteQty = 0;

  for (const item of valid) {
    totalFelledSiteQty += item.felledSiteQty;
    totalHauledToStockyardQty += item.hauledToStockyardQty;
    totalRemainingOnSiteQty += computeLogRemainingOnSiteQty(
      item.felledSiteQty,
      item.hauledToStockyardQty
    );
  }

  totalFelledSiteQty = roundQty2(totalFelledSiteQty);
  totalHauledToStockyardQty = roundQty2(totalHauledToStockyardQty);
  totalRemainingOnSiteQty = roundQty2(totalRemainingOnSiteQty);

  return {
    itemCount: valid.length,
    totalFelledSiteQty,
    totalHauledToStockyardQty,
    totalRemainingOnSiteQty,
    overallHaulingPct: computeLogHaulingPct(
      totalFelledSiteQty,
      totalHauledToStockyardQty
    ),
  };
}

export interface ClonedWeeklyLogHaulingConfiguration {
  sourceWeekNumber: number;
  logHaulingItems: WeeklyReportLogHaulingItem[];
  showLogHaulingOnPrint: boolean;
}

export function findPrecedingWeeklyReportWithLogHauling(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  options?: {
    excludeId?: string | null;
    beforeWeekNumber?: number;
    beforeWeekStartDate?: string;
  }
): WeeklyProgressReportEntry | null {
  if (!weeklyReports || weeklyReports.length === 0) return null;

  const excludeId = options?.excludeId ?? null;
  const beforeWeekNumber = options?.beforeWeekNumber;
  const beforeWeekStartDate = options?.beforeWeekStartDate?.trim() || '';

  const candidates = sortWeeklyReportsNewestFirst(weeklyReports).filter(
    (report) => {
      if (excludeId && report.id === excludeId) return false;
      return normalizeWeeklyLogHaulingItems(report.logHaulingItems).length > 0;
    }
  );

  if (candidates.length === 0) return null;

  const hasBoundary =
    typeof beforeWeekNumber === 'number' || beforeWeekStartDate.length > 0;
  if (!hasBoundary) {
    return candidates[0];
  }

  const strictlyPreceding = candidates.find((report) => {
    const earlierByWeek =
      typeof beforeWeekNumber === 'number' &&
      report.weekNumber < beforeWeekNumber;
    const earlierByDate =
      beforeWeekStartDate.length > 0 &&
      Boolean(report.weekStartDate) &&
      report.weekStartDate < beforeWeekStartDate;
    return earlierByWeek || earlierByDate;
  });

  return strictlyPreceding ?? null;
}

export function cloneWeeklyReportLogHaulingConfiguration(
  source: Pick<
    WeeklyProgressReportEntry,
    'weekNumber' | 'logHaulingItems' | 'showLogHaulingOnPrint'
  >
): ClonedWeeklyLogHaulingConfiguration {
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const logHaulingItems = normalizeWeeklyLogHaulingItems(
    source.logHaulingItems
  ).map((item, idx) => ({
    ...item,
    id: `wlog-carry-${stamp}-${idx}`,
  }));

  return {
    sourceWeekNumber: source.weekNumber,
    logHaulingItems,
    showLogHaulingOnPrint: source.showLogHaulingOnPrint !== false,
  };
}



