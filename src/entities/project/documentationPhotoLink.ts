import { normalizeIsoDate, parseDateFromFilename } from './photoTakenDate';
import type {
  DailyActivityLogEntry,
  DailyLogDocumentationItem,
  DocumentationPhotoScope,
  MastProjectState,
  ProjectFileItem,
  WeeklyProgressReportEntry,
  WeeklyReportDocumentationItem,
} from './types';

function parseLocalIsoDate(iso: string): Date | null {
  const trimmed = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Resolves the effective sharing scope of a Daily Log documentation item.
 * Defaults to `'shared'` so dated field photos link across Daily Logs & Weekly Reports
 * unless explicitly limited to `'daily_only'` or `'weekly_only'`.
 */
export function resolveDailyDocumentationScope(
  doc: Pick<DailyLogDocumentationItem, 'shareScope'>
): DocumentationPhotoScope {
  if (doc.shareScope === 'daily_only' || doc.shareScope === 'weekly_only') {
    return doc.shareScope;
  }
  return 'shared';
}

/**
 * Resolves the effective sharing scope of a Weekly Report documentation item.
 * Defaults to `'shared'` unless explicitly limited to `'weekly_only'` or `'daily_only'`.
 */
export function resolveWeeklyDocumentationScope(
  doc: Pick<WeeklyReportDocumentationItem, 'shareScope'>
): DocumentationPhotoScope {
  if (doc.shareScope === 'daily_only' || doc.shareScope === 'weekly_only') {
    return doc.shareScope;
  }
  return 'shared';
}

/** Resolves the YYYY-MM-DD date logged for a Daily Log documentation item. */
export function resolveDailyDocDate(
  doc: Pick<DailyLogDocumentationItem, 'date'>,
  parentLogDate: string
): string {
  return doc.date?.trim() || parentLogDate.trim();
}

/** Creates or preserves a stable sharedPhotoId for cross-linking Daily & Weekly photos. */
export function ensureSharedPhotoId(
  item: { id?: string; sharedPhotoId?: string },
  prefix = 'sdoc'
): string {
  const existing = item.sharedPhotoId?.trim();
  if (existing) return existing;
  const rawId = item.id?.trim();
  if (rawId && !rawId.startsWith('wdoc-imp-') && !rawId.startsWith('ddoc-imp-')) {
    return `${prefix}-${rawId}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Returns true when a YYYY-MM-DD date falls within a Weekly Report's date period. */
export function isDateWithinWeeklyReport(
  dateIso: string,
  report: Pick<
    WeeklyProgressReportEntry,
    'weekStartDate' | 'weekEndDate' | 'extendToSunday'
  >
): boolean {
  const date = dateIso.trim();
  const start = report.weekStartDate.trim();
  const end = report.weekEndDate.trim();
  if (!date || !start || !end || start > end) return false;
  if (date < start || date > end) return false;
  if (report.extendToSunday) return true;
  const parsed = parseLocalIsoDate(date);
  return !parsed || parsed.getDay() !== 0;
}

/** Returns true when a documentation item has a photo or meaningful text content. */
export function hasDocumentationContent(doc: {
  photoDataUrl?: string;
  description?: string;
  remarks?: string;
}): boolean {
  return Boolean(
    doc.photoDataUrl ||
      (doc.description ?? '').trim().length > 0 ||
      (doc.remarks ?? '').trim().length > 0
  );
}

/** Finds Daily Logs matching an ISO date (exact match). */
export function findMatchingDailyLogsForDate(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  dateIso: string
): DailyActivityLogEntry[] {
  const target = dateIso.trim();
  if (!target || !dailyLogs || dailyLogs.length === 0) return [];
  return dailyLogs.filter((log) => log.date.trim() === target);
}

/** Finds Weekly Reports whose period covers an ISO date. */
export function findMatchingWeeklyReportsForDate(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  dateIso: string
): WeeklyProgressReportEntry[] {
  const target = dateIso.trim();
  if (!target || !weeklyReports || weeklyReports.length === 0) return [];
  return weeklyReports.filter((rpt) => isDateWithinWeeklyReport(target, rpt));
}

function docMatchesLink(
  candidate: {
    id: string;
    sharedPhotoId?: string;
    photoDataUrl?: string;
    date?: string;
  },
  target: {
    sharedPhotoId?: string;
    photoDataUrl?: string;
    date?: string;
    legacyIds?: readonly string[];
  },
  candidateDate?: string
): boolean {
  if (
    target.sharedPhotoId &&
    candidate.sharedPhotoId &&
    candidate.sharedPhotoId === target.sharedPhotoId
  ) {
    return true;
  }
  if (target.legacyIds && target.legacyIds.includes(candidate.id)) {
    return true;
  }
  if (
    target.photoDataUrl &&
    candidate.photoDataUrl &&
    candidate.photoDataUrl === target.photoDataUrl &&
    (!target.date || !candidateDate || candidateDate === target.date)
  ) {
    return true;
  }
  return false;
}

/**
 * Collects `'shared'` photos from Weekly Reports matching `dateIso` that are not yet
 * listed in `existingDailyDocs`, reusing their `photoDataUrl` (single R2 reference) and `sharedPhotoId`.
 */
export function collectSharedWeeklyPhotosForDailyDate(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  dateIso: string,
  existingDailyDocs: readonly DailyLogDocumentationItem[] = []
): DailyLogDocumentationItem[] {
  const targetDate = dateIso.trim();
  if (!targetDate || !weeklyReports || weeklyReports.length === 0) return [];

  const collected: DailyLogDocumentationItem[] = [];
  const seenSharedIds = new Set<string>();
  const seenUrls = new Set<string>();

  for (const existing of existingDailyDocs) {
    if (existing.sharedPhotoId) seenSharedIds.add(existing.sharedPhotoId);
    if (existing.photoDataUrl) seenUrls.add(existing.photoDataUrl);
  }

  for (const report of weeklyReports) {
    for (const wDoc of report.documentationItems ?? []) {
      const wDate = wDoc.date?.trim() || '';
      if (wDate !== targetDate) continue;
      if (resolveWeeklyDocumentationScope(wDoc) !== 'shared') continue;
      if (!hasDocumentationContent(wDoc)) continue;

      const sharedId = ensureSharedPhotoId(wDoc, 'sdoc');
      if (seenSharedIds.has(sharedId)) continue;
      if (wDoc.photoDataUrl && seenUrls.has(wDoc.photoDataUrl)) continue;

      seenSharedIds.add(sharedId);
      if (wDoc.photoDataUrl) seenUrls.add(wDoc.photoDataUrl);

      collected.push({
        id: `ddoc-imp-${report.id}-${wDoc.id}`,
        sharedPhotoId: sharedId,
        shareScope: 'shared',
        date: targetDate,
        location: wDoc.location?.trim() || undefined,
        sourceDriveFileId: wDoc.sourceDriveFileId,
        photoDataUrl: wDoc.photoDataUrl,
        photoName: wDoc.photoName,
        description:
          wDoc.description.trim() || `Site documentation — Week #${report.weekNumber}`,
        remarks: wDoc.remarks?.trim() || '',
      });
    }
  }

  return collected;
}

/**
 * Collects `'shared'` photos from Daily Logs falling within `[weekStartDate, weekEndDate]`
 * that are not yet present in `existingWeeklyDocs`.
 */
export function collectSharedDailyPhotosForWeeklyRange(
  dailyLogs: readonly DailyActivityLogEntry[] | undefined,
  weekStartDate: string,
  weekEndDate: string,
  extendToSunday = false,
  existingWeeklyDocs: readonly WeeklyReportDocumentationItem[] = []
): WeeklyReportDocumentationItem[] {
  if (!dailyLogs || dailyLogs.length === 0) return [];
  const probeReport = { weekStartDate, weekEndDate, extendToSunday };

  const collected: WeeklyReportDocumentationItem[] = [];
  const seenSharedIds = new Set<string>();
  const seenUrls = new Set<string>();
  const seenLegacyIds = new Set<string>();

  for (const existing of existingWeeklyDocs) {
    if (existing.sharedPhotoId) seenSharedIds.add(existing.sharedPhotoId);
    if (existing.photoDataUrl) seenUrls.add(existing.photoDataUrl);
    seenLegacyIds.add(existing.id);
  }

  const sortedLogs = [...dailyLogs].sort(
    (a, b) => a.date.localeCompare(b.date) || a.dayNumber - b.dayNumber
  );

  for (const log of sortedLogs) {
    for (const dDoc of log.documentationItems ?? []) {
      const docDate = resolveDailyDocDate(dDoc, log.date);
      if (!isDateWithinWeeklyReport(docDate, probeReport)) continue;
      if (resolveDailyDocumentationScope(dDoc) !== 'shared') continue;
      if (!hasDocumentationContent(dDoc)) continue;

      const sharedId = ensureSharedPhotoId(dDoc, 'sdoc');
      const legacyId = `wdoc-imp-${log.id}-${dDoc.id}`;
      if (seenSharedIds.has(sharedId) || seenLegacyIds.has(legacyId)) continue;
      if (dDoc.photoDataUrl && seenUrls.has(dDoc.photoDataUrl)) continue;

      seenSharedIds.add(sharedId);
      seenLegacyIds.add(legacyId);
      if (dDoc.photoDataUrl) seenUrls.add(dDoc.photoDataUrl);

      const defaultLoc = log.foundationsWorked.join(', ');
      collected.push({
        id: legacyId,
        sharedPhotoId: sharedId,
        shareScope: 'shared',
        sourceDriveFileId: dDoc.sourceDriveFileId,
        photoDataUrl: dDoc.photoDataUrl,
        photoName: dDoc.photoName,
        date: docDate,
        location: dDoc.location?.trim() || defaultLoc,
        description:
          dDoc.description.trim() || `Site documentation — Day #${log.dayNumber}`,
        remarks: dDoc.remarks?.trim() || '',
      });
    }
  }

  return collected;
}

/**
 * Synchronizes Daily Log documentation items to matching-date Weekly Reports (and moves `'weekly_only'` items out of Daily Logs).
 * Reuses the exact same `photoDataUrl` (single R2 object reference) and `sharedPhotoId`.
 */
export function syncDailyLogPhotosToWeeklyReports(
  dailyLogs: readonly DailyActivityLogEntry[],
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined,
  options?: {
    targetLogId?: string;
    removedSharedPhotoIds?: readonly string[];
  }
): {
  dailyLogs: DailyActivityLogEntry[];
  weeklyReports: WeeklyProgressReportEntry[];
} {
  const reports = (weeklyReports ?? []).map((r) => ({
    ...r,
    documentationItems: (r.documentationItems ?? []).map((d) => ({ ...d })),
  }));
  const removedSet = new Set(
    (options?.removedSharedPhotoIds ?? []).filter(Boolean)
  );

  // 1. Remove explicitly deleted shared photos from Weekly Reports
  if (removedSet.size > 0) {
    for (const rpt of reports) {
      rpt.documentationItems = rpt.documentationItems.filter(
        (d) => !d.sharedPhotoId || !removedSet.has(d.sharedPhotoId)
      );
    }
  }

  const nextDailyLogs = dailyLogs.map((log) => {
    if (options?.targetLogId && log.id !== options.targetLogId) {
      return log;
    }

    const retainedDailyDocs: DailyLogDocumentationItem[] = [];
    const defaultLoc = log.foundationsWorked.join(', ');

    for (const rawDoc of log.documentationItems ?? []) {
      const scope = resolveDailyDocumentationScope(rawDoc);
      const docDate = resolveDailyDocDate(rawDoc, log.date);
      const sharedId = ensureSharedPhotoId(rawDoc, 'sdoc');
      const legacyWeeklyId = `wdoc-imp-${log.id}-${rawDoc.id}`;
      const normalizedDoc: DailyLogDocumentationItem = {
        ...rawDoc,
        sharedPhotoId: sharedId,
        shareScope: scope,
        date: docDate,
      };

      if (scope === 'daily_only') {
        // Limit to Daily Log only: unlink from all Weekly Reports
        for (const rpt of reports) {
          rpt.documentationItems = rpt.documentationItems.filter(
            (w) =>
              !docMatchesLink(
                w,
                {
                  sharedPhotoId: sharedId,
                  photoDataUrl: rawDoc.photoDataUrl,
                  date: docDate,
                  legacyIds: [legacyWeeklyId],
                },
                w.date?.trim()
              )
          );
        }
        retainedDailyDocs.push(normalizedDoc);
        continue;
      }

      if (scope === 'weekly_only') {
        // Move to matching Weekly Report(s) as weekly_only; only remove from Daily Log if a Weekly Report matched
        let matchedAnyReport = false;
        for (const rpt of reports) {
          const idx = rpt.documentationItems.findIndex((w) =>
            docMatchesLink(
              w,
              {
                sharedPhotoId: sharedId,
                photoDataUrl: rawDoc.photoDataUrl,
                date: docDate,
                legacyIds: [legacyWeeklyId],
              },
              w.date?.trim()
            )
          );
          if (isDateWithinWeeklyReport(docDate, rpt)) {
            matchedAnyReport = true;
            const nextWeeklyItem: WeeklyReportDocumentationItem = {
              id: idx >= 0 ? rpt.documentationItems[idx].id : legacyWeeklyId,
              sharedPhotoId: sharedId,
              shareScope: 'weekly_only',
              sourceDriveFileId:
                rawDoc.sourceDriveFileId ||
                (idx >= 0 ? rpt.documentationItems[idx].sourceDriveFileId : undefined),
              photoDataUrl: rawDoc.photoDataUrl,
              photoName: rawDoc.photoName,
              date: docDate,
              location:
                rawDoc.location?.trim() ||
                (idx >= 0 ? rpt.documentationItems[idx].location : undefined) ||
                defaultLoc,
              description:
                rawDoc.description.trim() ||
                `Site documentation — Day #${log.dayNumber}`,
              remarks: rawDoc.remarks?.trim() || '',
            };
            if (idx >= 0) {
              rpt.documentationItems[idx] = nextWeeklyItem;
            } else if (hasDocumentationContent(rawDoc)) {
              rpt.documentationItems.push(nextWeeklyItem);
            }
          } else if (idx >= 0) {
            rpt.documentationItems.splice(idx, 1);
          }
        }
        if (!matchedAnyReport) {
          // Keep safe in daily log as weekly_only if no Weekly Report covers this date yet
          retainedDailyDocs.push(normalizedDoc);
        }
        continue;
      }

      // scope === 'shared'
      retainedDailyDocs.push(normalizedDoc);
      if (!hasDocumentationContent(normalizedDoc)) continue;

      for (const rpt of reports) {
        const idx = rpt.documentationItems.findIndex((w) =>
          docMatchesLink(
            w,
            {
              sharedPhotoId: sharedId,
              photoDataUrl: normalizedDoc.photoDataUrl,
              date: docDate,
              legacyIds: [legacyWeeklyId],
            },
            w.date?.trim()
          )
        );
        if (isDateWithinWeeklyReport(docDate, rpt)) {
          const existing = idx >= 0 ? rpt.documentationItems[idx] : undefined;
          const nextWeeklyItem: WeeklyReportDocumentationItem = {
            id: existing?.id || legacyWeeklyId,
            sharedPhotoId: sharedId,
            shareScope: 'shared',
            sourceDriveFileId:
              normalizedDoc.sourceDriveFileId || existing?.sourceDriveFileId,
            photoDataUrl: normalizedDoc.photoDataUrl,
            photoName: normalizedDoc.photoName,
            date: docDate,
            location:
              normalizedDoc.location?.trim() || existing?.location || defaultLoc,
            description:
              normalizedDoc.description.trim() ||
              `Site documentation — Day #${log.dayNumber}`,
            remarks: normalizedDoc.remarks?.trim() || '',
          };
          if (idx >= 0) {
            rpt.documentationItems[idx] = nextWeeklyItem;
          } else {
            rpt.documentationItems.push(nextWeeklyItem);
          }
        } else if (idx >= 0) {
          // Date moved out of this Weekly Report's range
          rpt.documentationItems.splice(idx, 1);
        }
      }
    }

    return {
      ...log,
      documentationItems: retainedDailyDocs,
    };
  });

  return {
    dailyLogs: nextDailyLogs,
    weeklyReports: reports,
  };
}

/**
 * Synchronizes Weekly Report documentation items to matching-date Daily Logs (and moves `'daily_only'` items out of Weekly Reports).
 * Reuses the exact same `photoDataUrl` (single R2 object reference) and `sharedPhotoId`.
 */
export function syncWeeklyReportPhotosToDailyLogs(
  weeklyReports: readonly WeeklyProgressReportEntry[],
  dailyLogs: readonly DailyActivityLogEntry[],
  options?: {
    targetReportId?: string;
    removedSharedPhotoIds?: readonly string[];
  }
): {
  weeklyReports: WeeklyProgressReportEntry[];
  dailyLogs: DailyActivityLogEntry[];
} {
  const logs = dailyLogs.map((l) => ({
    ...l,
    documentationItems: (l.documentationItems ?? []).map((d) => ({ ...d })),
  }));
  const removedSet = new Set(
    (options?.removedSharedPhotoIds ?? []).filter(Boolean)
  );

  // 1. Remove explicitly deleted shared photos from Daily Logs
  if (removedSet.size > 0) {
    for (const log of logs) {
      log.documentationItems = (log.documentationItems ?? []).filter(
        (d) => !d.sharedPhotoId || !removedSet.has(d.sharedPhotoId)
      );
    }
  }

  const nextWeeklyReports = weeklyReports.map((report) => {
    if (options?.targetReportId && report.id !== options.targetReportId) {
      return report;
    }

    const retainedWeeklyDocs: WeeklyReportDocumentationItem[] = [];

    for (const rawDoc of report.documentationItems ?? []) {
      const scope = resolveWeeklyDocumentationScope(rawDoc);
      const docDate = rawDoc.date?.trim() || '';
      const sharedId = ensureSharedPhotoId(rawDoc, 'sdoc');
      const legacyDailyId = `ddoc-imp-${report.id}-${rawDoc.id}`;
      const normalizedDoc: WeeklyReportDocumentationItem = {
        ...rawDoc,
        sharedPhotoId: sharedId,
        shareScope: scope,
        date: docDate || undefined,
      };

      if (scope === 'weekly_only') {
        // Limit to Weekly Report only: unlink from all Daily Logs
        for (const log of logs) {
          log.documentationItems = (log.documentationItems ?? []).filter(
            (d) =>
              !docMatchesLink(
                d,
                {
                  sharedPhotoId: sharedId,
                  photoDataUrl: rawDoc.photoDataUrl,
                  date: docDate || undefined,
                  legacyIds: [legacyDailyId],
                },
                resolveDailyDocDate(d, log.date)
              )
          );
        }
        retainedWeeklyDocs.push(normalizedDoc);
        continue;
      }

      if (scope === 'daily_only') {
        // Move to matching-date Daily Log as daily_only; only remove from Weekly Report if a Daily Log matched
        let matchedAnyLog = false;
        for (const log of logs) {
          const items = log.documentationItems ?? [];
          const idx = items.findIndex((d) =>
            docMatchesLink(
              d,
              {
                sharedPhotoId: sharedId,
                photoDataUrl: rawDoc.photoDataUrl,
                date: docDate || undefined,
                legacyIds: [legacyDailyId],
              },
              resolveDailyDocDate(d, log.date)
            )
          );
          if (docDate && log.date.trim() === docDate) {
            matchedAnyLog = true;
            const nextDailyItem: DailyLogDocumentationItem = {
              id: idx >= 0 ? items[idx].id : legacyDailyId,
              sharedPhotoId: sharedId,
              shareScope: 'daily_only',
              date: docDate,
              location:
                rawDoc.location?.trim() ||
                (idx >= 0 ? items[idx].location : undefined),
              sourceDriveFileId:
                rawDoc.sourceDriveFileId ||
                (idx >= 0 ? items[idx].sourceDriveFileId : undefined),
              photoDataUrl: rawDoc.photoDataUrl,
              photoName: rawDoc.photoName,
              description:
                rawDoc.description.trim() ||
                `Site documentation — Week #${report.weekNumber}`,
              remarks: rawDoc.remarks?.trim() || '',
            };
            if (idx >= 0) {
              items[idx] = nextDailyItem;
            } else if (hasDocumentationContent(rawDoc)) {
              items.push(nextDailyItem);
            }
            log.documentationItems = items;
          } else if (idx >= 0) {
            items.splice(idx, 1);
            log.documentationItems = items;
          }
        }
        if (!matchedAnyLog) {
          retainedWeeklyDocs.push(normalizedDoc);
        }
        continue;
      }

      // scope === 'shared'
      retainedWeeklyDocs.push(normalizedDoc);
      if (!docDate || !hasDocumentationContent(normalizedDoc)) continue;

      for (const log of logs) {
        const items = log.documentationItems ?? [];
        const idx = items.findIndex((d) =>
          docMatchesLink(
            d,
            {
              sharedPhotoId: sharedId,
              photoDataUrl: normalizedDoc.photoDataUrl,
              date: docDate,
              legacyIds: [legacyDailyId],
            },
            resolveDailyDocDate(d, log.date)
          )
        );
        if (log.date.trim() === docDate) {
          const existing = idx >= 0 ? items[idx] : undefined;
          const nextDailyItem: DailyLogDocumentationItem = {
            id: existing?.id || legacyDailyId,
            sharedPhotoId: sharedId,
            shareScope: 'shared',
            date: docDate,
            location: normalizedDoc.location?.trim() || existing?.location,
            sourceDriveFileId:
              normalizedDoc.sourceDriveFileId || existing?.sourceDriveFileId,
            photoDataUrl: normalizedDoc.photoDataUrl,
            photoName: normalizedDoc.photoName,
            description:
              normalizedDoc.description.trim() ||
              `Site documentation — Week #${report.weekNumber}`,
            remarks: normalizedDoc.remarks?.trim() || '',
          };
          if (idx >= 0) {
            items[idx] = nextDailyItem;
          } else {
            items.push(nextDailyItem);
          }
          log.documentationItems = items;
        } else if (idx >= 0) {
          // Date changed away from this Daily Log
          items.splice(idx, 1);
          log.documentationItems = items;
        }
      }
    }

    return {
      ...report,
      documentationItems: retainedWeeklyDocs,
    };
  });

  return {
    weeklyReports: nextWeeklyReports,
    dailyLogs: logs,
  };
}

/** Returns true when a ProjectFileItem represents a Google Drive image file. */
export function isDriveProjectImageFile(
  file: Pick<ProjectFileItem, 'driveFileId' | 'mimeType' | 'category' | 'name'>
): boolean {
  if (!file.driveFileId) return false;
  const mime = (file.mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (file.category === 'site_images' && (!mime || mime === 'application/octet-stream')) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(file.name);
}

/** Resolves the best-effort YYYY-MM-DD date for a Google Drive image file. */
export function resolveDriveFilePhotoDate(
  file: Pick<ProjectFileItem, 'takenAt' | 'uploadedAt' | 'name'>
): string {
  return (
    normalizeIsoDate(file.takenAt) ||
    parseDateFromFilename(file.name) ||
    normalizeIsoDate(file.uploadedAt) ||
    ''
  );
}

/** Checks if a Google Drive image has already been uploaded to R2 in this project. */
export function findCachedR2UrlForDriveFile(
  project: Pick<MastProjectState, 'dailyLogs' | 'weeklyReports'>,
  driveFileId: string
): string | undefined {
  if (!driveFileId) return undefined;
  const isR2 = (url?: string) =>
    Boolean(url && (url.startsWith('/api/images/') || url.startsWith('https://') || url.startsWith('http://')));
  for (const log of project.dailyLogs ?? []) {
    for (const doc of log.documentationItems ?? []) {
      if (doc.sourceDriveFileId === driveFileId && isR2(doc.photoDataUrl)) {
        return doc.photoDataUrl;
      }
    }
  }
  for (const rpt of project.weeklyReports ?? []) {
    for (const doc of rpt.documentationItems ?? []) {
      if (doc.sourceDriveFileId === driveFileId && isR2(doc.photoDataUrl)) {
        return doc.photoDataUrl;
      }
    }
  }
  return undefined;
}
