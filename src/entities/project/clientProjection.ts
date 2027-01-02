import { resolveDailyDocumentationScope } from './documentationPhotoLink';
import type {
  ClientDailyHighlightDto,
  ClientFoundationSummary,
  ClientProjectShowcaseDto,
  ClientShowcaseSettings,
  DailyActivityLogEntry,
  DailyLogActivityItem,
  DailyLogMaterialItem,
  FoundationRecord,
  FoundationResolvedDims,
  FoundationType,
  GeneralConstructionState,
  LidarStationState,
  MastProjectState,
  ProjectPresentationInfo,
  ReportDetailsSpec,
  SavedProjectRecord,
  ShowcaseGalleryPhoto,
  VerticalMastState,
} from './types';

export const CLIENT_SHOWCASE_DTO_VERSION = 2;

// Worker-safe dimension defaults matching mast2Baseline.ts (avoids pulling PNG imports into worker bundle)
const DEFAULT_FOUNDATION_DIMS: Record<FoundationType, FoundationResolvedDims> = {
  principal: {
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.0,
    overburdenDepthM: 0.0,
    leanThicknessM: 0.05,
  },
  anchor_a: {
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.4,
    overburdenDepthM: 0.6,
    leanThicknessM: 0.05,
  },
  anchor_b: {
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.0,
    overburdenDepthM: 1.0,
    leanThicknessM: 0.05,
  },
  anchor_c: {
    lengthM: 1.5,
    widthM: 1.5,
    thicknessM: 0.7,
    overburdenDepthM: 1.3,
    leanThicknessM: 0.05,
  },
};

function resolveClientFoundationDims(f: FoundationRecord): FoundationResolvedDims {
  const base =
    DEFAULT_FOUNDATION_DIMS[f.type] ?? DEFAULT_FOUNDATION_DIMS.principal;
  const custom = f.customSpecs;
  const pos = (v: number | undefined, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
  const nonNeg = (v: number | undefined, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
  return {
    lengthM: pos(custom?.lengthM, base.lengthM),
    widthM: pos(custom?.widthM, base.widthM),
    thicknessM: pos(custom?.thicknessM, base.thicknessM),
    overburdenDepthM: nonNeg(custom?.overburdenDepthM, base.overburdenDepthM),
    leanThicknessM: nonNeg(custom?.leanThicknessM, base.leanThicknessM),
  };
}

export const DEFAULT_CLIENT_SHOWCASE_SETTINGS: ClientShowcaseSettings = {
  enabled: false,
  featured: false,
  phaseMode: 'both',
  showPhotos: true,
  showReports: true,
  show3DModel: true,
};

export function slugifyProjectSlug(value: string, fallbackId = 'project'): string {
  const clean = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (clean) return clean;
  const fallback = fallbackId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return fallback || 'mast-project';
}

export function resolveClientShowcaseSettings(
  record: Pick<SavedProjectRecord, 'id' | 'clientSettings' | 'state'>
): ClientShowcaseSettings {
  const displayName =
    record.state.reportDetails?.projectName?.trim() || record.state.projectName;
  const raw = record.clientSettings;
  const rawSlug = raw?.slug?.trim();
  const isInternalStandalone =
    record.state.projectType === 'safety_officer' ||
    record.state.projectType === 'site_survey';
  const isLidar = record.state.projectType === 'lidar';
  const isGeneralConstruction =
    record.state.projectType === 'general_construction';
  const rawOrder = raw?.portfolioOrder;
  const portfolioOrder =
    typeof rawOrder === 'number' && Number.isFinite(rawOrder) && rawOrder >= 0
      ? Math.floor(rawOrder)
      : undefined;
  const isSafeMediaUrl = (value: unknown): string | undefined => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 2_500_000) return undefined;
    return /^(https?:\/\/|\/api\/images\/|\/api\/media\/|\/images\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(
      trimmed
    )
      ? trimmed
      : undefined;
  };
  const coverPhotoUrl = isSafeMediaUrl(raw?.coverPhotoUrl);
  const portfolioSummary = raw?.portfolioSummary?.trim().slice(0, 320) || undefined;

  let showcaseGallery: ShowcaseGalleryPhoto[] | undefined;
  if (Array.isArray(raw?.showcaseGallery)) {
    const seenUrls = new Set<string>();
    const cleanGallery: ShowcaseGalleryPhoto[] = [];
    for (let i = 0; i < raw.showcaseGallery.length && cleanGallery.length < 24; i += 1) {
      const entry = raw.showcaseGallery[i];
      const safeUrl = isSafeMediaUrl(entry?.url);
      if (!safeUrl || seenUrls.has(safeUrl)) continue;
      seenUrls.add(safeUrl);
      const caption =
        typeof entry?.caption === 'string'
          ? entry.caption.trim().slice(0, 220) || undefined
          : undefined;
      const id =
        typeof entry?.id === 'string' && entry.id.trim()
          ? entry.id.trim().slice(0, 80)
          : `gallery-${i + 1}`;
      cleanGallery.push({
        id,
        url: safeUrl,
        ...(caption ? { caption } : {}),
      });
    }
    if (cleanGallery.length > 0) {
      showcaseGallery = cleanGallery;
    }
  }

  let presentation: ProjectPresentationInfo | undefined;
  if (raw?.presentation && typeof raw.presentation === 'object') {
    const p = raw.presentation;
    const cleanStr = (v: unknown, max: number) =>
      typeof v === 'string' ? v.trim().slice(0, max) || undefined : undefined;
    const subtitle = cleanStr(p.subtitle, 180);
    const overview = cleanStr(p.overview, 1800);
    const scopeOfWork = cleanStr(p.scopeOfWork, 900);
    const projectTimeline = cleanStr(p.projectTimeline, 140);
    const siteConditions = cleanStr(p.siteConditions, 240);
    const engineeringNotes = cleanStr(p.engineeringNotes, 1200);
    const highlights = Array.isArray(p.highlights)
      ? p.highlights
          .map((item) => (typeof item === 'string' ? item.trim().slice(0, 240) : ''))
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const keySpecs = Array.isArray(p.keySpecs)
      ? p.keySpecs
          .map((spec) => ({
            label:
              typeof spec?.label === 'string' ? spec.label.trim().slice(0, 80) : '',
            value:
              typeof spec?.value === 'string' ? spec.value.trim().slice(0, 160) : '',
          }))
          .filter((spec) => spec.label && spec.value)
          .slice(0, 12)
      : [];

    if (
      subtitle ||
      overview ||
      scopeOfWork ||
      projectTimeline ||
      siteConditions ||
      engineeringNotes ||
      highlights.length > 0 ||
      keySpecs.length > 0
    ) {
      presentation = {
        ...(subtitle ? { subtitle } : {}),
        ...(overview ? { overview } : {}),
        ...(scopeOfWork ? { scopeOfWork } : {}),
        ...(projectTimeline ? { projectTimeline } : {}),
        ...(siteConditions ? { siteConditions } : {}),
        ...(engineeringNotes ? { engineeringNotes } : {}),
        ...(highlights.length > 0 ? { highlights } : {}),
        ...(keySpecs.length > 0 ? { keySpecs } : {}),
      };
    }
  }

  return {
    enabled: isInternalStandalone ? false : Boolean(raw?.enabled),
    featured: isInternalStandalone ? false : Boolean(raw?.featured),
    slug: rawSlug
      ? slugifyProjectSlug(rawSlug, record.id)
      : slugifyProjectSlug(displayName, record.id),
    welcomeNote: raw?.welcomeNote?.trim() || undefined,
    phaseMode: isGeneralConstruction
      ? 'general_construction'
      : isLidar
        ? 'lidar'
        : raw?.phaseMode === 'foundation' ||
            raw?.phaseMode === 'vertical_mast' ||
            raw?.phaseMode === 'both'
          ? raw.phaseMode
          : 'both',
    showPhotos: raw?.showPhotos ?? true,
    showReports: raw?.showReports ?? true,
    show3DModel:
      isLidar || isGeneralConstruction ? false : raw?.show3DModel ?? true,
    ...(portfolioOrder !== undefined ? { portfolioOrder } : {}),
    ...(coverPhotoUrl ? { coverPhotoUrl } : {}),
    ...(portfolioSummary ? { portfolioSummary } : {}),
    ...(showcaseGallery ? { showcaseGallery } : {}),
    ...(presentation ? { presentation } : {}),
  };
}

function sanitizeFoundationForClient(f: FoundationRecord): ClientFoundationSummary {
  return {
    id: f.id,
    code: f.code,
    name: f.name,
    type: f.type,
    sector: f.sector,
    radiusM: f.radiusM,
    angleDeg: f.angleDeg,
    xM: f.xM,
    zM: f.zM,
    status: f.status,
    pourDate: f.pourDate,
    completedDate: f.completedDate,
    resolvedDims: resolveClientFoundationDims(f),
  };
}

function sanitizeVerticalMastForClient(
  vm: VerticalMastState | undefined
): VerticalMastState | undefined {
  if (!vm) return undefined;
  const sanitizeSector = (
    sec: Partial<VerticalMastState['guyLayers'][number]['sectors']['I']> | undefined
  ) => ({
    pulled: Boolean(sec?.pulled),
    terminated: Boolean(sec?.terminated),
    tensioned: Boolean(sec?.tensioned),
    ...(sec?.pulledDate ? { pulledDate: sec.pulledDate } : {}),
    ...(sec?.terminatedDate ? { terminatedDate: sec.terminatedDate } : {}),
    ...(sec?.tensionedDate ? { tensionedDate: sec.tensionedDate } : {}),
    ...(sec?.tensionKn?.trim() ? { tensionKn: sec.tensionKn.trim() } : {}),
  });
  return {
    platformStatus: vm.platformStatus ?? 'not_started',
    lightningRodStatus: vm.lightningRodStatus ?? 'not_started',
    sections: (vm.sections ?? []).map((sec) => ({
      id: sec.id,
      sectionNo: sec.sectionNo,
      label: sec.label,
      kind: sec.kind,
      elevationFromM: sec.elevationFromM,
      elevationToM: sec.elevationToM,
      legSpec: sec.legSpec,
      boltSpec: sec.boltSpec,
      guyLayerIds: [...(sec.guyLayerIds ?? [])],
      guyElevationsM: [...(sec.guyElevationsM ?? [])],
      hasPlatform: sec.hasPlatform,
      hasLightningRod: sec.hasLightningRod,
      status: sec.status,
      checklist: { ...(sec.checklist ?? { preAssembled: false, hoisted: false, boltsTorqued: false, plumbedAndInspected: false }) },
      installedDate: sec.installedDate,
      verifiedDate: sec.verifiedDate,
      verticalityMm: sec.verticalityMm,
      notes: '',
    })),
    guyLayers: (vm.guyLayers ?? []).map((layer) => ({
      id: layer.id,
      layerNo: layer.layerNo,
      elevationM: layer.elevationM,
      sectionId: layer.sectionId,
      anchorRingType: layer.anchorRingType,
      anchorRingLabel: layer.anchorRingLabel,
      anchorRadiusM: layer.anchorRadiusM,
      anchorIds: { ...(layer.anchorIds ?? { I: '', II: '', III: '' }) },
      cableSpec: layer.cableSpec,
      status: layer.status,
      sectors: {
        I: sanitizeSector(layer.sectors?.I),
        II: sanitizeSector(layer.sectors?.II),
        III: sanitizeSector(layer.sectors?.III),
      },
      installedDate: layer.installedDate,
      verifiedDate: layer.verifiedDate,
      notes: '',
    })),
  };
}

function sanitizeReportDetailsForClient(
  state: MastProjectState,
  includeReports: boolean
): ReportDetailsSpec {
  const rd = state.reportDetails;
  const logos = rd?.logos
    ? {
        ...(rd.logos.left ? { left: { ...rd.logos.left } } : {}),
        ...(rd.logos.center ? { center: { ...rd.logos.center } } : {}),
        ...(rd.logos.right ? { right: { ...rd.logos.right } } : {}),
      }
    : undefined;

  return {
    projectName: rd?.projectName?.trim() || state.projectName,
    projectLocation: rd?.projectLocation?.trim() || state.location,
    clientName: rd?.clientName?.trim() || '',
    contractor: rd?.contractor?.trim() || state.contractor,
    referenceNo: rd?.referenceNo?.trim() || '',
    ...(rd?.documentTitle?.trim() ? { documentTitle: rd.documentTitle.trim() } : {}),
    ...(rd?.revision?.trim() ? { revision: rd.revision.trim() } : {}),
    ...(rd?.reportDate?.trim() ? { reportDate: rd.reportDate.trim() } : {}),
    preparedBy: rd?.preparedBy?.trim() || state.preparedBy?.trim() || '',
    ...(includeReports && rd?.preparedTitle?.trim()
      ? { preparedTitle: rd.preparedTitle.trim() }
      : {}),
    ...(includeReports && rd?.preparedSignatureUrl?.trim()
      ? { preparedSignatureUrl: rd.preparedSignatureUrl.trim() }
      : {}),
    ...(includeReports && rd?.checkedBy?.trim()
      ? { checkedBy: rd.checkedBy.trim() }
      : {}),
    ...(includeReports && rd?.checkedTitle?.trim()
      ? { checkedTitle: rd.checkedTitle.trim() }
      : {}),
    ...(includeReports && rd?.checkedSignatureUrl?.trim()
      ? { checkedSignatureUrl: rd.checkedSignatureUrl.trim() }
      : {}),
    ...(includeReports && rd?.approvedBy?.trim()
      ? { approvedBy: rd.approvedBy.trim() }
      : {}),
    ...(includeReports && rd?.approvedTitle?.trim()
      ? { approvedTitle: rd.approvedTitle.trim() }
      : {}),
    ...(includeReports && rd?.approvedSignatureUrl?.trim()
      ? { approvedSignatureUrl: rd.approvedSignatureUrl.trim() }
      : {}),
    ...(includeReports && rd?.safetyOfficerBy !== undefined
      ? { safetyOfficerBy: rd.safetyOfficerBy.trim() }
      : {}),
    ...(includeReports && rd?.safetyOfficerSignatureUrl?.trim()
      ? { safetyOfficerSignatureUrl: rd.safetyOfficerSignatureUrl.trim() }
      : {}),
    ...(typeof rd?.logoHeightPx === 'number' && Number.isFinite(rd.logoHeightPx)
      ? { logoHeightPx: rd.logoHeightPx }
      : {}),
    ...(logos ? { logos } : {}),
    ...(includeReports && rd?.notes?.trim() ? { notes: rd.notes.trim() } : {}),
  };
}

function projectClientDailyMaterials(
  log: DailyActivityLogEntry
): DailyLogMaterialItem[] {
  const computeRemaining = (onSite: number, delivered: number, used: number) =>
    Math.max(0, Number((onSite + delivered - used).toFixed(2)));

  if (log.materialsOnSite && log.materialsOnSite.length > 0) {
    return log.materialsOnSite
      .filter((m) => Boolean(m.name?.trim()))
      .map((m) => {
        const onSiteQty = Math.max(0, Number(m.onSiteQty) || 0);
        const deliveredQty = Math.max(0, Number(m.deliveredQty) || 0);
        const usedTodayQty = Math.max(0, Number(m.usedTodayQty) || 0);
        const remainingQty =
          m.remainingQty !== undefined
            ? Math.max(0, Number(m.remainingQty) || 0)
            : computeRemaining(onSiteQty, deliveredQty, usedTodayQty);
        return {
          id: m.id,
          name: m.name.trim(),
          unit: m.unit?.trim() || 'pcs',
          onSiteQty,
          deliveredQty,
          usedTodayQty,
          remainingQty,
          ...(m.remarks?.trim() ? { remarks: m.remarks.trim() } : {}),
        };
      });
  }

  const legacy: DailyLogMaterialItem[] = [];
  if ((log.cementUsedBags ?? 0) > 0) {
    legacy.push({
      id: 'legacy-cement',
      name: 'Cement',
      unit: 'bags',
      onSiteQty: 0,
      deliveredQty: 0,
      usedTodayQty: log.cementUsedBags,
      remainingQty: 0,
      remarks: 'Used today',
    });
  }
  if ((log.sandUsedBags ?? 0) > 0) {
    legacy.push({
      id: 'legacy-sand',
      name: 'Sand',
      unit: 'sacks',
      onSiteQty: 0,
      deliveredQty: 0,
      usedTodayQty: log.sandUsedBags,
      remainingQty: 0,
      remarks: 'Used today',
    });
  }
  if ((log.gravelUsedBags ?? 0) > 0) {
    legacy.push({
      id: 'legacy-gravel',
      name: 'Gravel',
      unit: 'sacks',
      onSiteQty: 0,
      deliveredQty: 0,
      usedTodayQty: log.gravelUsedBags,
      remainingQty: 0,
      remarks: 'Used today',
    });
  }
  return legacy;
}

/**
 * Projects a single daily log entry into a sanitized client-safe update record,
 * keeping worker role headcounts, lead engineer, activities, materials, safety entries, equipment, and delays
 * while stripping individual worker names, hours, payroll rates, visitors, and internal notes.
 */
function projectClientDailyHighlight(
  log: DailyActivityLogEntry,
  fallbackEngineer: string,
  includePhotos: boolean,
  includeReports: boolean
): ClientDailyHighlightDto {
  const equipment =
    log.equipmentItems && log.equipmentItems.length > 0
      ? log.equipmentItems
          .filter((eq) => Boolean(eq.name?.trim()))
          .map((eq) => ({
            id: eq.id,
            name: eq.name.trim(),
            qty: Number.isFinite(eq.qty) ? Math.max(0, eq.qty) : 1,
            status: eq.status?.trim() || 'Operational',
          }))
      : log.equipmentOnSite?.trim()
        ? [
            {
              id: 'legacy-equip',
              name: log.equipmentOnSite.trim(),
              qty: 1,
              status: 'Operational',
            },
          ]
        : [];

  const isEmptyDelayText = (text: string | undefined) => {
    const t = (text ?? '').trim().toLowerCase();
    return !t || t === 'none' || t === 'none.' || t === 'n/a' || t === 'nil' || t === '-';
  };

  const delays =
    log.delayItems && log.delayItems.length > 0
      ? log.delayItems
          .filter((d) => !isEmptyDelayText(d.description))
          .map((d) => ({
            id: d.id,
            description: d.description.trim(),
            impact: d.impact?.trim() || '',
          }))
      : !isEmptyDelayText(log.issuesOrDelays)
        ? [
            {
              id: 'legacy-delay',
              description: log.issuesOrDelays.trim(),
              impact: '',
            },
          ]
        : [];

  const safetyLogs = (log.safetyLogs ?? [])
    .filter(
      (s) =>
        Boolean(s.timeOrActivity?.trim()) ||
        Boolean(s.hazardOrFinding?.trim()) ||
        Boolean(s.actionTaken?.trim())
    )
    .map((s) => ({
      id: s.id,
      timeOrActivity: s.timeOrActivity?.trim() || '',
      hazardOrFinding: s.hazardOrFinding?.trim() || '',
      actionTaken: s.actionTaken?.trim() || '',
      status: s.status?.trim() || 'Compliant',
    }));

  const workers = (log.workers ?? [])
    .filter(
      (w) => Boolean(w.role?.trim()) && (Number.isFinite(w.count) ? w.count : 0) > 0
    )
    .map((w) => ({
      role: w.role,
      count: Math.max(0, Number(w.count) || 0),
    }));

  const activities: DailyLogActivityItem[] = (log.activities ?? [])
    .filter((a) => a.shareScope !== 'weekly_only' && Boolean(a.description?.trim()))
    .map((a) => ({
      id: a.id,
      foundationId: a.foundationId?.trim() || '',
      description: a.description.trim(),
      status: a.status,
      ...(a.remarks?.trim() ? { remarks: a.remarks.trim() } : {}),
    }));

  const materials = projectClientDailyMaterials(log);

  const resolvedWorkers =
    Number.isFinite(log.totalWorkers) && log.totalWorkers > 0
      ? log.totalWorkers
      : workers.reduce((sum, w) => sum + w.count, 0);

  return {
    id: log.id,
    date: log.date,
    dayNumber: log.dayNumber,
    weather: log.weather,
    ...(log.weatherNotes?.trim() ? { weatherNotes: log.weatherNotes.trim() } : {}),
    preparedBy: log.preparedBy?.trim() || fallbackEngineer,
    totalWorkers: resolvedWorkers,
    ...(includeReports && workers.length > 0 ? { workers } : {}),
    foundationsWorked: [...(log.foundationsWorked ?? [])],
    activitiesSummary: log.activitiesSummary?.trim() || '',
    ...(includeReports && activities.length > 0 ? { activities } : {}),
    ...(includeReports && materials.length > 0 ? { materials } : {}),
    ...(includeReports && log.safetyOfficer?.trim()
      ? { safetyOfficer: log.safetyOfficer.trim() }
      : {}),
    safetyLogs,
    equipment,
    delays,
    photos: includePhotos
      ? (log.documentationItems ?? [])
          .filter(
            (item) =>
              resolveDailyDocumentationScope(item) !== 'weekly_only' &&
              Boolean(item.photoDataUrl)
          )
          .map((item) => ({
            id: item.id,
            url: item.photoDataUrl!,
            description:
              item.description?.trim() || item.photoName || 'Site progress photo',
          }))
      : [],
  };
}

/**
 * Produces a strictly sanitized, client-safe showcase payload.
 * Strips manpower names/payroll, hauler rates/payouts, inventory, inspection remarks, visitors, and internal delays.
 */
export function buildClientShowcaseDto(
  record: SavedProjectRecord
): ClientProjectShowcaseDto {
  const { state } = record;
  const settings = resolveClientShowcaseSettings(record);
  const reportDetails = sanitizeReportDetailsForClient(
    state,
    settings.showReports
  );
  const projectName = reportDetails.projectName || state.projectName;
  const location = reportDetails.projectLocation || state.location;
  const contractor = reportDetails.contractor || state.contractor;
  const clientName = reportDetails.clientName || '';
  const referenceNo = reportDetails.referenceNo || '';

  const sortedLogs = [...(state.dailyLogs ?? [])].sort(
    (a, b) =>
      (b.date || '').localeCompare(a.date || '') ||
      (Number(b.dayNumber) || 0) - (Number(a.dayNumber) || 0)
  );

  const fallbackEngineer =
    reportDetails.preparedBy?.trim() || state.preparedBy?.trim() || '';

  const highlights: ClientDailyHighlightDto[] =
    settings.showPhotos || settings.showReports
      ? sortedLogs
          .map((log) =>
            projectClientDailyHighlight(
              log,
              fallbackEngineer,
              settings.showPhotos,
              settings.showReports
            )
          )
          .filter(
            (h) =>
              h.photos.length > 0 ||
              h.activitiesSummary.length > 0 ||
              (h.activities?.length ?? 0) > 0 ||
              (h.materials?.length ?? 0) > 0 ||
              h.totalWorkers > 0 ||
              h.safetyLogs.length > 0 ||
              h.delays.length > 0
          )
      : [];

  return {
    id: record.id,
    dtoVersion: CLIENT_SHOWCASE_DTO_VERSION,
    slug: settings.slug || slugifyProjectSlug(projectName, record.id),
    featured: settings.featured,
    updatedAt: record.updatedAt,
    lastUpdated: state.lastUpdated,
    projectName,
    location,
    clientName,
    contractor,
    referenceNo,
    towerHeightM: state.towerHeightM,
    projectType: state.projectType ?? 'foundation',
    ...(reportDetails.logos ? { logos: reportDetails.logos } : {}),
    reportDetails,
    settings,
    foundations: (state.foundations ?? []).map(sanitizeFoundationForClient),
    verticalMastSummary:
      settings.phaseMode === 'foundation' ||
      settings.phaseMode === 'lidar' ||
      settings.phaseMode === 'general_construction'
        ? undefined
        : sanitizeVerticalMastForClient(state.verticalMast),
    ...(state.projectType === 'lidar'
      ? { lidarSummary: sanitizeLidarForClient(state.lidar) }
      : {}),
    ...(state.projectType === 'general_construction'
      ? {
          generalConstructionSummary: sanitizeGeneralConstructionForClient(
            state.generalConstruction
          ),
        }
      : {}),
    highlights,
  };
}

function sanitizeGeneralConstructionForClient(
  gc: GeneralConstructionState | undefined
): GeneralConstructionState | undefined {
  if (!gc) return undefined;
  return {
    template: gc.template,
    ...(gc.scopeSummary ? { scopeSummary: gc.scopeSummary } : {}),
    appliedScopePacks: gc.appliedScopePacks ?? [],
    workPackages: (gc.workPackages ?? []).map((wp) => ({
      ...wp,
      notes: '',
      photos: undefined,
      inspectionChecklist: undefined,
      customInspectionItems: undefined,
      removedInspectionKeys: undefined,
      inspectionMeta: undefined,
    })),
  };
}

function sanitizeLidarForClient(
  lidar: LidarStationState | undefined
): LidarStationState | undefined {
  if (!lidar) return undefined;
  return {
    footings: (lidar.footings ?? []).map((f) => ({
      ...f,
      notes: '',
      photos: undefined,
      inspectionChecklist: undefined,
      customInspectionItems: undefined,
      removedInspectionKeys: undefined,
      inspectionMeta: undefined,
    })),
    subsystems: (lidar.subsystems ?? []).map((sub) => ({
      ...sub,
      notes: '',
      photos: undefined,
      inspectionChecklist: undefined,
      customInspectionItems: undefined,
      removedInspectionKeys: undefined,
      inspectionMeta: undefined,
    })),
  };
}

export function deriveClientMetaFromState(
  id: string,
  state: MastProjectState,
  clientSettings?: ClientShowcaseSettings
) {
  const settings = resolveClientShowcaseSettings({ id, state, clientSettings });
  const name = state.reportDetails?.projectName?.trim() || state.projectName || 'Mast Project';
  const projectType = state.projectType ?? 'foundation';
  return { name, projectType, settings };
}
