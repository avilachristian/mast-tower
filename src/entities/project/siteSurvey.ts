import { todayLocalIso } from '../../shared/lib/dateUtils';
import type {
  MastProjectState,
  ReportDetailsSpec,
  SavedProjectRecord,
  SiteSurveyConditionRating,
  SiteSurveyHazardCategory,
  SiteSurveyHazardItem,
  SiteSurveyHazardSeverity,
  SiteSurveyPhotoItem,
  SiteSurveyRecommendationItem,
  SiteSurveyRecommendationPriority,
  SiteSurveyReportEntry,
  SiteSurveySituationItem,
  SiteSurveySuitabilityVerdict,
  SiteSurveyWorkspaceData,
} from './types';

export const DEFAULT_SITE_SURVEY_TITLE = 'SITE SURVEY & INVESTIGATION REPORT';
export const DEFAULT_SITE_SURVEY_KICKER = 'Engineering Site Investigation & Feasibility';

export const SITE_SURVEY_CONDITION_OPTIONS: SiteSurveyConditionRating[] = [
  'Good',
  'Fair',
  'Challenging',
  'Critical',
  'N/A',
];

export const SITE_SURVEY_HAZARD_SEVERITIES: SiteSurveyHazardSeverity[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const SITE_SURVEY_HAZARD_CATEGORIES: SiteSurveyHazardCategory[] = [
  'Geotechnical / Slope',
  'Access / Traffic',
  'Electrical / Overhead',
  'Drainage / Flood',
  'Working at Heights',
  'Vegetation / Falling Objects',
  'Structural / Obstruction',
  'Environmental / Weather',
  'Community / Security',
  'Other',
];

export const SITE_SURVEY_SUITABILITY_OPTIONS: SiteSurveySuitabilityVerdict[] = [
  'Suitable',
  'Suitable with Mitigations',
  'Further Investigation Required',
  'Not Recommended',
];

export const SITE_SURVEY_RECOMMENDATION_PRIORITIES: SiteSurveyRecommendationPriority[] = [
  'Low',
  'Medium',
  'High',
  'Urgent',
];

export const SITE_SURVEY_WEATHER_OPTIONS = [
  'Clear / Sunny',
  'Partly Cloudy',
  'Overcast / Cloudy',
  'Light Rain',
  'Heavy Rain',
  'Windy / Foggy',
] as const;

export const SITE_SURVEY_PURPOSE_SUGGESTIONS = [
  'Pre-Construction Site Investigation',
  'Tower Siting & Civil Feasibility Survey',
  'Access Route & Hauling Reconnaissance',
  'Hazard & Geotechnical Site Assessment',
] as const;

export const DEFAULT_SITUATION_CATEGORIES: ReadonlyArray<{
  category: string;
  placeholder: string;
}> = [
  {
    category: 'Terrain & Topography',
    placeholder: 'Slope gradient, ridge/peak profile, ground stability, benching or grading needs...',
  },
  {
    category: 'Soil & Geotechnical Observations',
    placeholder: 'Surface soil type, loose fill, rock outcrops, excavation difficulty, water seepage...',
  },
  {
    category: 'Access Road & Hauling Logistics',
    placeholder: 'Road width, pavement/trail condition, vehicle reach limit, manual or horse hauling distance...',
  },
  {
    category: 'Drainage & Flood Exposure',
    placeholder: 'Natural runoff channels, erosion gullies, ponding zones, culvert/ditch requirements...',
  },
  {
    category: 'Utilities & Overhead Obstructions',
    placeholder: 'Overhead power lines, existing towers/structures, underground utilities, safety clearances...',
  },
  {
    category: 'Vegetation & Site Clearing',
    placeholder: 'Trees, dense brush, felling & log hauling scope, disposal or DENR clearing permits...',
  },
  {
    category: 'Staging Area, ROW & Community',
    placeholder: 'Stockyard / laydown space, right-of-way access, landowner / barangay coordination...',
  },
];

export const SITE_SURVEY_HAZARD_PRESETS: ReadonlyArray<{
  label: string;
  hazardTitle: string;
  category: SiteSurveyHazardCategory;
  severity: SiteSurveyHazardSeverity;
  mitigationControl: string;
  remarks: string;
}> = [
  {
    label: 'Steep / Unstable Slope',
    hazardTitle: 'Steep natural slope with loose topsoil and potential slip/erosion during excavation',
    category: 'Geotechnical / Slope',
    severity: 'High',
    mitigationControl: 'Install temporary slope shoring/sandbagging, divert surface runoff, and restrict edge loading.',
    remarks: 'Monitor after heavy rainfall prior to mobilization.',
  },
  {
    label: 'Overhead Power Line',
    hazardTitle: 'Overhead distribution / power line crossing near access trail or work perimeter',
    category: 'Electrical / Overhead',
    severity: 'Critical',
    mitigationControl: 'Maintain mandatory electrical clearance, install warning goalposts, and coordinate utility isolation if required.',
    remarks: 'Verify exact line voltage and vertical clearance before crane/gin-pole setup.',
  },
  {
    label: 'Difficult Access / Muddy Trail',
    hazardTitle: 'Narrow, slippery, or eroded access path creating slip/fall and hauling overturn risk',
    category: 'Access / Traffic',
    severity: 'Medium',
    mitigationControl: 'Regrade critical sections, place gravel/timber traction mats, and enforce spotter-assisted hauling.',
    remarks: 'Wet weather significantly increases hauling travel time.',
  },
  {
    label: 'Falling Limbs / Tree Clearing',
    hazardTitle: 'Tall overhanging trees and dead limbs within work area and guy anchor corridors',
    category: 'Vegetation / Falling Objects',
    severity: 'High',
    mitigationControl: 'Establish exclusion zones during felling, use certified chainsaw operators, and require full PPE.',
    remarks: 'Confirm clearing permit / landowner approval before cutting.',
  },
  {
    label: 'Surface Runoff / Flash Flood',
    hazardTitle: 'Concentrated stormwater drainage channel crossing proposed pad or staging zone',
    category: 'Drainage / Flood',
    severity: 'Medium',
    mitigationControl: 'Construct perimeter diversion ditches and keep cement/aggregates elevated on pallets with tarpaulins.',
    remarks: 'Inspect drainage outlet downstream to avoid siltation.',
  },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultSituationItems(): SiteSurveySituationItem[] {
  return DEFAULT_SITUATION_CATEGORIES.map((item, idx) => ({
    id: makeId(`sit-${idx + 1}`),
    category: item.category,
    condition: '',
    observations: '',
    actionRequired: '',
  }));
}

export function createEmptySituationItem(category = ''): SiteSurveySituationItem {
  return {
    id: makeId('sit'),
    category,
    condition: '',
    observations: '',
    actionRequired: '',
  };
}

export function createEmptySurveyHazard(
  preset?: Partial<Omit<SiteSurveyHazardItem, 'id'>>
): SiteSurveyHazardItem {
  return {
    id: makeId('haz'),
    hazardTitle: preset?.hazardTitle ?? '',
    category: preset?.category ?? 'Geotechnical / Slope',
    severity: preset?.severity ?? 'Medium',
    locationArea: preset?.locationArea ?? '',
    mitigationControl: preset?.mitigationControl ?? '',
    photoDataUrl: preset?.photoDataUrl,
    photoName: preset?.photoName,
    remarks: preset?.remarks ?? '',
  };
}

export function createEmptySurveyRecommendation(): SiteSurveyRecommendationItem {
  return {
    id: makeId('rec'),
    action: '',
    priority: 'Medium',
    responsibleParty: '',
    targetTimeline: '',
  };
}

export function createEmptySurveyPhoto(): SiteSurveyPhotoItem {
  return {
    id: makeId('sphoto'),
    caption: '',
    areaViewpoint: '',
    date: todayLocalIso(),
    remarks: '',
  };
}

export function createEmptySiteSurveyReport(params?: {
  index?: number;
  preparedBy?: string;
  includeSampleData?: boolean;
}): SiteSurveyReportEntry {
  const now = new Date().toISOString();
  const today = todayLocalIso();
  const includeSample = Boolean(params?.includeSampleData);

  if (includeSample) {
    return {
      id: makeId('survey'),
      customTitle: '',
      reportNo: `SSR-${today.slice(0, 4)}-${String(params?.index ?? 1).padStart(3, '0')}`,
      revision: '',
      surveyDate: today,
      surveyPurpose: 'Pre-Construction Site Investigation',
      weatherConditions: 'Partly Cloudy',
      coordinates: '14.0825° N, 122.7914° E',
      elevationM: '480 m ASL',
      accessSummary: 'Concrete barangay road up to drop-off point; ~450m unpaved ridge trail to site.',
      surveyTeam: params?.preparedBy?.trim()
        ? `${params.preparedBy.trim()}, Survey Aide, Landowner Rep`
        : 'Lead Site Engineer, Survey Aide, Landowner Rep',
      preparedBy: '',
      checkedBy: '',
      approvedBy: '',
      executiveSummary:
        'Preliminary site reconnaissance confirms adequate footprint for proposed civil works and laydown staging. Minor slope stabilization and trail clearing are required prior to material hauling and excavation mobilization.',
      situationItems: [
        {
          id: makeId('sit-1'),
          category: 'Terrain & Topography',
          condition: 'Fair',
          observations: 'Moderate ridge slope (12°–18°) with relatively flat crest suitable for center pad layout.',
          actionRequired: 'Perform minor benching and stake out exact pad elevations before excavation.',
        },
        {
          id: makeId('sit-2'),
          category: 'Soil & Geotechnical Observations',
          condition: 'Good',
          observations: 'Stiff reddish-brown silty clay observed at surface with scattered weathered rock fragments.',
          actionRequired: 'Verify bearing stratum during trial pit / excavation inspection.',
        },
        {
          id: makeId('sit-3'),
          category: 'Access Road & Hauling Logistics',
          condition: 'Challenging',
          observations: '4x4 truck access terminates 450m below crest; remaining trail is narrow and steep.',
          actionRequired: 'Establish lower stockyard drop-off and schedule horse/manual hauling teams.',
        },
        {
          id: makeId('sit-4'),
          category: 'Drainage & Flood Exposure',
          condition: 'Fair',
          observations: 'Natural hillside runoff flows along eastern boundary during heavy rains.',
          actionRequired: 'Excavate temporary perimeter diversion canal prior to open-pit works.',
        },
        {
          id: makeId('sit-5'),
          category: 'Utilities & Overhead Obstructions',
          condition: 'Good',
          observations: 'No overhead power lines or underground utilities within the proposed site perimeter.',
          actionRequired: 'Confirm drop-off area clearance along barangay road feeder line.',
        },
        {
          id: makeId('sit-6'),
          category: 'Vegetation & Site Clearing',
          condition: 'Fair',
          observations: 'Light brush and 4 medium trees along proposed access corridor and laydown boundary.',
          actionRequired: 'Secure landowner clearing confirmation and plan felled log hauling to stockyard.',
        },
        {
          id: makeId('sit-7'),
          category: 'Staging Area, ROW & Community',
          condition: 'Good',
          observations: 'Landowner confirmed access right-of-way and designated temporary material staging patch.',
          actionRequired: 'Coordinate mobilization schedule with Barangay officials 5 days prior.',
        },
      ],
      hazards: [
        createEmptySurveyHazard({
          hazardTitle: 'Steep muddy ridge trail segment with slip/fall and pack-load overturn exposure',
          category: 'Access / Traffic',
          severity: 'High',
          locationArea: 'Upper Access Trail (STA 0+250 to 0+400)',
          mitigationControl: 'Cut stepped footholds, lay crushed gravel/timber mats, and suspend hauling during heavy rain.',
          remarks: 'Requires pre-mobilization trail prep before cement/rebar hauling.',
        }),
        createEmptySurveyHazard({
          hazardTitle: 'Overhanging tree branches and dense brush near north laydown boundary',
          category: 'Vegetation / Falling Objects',
          severity: 'Medium',
          locationArea: 'North Perimeter / Laydown Zone',
          mitigationControl: 'Clear overhanging limbs with qualified crew and enforce hard-hat exclusion zone.',
          remarks: 'Coordinate log stacking location with landowner.',
        }),
      ],
      suitabilityVerdict: 'Suitable with Mitigations',
      recommendations: [
        {
          id: makeId('rec-1'),
          action: 'Complete ridge access trail grading and install timber traction steps on steep sections.',
          priority: 'High',
          responsibleParty: 'Civil Contractor / Site Foreman',
          targetTimeline: 'Before Mobilization',
        },
        {
          id: makeId('rec-2'),
          action: 'Excavate temporary perimeter drainage diversion trench along eastern slope.',
          priority: 'Medium',
          responsibleParty: 'Site Engineer',
          targetTimeline: 'Week 1 Mobilization',
        },
      ],
      preMobilizationNotes:
        'Confirm stockyard storage shed tarpaulins, water source drum staging, and barangay entry clearance before first delivery.',
      conclusionRemarks:
        'Site is technically feasible for implementation subject to completion of trail preparation, vegetation clearing, and slope drainage controls.',
      showPhotosOnPrint: true,
      photos: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    id: makeId('survey'),
    customTitle: '',
    reportNo: '',
    revision: '',
    surveyDate: today,
    surveyPurpose: '',
    weatherConditions: '',
    coordinates: '',
    elevationM: '',
    accessSummary: '',
    surveyTeam: '',
    preparedBy: '',
    checkedBy: '',
    approvedBy: '',
    executiveSummary: '',
    situationItems: createDefaultSituationItems(),
    hazards: [],
    suitabilityVerdict: '',
    recommendations: [],
    preMobilizationNotes: '',
    conclusionRemarks: '',
    showPhotosOnPrint: true,
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function ensureSiteSurveyData(
  data?: SiteSurveyWorkspaceData
): SiteSurveyWorkspaceData {
  return {
    reports: Array.isArray(data?.reports) ? data.reports : [],
  };
}

export interface InheritedMastBrandingAndSignatories {
  sourceProjectName?: string;
  contractor: string;
  clientName: string;
  preparedBy: string;
  preparedTitle?: string;
  preparedSignatureUrl?: string;
  checkedBy?: string;
  checkedTitle?: string;
  checkedSignatureUrl?: string;
  approvedBy?: string;
  approvedTitle?: string;
  approvedSignatureUrl?: string;
  safetyOfficerBy?: string;
  safetyOfficerSignatureUrl?: string;
  logoHeightPx?: number;
  logos?: ReportDetailsSpec['logos'];
}

function cloneLogos(
  logos?: ReportDetailsSpec['logos']
): ReportDetailsSpec['logos'] | undefined {
  if (!logos) return undefined;
  return {
    ...(logos.left ? { left: { ...logos.left } } : {}),
    ...(logos.center ? { center: { ...logos.center } } : {}),
    ...(logos.right ? { right: { ...logos.right } } : {}),
  };
}

/**
 * Extracts shared organization branding (logos, logo height) and engineering signatories
 * (preparedBy, title, signature, checkedBy, approvedBy, contractor, clientName) from the
 * active Mast Tower project — or the most recently updated Mast Tower project if the active
 * project is not a Mast Tower project — without copying site-specific name, location,
 * foundations, or daily logs.
 */
export function extractInheritedMastReportDetails(
  projects: ReadonlyArray<Pick<SavedProjectRecord, 'id' | 'updatedAt' | 'state'>>,
  activeProjectId?: string
): InheritedMastBrandingAndSignatories {
  const isMastTower = (state: MastProjectState) =>
    !state.projectType ||
    state.projectType === 'foundation' ||
    state.projectType === 'vertical_mast';

  const activeRecord = activeProjectId
    ? projects.find((p) => p.id === activeProjectId)
    : undefined;

  let source: Pick<SavedProjectRecord, 'id' | 'updatedAt' | 'state'> | undefined;
  if (activeRecord && isMastTower(activeRecord.state)) {
    source = activeRecord;
  } else {
    const mastProjects = projects.filter((p) => isMastTower(p.state));
    if (mastProjects.length > 0) {
      source = [...mastProjects].sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || '')
      )[0];
    } else {
      source = activeRecord ?? projects[0];
    }
  }

  if (!source) {
    return {
      contractor: '',
      clientName: '',
      preparedBy: '',
    };
  }

  const state = source.state;
  const rd = state.reportDetails ?? {};
  const contractor = rd.contractor?.trim() || state.contractor?.trim() || '';
  const preparedBy = rd.preparedBy?.trim() || state.preparedBy?.trim() || '';
  const clientName = rd.clientName?.trim() || '';

  return {
    sourceProjectName: rd.projectName?.trim() || state.projectName?.trim() || undefined,
    contractor,
    clientName,
    preparedBy,
    preparedTitle: rd.preparedTitle?.trim() || undefined,
    preparedSignatureUrl: rd.preparedSignatureUrl?.trim() || undefined,
    checkedBy: rd.checkedBy?.trim() || undefined,
    checkedTitle: rd.checkedTitle?.trim() || undefined,
    checkedSignatureUrl: rd.checkedSignatureUrl?.trim() || undefined,
    approvedBy: rd.approvedBy?.trim() || undefined,
    approvedTitle: rd.approvedTitle?.trim() || undefined,
    approvedSignatureUrl: rd.approvedSignatureUrl?.trim() || undefined,
    safetyOfficerBy: rd.safetyOfficerBy?.trim() || undefined,
    safetyOfficerSignatureUrl: rd.safetyOfficerSignatureUrl?.trim() || undefined,
    logoHeightPx: rd.logoHeightPx,
    logos: cloneLogos(rd.logos),
  };
}

export function createCleanSiteSurveyProject(params?: {
  projectName?: string;
  location?: string;
  contractor?: string;
  preparedBy?: string;
  referenceNo?: string;
  inherited?: InheritedMastBrandingAndSignatories;
  copyLogos?: boolean;
  includeStarterReport?: boolean;
}): MastProjectState {
  const today = todayLocalIso();
  const inherited = params?.inherited;
  const projectName = params?.projectName?.trim() || 'Site Survey Project';
  const location = params?.location?.trim() || '';
  const contractor =
    params?.contractor !== undefined
      ? params.contractor.trim()
      : inherited?.contractor || '';
  const preparedBy =
    params?.preparedBy !== undefined
      ? params.preparedBy.trim()
      : inherited?.preparedBy || '';
  const shouldInheritPreparedSig =
    Boolean(inherited?.preparedSignatureUrl) &&
    (!preparedBy ||
      !inherited?.preparedBy ||
      preparedBy.toLowerCase() === inherited.preparedBy.toLowerCase());

  const shouldCopyLogos = params?.copyLogos !== false;
  const logos = shouldCopyLogos && inherited?.logos ? cloneLogos(inherited.logos) : undefined;

  const reportDetails: ReportDetailsSpec = {
    projectName,
    projectLocation: location,
    clientName: inherited?.clientName || '',
    contractor,
    documentTitle: '',
    referenceNo: params?.referenceNo?.trim() || '',
    revision: '',
    reportDate: today,
    preparedBy,
    preparedTitle: shouldInheritPreparedSig
      ? inherited?.preparedTitle || ''
      : '',
    ...(shouldInheritPreparedSig && inherited?.preparedSignatureUrl
      ? { preparedSignatureUrl: inherited.preparedSignatureUrl }
      : {}),
    checkedBy: inherited?.checkedBy || '',
    checkedTitle: inherited?.checkedTitle || '',
    ...(inherited?.checkedSignatureUrl
      ? { checkedSignatureUrl: inherited.checkedSignatureUrl }
      : {}),
    approvedBy: inherited?.approvedBy || '',
    approvedTitle: inherited?.approvedTitle || '',
    ...(inherited?.approvedSignatureUrl
      ? { approvedSignatureUrl: inherited.approvedSignatureUrl }
      : {}),
    safetyOfficerBy: inherited?.safetyOfficerBy || '',
    ...(inherited?.safetyOfficerSignatureUrl
      ? { safetyOfficerSignatureUrl: inherited.safetyOfficerSignatureUrl }
      : {}),
    ...(shouldCopyLogos && inherited?.logoHeightPx
      ? { logoHeightPx: inherited.logoHeightPx }
      : {}),
    ...(logos ? { logos } : {}),
    notes: '',
  };

  return {
    projectType: 'site_survey',
    projectName,
    location,
    preparedBy,
    contractor,
    towerHeightM: 0,
    lastUpdated: today,
    reportDetails,
    foundations: [],
    haulingLogs: [],
    dailyLogs: [],
    inventory: [],
    siteSurveyData: {
      reports: [
        createEmptySiteSurveyReport({
          index: 1,
          preparedBy,
          includeSampleData: Boolean(params?.includeStarterReport),
        }),
      ],
    },
  };
}

export function getValidSurveySituationItems(
  items: ReadonlyArray<SiteSurveySituationItem> | undefined
): SiteSurveySituationItem[] {
  return (items ?? []).filter(
    (item) =>
      Boolean(item.condition) ||
      Boolean(item.observations.trim()) ||
      Boolean(item.actionRequired.trim())
  );
}

export function getValidSurveyHazards(
  hazards: ReadonlyArray<SiteSurveyHazardItem> | undefined
): SiteSurveyHazardItem[] {
  return (hazards ?? []).filter(
    (h) =>
      Boolean(h.hazardTitle.trim()) ||
      Boolean(h.mitigationControl.trim()) ||
      Boolean(h.remarks.trim()) ||
      Boolean(h.photoDataUrl)
  );
}

export function getValidSurveyRecommendations(
  items: ReadonlyArray<SiteSurveyRecommendationItem> | undefined
): SiteSurveyRecommendationItem[] {
  return (items ?? []).filter((r) => Boolean(r.action.trim()));
}

export function getValidSurveyPhotos(
  photos: ReadonlyArray<SiteSurveyPhotoItem> | undefined
): SiteSurveyPhotoItem[] {
  return (photos ?? []).filter(
    (p) => Boolean(p.photoDataUrl) || Boolean(p.caption.trim())
  );
}

export interface SiteSurveySummaryMetrics {
  situationAssessedCount: number;
  hazardTotal: number;
  criticalHazards: number;
  highHazards: number;
  mediumHazards: number;
  lowHazards: number;
  hazardsWithPhotos: number;
  recommendationCount: number;
  sitePhotoCount: number;
}

export function computeSiteSurveySummary(
  report: SiteSurveyReportEntry | undefined | null
): SiteSurveySummaryMetrics {
  if (!report) {
    return {
      situationAssessedCount: 0,
      hazardTotal: 0,
      criticalHazards: 0,
      highHazards: 0,
      mediumHazards: 0,
      lowHazards: 0,
      hazardsWithPhotos: 0,
      recommendationCount: 0,
      sitePhotoCount: 0,
    };
  }
  const validSituations = getValidSurveySituationItems(report.situationItems);
  const validHazards = getValidSurveyHazards(report.hazards);
  const validRecs = getValidSurveyRecommendations(report.recommendations);
  const validPhotos = getValidSurveyPhotos(report.photos);

  let criticalHazards = 0;
  let highHazards = 0;
  let mediumHazards = 0;
  let lowHazards = 0;
  let hazardsWithPhotos = 0;

  for (const h of validHazards) {
    if (h.severity === 'Critical') criticalHazards += 1;
    else if (h.severity === 'High') highHazards += 1;
    else if (h.severity === 'Medium') mediumHazards += 1;
    else lowHazards += 1;
    if (h.photoDataUrl) hazardsWithPhotos += 1;
  }

  return {
    situationAssessedCount: validSituations.length,
    hazardTotal: validHazards.length,
    criticalHazards,
    highHazards,
    mediumHazards,
    lowHazards,
    hazardsWithPhotos,
    recommendationCount: validRecs.length,
    sitePhotoCount: validPhotos.length,
  };
}

export function countSiteSurveyProjectMetrics(
  state: Pick<MastProjectState, 'siteSurveyData'>
): {
  reportCount: number;
  totalHazards: number;
  highOrCriticalHazards: number;
  latestVerdict: SiteSurveySuitabilityVerdict;
} {
  const reports = ensureSiteSurveyData(state.siteSurveyData).reports;
  let totalHazards = 0;
  let highOrCriticalHazards = 0;
  for (const r of reports) {
    const s = computeSiteSurveySummary(r);
    totalHazards += s.hazardTotal;
    highOrCriticalHazards += s.criticalHazards + s.highHazards;
  }
  return {
    reportCount: reports.length,
    totalHazards,
    highOrCriticalHazards,
    latestVerdict: reports[0]?.suitabilityVerdict ?? '',
  };
}

export function getSiteSurveyPrintTitle(
  project: Pick<MastProjectState, 'reportDetails'>,
  report: SiteSurveyReportEntry
): string {
  return (
    report.customTitle?.trim() ||
    project.reportDetails?.documentTitle?.trim() ||
    DEFAULT_SITE_SURVEY_TITLE
  );
}

export function formatSiteSurveyPrintLabel(
  project: Pick<MastProjectState, 'reportDetails'>,
  report: SiteSurveyReportEntry
): string {
  const title = getSiteSurveyPrintTitle(project, report);
  const refNo = report.reportNo.trim() || project.reportDetails?.referenceNo?.trim() || '';
  return refNo ? `${title} (${refNo})` : title;
}

export interface ResolvedSiteSurveyPrintDetails {
  reportDetails: ReportDetailsSpec;
  title: string;
  subtitle: string;
  signoffDefaults: {
    preparedBy: string;
    preparedTitle: string;
    preparedSignatureUrl: string;
    checkedBy: string;
    checkedTitle: string;
    checkedSignatureUrl: string;
    approvedBy: string;
    approvedTitle: string;
    approvedSignatureUrl: string;
    safetyOfficerBy: string;
    safetyOfficerSignatureUrl: string;
  };
}

function resolveMatchingOptionalSignature(
  baseName: string | undefined,
  baseSignatureUrl: string | undefined,
  overrideName: string | undefined
): string | undefined {
  const sig = baseSignatureUrl?.trim();
  if (!sig) return undefined;
  const base = baseName?.trim() || '';
  if (!base) return undefined;
  const candidate = overrideName?.trim();
  if (!candidate) return sig;
  return candidate.toLowerCase() === base.toLowerCase() ? sig : undefined;
}

/**
 * Resolves letterhead, signatory, and metadata values for a Site Survey print sheet.
 * Follows Mast Tower / Project Info defaults by default while allowing per-report overrides,
 * and strictly omits blank optional fields (referenceNo, revision, notes, etc.).
 */
export function resolveSiteSurveyPrintDetails(
  project: Pick<
    MastProjectState,
    'projectName' | 'location' | 'contractor' | 'preparedBy' | 'lastUpdated' | 'reportDetails'
  >,
  report: SiteSurveyReportEntry
): ResolvedSiteSurveyPrintDetails {
  const rd = project.reportDetails ?? {};
  const projectName =
    rd.projectName !== undefined ? rd.projectName.trim() : project.projectName.trim();
  const projectLocation =
    rd.projectLocation !== undefined ? rd.projectLocation.trim() : project.location.trim();
  const contractor =
    rd.contractor !== undefined ? rd.contractor.trim() : project.contractor.trim();
  const clientName = rd.clientName?.trim() || '';

  const basePreparedBy =
    rd.preparedBy !== undefined ? rd.preparedBy.trim() : project.preparedBy?.trim() || '';
  const overridePreparedBy = report.preparedBy?.trim() || '';
  const preparedBy = overridePreparedBy || basePreparedBy;
  const preparedMatchesBase =
    !overridePreparedBy ||
    (Boolean(basePreparedBy) &&
      overridePreparedBy.toLowerCase() === basePreparedBy.toLowerCase());
  const preparedTitle = preparedMatchesBase ? rd.preparedTitle?.trim() || '' : '';
  const preparedSignatureUrl =
    resolveMatchingOptionalSignature(
      basePreparedBy,
      rd.preparedSignatureUrl,
      overridePreparedBy || undefined
    ) || '';

  const baseCheckedBy = rd.checkedBy?.trim() || '';
  const overrideCheckedBy = report.checkedBy?.trim() || '';
  const checkedBy = overrideCheckedBy || baseCheckedBy;
  const checkedMatchesBase =
    !overrideCheckedBy ||
    (Boolean(baseCheckedBy) &&
      overrideCheckedBy.toLowerCase() === baseCheckedBy.toLowerCase());
  const checkedTitle = checkedMatchesBase ? rd.checkedTitle?.trim() || '' : '';
  const checkedSignatureUrl =
    resolveMatchingOptionalSignature(baseCheckedBy, rd.checkedSignatureUrl, overrideCheckedBy) ||
    '';

  const baseApprovedBy = rd.approvedBy?.trim() || '';
  const overrideApprovedBy = report.approvedBy?.trim() || '';
  const approvedBy = overrideApprovedBy || baseApprovedBy;
  const approvedMatchesBase =
    !overrideApprovedBy ||
    (Boolean(baseApprovedBy) &&
      overrideApprovedBy.toLowerCase() === baseApprovedBy.toLowerCase());
  const approvedTitle = approvedMatchesBase ? rd.approvedTitle?.trim() || '' : '';
  const approvedSignatureUrl =
    resolveMatchingOptionalSignature(
      baseApprovedBy,
      rd.approvedSignatureUrl,
      overrideApprovedBy
    ) || '';

  const safetyOfficerBy = rd.safetyOfficerBy?.trim() || '';
  const safetyOfficerSignatureUrl = rd.safetyOfficerSignatureUrl?.trim() || '';

  const referenceNo = report.reportNo.trim() || rd.referenceNo?.trim() || '';
  const revision = report.revision.trim() || rd.revision?.trim() || '';
  const reportDate = report.surveyDate.trim() || rd.reportDate?.trim() || '';
  const notes = report.conclusionRemarks.trim() || rd.notes?.trim() || '';

  const title = getSiteSurveyPrintTitle(project, report);
  const subtitleParts = [
    report.surveyPurpose.trim(),
    report.suitabilityVerdict ? `Verdict: ${report.suitabilityVerdict}` : '',
  ].filter(Boolean);

  return {
    title,
    subtitle: subtitleParts.join(' · '),
    reportDetails: {
      ...rd,
      projectName,
      projectLocation,
      clientName,
      contractor,
      documentTitle: '',
      referenceNo,
      revision,
      reportDate,
      preparedBy,
      preparedTitle,
      preparedSignatureUrl: preparedSignatureUrl || undefined,
      checkedBy,
      checkedTitle,
      checkedSignatureUrl: checkedSignatureUrl || undefined,
      approvedBy,
      approvedTitle,
      approvedSignatureUrl: approvedSignatureUrl || undefined,
      safetyOfficerBy,
      safetyOfficerSignatureUrl: safetyOfficerSignatureUrl || undefined,
      notes,
      logos: rd.logos,
    },
    signoffDefaults: {
      preparedBy,
      preparedTitle,
      preparedSignatureUrl,
      checkedBy,
      checkedTitle,
      checkedSignatureUrl,
      approvedBy,
      approvedTitle,
      approvedSignatureUrl,
      safetyOfficerBy,
      safetyOfficerSignatureUrl,
    },
  };
}
