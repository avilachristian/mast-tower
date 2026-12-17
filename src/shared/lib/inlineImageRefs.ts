import { DEFAULT_REPORT_LOGOS } from '@/shared/assets/defaultLogos';

export interface InlineImageCapableState {
  foundations: Array<{
    inspectionChecklist?: Record<
      string,
      { photoDataUrl?: string; photoName?: string } | undefined
    >;
    inspectionMeta?: {
      inspectorSignatureUrl?: string;
      verifiedSignatureUrl?: string;
    };
  }>;
  verticalMast?: {
    sections: Array<{
      inspectionChecklist?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      inspectionMeta?: {
        inspectorSignatureUrl?: string;
        verifiedSignatureUrl?: string;
      };
    }>;
    guyLayers: Array<{
      inspectionChecklist?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      inspectionMeta?: {
        inspectorSignatureUrl?: string;
        verifiedSignatureUrl?: string;
      };
    }>;
  };
  dailyLogs: Array<{
    documentationItems?: Array<{ photoDataUrl?: string; photoName?: string }>;
  }>;
  weeklyReports?: Array<{
    documentationItems?: Array<{ photoDataUrl?: string; photoName?: string }>;
  }>;
  safetyData?: {
    hiracReports?: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
    }>;
    shesReports?: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
    }>;
    toolboxReports?: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
    }>;
    incidentReports?: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
    }>;
  };
  siteSurveyData?: {
    reports?: Array<{
      siteSketchDataUrl?: string;
      siteSketchName?: string;
      hazards?: Array<{ photoDataUrl?: string; photoName?: string }>;
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
    }>;
  };
  reportDetails?: {
    preparedSignatureUrl?: string;
    checkedSignatureUrl?: string;
    approvedSignatureUrl?: string;
    safetyOfficerSignatureUrl?: string;
    logos?: {
      left?: { dataUrl: string; caption?: string };
      center?: { dataUrl: string; caption?: string };
      right?: { dataUrl: string; caption?: string };
    };
  };
}

export interface InlineImageRef {
  category:
    | 'inspection'
    | 'daily_log'
    | 'weekly_report'
    | 'safety_report'
    | 'site_survey'
    | 'logo'
    | 'signature';
  nameHint: string;
  getValue: () => string | undefined;
  setValue: (next: string) => void;
}

export function collectInlineImageRefs(
  state: InlineImageCapableState
): InlineImageRef[] {
  const refs: InlineImageRef[] = [];

  for (const f of state.foundations ?? []) {
    if (!f.inspectionChecklist) continue;
    for (const [key, entry] of Object.entries(f.inspectionChecklist)) {
      if (entry?.photoDataUrl && entry.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `foundation-${key}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const sec of state.verticalMast?.sections ?? []) {
    if (!sec.inspectionChecklist) continue;
    for (const [key, entry] of Object.entries(sec.inspectionChecklist)) {
      if (entry?.photoDataUrl && entry.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `mast-sec-${key}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const layer of state.verticalMast?.guyLayers ?? []) {
    if (!layer.inspectionChecklist) continue;
    for (const [key, entry] of Object.entries(layer.inspectionChecklist)) {
      if (entry?.photoDataUrl && entry.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `mast-layer-${key}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const log of state.dailyLogs ?? []) {
    for (const doc of log.documentationItems ?? []) {
      if (doc.photoDataUrl && doc.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'daily_log',
          nameHint: doc.photoName || 'daily-doc.jpg',
          getValue: () => doc.photoDataUrl,
          setValue: (next) => {
            doc.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const report of state.weeklyReports ?? []) {
    for (const doc of report.documentationItems ?? []) {
      if (doc.photoDataUrl && doc.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'weekly_report',
          nameHint: doc.photoName || 'weekly-doc.jpg',
          getValue: () => doc.photoDataUrl,
          setValue: (next) => {
            doc.photoDataUrl = next;
          },
        });
      }
    }
  }

  const safetyCollections = [
    ...(state.safetyData?.hiracReports ?? []),
    ...(state.safetyData?.shesReports ?? []),
    ...(state.safetyData?.toolboxReports ?? []),
    ...(state.safetyData?.incidentReports ?? []),
  ];
  for (const report of safetyCollections) {
    for (const photo of report.photos ?? []) {
      if (photo.photoDataUrl && photo.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'safety_report',
          nameHint: photo.photoName || 'safety-photo.jpg',
          getValue: () => photo.photoDataUrl,
          setValue: (next) => {
            photo.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const report of state.siteSurveyData?.reports ?? []) {
    if (
      report.siteSketchDataUrl &&
      report.siteSketchDataUrl.startsWith('data:image/')
    ) {
      refs.push({
        category: 'site_survey',
        nameHint: report.siteSketchName || 'site-sketch.jpg',
        getValue: () => report.siteSketchDataUrl,
        setValue: (next) => {
          report.siteSketchDataUrl = next;
        },
      });
    }
    for (const hazard of report.hazards ?? []) {
      if (hazard.photoDataUrl && hazard.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'site_survey',
          nameHint: hazard.photoName || 'survey-hazard.jpg',
          getValue: () => hazard.photoDataUrl,
          setValue: (next) => {
            hazard.photoDataUrl = next;
          },
        });
      }
    }
    for (const photo of report.photos ?? []) {
      if (photo.photoDataUrl && photo.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'site_survey',
          nameHint: photo.photoName || 'survey-photo.jpg',
          getValue: () => photo.photoDataUrl,
          setValue: (next) => {
            photo.photoDataUrl = next;
          },
        });
      }
    }
  }

  const logos = state.reportDetails?.logos;
  if (logos) {
    for (const slot of ['left', 'center', 'right'] as const) {
      const item = logos[slot];
      const defaultUrl = DEFAULT_REPORT_LOGOS[slot]?.dataUrl;
      if (
        item?.dataUrl &&
        item.dataUrl.startsWith('data:image/') &&
        item.dataUrl !== defaultUrl
      ) {
        refs.push({
          category: 'logo',
          nameHint: `logo-${slot}.png`,
          getValue: () => item.dataUrl,
          setValue: (next) => {
            item.dataUrl = next;
          },
        });
      }
    }
  }

  const reportDetails = state.reportDetails;
  if (reportDetails) {
    const pushReportSig = (
      field:
        | 'preparedSignatureUrl'
        | 'checkedSignatureUrl'
        | 'approvedSignatureUrl'
        | 'safetyOfficerSignatureUrl',
      nameHint: string
    ) => {
      const val = reportDetails[field];
      if (val && val.startsWith('data:image/')) {
        refs.push({
          category: 'signature',
          nameHint,
          getValue: () => reportDetails[field],
          setValue: (next) => {
            reportDetails[field] = next;
          },
        });
      }
    };
    pushReportSig('preparedSignatureUrl', 'signature-prepared.png');
    pushReportSig('checkedSignatureUrl', 'signature-checked.png');
    pushReportSig('approvedSignatureUrl', 'signature-approved.png');
    pushReportSig('safetyOfficerSignatureUrl', 'signature-safety-officer.png');
  }

  const collectMetaSignatures = (
    prefix: string,
    meta?: { inspectorSignatureUrl?: string; verifiedSignatureUrl?: string }
  ) => {
    if (!meta) return;
    if (
      meta.inspectorSignatureUrl &&
      meta.inspectorSignatureUrl.startsWith('data:image/')
    ) {
      refs.push({
        category: 'signature',
        nameHint: `${prefix}-inspector-sig.png`,
        getValue: () => meta.inspectorSignatureUrl,
        setValue: (next) => {
          meta.inspectorSignatureUrl = next;
        },
      });
    }
    if (
      meta.verifiedSignatureUrl &&
      meta.verifiedSignatureUrl.startsWith('data:image/')
    ) {
      refs.push({
        category: 'signature',
        nameHint: `${prefix}-verified-sig.png`,
        getValue: () => meta.verifiedSignatureUrl,
        setValue: (next) => {
          meta.verifiedSignatureUrl = next;
        },
      });
    }
  };

  (state.foundations ?? []).forEach((f, idx) =>
    collectMetaSignatures(`foundation-${idx}`, f.inspectionMeta)
  );
  (state.verticalMast?.sections ?? []).forEach((sec, idx) =>
    collectMetaSignatures(`mast-sec-${idx}`, sec.inspectionMeta)
  );
  (state.verticalMast?.guyLayers ?? []).forEach((layer, idx) =>
    collectMetaSignatures(`mast-layer-${idx}`, layer.inspectionMeta)
  );

  return refs;
}

/**
 * Replaces matching inline data URLs inside a project state clone without
 * disturbing concurrent edits to unrelated fields.
 */
export function replaceInlineImageUrlsInState<
  T extends InlineImageCapableState,
>(state: T, urlMap: ReadonlyMap<string, string>): { nextState: T; replacedCount: number } {
  if (urlMap.size === 0) return { nextState: state, replacedCount: 0 };
  const cloned = JSON.parse(JSON.stringify(state)) as T;
  const refs = collectInlineImageRefs(cloned);
  let replacedCount = 0;

  for (const ref of refs) {
    const val = ref.getValue();
    if (!val) continue;
    const mapped = urlMap.get(val);
    if (mapped) {
      ref.setValue(mapped);
      replacedCount += 1;
    }
  }

  return { nextState: cloned, replacedCount };
}
