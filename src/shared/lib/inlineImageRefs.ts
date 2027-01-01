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
    pourCard?: {
      slumpPhotoDataUrl?: string;
      slumpPhotoName?: string;
      items?: Record<string, { clearedSignatureUrl?: string } | undefined>;
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
    };
    rebarWorkControl?: {
      photos?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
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
  lidar?: {
    footings: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
      inspectionChecklist?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      inspectionMeta?: {
        inspectorSignatureUrl?: string;
        verifiedSignatureUrl?: string;
      };
    }>;
    subsystems: Array<{
      photos?: Array<{ photoDataUrl?: string; photoName?: string }>;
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
    documentationItems?: Array<{
      sharedPhotoId?: string;
      photoDataUrl?: string;
      photoName?: string;
    }>;
  }>;
  weeklyReports?: Array<{
    documentationItems?: Array<{
      sharedPhotoId?: string;
      photoDataUrl?: string;
      photoName?: string;
    }>;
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
  clientCloseout?: {
    selfCheck?: {
      stages?: Record<
        string,
        | {
            photos?: Array<
              { photoDataUrl?: string; photoName?: string } | undefined
            >;
            subcon?: { signatureUrl?: string; name?: string; date?: string };
            gedi?: { signatureUrl?: string; name?: string; date?: string };
          }
        | undefined
      >;
    };
    punchlist?: {
      items?: Array<{
        beforePhotoDataUrl?: string;
        beforePhotoName?: string;
        afterPhotoDataUrl?: string;
        afterPhotoName?: string;
      }>;
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
    };
    completionReport?: {
      annexPhotos?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
    };
    completionCertificate?: {
      photos?: Record<
        string,
        { photoDataUrl?: string; photoName?: string } | undefined
      >;
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
    };
    pat?: {
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
    };
  };
  manpowerRoster?: Array<{
    id?: string;
    name?: string;
    photoDataUrl?: string;
  }>;
  manpowerIdConfig?: {
    customLogoUrl?: string;
    backAuthorizedSignatureUrl?: string;
  };
  reportDetails?: {
    preparedSignatureUrl?: string;
    checkedSignatureUrl?: string;
    approvedSignatureUrl?: string;
    safetyOfficerSignatureUrl?: string;
    subContractorSignatureUrl?: string;
    gediSignatureUrl?: string;
    pgpcSignatureUrl?: string;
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
    | 'signature'
    | 'manpower';
  nameHint: string;
  sharedPhotoId?: string;
  getValue: () => string | undefined;
  setValue: (next: string) => void;
}

export function collectInlineImageRefs(
  state: InlineImageCapableState
): InlineImageRef[] {
  const refs: InlineImageRef[] = [];

  for (const f of state.foundations ?? []) {
    if (f.inspectionChecklist) {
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
    if (
      f.pourCard?.slumpPhotoDataUrl &&
      f.pourCard.slumpPhotoDataUrl.startsWith('data:image/')
    ) {
      refs.push({
        category: 'inspection',
        nameHint: f.pourCard.slumpPhotoName || 'pour-card-slump.jpg',
        getValue: () => f.pourCard!.slumpPhotoDataUrl,
        setValue: (next) => {
          f.pourCard!.slumpPhotoDataUrl = next;
        },
      });
    }
    if (f.pourCard?.items) {
      for (const [key, item] of Object.entries(f.pourCard.items)) {
        if (
          item?.clearedSignatureUrl &&
          item.clearedSignatureUrl.startsWith('data:image/')
        ) {
          refs.push({
            category: 'signature',
            nameHint: `pour-card-${key}-sig.png`,
            getValue: () => item.clearedSignatureUrl,
            setValue: (next) => {
              item.clearedSignatureUrl = next;
            },
          });
        }
      }
    }
    if (f.rebarWorkControl?.photos) {
      for (const [slotKey, photo] of Object.entries(f.rebarWorkControl.photos)) {
        if (
          photo?.photoDataUrl &&
          photo.photoDataUrl.startsWith('data:image/')
        ) {
          refs.push({
            category: 'inspection',
            nameHint: photo.photoName || `rebar-${slotKey}.jpg`,
            getValue: () => photo.photoDataUrl,
            setValue: (next) => {
              photo.photoDataUrl = next;
            },
          });
        }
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

  for (const footing of state.lidar?.footings ?? []) {
    for (const photo of footing.photos ?? []) {
      if (photo.photoDataUrl && photo.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: photo.photoName || 'lidar-footing.jpg',
          getValue: () => photo.photoDataUrl,
          setValue: (next) => {
            photo.photoDataUrl = next;
          },
        });
      }
    }
    if (!footing.inspectionChecklist) continue;
    for (const [key, entry] of Object.entries(footing.inspectionChecklist)) {
      if (entry?.photoDataUrl && entry.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `lidar-footing-${key}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
  }

  for (const sub of state.lidar?.subsystems ?? []) {
    for (const photo of sub.photos ?? []) {
      if (photo.photoDataUrl && photo.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: photo.photoName || 'lidar-subsystem.jpg',
          getValue: () => photo.photoDataUrl,
          setValue: (next) => {
            photo.photoDataUrl = next;
          },
        });
      }
    }
    if (!sub.inspectionChecklist) continue;
    for (const [key, entry] of Object.entries(sub.inspectionChecklist)) {
      if (entry?.photoDataUrl && entry.photoDataUrl.startsWith('data:image/')) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `lidar-sub-${key}.jpg`,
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
          sharedPhotoId: doc.sharedPhotoId,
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
          sharedPhotoId: doc.sharedPhotoId,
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
        | 'safetyOfficerSignatureUrl'
        | 'subContractorSignatureUrl'
        | 'gediSignatureUrl'
        | 'pgpcSignatureUrl',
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
    pushReportSig('subContractorSignatureUrl', 'signature-subcontractor.png');
    pushReportSig('gediSignatureUrl', 'signature-gedi.png');
    pushReportSig('pgpcSignatureUrl', 'signature-pgpc.png');
  }

  const pushRepSignoffs = (
    prefix: string,
    obj?: {
      submittedBy?: { signatureUrl?: string };
      checkedBy?: { signatureUrl?: string };
      verifiedBy?: { signatureUrl?: string };
    }
  ) => {
    if (!obj) return;
    for (const role of ['submittedBy', 'checkedBy', 'verifiedBy'] as const) {
      const url = obj[role]?.signatureUrl;
      if (url && url.startsWith('data:image/')) {
        refs.push({
          category: 'signature',
          nameHint: `${prefix}-${role}-sig.png`,
          getValue: () => obj[role]!.signatureUrl,
          setValue: (next) => {
            obj[role]!.signatureUrl = next;
          },
        });
      }
    }
  };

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

  (state.foundations ?? []).forEach((f, idx) => {
    collectMetaSignatures(`foundation-${idx}`, f.inspectionMeta);
    pushRepSignoffs(`foundation-${idx}-pour`, f.pourCard);
    pushRepSignoffs(`foundation-${idx}-rebar`, f.rebarWorkControl);
  });
  (state.verticalMast?.sections ?? []).forEach((sec, idx) =>
    collectMetaSignatures(`mast-sec-${idx}`, sec.inspectionMeta)
  );
  (state.verticalMast?.guyLayers ?? []).forEach((layer, idx) =>
    collectMetaSignatures(`mast-layer-${idx}`, layer.inspectionMeta)
  );
  (state.lidar?.footings ?? []).forEach((footing, idx) =>
    collectMetaSignatures(`lidar-footing-${idx}`, footing.inspectionMeta)
  );
  (state.lidar?.subsystems ?? []).forEach((sub, idx) =>
    collectMetaSignatures(`lidar-sub-${idx}`, sub.inspectionMeta)
  );

  // Client Closeout & Handover Reports (photos + representative signatures)
  const cc = state.clientCloseout;
  if (cc?.selfCheck?.stages) {
    for (const [stageKey, stage] of Object.entries(cc.selfCheck.stages)) {
      if (!stage) continue;
      (stage.photos ?? []).forEach((entry, idx) => {
        if (
          entry?.photoDataUrl &&
          entry.photoDataUrl.startsWith('data:image/')
        ) {
          refs.push({
            category: 'inspection',
            nameHint: entry.photoName || `self-check-${stageKey}-${idx + 1}.jpg`,
            getValue: () => entry.photoDataUrl,
            setValue: (next) => {
              entry.photoDataUrl = next;
            },
          });
        }
      });
      for (const [roleKey, slot] of [
        ['subcon', stage.subcon],
        ['gedi', stage.gedi],
      ] as const) {
        if (slot?.signatureUrl && slot.signatureUrl.startsWith('data:image/')) {
          refs.push({
            category: 'signature',
            nameHint: `self-check-${stageKey}-${roleKey}-sig.png`,
            getValue: () => slot.signatureUrl,
            setValue: (next) => {
              slot.signatureUrl = next;
            },
          });
        }
      }
    }
  }
  if (cc?.punchlist) {
    (cc.punchlist.items ?? []).forEach((item, idx) => {
      if (
        item.beforePhotoDataUrl &&
        item.beforePhotoDataUrl.startsWith('data:image/')
      ) {
        refs.push({
          category: 'inspection',
          nameHint: item.beforePhotoName || `punchlist-${idx + 1}-before.jpg`,
          getValue: () => item.beforePhotoDataUrl,
          setValue: (next) => {
            item.beforePhotoDataUrl = next;
          },
        });
      }
      if (
        item.afterPhotoDataUrl &&
        item.afterPhotoDataUrl.startsWith('data:image/')
      ) {
        refs.push({
          category: 'inspection',
          nameHint: item.afterPhotoName || `punchlist-${idx + 1}-after.jpg`,
          getValue: () => item.afterPhotoDataUrl,
          setValue: (next) => {
            item.afterPhotoDataUrl = next;
          },
        });
      }
    });
    pushRepSignoffs('closeout-punchlist', cc.punchlist);
  }
  if (cc?.completionReport) {
    for (const [slotKey, entry] of Object.entries(
      cc.completionReport.annexPhotos ?? {}
    )) {
      if (
        entry?.photoDataUrl &&
        entry.photoDataUrl.startsWith('data:image/')
      ) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `completion-annex-${slotKey}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
    pushRepSignoffs('closeout-completion-report', cc.completionReport);
  }
  if (cc?.completionCertificate) {
    for (const [slotKey, entry] of Object.entries(
      cc.completionCertificate.photos ?? {}
    )) {
      if (
        entry?.photoDataUrl &&
        entry.photoDataUrl.startsWith('data:image/')
      ) {
        refs.push({
          category: 'inspection',
          nameHint: entry.photoName || `completion-cert-${slotKey}.jpg`,
          getValue: () => entry.photoDataUrl,
          setValue: (next) => {
            entry.photoDataUrl = next;
          },
        });
      }
    }
    pushRepSignoffs('closeout-completion-cert', cc.completionCertificate);
  }
  if (cc?.pat) {
    pushRepSignoffs('closeout-pat', cc.pat);
  }

  for (const member of state.manpowerRoster ?? []) {
    if (member?.photoDataUrl && member.photoDataUrl.startsWith('data:image/')) {
      refs.push({
        category: 'manpower',
        nameHint: `worker-${member.id || 'photo'}.jpg`,
        getValue: () => member.photoDataUrl,
        setValue: (next) => {
          member.photoDataUrl = next;
        },
      });
    }
  }

  if (
    state.manpowerIdConfig?.customLogoUrl &&
    state.manpowerIdConfig.customLogoUrl.startsWith('data:image/')
  ) {
    refs.push({
      category: 'logo',
      nameHint: 'manpower-id-logo.png',
      getValue: () => state.manpowerIdConfig!.customLogoUrl,
      setValue: (next) => {
        state.manpowerIdConfig!.customLogoUrl = next;
      },
    });
  }

  if (
    state.manpowerIdConfig?.backAuthorizedSignatureUrl &&
    state.manpowerIdConfig.backAuthorizedSignatureUrl.startsWith('data:image/')
  ) {
    refs.push({
      category: 'signature',
      nameHint: 'manpower-id-signatory.png',
      getValue: () => state.manpowerIdConfig!.backAuthorizedSignatureUrl,
      setValue: (next) => {
        state.manpowerIdConfig!.backAuthorizedSignatureUrl = next;
      },
    });
  }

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
