import {
  extractImageTakenDateIso,
  formatLocalIsoDate,
  normalizeIsoDate,
  type ExtractedTakenDateResult,
  type TakenDateSource,
} from './photoTakenDate';
import type { ProjectFileCategory, ProjectFileItem } from './types';

export {
  extractImageTakenDateIso,
  normalizeIsoDate,
  type ExtractedTakenDateResult,
  type TakenDateSource,
};

export const MAX_GOOGLE_DRIVE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB Cloudflare Free Tier safe proxy cap

export const PROJECT_FILE_CATEGORY_META: Record<
  ProjectFileCategory,
  {
    label: string;
    shortLabel: string;
    driveFolderName: string;
    description: string;
    badgeClass: string;
  }
> = {
  plans: {
    label: 'Plans & Drawings',
    shortLabel: 'Plans',
    driveFolderName: 'Plans & Drawings',
    description: 'Structural, foundation, CAD PDFs, site layouts & shop drawings',
    badgeClass: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  reports: {
    label: 'Reports',
    shortLabel: 'Reports',
    driveFolderName: 'Reports',
    description: 'External test results, soil/geotech studies & submittal PDFs',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  references: {
    label: 'References',
    shortLabel: 'References',
    driveFolderName: 'References',
    description: 'Specifications, manuals, standards, BOQs & technical datasheets',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  permits: {
    label: 'Permits & Contracts',
    shortLabel: 'Permits',
    driveFolderName: 'Permits & Contracts',
    description: 'Clearances, permits, notices, transmittals & correspondence',
    badgeClass: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  },
  site_images: {
    label: 'Site Images',
    shortLabel: 'Site Images',
    driveFolderName: 'Site Images',
    description: 'Geotagged site progress, excavation, rebar & field documentation photos',
    badgeClass: 'border-teal-300 bg-teal-50 text-teal-900',
  },
  other: {
    label: 'Other Files',
    shortLabel: 'Other',
    driveFolderName: 'Other Files',
    description: 'Supporting archives, checklists & general project attachments',
    badgeClass: 'border-stone-300 bg-stone-100 text-neutral-800',
  },
};

export const DOCUMENT_FILE_CATEGORY_ORDER: readonly ProjectFileCategory[] = [
  'plans',
  'reports',
  'references',
  'permits',
  'other',
];

export const PROJECT_FILE_CATEGORY_ORDER: readonly ProjectFileCategory[] = [
  ...DOCUMENT_FILE_CATEGORY_ORDER,
  'site_images',
];

export interface ParsedGoogleDriveUrl {
  kind: 'file' | 'folder' | 'doc' | 'sheet' | 'slide';
  id: string;
  webViewLink: string;
  previewUrl?: string;
}

const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,}$/;

export function parseGoogleDriveUrl(rawUrl: string): ParsedGoogleDriveUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === 'docs.google.com') {
    const docMatch = path.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    if (docMatch && VALID_DRIVE_ID_RE.test(docMatch[2])) {
      const kindMap = {
        document: 'doc',
        spreadsheets: 'sheet',
        presentation: 'slide',
      } as const;
      const typeSeg = docMatch[1] as keyof typeof kindMap;
      const id = docMatch[2];
      return {
        kind: kindMap[typeSeg],
        id,
        webViewLink: `https://docs.google.com/${typeSeg}/d/${id}/view`,
        previewUrl: `https://docs.google.com/${typeSeg}/d/${id}/preview`,
      };
    }
    return null;
  }

  if (host !== 'drive.google.com') {
    return null;
  }

  const folderMatch = path.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && VALID_DRIVE_ID_RE.test(folderMatch[1])) {
    const id = folderMatch[1];
    return {
      kind: 'folder',
      id,
      webViewLink: `https://drive.google.com/drive/folders/${id}`,
    };
  }

  const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch && VALID_DRIVE_ID_RE.test(fileMatch[1])) {
    const id = fileMatch[1];
    return {
      kind: 'file',
      id,
      webViewLink: `https://drive.google.com/file/d/${id}/view`,
      previewUrl: `https://drive.google.com/file/d/${id}/preview`,
    };
  }

  const queryId = parsed.searchParams.get('id')?.trim();
  if (queryId && VALID_DRIVE_ID_RE.test(queryId)) {
    return {
      kind: 'file',
      id: queryId,
      webViewLink: `https://drive.google.com/file/d/${queryId}/view`,
      previewUrl: `https://drive.google.com/file/d/${queryId}/preview`,
    };
  }

  return null;
}

export function formatFileSizeBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return '';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export type FilePreviewKind = 'image' | 'pdf' | 'drive_embed' | 'external_only';

const STREAMABLE_PDF_MIME = 'application/pdf';
const GOOGLE_WORKSPACE_EMBED_MIMES = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.spreadsheet',
  'application/vnd.google-apps.presentation',
]);

export function resolveInAppPreviewKind(
  item: Pick<ProjectFileItem, 'source' | 'driveFileId' | 'driveFolderId' | 'mimeType' | 'previewUrl'>
): FilePreviewKind {
  if (item.driveFolderId && !item.driveFileId) {
    return 'external_only';
  }
  const mime = (item.mimeType ?? '').toLowerCase();
  if (item.source === 'google_drive_upload' && item.driveFileId) {
    if (mime.startsWith('image/')) return 'image';
    if (mime === STREAMABLE_PDF_MIME) return 'pdf';
    if (
      mime.startsWith('text/') ||
      GOOGLE_WORKSPACE_EMBED_MIMES.has(mime) ||
      Boolean(item.previewUrl)
    ) {
      return 'drive_embed';
    }
    return 'external_only';
  }
  if (item.previewUrl || item.driveFileId) {
    return 'drive_embed';
  }
  return 'external_only';
}

export function getAdminDriveFileContentUrl(driveFileId: string): string {
  return `/api/admin/files/content/${encodeURIComponent(driveFileId)}`;
}

export function resolveProjectFileStreamUrl(
  file: Pick<ProjectFileItem, 'driveFileId'>,
  authRole?: string | null,
  activeProjectId?: string | null
): string | undefined {
  if (!file.driveFileId) return undefined;
  if (authRole === 'staff' && activeProjectId) {
    return `/api/admin/staff/projects/${encodeURIComponent(activeProjectId)}/files/content/${encodeURIComponent(file.driveFileId)}`;
  }
  return getAdminDriveFileContentUrl(file.driveFileId);
}

/**
 * Extracts a YYYY-MM-DD date from a browser File's `lastModified` timestamp,
 * falling back to `fallbackDate` (or today's local ISO date).
 */
export function inferFileTakenDateIso(file: Pick<File, 'lastModified'>, fallbackDate?: string): string {
  if (Number.isFinite(file.lastModified) && file.lastModified > 0) {
    const parsed = new Date(file.lastModified);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000) {
      return formatLocalIsoDate(parsed);
    }
  }
  return normalizeIsoDate(fallbackDate) ?? formatLocalIsoDate(new Date());
}

export function getProjectFileTakenDate(file: Pick<ProjectFileItem, 'takenAt' | 'uploadedAt'>): string {
  const taken = file.takenAt?.trim().slice(0, 10);
  if (taken) return taken;
  const uploaded = file.uploadedAt?.trim().slice(0, 10);
  return uploaded || 'Unknown Date';
}

export function groupProjectFilesByTakenDate(
  files: ProjectFileItem[]
): Array<{ date: string; files: ProjectFileItem[] }> {
  const groups = new Map<string, ProjectFileItem[]>();
  for (const item of files) {
    const dateKey = getProjectFileTakenDate(item);
    const list = groups.get(dateKey);
    if (list) {
      list.push(item);
    } else {
      groups.set(dateKey, [item]);
    }
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => {
      if (a === 'Unknown Date') return 1;
      if (b === 'Unknown Date') return -1;
      return b.localeCompare(a);
    })
    .map(([date, groupedFiles]) => ({
      date,
      files: groupedFiles,
    }));
}

export type ProjectFileSortMode = 'newest' | 'name_asc' | 'size_desc' | 'category';

export function sortProjectFiles(
  files: ProjectFileItem[],
  sortBy: ProjectFileSortMode
): ProjectFileItem[] {
  if (sortBy === 'newest') return files;
  const copy = [...files];
  if (sortBy === 'name_asc') {
    copy.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  } else if (sortBy === 'size_desc') {
    copy.sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0));
  } else if (sortBy === 'category') {
    copy.sort((a, b) => {
      const catCmp = a.category.localeCompare(b.category);
      return catCmp !== 0
        ? catCmp
        : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }
  return copy;
}

/**
 * Computes the inclusive range of IDs between `anchorId` and `targetId` within `orderedIds`
 * for Shift+Click multi-selection.
 */
export function computeSelectionRangeIds(
  orderedIds: string[],
  anchorId: string | null,
  targetId: string
): string[] {
  const targetIdx = orderedIds.indexOf(targetId);
  if (targetIdx === -1) return [];
  if (!anchorId) return [targetId];
  const anchorIdx = orderedIds.indexOf(anchorId);
  if (anchorIdx === -1) return [targetId];
  const start = Math.min(anchorIdx, targetIdx);
  const end = Math.max(anchorIdx, targetIdx);
  return orderedIds.slice(start, end + 1);
}
