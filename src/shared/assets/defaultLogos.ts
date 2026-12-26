import gslLogoUrl from '@/assets/defaults/GSL Logo.png';
import pgpcLogoUrl from '@/assets/defaults/PGPC Logo.png';
import gediLogoUrl from '@/assets/defaults/GEDI Logo.png';
import type { ReportDetailsSpec, ReportLogoItem } from '@/entities/project/types';

export type ReportLogoSlot = 'left' | 'center' | 'right';
export type ReportLogosMap = NonNullable<ReportDetailsSpec['logos']>;

export const DEFAULT_REPORT_LOGOS: Readonly<Record<ReportLogoSlot, ReportLogoItem>> = {
  left: { dataUrl: gslLogoUrl, caption: '' },
  center: { dataUrl: pgpcLogoUrl, caption: '' },
  right: { dataUrl: gediLogoUrl, caption: '' },
};

export function createDefaultReportLogos(): ReportLogosMap {
  return {
    left: { ...DEFAULT_REPORT_LOGOS.left },
    center: { ...DEFAULT_REPORT_LOGOS.center },
    right: { ...DEFAULT_REPORT_LOGOS.right },
  };
}

function normalizeDefaultLogoItem(
  slot: ReportLogoSlot,
  item: ReportLogoItem | undefined
): ReportLogoItem {
  if (item === undefined) {
    return { ...DEFAULT_REPORT_LOGOS[slot] };
  }
  const url = item.dataUrl?.trim() ?? '';
  const isLegacyBundledDefault =
    /^\/(?:assets|src\/assets\/defaults)\/(?:GSL|PGPC|GEDI)(?:%20|\s)Logo/i.test(
      url
    );
  if (isLegacyBundledDefault) {
    return { ...item, dataUrl: DEFAULT_REPORT_LOGOS[slot].dataUrl };
  }
  return { ...item };
}

/**
 * Resolve letterhead logos with GSL (left), PGPC (center), and GEDI (right) defaults
 * whenever a slot is unset, while preserving explicitly cleared slots (`dataUrl: ''`)
 * and user-uploaded overrides (and repairing stale hashed default asset URLs).
 */
export function resolveReportLogos(logos?: ReportDetailsSpec['logos']): ReportLogosMap {
  return {
    left: normalizeDefaultLogoItem('left', logos?.left),
    center: normalizeDefaultLogoItem('center', logos?.center),
    right: normalizeDefaultLogoItem('right', logos?.right),
  };
}

