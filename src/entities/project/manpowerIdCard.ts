import QRCode from 'qrcode';
import type {
  FoundationRecord,
  LidarStationState,
  ManpowerIdCardConfig,
  ManpowerMember,
  MastProjectState,
  VerticalMastState,
} from '@/entities/project/types';

export interface IdCardSizePresetSpec {
  id: NonNullable<ManpowerIdCardConfig['defaultSizePreset']>;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  orientation: 'landscape' | 'portrait';
}

export const ID_CARD_SIZE_PRESETS: Readonly<
  Record<IdCardSizePresetSpec['id'], IdCardSizePresetSpec>
> = {
  cr80_landscape: {
    id: 'cr80_landscape',
    label: 'Standard Debit / ID Card (85.6 × 53.98 mm)',
    shortLabel: 'CR80 Landscape',
    widthMm: 85.6,
    heightMm: 53.98,
    orientation: 'landscape',
  },
  cr80_portrait: {
    id: 'cr80_portrait',
    label: 'CR80 Vertical ID Card (53.98 × 85.6 mm)',
    shortLabel: 'CR80 Portrait',
    widthMm: 53.98,
    heightMm: 85.6,
    orientation: 'portrait',
  },
  badge_b8: {
    id: 'badge_b8',
    label: 'ISO B8 Pocket Badge (62 × 88 mm)',
    shortLabel: 'ISO B8 (62×88)',
    widthMm: 62,
    heightMm: 88,
    orientation: 'portrait',
  },
  lanyard_70x100: {
    id: 'lanyard_70x100',
    label: 'Event / Site Lanyard Pass (70 × 100 mm)',
    shortLabel: 'Pass (70×100)',
    widthMm: 70,
    heightMm: 100,
    orientation: 'portrait',
  },
  custom: {
    id: 'custom',
    label: 'Custom Dimensions (mm)',
    shortLabel: 'Custom',
    widthMm: 85.6,
    heightMm: 53.98,
    orientation: 'landscape',
  },
};

export const ID_CARD_PRESET_ORDER: readonly IdCardSizePresetSpec['id'][] = [
  'cr80_landscape',
  'cr80_portrait',
  'badge_b8',
  'lanyard_70x100',
  'custom',
];

export const DEFAULT_BACK_HEADER_TITLE = 'IDENTIFICATION & SAFETY NOTICE';
export const DEFAULT_BACK_BRIEF_DETAILS =
  'This ID card remains company property and must be worn visibly while on site. Present this card for daily attendance verification or security inspection. If found, please return to the site engineering office.';

export function resolveIdCardDimensionsMm(
  config?: ManpowerIdCardConfig,
  overrides?: {
    preset?: IdCardSizePresetSpec['id'];
    widthMm?: number;
    heightMm?: number;
  }
): { widthMm: number; heightMm: number; orientation: 'landscape' | 'portrait'; preset: IdCardSizePresetSpec['id'] } {
  const preset = overrides?.preset ?? config?.defaultSizePreset ?? 'cr80_landscape';
  if (preset === 'custom') {
    const rawW = overrides?.widthMm ?? config?.customWidthMm ?? 85.6;
    const rawH = overrides?.heightMm ?? config?.customHeightMm ?? 53.98;
    const widthMm = Math.min(140, Math.max(40, Math.round((Number(rawW) || 85.6) * 100) / 100));
    const heightMm = Math.min(180, Math.max(40, Math.round((Number(rawH) || 53.98) * 100) / 100));
    return {
      preset,
      widthMm,
      heightMm,
      orientation: widthMm >= heightMm ? 'landscape' : 'portrait',
    };
  }
  const spec = ID_CARD_SIZE_PRESETS[preset] ?? ID_CARD_SIZE_PRESETS.cr80_landscape;
  return {
    preset: spec.id,
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
    orientation: spec.orientation,
  };
}

export function resolveMemberEmployeeId(
  member: Pick<ManpowerMember, 'id' | 'employeeIdNo'>,
  index: number,
  config?: Pick<ManpowerIdCardConfig, 'idPrefix'>
): string {
  const custom = member.employeeIdNo?.trim();
  if (custom) return custom;
  const prefix = (config?.idPrefix?.trim() || 'GSL-').replace(/\s+/g, '');
  return `${prefix}${String(index + 1).padStart(3, '0')}`;
}

export function resolveMemberIssuedDate(
  member: Pick<ManpowerMember, 'idIssuedDate'>,
  config?: Pick<ManpowerIdCardConfig, 'defaultIssuedDate'>
): string {
  return member.idIssuedDate?.trim() || config?.defaultIssuedDate?.trim() || '';
}

export function resolveMemberExpirationDate(
  member: Pick<ManpowerMember, 'idExpirationDate'>,
  config?: Pick<ManpowerIdCardConfig, 'defaultExpirationDate'>
): string {
  return member.idExpirationDate?.trim() || config?.defaultExpirationDate?.trim() || '';
}

export function isWorkerIdExpired(
  expirationDate: string | undefined,
  todayIso: string
): boolean {
  const exp = expirationDate?.trim();
  if (!exp || !/^\d{4}-\d{2}-\d{2}$/.test(exp)) return false;
  return exp < todayIso;
}

export function resolveManpowerIdLogoUrl(
  project: Pick<MastProjectState, 'reportDetails'>,
  config?: Pick<ManpowerIdCardConfig, 'companyLogoSlot' | 'customLogoUrl'>
): string {
  const slot = config?.companyLogoSlot ?? 'left';
  if (slot === 'custom' && config?.customLogoUrl?.trim()) {
    return config.customLogoUrl.trim();
  }
  const logos = project.reportDetails?.logos;
  if (!logos) return '';
  const chosenSlot = slot === 'custom' ? 'left' : slot;
  return (
    logos[chosenSlot]?.dataUrl?.trim() ||
    logos.left?.dataUrl?.trim() ||
    logos.center?.dataUrl?.trim() ||
    logos.right?.dataUrl?.trim() ||
    ''
  );
}

export function buildWorkerVerifyUrl(
  projectId: string,
  memberId: string,
  employeeIdNo?: string,
  origin?: string
): string {
  const cleanOrigin =
    origin?.trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const path = `/verify-id/${encodeURIComponent(projectId)}/${encodeURIComponent(memberId)}`;
  const query = employeeIdNo?.trim()
    ? `?code=${encodeURIComponent(employeeIdNo.trim())}`
    : '';
  return `${cleanOrigin}${path}${query}`;
}

export interface ParsedScannedWorkerQr {
  projectId?: string;
  memberId?: string;
  code?: string;
  rawText: string;
}

export function parseScannedAttendanceQr(rawText: string): ParsedScannedWorkerQr {
  const trimmed = rawText.trim();
  if (!trimmed) return { rawText: '' };

  const parsePath = (pathname: string, search: string): ParsedScannedWorkerQr | null => {
    const idx = pathname.indexOf('/verify-id/');
    if (idx === -1) return null;
    const segments = pathname
      .slice(idx + '/verify-id/'.length)
      .split('/')
      .filter(Boolean);
    if (segments.length < 2) return null;
    const decode = (v: string) => {
      try {
        return decodeURIComponent(v).trim();
      } catch {
        return v.trim();
      }
    };
    const params = new URLSearchParams(search);
    return {
      projectId: decode(segments[0]),
      memberId: decode(segments[1]),
      code: params.get('code')?.trim() || undefined,
      rawText: trimmed,
    };
  };

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const hit = parsePath(url.pathname, url.search);
      if (hit) return hit;
    } catch {
      // Fall through to relative or raw parsing
    }
  }

  if (trimmed.includes('/verify-id/')) {
    const [pathPart, queryPart = ''] = trimmed.split('?');
    const hit = parsePath(pathPart, queryPart ? `?${queryPart}` : '');
    if (hit) return hit;
  }

  return {
    code: trimmed,
    rawText: trimmed,
  };
}

export function findMemberMatchingScannedQr(
  roster: readonly ManpowerMember[],
  parsed: ParsedScannedWorkerQr,
  config?: Pick<ManpowerIdCardConfig, 'idPrefix'>
): ManpowerMember | null {
  if (parsed.memberId) {
    const byId = roster.find((m) => m.id === parsed.memberId);
    if (byId) return byId;
  }
  const needle = (parsed.code || parsed.rawText).trim().toLowerCase();
  if (!needle) return null;

  for (let i = 0; i < roster.length; i++) {
    const member = roster[i];
    if (member.id.toLowerCase() === needle) return member;
    const resolvedId = resolveMemberEmployeeId(member, i, config).toLowerCase();
    if (resolvedId === needle) return member;
    if (member.employeeIdNo?.trim().toLowerCase() === needle) return member;
  }
  return null;
}

export interface QrMatrixSvgData {
  size: number;
  rects: Array<{ x: number; y: number }>;
  svgDataUri: string;
}

/**
 * Generates QR modules and SVG data URI synchronously using `qrcode` so ID cards
 * render deterministically in print previews, PDFs, and SSR without async flicker.
 */
export function buildQrMatrixSvgData(payload: string): QrMatrixSvgData {
  const qr = QRCode.create(payload || 'ID', {
    errorCorrectionLevel: 'M',
  });
  const count = qr.modules.size;
  const margin = 2;
  const size = count + margin * 2;
  const rects: Array<{ x: number; y: number }> = [];
  const pathParts: string[] = [];

  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.modules.get(y, x)) {
        const px = x + margin;
        const py = y + margin;
        rects.push({ x: px, y: py });
        pathParts.push(`M${px} ${py}h1v1h-1z`);
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${pathParts.join('')}" fill="#0f172a"/></svg>`;
  return {
    size,
    rects,
    svgDataUri: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}

export async function generateQrSvgDataUri(payload: string): Promise<string> {
  const svg = await QRCode.toString(payload, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Computes mirrored page rows for double-sided printing so Front[row][col]
 * aligns directly over Back[row][cols - 1 - col] when flipped along the long edge.
 */
export function computeDuplexCardChunks<T>(
  items: readonly T[],
  columns: number,
  rowsPerPage: number
): Array<{ front: Array<T | null>; backMirrored: Array<T | null> }> {
  const safeCols = Math.max(1, columns);
  const safeRows = Math.max(1, rowsPerPage);
  const perPage = safeCols * safeRows;
  const pages: Array<{ front: Array<T | null>; backMirrored: Array<T | null> }> = [];

  for (let start = 0; start < items.length; start += perPage) {
    const slice = items.slice(start, start + perPage);
    const front: Array<T | null> = Array.from({ length: perPage }, (_, i) => slice[i] ?? null);
    const backMirrored: Array<T | null> = [];
    for (let r = 0; r < safeRows; r++) {
      const rowSlice = front.slice(r * safeCols, (r + 1) * safeCols);
      if (rowSlice.every((cell) => cell === null)) continue;
      backMirrored.push(...[...rowSlice].reverse());
    }
    const trimmedFront = front.slice(0, backMirrored.length);
    pages.push({ front: trimmedFront, backMirrored });
  }

  return pages;
}

export type PublicVerifyFoundationRef = FoundationRecord;
export type PublicVerifyMastRef = VerticalMastState;
export type PublicVerifyLidarRef = LidarStationState;
