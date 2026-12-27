import type { ProjectFileCategory, ProjectFileItem } from './types';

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
  other: {
    label: 'Other Files',
    shortLabel: 'Other',
    driveFolderName: 'Other Files',
    description: 'Supporting archives, checklists & general project attachments',
    badgeClass: 'border-stone-300 bg-stone-100 text-neutral-800',
  },
};

export const PROJECT_FILE_CATEGORY_ORDER: readonly ProjectFileCategory[] = [
  'plans',
  'reports',
  'references',
  'permits',
  'other',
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
