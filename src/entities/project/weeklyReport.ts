import { formatDateWithWeekday, todayLocalIso } from '../../shared/lib/dateUtils';
import type {
  DailyActivityLogEntry,
  MastProjectState,
  WeeklyProgressReportEntry,
  WeeklyReportActivityItem,
  WeeklyReportActivityStatus,
  WeeklyReportDocumentationItem,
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
 * Computes Monday-to-Sunday bounds for the week containing `referenceDateIso`.
 */
export function getDefaultWeekBounds(
  referenceDateIso: string = todayLocalIso()
): { weekStartDate: string; weekEndDate: string } {
  const base = parseIsoDateLocal(referenceDateIso) ?? new Date();
  const dayOfWeek = base.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  return {
    weekStartDate: formatLocalIsoDate(monday),
    weekEndDate: formatLocalIsoDate(sunday),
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

export function createDefaultWeeklyReportDraft(
  project: Pick<MastProjectState, 'preparedBy' | 'reportDetails' | 'weeklyReports' | 'lastUpdated'>,
  referenceDateIso?: string
): Omit<WeeklyProgressReportEntry, 'id' | 'createdAt' | 'updatedAt'> {
  const weekNumber = getNextWeeklyReportNumber(project.weeklyReports);
  const { weekStartDate, weekEndDate } = getDefaultWeekBounds(
    referenceDateIso || todayLocalIso()
  );
  const preparedBy =
    project.reportDetails?.preparedBy?.trim() || project.preparedBy?.trim() || '';

  return {
    weekNumber,
    title: `Week ${weekNumber} Progress Report`,
    weekStartDate,
    weekEndDate,
    preparedBy,
    summaryNotes: '',
    nextWeekPlan: '',
    activities: [createEmptyWeeklyActivity()],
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
  weekEndDate: string
): ImportedDailyLogsWeeklyBundle {
  const start = weekStartDate.trim();
  const end = weekEndDate.trim();
  if (!dailyLogs || dailyLogs.length === 0 || !start || !end || start > end) {
    return { matchedLogCount: 0, activities: [], documentationItems: [] };
  }

  const matched = [...dailyLogs]
    .filter((log) => log.date >= start && log.date <= end)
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
}): WeeklyReportValidationResult {
  const errors: string[] = [];

  if (!Number.isInteger(draft.weekNumber) || draft.weekNumber < 1) {
    errors.push('Week number must be a whole number of at least 1.');
  }
  if (!parseIsoDateLocal(draft.weekStartDate)) {
    errors.push('Please select a valid week start date.');
  }
  if (!parseIsoDateLocal(draft.weekEndDate)) {
    errors.push('Please select a valid week end date.');
  }
  if (
    parseIsoDateLocal(draft.weekStartDate) &&
    parseIsoDateLocal(draft.weekEndDate) &&
    draft.weekStartDate > draft.weekEndDate
  ) {
    errors.push('Week start date cannot be after week end date.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
