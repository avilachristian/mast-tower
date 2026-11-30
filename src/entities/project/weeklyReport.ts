import { formatDateWithWeekday, todayLocalIso } from '../../shared/lib/dateUtils';
import { computeCentralMaterialStatuses } from './haulingInventory';
import type {
  DailyActivityLogEntry,
  MastProjectState,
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

/**
 * Computes Monday-to-Saturday bounds (or Monday-to-Sunday when `extendToSunday` is true)
 * for the work week containing `referenceDateIso`.
 * If `referenceDateIso` is a Sunday and `extendToSunday` is false, returns the Mon–Sat week that just ended.
 */
export function getDefaultWeekBounds(
  referenceDateIso: string = todayLocalIso(),
  extendToSunday = false
): { weekStartDate: string; weekEndDate: string } {
  const base = parseIsoDateLocal(referenceDateIso) ?? new Date();
  const dayOfWeek = base.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
  const endOffsetDays = extendToSunday ? 6 : 5;
  const endDate = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + endOffsetDays
  );

  return {
    weekStartDate: formatLocalIsoDate(monday),
    weekEndDate: formatLocalIsoDate(endDate),
  };
}

/**
 * Returns the maximum end date (Saturday by default, or Sunday when `extendToSunday` is true)
 * for the reporting week containing `dateIso`. Returns null if `dateIso` is invalid.
 */
export function getWeekMaxEndDate(
  dateIso: string,
  extendToSunday = false
): string | null {
  const parsed = parseIsoDateLocal(dateIso);
  if (!parsed) return null;
  return getDefaultWeekBounds(dateIso, extendToSunday).weekEndDate;
}

/**
 * Returns the Saturday (ISO YYYY-MM-DD) ending the Monday-to-Saturday work week
 * for a given ISO date string. Returns null if `dateIso` is invalid.
 */
export function getSaturdayOfWeek(dateIso: string): string | null {
  return getWeekMaxEndDate(dateIso, false);
}

/**
 * Keeps weekStartDate, weekEndDate, and extendToSunday consistent when the user changes
 * Week Start Date so switching to an earlier or later week never leaves the report invalid.
 */
export function adjustWeekDatesOnStartChange(
  newStartDate: string,
  currentEndDate: string,
  extendToSunday: boolean
): { weekStartDate: string; weekEndDate: string; extendToSunday: boolean } {
  const parsedStart = parseIsoDateLocal(newStartDate);
  if (!parsedStart) {
    return {
      weekStartDate: newStartDate,
      weekEndDate: currentEndDate,
      extendToSunday,
    };
  }

  const nextExtendToSunday = parsedStart.getDay() === 0 ? true : extendToSunday;
  const maxEnd = getWeekMaxEndDate(newStartDate, nextExtendToSunday);
  const parsedEnd = parseIsoDateLocal(currentEndDate);

  const endOutOfRange =
    !parsedEnd ||
    currentEndDate < newStartDate ||
    (maxEnd !== null && currentEndDate > maxEnd) ||
    (!nextExtendToSunday && parsedEnd.getDay() === 0);

  return {
    weekStartDate: newStartDate,
    weekEndDate: endOutOfRange && maxEnd ? maxEnd : currentEndDate,
    extendToSunday: nextExtendToSunday,
  };
}

/**
 * Keeps weekStartDate, weekEndDate, and extendToSunday consistent when the user changes
 * Week End Date (e.g., selecting Sunday automatically enables Extend to Sunday, and
 * jumping to a different week aligns Week Start Date to that week's Monday).
 */
export function adjustWeekDatesOnEndChange(
  currentStartDate: string,
  newEndDate: string,
  extendToSunday: boolean
): { weekStartDate: string; weekEndDate: string; extendToSunday: boolean } {
  const parsedEnd = parseIsoDateLocal(newEndDate);
  if (!parsedEnd) {
    return {
      weekStartDate: currentStartDate,
      weekEndDate: newEndDate,
      extendToSunday,
    };
  }

  const isSundayEnd = parsedEnd.getDay() === 0;
  const nextExtendToSunday = isSundayEnd ? true : extendToSunday;
  const parsedStart = parseIsoDateLocal(currentStartDate);

  if (!parsedStart) {
    const bounds = getDefaultWeekBounds(newEndDate, nextExtendToSunday);
    return {
      weekStartDate: bounds.weekStartDate,
      weekEndDate: newEndDate,
      extendToSunday: nextExtendToSunday,
    };
  }

  const maxEndForStart = getWeekMaxEndDate(currentStartDate, nextExtendToSunday);
  if (
    newEndDate < currentStartDate ||
    (maxEndForStart !== null && newEndDate > maxEndForStart)
  ) {
    const bounds = getDefaultWeekBounds(newEndDate, nextExtendToSunday);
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
  unit = 'bags'
): WeeklyReportMaterialDeliveryItem {
  return {
    id: `wmat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    materialName,
    unit,
    estimatedRequiredQty: 0,
    stockyardQty: 0,
    siteQty: 0,
    remarks: '',
  };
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
  project: Pick<MastProjectState, 'preparedBy' | 'reportDetails' | 'weeklyReports' | 'lastUpdated'>,
  referenceDateIso?: string
): Omit<WeeklyProgressReportEntry, 'id' | 'createdAt' | 'updatedAt'> {
  const weekNumber = getNextWeeklyReportNumber(project.weeklyReports);
  const { weekStartDate, weekEndDate } = getDefaultWeekBounds(
    referenceDateIso || todayLocalIso(),
    false
  );
  const preparedBy =
    project.reportDetails?.preparedBy?.trim() || project.preparedBy?.trim() || '';

  return {
    weekNumber,
    title: `Week ${weekNumber} Progress Report`,
    weekStartDate,
    weekEndDate,
    extendToSunday: false,
    preparedBy,
    summaryNotes: '',
    nextWeekPlan: '',
    activities: [createEmptyWeeklyActivity()],
    materialDeliveryItems: [],
    materialDeliveryNotes: '',
    showMaterialDeliveryOnPrint: true,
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
}

export function validateWeeklyReportDraft(draft: {
  weekNumber: number;
  weekStartDate: string;
  weekEndDate: string;
  extendToSunday?: boolean;
}): WeeklyReportValidationResult {
  const errors: string[] = [];
  const parsedStart = parseIsoDateLocal(draft.weekStartDate);
  const parsedEnd = parseIsoDateLocal(draft.weekEndDate);
  const extendToSunday = Boolean(draft.extendToSunday);

  if (!Number.isInteger(draft.weekNumber) || draft.weekNumber < 1) {
    errors.push('Week number must be a whole number of at least 1.');
  }
  if (!parsedStart) {
    errors.push('Please select a valid week start date.');
  } else if (!extendToSunday && parsedStart.getDay() === 0) {
    errors.push(
      'Week start date must be between Monday and Saturday (enable "Extend to Sunday" to include Sunday).'
    );
  }
  if (!parsedEnd) {
    errors.push('Please select a valid week end date.');
  } else if (!extendToSunday && parsedEnd.getDay() === 0) {
    errors.push(
      'Week end date can only be up to Saturday (enable "Extend to Sunday" to extend through Sunday).'
    );
  }
  if (parsedStart && parsedEnd && draft.weekStartDate > draft.weekEndDate) {
    errors.push('Week start date cannot be after week end date.');
  } else if (parsedStart && parsedEnd) {
    const startAllowed = extendToSunday || parsedStart.getDay() !== 0;
    const endAllowed = extendToSunday || parsedEnd.getDay() !== 0;
    if (startAllowed && endAllowed) {
      const maxEnd = getWeekMaxEndDate(draft.weekStartDate, extendToSunday);
      if (maxEnd && draft.weekEndDate > maxEnd) {
        const cutoffDay = extendToSunday ? 'Sunday' : 'Saturday';
        errors.push(`Weekly report period can only run up to ${cutoffDay} (${maxEnd}).`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
