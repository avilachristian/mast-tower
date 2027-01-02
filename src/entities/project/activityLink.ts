import {
  findMatchingDailyLogsForDate,
  findMatchingWeeklyReportsForDate,
  isDateWithinWeeklyReport,
} from './documentationPhotoLink';
import { normalizeIsoDate } from './photoTakenDate';
import type {
  DailyActivityLogEntry,
  DailyLogActivityItem,
  DocumentationPhotoScope,
  WeeklyProgressReportEntry,
  WeeklyReportActivityItem,
} from './types';

function generateSharedActivityId(prefix = 'sact'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Resolves the effective sharing scope of a Daily Log activity item.
 * Defaults to `'shared'` so dated daily activities link across Daily Logs & Weekly Reports
 * unless explicitly limited to `'daily_only'` or `'weekly_only'`.
 */
export function resolveDailyActivityScope(
  item?: Pick<DailyLogActivityItem, 'shareScope'>
): DocumentationPhotoScope {
  if (item?.shareScope === 'daily_only' || item?.shareScope === 'weekly_only') {
    return item.shareScope;
  }
  return 'shared';
}

/**
 * Resolves the effective sharing scope of a Weekly Report activity item.
 * Defaults to `'shared'` unless explicitly limited to `'weekly_only'` or `'daily_only'`.
 */
export function resolveWeeklyActivityScope(
  item?: Pick<WeeklyReportActivityItem, 'shareScope'>
): DocumentationPhotoScope {
  if (item?.shareScope === 'daily_only' || item?.shareScope === 'weekly_only') {
    return item.shareScope;
  }
  return 'shared';
}

/** Resolves the YYYY-MM-DD date logged for a Daily Log activity item. */
export function resolveDailyActivityDate(
  item: Pick<DailyLogActivityItem, 'date'> | undefined,
  fallbackLogDate: string
): string {
  const explicit = normalizeIsoDate(item?.date);
  if (explicit) return explicit;
  return normalizeIsoDate(fallbackLogDate) || fallbackLogDate.trim();
}

/** Ensures a stable `sharedActivityId` exists when an activity participates in cross-report linking. */
export function ensureSharedActivityId(
  item: { id?: string; sharedActivityId?: string },
  prefix = 'sact'
): string {
  const existing = item.sharedActivityId?.trim();
  if (existing) return existing;
  const fallbackId = item.id?.trim();
  if (fallbackId && fallbackId.startsWith(`${prefix}-`)) return fallbackId;
  return generateSharedActivityId(prefix);
}

/** Returns true when an activity row has meaningful description or remarks content worth syncing. */
export function hasActivityContent(
  item: Pick<DailyLogActivityItem, 'description' | 'remarks'> | undefined
): boolean {
  if (!item) return false;
  return item.description.trim().length > 0 || (item.remarks ?? '').trim().length > 0;
}

export function findMatchingWeeklyReportsForActivityDate(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  dateIso: string
): WeeklyProgressReportEntry[] {
  return findMatchingWeeklyReportsForDate(weeklyReports, dateIso);
}

export function findMatchingDailyLogsForActivityDate(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  dateIso: string
): DailyActivityLogEntry[] {
  return findMatchingDailyLogsForDate(dailyLogs, dateIso);
}

function toWeeklyActivityItem(
  item: DailyLogActivityItem,
  logDate: string,
  existingWeekly?: WeeklyReportActivityItem,
  fallbackId?: string
): WeeklyReportActivityItem {
  const sharedActivityId = ensureSharedActivityId(
    item.sharedActivityId ? item : existingWeekly ?? item,
    'sact'
  );
  const resolvedDate = resolveDailyActivityDate(item, logDate);
  const location = item.foundationId?.trim() || existingWeekly?.location?.trim() || '';
  const remarks = item.remarks?.trim() ?? existingWeekly?.remarks?.trim() ?? '';

  return {
    id: existingWeekly?.id || fallbackId || `wact-link-${sharedActivityId}`,
    sharedActivityId,
    shareScope: 'shared',
    date: resolvedDate,
    location,
    description: item.description.trim(),
    status: item.status,
    ...(remarks ? { remarks } : {}),
  };
}

function toDailyActivityItem(
  item: WeeklyReportActivityItem,
  logDate: string,
  existingDaily?: DailyLogActivityItem,
  fallbackId?: string
): DailyLogActivityItem {
  const sharedActivityId = ensureSharedActivityId(
    item.sharedActivityId ? item : existingDaily ?? item,
    'sact'
  );
  const resolvedDate = normalizeIsoDate(item.date) || logDate;
  const foundationId = item.location?.trim() || existingDaily?.foundationId?.trim() || '';
  const remarks = item.remarks?.trim() ?? existingDaily?.remarks?.trim() ?? '';

  return {
    ...(existingDaily ?? {}),
    id: existingDaily?.id || fallbackId || `dact-link-${sharedActivityId}`,
    sharedActivityId,
    shareScope: 'shared',
    date: resolvedDate,
    foundationId,
    description: item.description.trim(),
    status: item.status,
    remarks,
  };
}

/**
 * Collects all `'shared'` activities from Weekly Reports covering `logDate`
 * so opening/creating a Daily Log automatically shows them.
 */
export function collectSharedWeeklyActivitiesForDailyDate(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  logDate: string,
  excludeSharedIds?: ReadonlySet<string>
): DailyLogActivityItem[] {
  const target = normalizeIsoDate(logDate);
  if (!target || !weeklyReports || weeklyReports.length === 0) return [];

  const matchingReports = findMatchingWeeklyReportsForDate(weeklyReports, target);
  if (matchingReports.length === 0) return [];

  const seenShared = new Set<string>();
  const collected: DailyLogActivityItem[] = [];

  for (const report of matchingReports) {
    for (const act of report.activities ?? []) {
      const scope = resolveWeeklyActivityScope(act);
      if (scope !== 'shared') continue;
      if (!hasActivityContent(act)) continue;
      const actDate = normalizeIsoDate(act.date);
      if (actDate !== target) continue;

      const sharedId = ensureSharedActivityId(act, 'sact');
      if (excludeSharedIds?.has(sharedId) || seenShared.has(sharedId)) continue;
      seenShared.add(sharedId);

      collected.push(toDailyActivityItem({ ...act, sharedActivityId: sharedId }, target));
    }
  }

  return collected;
}

/**
 * Collects all `'shared'` activities from Daily Logs matching the Weekly Report date range
 * so creating/syncing a Weekly Report automatically includes them.
 */
export function collectSharedDailyActivitiesForWeeklyRange(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  weekStartDate: string,
  weekEndDate: string,
  extendToSunday = false,
  excludeSharedIds?: ReadonlySet<string>
): WeeklyReportActivityItem[] {
  const start = normalizeIsoDate(weekStartDate);
  const end = normalizeIsoDate(weekEndDate);
  if (!dailyLogs || dailyLogs.length === 0 || !start || !end || start > end) return [];

  const dummyReport = {
    weekStartDate: start,
    weekEndDate: end,
    extendToSunday,
  };

  const sortedLogs = [...dailyLogs].sort(
    (a, b) => a.date.localeCompare(b.date) || a.dayNumber - b.dayNumber
  );

  const seenShared = new Set<string>();
  const collected: WeeklyReportActivityItem[] = [];

  for (const log of sortedLogs) {
    const acts = log.activities ?? [];
    for (const act of acts) {
      if (resolveDailyActivityScope(act) !== 'shared') continue;
      if (!hasActivityContent(act)) continue;
      const actDate = resolveDailyActivityDate(act, log.date);
      if (!isDateWithinWeeklyReport(actDate, dummyReport)) continue;

      const sharedId = ensureSharedActivityId(act, 'sact');
      if (excludeSharedIds?.has(sharedId) || seenShared.has(sharedId)) continue;
      seenShared.add(sharedId);

      collected.push(
        toWeeklyActivityItem({ ...act, sharedActivityId: sharedId }, log.date)
      );
    }
  }

  return collected;
}

export interface ActivitySyncResult {
  dailyLogs: DailyActivityLogEntry[];
  weeklyReports: WeeklyProgressReportEntry[];
}

/**
 * Synchronizes a saved Daily Log's activities into matching Weekly Reports:
 * - `'shared'` activities link via `sharedActivityId` into matching Weekly Reports (updating description, location, status, remarks, date).
 * - `'daily_only'` items strip any previously linked copy from Weekly Reports.
 * - `'weekly_only'` items move to the matching Weekly Report (when one covers the activity date) and are stripped from Daily.
 * - Explicit `removedSharedActivityIds` remove linked items from matching Weekly Reports & Daily Logs.
 */
export function syncDailyLogActivitiesToWeeklyReports(
  dailyLogs: readonly DailyActivityLogEntry[],
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  options?: {
    targetLogId?: string;
    removedSharedActivityIds?: readonly string[];
  }
): ActivitySyncResult {
  const reports = [...(weeklyReports ?? [])];
  const targetLog = options?.targetLogId
    ? dailyLogs.find((l) => l.id === options.targetLogId)
    : undefined;

  if (!targetLog) {
    return {
      dailyLogs: [...dailyLogs],
      weeklyReports: reports,
    };
  }

  const removedIds = new Set(
    (options?.removedSharedActivityIds ?? []).map((id) => id.trim()).filter(Boolean)
  );
  const dailyOnlySharedIds = new Set<string>();
  const weeklyOnlyPromotedByDate: Array<{
    date: string;
    item: WeeklyReportActivityItem;
    sourceSharedId?: string;
    sourceActId: string;
  }> = [];

  const nextSharedById = new Map<
    string,
    { date: string; source: DailyLogActivityItem }
  >();
  const updatedTargetActivities: DailyLogActivityItem[] = [];

  for (const act of targetLog.activities ?? []) {
    if (act.sharedActivityId && removedIds.has(act.sharedActivityId)) continue;
    const scope = resolveDailyActivityScope(act);
    const resolvedDate = resolveDailyActivityDate(act, targetLog.date);

    if (scope === 'daily_only') {
      if (act.sharedActivityId) {
        dailyOnlySharedIds.add(act.sharedActivityId);
      }
      updatedTargetActivities.push({
        ...act,
        date: resolvedDate,
        shareScope: 'daily_only',
      });
      continue;
    }

    if (scope === 'weekly_only') {
      const matching = findMatchingWeeklyReportsForDate(reports, resolvedDate);
      if (matching.length > 0 && hasActivityContent(act)) {
        const sharedId = ensureSharedActivityId(act, 'sact');
        weeklyOnlyPromotedByDate.push({
          date: resolvedDate,
          sourceSharedId: act.sharedActivityId,
          sourceActId: act.id,
          item: {
            id: `wact-only-${sharedId}`,
            sharedActivityId: sharedId,
            shareScope: 'weekly_only',
            date: resolvedDate,
            location: act.foundationId?.trim() || '',
            description: act.description.trim(),
            status: act.status,
            ...(act.remarks?.trim() ? { remarks: act.remarks.trim() } : {}),
          },
        });
        // Moved into Weekly Report only — strip from Daily Log
        continue;
      }
      updatedTargetActivities.push({
        ...act,
        date: resolvedDate,
        shareScope: 'weekly_only',
      });
      continue;
    }

    // Shared activity
    if (!hasActivityContent(act)) {
      updatedTargetActivities.push({
        ...act,
        shareScope: 'shared',
      });
      continue;
    }

    const sharedId = ensureSharedActivityId(act, 'sact');
    const normalizedAct: DailyLogActivityItem = {
      ...act,
      sharedActivityId: sharedId,
      shareScope: 'shared',
      date: resolvedDate,
    };
    nextSharedById.set(sharedId, { date: resolvedDate, source: normalizedAct });
    updatedTargetActivities.push(normalizedAct);
  }

  // Update Daily Logs (applying normalized sharedActivityId + removing deleted shared IDs across peer logs)
  const nextDailyLogs = dailyLogs.map((log) => {
    if (log.id === targetLog.id) {
      return {
        ...log,
        activities: updatedTargetActivities,
      };
    }
    if (removedIds.size === 0 && nextSharedById.size === 0 && dailyOnlySharedIds.size === 0) {
      return log;
    }
    let changed = false;
    const mapped = (log.activities ?? [])
      .filter((act) => {
        if (!act.sharedActivityId) return true;
        if (removedIds.has(act.sharedActivityId)) {
          changed = true;
          return false;
        }
        return true;
      })
      .map((act) => {
        if (!act.sharedActivityId) return act;
        const incoming = nextSharedById.get(act.sharedActivityId);
        if (incoming && incoming.date === log.date) {
          changed = true;
          return toDailyActivityItem(
            toWeeklyActivityItem(incoming.source, targetLog.date),
            log.date,
            act,
            act.id
          );
        }
        return act;
      });
    return changed ? { ...log, activities: mapped } : log;
  });

  // Update Weekly Reports
  const nextReports = reports.map((report) => {
    let items = [...(report.activities ?? [])];
    let changed = false;

    if (removedIds.size > 0 || dailyOnlySharedIds.size > 0) {
      const filtered = items.filter((item) => {
        const sid = item.sharedActivityId?.trim();
        if (!sid) return true;
        if (removedIds.has(sid) || dailyOnlySharedIds.has(sid)) {
          changed = true;
          return false;
        }
        return true;
      });
      items = filtered;
    }

    // Update or remove existing shared items belonging to this saved log
    const touchedIds = new Set<string>();
    const afterExistingUpdate: WeeklyReportActivityItem[] = [];
    for (const item of items) {
      const sid = item.sharedActivityId?.trim();
      if (sid && nextSharedById.has(sid)) {
        const { date, source } = nextSharedById.get(sid)!;
        if (isDateWithinWeeklyReport(date, report)) {
          touchedIds.add(sid);
          changed = true;
          afterExistingUpdate.push(
            toWeeklyActivityItem(source, targetLog.date, item, item.id)
          );
        } else {
          // Date moved out of this week's period
          changed = true;
        }
        continue;
      }
      afterExistingUpdate.push(item);
    }
    items = afterExistingUpdate;

    // Append new shared items whose date falls in this Weekly Report
    for (const [sid, { date, source }] of nextSharedById.entries()) {
      if (touchedIds.has(sid)) continue;
      if (!isDateWithinWeeklyReport(date, report)) continue;
      // Drop blank placeholders on dates receiving synced rows
      items = items.filter(
        (existing) =>
          hasActivityContent(existing) ||
          normalizeIsoDate(existing.date) !== date
      );
      items.push(toWeeklyActivityItem(source, targetLog.date));
      changed = true;
    }

    // Apply items switched to weekly_only from target Daily Log
    for (const promoted of weeklyOnlyPromotedByDate) {
      if (!isDateWithinWeeklyReport(promoted.date, report)) continue;
      const idx = promoted.sourceSharedId
        ? items.findIndex((i) => i.sharedActivityId === promoted.sourceSharedId)
        : -1;
      if (idx >= 0) {
        items[idx] = {
          ...promoted.item,
          id: items[idx].id,
        };
      } else {
        items = items.filter(
          (existing) =>
            hasActivityContent(existing) ||
            normalizeIsoDate(existing.date) !== promoted.date
        );
        items.push(promoted.item);
      }
      changed = true;
    }

    return changed
      ? {
          ...report,
          activities: items,
        }
      : report;
  });

  return {
    dailyLogs: nextDailyLogs,
    weeklyReports: nextReports,
  };
}

/**
 * Synchronizes a saved Weekly Report's activities back into Daily Logs:
 * - `'shared'` items link via `sharedActivityId` into matching Daily Logs (by activity `date`),
 *   updating `description`, `foundationId` (`location`), `status`, and `remarks` while preserving
 *   Daily-only DSR fields (`planDate`, `actualDate`, `pctComplete`, `delayDays`).
 * - `'weekly_only'` items strip any linked copy from Daily Logs.
 * - `'daily_only'` items move to the matching Daily Log (when one exists for that date) and are stripped from Weekly.
 * - Explicit `removedSharedActivityIds` strip linked copies from Daily Logs & Weekly Reports.
 */
export function syncWeeklyReportActivitiesToDailyLogs(
  weeklyReports: readonly WeeklyProgressReportEntry[],
  dailyLogs: readonly DailyActivityLogEntry[],
  options?: {
    targetReportId?: string;
    removedSharedActivityIds?: readonly string[];
  }
): ActivitySyncResult {
  const logs = [...dailyLogs];
  const targetReport = options?.targetReportId
    ? weeklyReports.find((r) => r.id === options.targetReportId)
    : undefined;

  if (!targetReport) {
    return {
      dailyLogs: logs,
      weeklyReports: [...weeklyReports],
    };
  }

  const removedIds = new Set(
    (options?.removedSharedActivityIds ?? []).map((id) => id.trim()).filter(Boolean)
  );
  const weeklyOnlySharedIds = new Set<string>();
  const dailyOnlyPromotedByDate: Array<{
    date: string;
    item: DailyLogActivityItem;
    sourceSharedId?: string;
  }> = [];

  const nextSharedById = new Map<
    string,
    { date: string; source: WeeklyReportActivityItem }
  >();
  const updatedTargetActivities: WeeklyReportActivityItem[] = [];

  for (const act of targetReport.activities ?? []) {
    if (act.sharedActivityId && removedIds.has(act.sharedActivityId)) continue;
    const scope = resolveWeeklyActivityScope(act);
    const actDate = normalizeIsoDate(act.date);

    if (scope === 'weekly_only') {
      if (act.sharedActivityId) {
        weeklyOnlySharedIds.add(act.sharedActivityId);
      }
      updatedTargetActivities.push({
        ...act,
        shareScope: 'weekly_only',
      });
      continue;
    }

    if (scope === 'daily_only') {
      const matchingLogs = actDate
        ? findMatchingDailyLogsForDate(logs, actDate)
        : [];
      if (actDate && matchingLogs.length > 0 && hasActivityContent(act)) {
        const sharedId = ensureSharedActivityId(act, 'sact');
        dailyOnlyPromotedByDate.push({
          date: actDate,
          sourceSharedId: act.sharedActivityId,
          item: {
            id: `dact-only-${sharedId}`,
            sharedActivityId: sharedId,
            shareScope: 'daily_only',
            date: actDate,
            foundationId: act.location?.trim() || '',
            description: act.description.trim(),
            status: act.status,
            remarks: act.remarks?.trim() || '',
          },
        });
        // Moved into Daily Log only — strip from Weekly Report
        continue;
      }
      updatedTargetActivities.push({
        ...act,
        shareScope: 'daily_only',
      });
      continue;
    }

    // Shared activity
    if (!hasActivityContent(act)) {
      updatedTargetActivities.push({
        ...act,
        shareScope: 'shared',
      });
      continue;
    }

    const sharedId = ensureSharedActivityId(act, 'sact');
    const normalizedAct: WeeklyReportActivityItem = {
      ...act,
      sharedActivityId: sharedId,
      shareScope: 'shared',
      ...(actDate ? { date: actDate } : {}),
    };
    if (actDate) {
      nextSharedById.set(sharedId, { date: actDate, source: normalizedAct });
    }
    updatedTargetActivities.push(normalizedAct);
  }

  // Update Weekly Reports (clean updated target report + remove deleted shared IDs across siblings)
  const nextReports = weeklyReports.map((report) => {
    if (report.id === targetReport.id) {
      return {
        ...report,
        activities: updatedTargetActivities,
      };
    }
    if (removedIds.size === 0) return report;
    const filtered = (report.activities ?? []).filter(
      (item) => !item.sharedActivityId || !removedIds.has(item.sharedActivityId)
    );
    return filtered.length !== (report.activities?.length ?? 0)
      ? { ...report, activities: filtered }
      : report;
  });

  // Push updates & removals into Daily Logs
  const nextDailyLogs = logs.map((log) => {
    let items = [...(log.activities ?? [])];
    let changed = false;

    if (removedIds.size > 0 || weeklyOnlySharedIds.size > 0) {
      const filtered = items.filter((item) => {
        const sid = item.sharedActivityId?.trim();
        if (!sid) return true;
        if (removedIds.has(sid) || weeklyOnlySharedIds.has(sid)) {
          changed = true;
          return false;
        }
        return true;
      });
      items = filtered;
    }

    const touchedIds = new Set<string>();
    const afterExistingUpdate: DailyLogActivityItem[] = [];
    for (const item of items) {
      const sid = item.sharedActivityId?.trim();
      if (sid && nextSharedById.has(sid)) {
        const { date, source } = nextSharedById.get(sid)!;
        if (date === log.date) {
          touchedIds.add(sid);
          changed = true;
          afterExistingUpdate.push(
            toDailyActivityItem(source, log.date, item, item.id)
          );
        } else {
          // Date changed away from this log's date
          changed = true;
        }
        continue;
      }
      afterExistingUpdate.push(item);
    }
    items = afterExistingUpdate;

    // Append new shared entries whose date matches this Daily Log
    for (const [sid, { date, source }] of nextSharedById.entries()) {
      if (touchedIds.has(sid)) continue;
      if (date !== log.date) continue;
      // Drop empty placeholder row if this log currently only has blank placeholder(s)
      items = items.filter((existing) => hasActivityContent(existing));
      items.push(toDailyActivityItem(source, log.date));
      changed = true;
    }

    // Apply items switched to daily_only
    for (const promoted of dailyOnlyPromotedByDate) {
      if (promoted.date !== log.date) continue;
      const idx = promoted.sourceSharedId
        ? items.findIndex((i) => i.sharedActivityId === promoted.sourceSharedId)
        : -1;
      if (idx >= 0) {
        items[idx] = {
          ...items[idx],
          ...promoted.item,
          id: items[idx].id,
        };
      } else {
        items = items.filter((existing) => hasActivityContent(existing));
        items.push(promoted.item);
      }
      changed = true;
    }

    return changed ? { ...log, activities: items } : log;
  });

  return {
    dailyLogs: nextDailyLogs,
    weeklyReports: nextReports,
  };
}
