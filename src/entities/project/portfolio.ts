import { computeGeneralConstructionMetrics } from './generalConstruction';
import type {
  ClientProjectShowcaseDto,
  FirmPortfolioSettings,
  FoundationStatus,
  LidarSubsystemStatus,
  PortfolioAggregateStats,
  PortfolioDisciplineCategory,
  PortfolioProjectCardDto,
  PortfolioProjectStatus,
  ProjectType,
  PublicPortfolioResponseDto,
  TowerSectionStatus,
} from './types';

export const DEFAULT_FIRM_PORTFOLIO_SETTINGS: FirmPortfolioSettings = {
  firmName: 'Engineering Field Portfolio',
  headline: 'Meteorological Mast & LiDAR Field Installations',
  tagline:
    'Selected civil foundation works, guyed lattice mast erections, and autonomous PV LiDAR measurement stations documented from excavation to verified handover.',
  locationLabel: undefined,
  logoUrl: undefined,
  heroImageUrl: undefined,
  contactEmail: undefined,
  contactPhone: undefined,
  websiteUrl: undefined,
  projectOrder: [],
  updatedAt: '',
};

const FOUNDATION_STATUS_PCT: Record<FoundationStatus, number> = {
  not_started: 0,
  excavated: 15,
  excavation_inspected: 25,
  lean_concrete: 35,
  rebar_and_anchor: 50,
  formwork: 65,
  concreted: 80,
  curing: 90,
  completed: 100,
};

const TOWER_SECTION_STATUS_PCT: Record<TowerSectionStatus, number> = {
  not_started: 0,
  pre_assembled: 25,
  hoisted: 50,
  bolted_torqued: 75,
  plumbed_verified: 100,
};

const LIDAR_SUBSYSTEM_STATUS_PCT: Record<LidarSubsystemStatus, number> = {
  not_started: 0,
  material_staged: 25,
  erected_mounted: 50,
  wired_torqued: 75,
  verified_commissioned: 100,
};

export function isPortfolioEligibleProjectType(
  projectType?: ProjectType
): boolean {
  return (
    projectType !== 'safety_officer' && projectType !== 'site_survey'
  );
}

export function sanitizeSafePublicMediaUrl(
  value: unknown
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2_500_000) return undefined;
  if (
    /^(\/api\/images\/|\/api\/media\/|\/images\/|https?:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return undefined;
}

export function sanitizeSafeWebsiteUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 300) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return undefined;
    }
    return undefined;
  }
  // Reject schemes like javascript:, data:, vbscript:, mailto:
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return undefined;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return undefined;
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || undefined;
}

export function sanitizeFirmPortfolioSettings(
  raw?: Partial<FirmPortfolioSettings> | null,
  fallback?: { firmName?: string; logoUrl?: string; locationLabel?: string }
): FirmPortfolioSettings {
  const seen = new Set<string>();
  const projectOrder: string[] = [];
  if (Array.isArray(raw?.projectOrder)) {
    for (const id of raw.projectOrder) {
      if (typeof id === 'string') {
        const cleanId = id.trim();
        if (cleanId && !seen.has(cleanId)) {
          seen.add(cleanId);
          projectOrder.push(cleanId);
        }
      }
    }
  }

  return {
    firmName:
      cleanText(raw?.firmName, 120) ||
      cleanText(fallback?.firmName, 120) ||
      DEFAULT_FIRM_PORTFOLIO_SETTINGS.firmName,
    headline:
      cleanText(raw?.headline, 160) ||
      DEFAULT_FIRM_PORTFOLIO_SETTINGS.headline,
    tagline:
      cleanText(raw?.tagline, 420) ||
      DEFAULT_FIRM_PORTFOLIO_SETTINGS.tagline,
    locationLabel:
      cleanText(raw?.locationLabel, 120) ||
      cleanText(fallback?.locationLabel, 120),
    logoUrl:
      sanitizeSafePublicMediaUrl(raw?.logoUrl) ||
      sanitizeSafePublicMediaUrl(fallback?.logoUrl),
    heroImageUrl: sanitizeSafePublicMediaUrl(raw?.heroImageUrl),
    contactEmail: cleanText(raw?.contactEmail, 160),
    contactPhone: cleanText(raw?.contactPhone, 60),
    websiteUrl: sanitizeSafeWebsiteUrl(raw?.websiteUrl),
    projectOrder,
    updatedAt:
      typeof raw?.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim()
        : '',
  };
}

export function computeDtoPhaseCompletion(dto: ClientProjectShowcaseDto): {
  foundationPct?: number;
  verticalMastPct?: number;
  lidarPct?: number;
  generalConstructionPct?: number;
  completionPct: number;
} {
  if (
    dto.projectType === 'general_construction' ||
    dto.settings.phaseMode === 'general_construction'
  ) {
    const gcMetrics = computeGeneralConstructionMetrics({
      generalConstruction: dto.generalConstructionSummary,
    });
    return {
      generalConstructionPct: gcMetrics.overallProgressPct,
      completionPct: gcMetrics.overallProgressPct,
    };
  }
  if (dto.projectType === 'lidar' || dto.settings.phaseMode === 'lidar') {
    const footings = dto.lidarSummary?.footings ?? [];
    const subsystems = dto.lidarSummary?.subsystems ?? [];
    const footingAvg =
      footings.length > 0
        ? footings.reduce(
            (sum, f) => sum + (FOUNDATION_STATUS_PCT[f.status] ?? 0),
            0
          ) / footings.length
        : 0;
    const subAvg =
      subsystems.length > 0
        ? subsystems.reduce(
            (sum, s) => sum + (LIDAR_SUBSYSTEM_STATUS_PCT[s.status] ?? 0),
            0
          ) / subsystems.length
        : 0;
    const lidarPct =
      footings.length > 0 && subsystems.length > 0
        ? Math.round((footingAvg * 0.4 + subAvg * 0.6) * 10) / 10
        : Math.round((footings.length > 0 ? footingAvg : subAvg) * 10) / 10;
    return {
      lidarPct,
      completionPct: lidarPct,
    };
  }

  const foundations = dto.foundations ?? [];
  const foundationPct =
    foundations.length > 0
      ? Math.round(
          (foundations.reduce(
            (sum, f) => sum + (FOUNDATION_STATUS_PCT[f.status] ?? 0),
            0
          ) /
            foundations.length) *
            10
        ) / 10
      : 0;

  let verticalMastPct: number | undefined;
  if (dto.verticalMastSummary && dto.settings.phaseMode !== 'foundation') {
    const vm = dto.verticalMastSummary;
    const sections = vm.sections ?? [];
    const sectionAvg =
      sections.length > 0
        ? sections.reduce(
            (sum, s) => sum + (TOWER_SECTION_STATUS_PCT[s.status] ?? 0),
            0
          ) / sections.length
        : 0;

    const layers = vm.guyLayers ?? [];
    let guyChecks = 0;
    let guyDone = 0;
    for (const layer of layers) {
      for (const secKey of ['I', 'II', 'III'] as const) {
        const s = layer.sectors?.[secKey];
        guyChecks += 3;
        if (s?.pulled) guyDone += 1;
        if (s?.terminated) guyDone += 1;
        if (s?.tensioned) guyDone += 1;
      }
    }
    const guyAvg = guyChecks > 0 ? (guyDone / guyChecks) * 100 : 0;

    const platformPct =
      vm.platformStatus === 'verified'
        ? 100
        : vm.platformStatus === 'installed'
          ? 65
          : 0;
    const lrPct =
      vm.lightningRodStatus === 'verified'
        ? 100
        : vm.lightningRodStatus === 'installed'
          ? 65
          : 0;
    const topAvg = (platformPct + lrPct) / 2;

    verticalMastPct =
      Math.round((sectionAvg * 0.6 + guyAvg * 0.3 + topAvg * 0.1) * 10) / 10;
  }

  if (dto.settings.phaseMode === 'foundation') {
    return { foundationPct, completionPct: foundationPct };
  }
  if (dto.settings.phaseMode === 'vertical_mast') {
    const pct = verticalMastPct ?? 0;
    return { verticalMastPct: pct, completionPct: pct };
  }

  // Combined Mast Tower project (foundation + vertical mast)
  const combined =
    verticalMastPct !== undefined
      ? Math.round(((foundationPct + verticalMastPct) / 2) * 10) / 10
      : foundationPct;

  return {
    foundationPct,
    ...(verticalMastPct !== undefined ? { verticalMastPct } : {}),
    completionPct: combined,
  };
}

export function resolveProjectCoverPhoto(
  dto: ClientProjectShowcaseDto
): string | undefined {
  const custom = sanitizeSafePublicMediaUrl(dto.settings.coverPhotoUrl);
  if (custom) return custom;
  for (const item of dto.settings.showcaseGallery ?? []) {
    const safe = sanitizeSafePublicMediaUrl(item.url);
    if (safe) return safe;
  }
  if (!dto.settings.showPhotos) return undefined;
  for (const h of dto.highlights ?? []) {
    for (const photo of h.photos ?? []) {
      const safe = sanitizeSafePublicMediaUrl(photo.url);
      if (safe) return safe;
    }
  }
  return undefined;
}

export function buildPortfolioProjectCard(
  dto: ClientProjectShowcaseDto,
  orderIndex: number
): PortfolioProjectCardDto {
  const phase = computeDtoPhaseCompletion(dto);
  const discipline: PortfolioDisciplineCategory =
    dto.projectType === 'general_construction' ||
    dto.settings.phaseMode === 'general_construction'
      ? 'general_construction'
      : dto.projectType === 'lidar' || dto.settings.phaseMode === 'lidar'
        ? 'lidar'
        : 'mast';
  const status: PortfolioProjectStatus =
    phase.completionPct >= 99.9 ? 'completed' : 'in_progress';

  const curatedGalleryCount = (dto.settings.showcaseGallery ?? []).filter((g) =>
    Boolean(sanitizeSafePublicMediaUrl(g.url))
  ).length;
  const fallbackPhotoCount = dto.settings.showPhotos
    ? (dto.highlights ?? []).reduce(
        (sum, h) => sum + (h.photos?.length ?? 0),
        0
      )
    : 0;
  const photoCount =
    curatedGalleryCount > 0 ? curatedGalleryCount : fallbackPhotoCount;

  const fallbackSummary =
    discipline === 'general_construction'
      ? dto.generalConstructionSummary?.scopeSummary ||
        'Modular civil & building construction project documented from site prep to turnover.'
      : discipline === 'lidar'
        ? '6×4m fenced PV LiDAR meteorological station civil foundation, power array, and instrument commissioning.'
        : dto.settings.phaseMode === 'foundation'
          ? `${dto.towerHeightM}m guyed lattice meteorological mast civil foundation works across ${dto.foundations.length} engineered pads.`
          : `${dto.towerHeightM}m guyed lattice meteorological mast civil foundation works and vertical tower erection.`;

  const coverUrl = resolveProjectCoverPhoto(dto);

  return {
    id: dto.id,
    slug: dto.slug,
    projectName: dto.projectName,
    location: dto.location,
    clientName: dto.clientName,
    contractor: dto.contractor,
    referenceNo: dto.referenceNo,
    projectType: dto.projectType,
    phaseMode: dto.settings.phaseMode,
    discipline,
    towerHeightM: dto.towerHeightM,
    ...(dto.generalConstructionSummary?.scopeSummary
      ? { scopeSummary: dto.generalConstructionSummary.scopeSummary }
      : {}),
    featured: Boolean(dto.featured),
    portfolioOrder: orderIndex,
    updatedAt: dto.updatedAt,
    lastUpdated: dto.lastUpdated,
    completionPct: phase.completionPct,
    status,
    ...(phase.foundationPct !== undefined
      ? { foundationPct: phase.foundationPct }
      : {}),
    ...(phase.verticalMastPct !== undefined
      ? { verticalMastPct: phase.verticalMastPct }
      : {}),
    ...(phase.lidarPct !== undefined ? { lidarPct: phase.lidarPct } : {}),
    ...(phase.generalConstructionPct !== undefined
      ? { generalConstructionPct: phase.generalConstructionPct }
      : {}),
    ...(coverUrl ? { coverPhotoUrl: coverUrl } : {}),
    summary:
      dto.settings.portfolioSummary?.trim() ||
      dto.settings.presentation?.subtitle?.trim() ||
      dto.settings.presentation?.overview?.trim() ||
      dto.settings.welcomeNote?.trim() ||
      fallbackSummary,
    highlightCount: dto.highlights?.length ?? 0,
    photoCount,
    showPhotos: Boolean(dto.settings.showPhotos),
    showReports: Boolean(dto.settings.showReports),
    show3DModel: Boolean(dto.settings.show3DModel ?? discipline === 'mast'),
  };
}

export function computePortfolioAggregateStats(
  cards: PortfolioProjectCardDto[]
): PortfolioAggregateStats {
  const totalProjects = cards.length;
  const completedProjects = cards.filter((c) => c.status === 'completed').length;
  const inProgressProjects = totalProjects - completedProjects;
  const mastCards = cards.filter((c) => c.discipline === 'mast');
  const lidarStationCount = cards.filter((c) => c.discipline === 'lidar').length;
  const generalConstructionCount = cards.filter(
    (c) => c.discipline === 'general_construction'
  ).length;
  const totalTowerHeightM = mastCards.reduce(
    (sum, c) => sum + (Number.isFinite(c.towerHeightM) ? c.towerHeightM : 0),
    0
  );
  const averageCompletionPct =
    totalProjects > 0
      ? Math.round(
          (cards.reduce((sum, c) => sum + c.completionPct, 0) / totalProjects) *
            10
        ) / 10
      : 0;
  const totalDailyLogs = cards.reduce((sum, c) => sum + c.highlightCount, 0);
  const totalFieldPhotos = cards.reduce((sum, c) => sum + c.photoCount, 0);

  return {
    totalProjects,
    completedProjects,
    inProgressProjects,
    mastProjectCount: mastCards.length,
    lidarStationCount,
    generalConstructionCount,
    totalTowerHeightM,
    averageCompletionPct,
    totalDailyLogs,
    totalFieldPhotos,
  };
}

export function buildPublicPortfolioResponse(
  dtos: ClientProjectShowcaseDto[],
  rawFirm?: Partial<FirmPortfolioSettings> | null
): PublicPortfolioResponseDto {
  const eligible = dtos.filter((dto) =>
    isPortfolioEligibleProjectType(dto.projectType)
  );

  // Derive graceful firm fallback from featured/first project if admin hasn't saved custom firm details yet
  const seedDto = eligible.find((d) => d.featured) ?? eligible[0];
  const fallbackLogo =
    seedDto?.logos?.left?.dataUrl ||
    seedDto?.logos?.center?.dataUrl ||
    seedDto?.logos?.right?.dataUrl;
  const firm = sanitizeFirmPortfolioSettings(rawFirm, {
    firmName: seedDto?.contractor || undefined,
    logoUrl: fallbackLogo,
  });

  const orderMap = new Map<string, number>();
  firm.projectOrder.forEach((id, idx) => orderMap.set(id, idx));

  const sorted = [...eligible].sort((a, b) => {
    const aExplicit = orderMap.get(a.id);
    const bExplicit = orderMap.get(b.id);
    if (aExplicit !== undefined && bExplicit !== undefined) {
      return aExplicit - bExplicit;
    }
    if (aExplicit !== undefined) return -1;
    if (bExplicit !== undefined) return 1;

    const aOrder = a.settings.portfolioOrder;
    const bOrder = b.settings.portfolioOrder;
    if (aOrder !== undefined && bOrder !== undefined && aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    if (aOrder !== undefined && bOrder === undefined) return -1;
    if (aOrder === undefined && bOrder !== undefined) return 1;

    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  const projects = sorted.map((dto, idx) => buildPortfolioProjectCard(dto, idx));
  const spotlightId =
    projects.find((p) => p.featured)?.id ?? projects[0]?.id ?? null;
  const stats = computePortfolioAggregateStats(projects);

  return {
    firm,
    stats,
    projects,
    spotlightId,
  };
}

export interface PortfolioFilterCriteria {
  discipline: 'all' | PortfolioDisciplineCategory;
  status: 'all' | PortfolioProjectStatus;
  query: string;
}

export function filterPortfolioProjects(
  projects: PortfolioProjectCardDto[],
  criteria: PortfolioFilterCriteria
): PortfolioProjectCardDto[] {
  const q = criteria.query.trim().toLowerCase();
  return projects.filter((p) => {
    if (criteria.discipline !== 'all' && p.discipline !== criteria.discipline) {
      return false;
    }
    if (criteria.status !== 'all' && p.status !== criteria.status) {
      return false;
    }
    if (q) {
      const haystack = [
        p.projectName,
        p.location,
        p.clientName,
        p.contractor,
        p.referenceNo,
        p.summary,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
