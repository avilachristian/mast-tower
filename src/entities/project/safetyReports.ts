import type {
  HiracHazardCategory,
  HiracHazardRow,
  HiracReportEntry,
  HiracRiskLevel,
  MastProjectState,
  SafetyCorrectiveActionRow,
  SafetyIncidentRecordType,
  SafetyIncidentWairEntry,
  SafetyInvolvedPersonRow,
  SafetyOfficerWorkspaceData,
  SafetyReportPhotoItem,
  ShesHazardLogRow,
  ShesPpeRow,
  ShesReportEntry,
  ShesToolboxRow,
  ShesWairRow,
  ToolboxAttendeeRow,
  ToolboxMeetingReportEntry,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function defaultIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const HIRAC_LIKELIHOOD_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '1 - Rare',
  2: '2 - Unlikely',
  3: '3 - Possible',
  4: '4 - Likely',
  5: '5 - Almost Certain',
};

export const HIRAC_SEVERITY_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '1 - Insignificant',
  2: '2 - Minor (First Aid)',
  3: '3 - Moderate (Medical)',
  4: '4 - Major (LTI / Permanent)',
  5: '5 - Catastrophic (Fatality)',
};

export const HIRAC_HAZARD_CATEGORIES: HiracHazardCategory[] = [
  'Physical',
  'Working at Heights',
  'Electrical',
  'Mechanical',
  'Chemical',
  'Ergonomic',
  'Fire / Hot Works',
  'Environmental',
  'Biological',
];

export const HIRAC_CONTROL_HIERARCHIES = [
  'Elimination',
  'Substitution',
  'Engineering',
  'Administrative',
  'PPE',
  'Combined',
] as const;

export interface HiracRiskResult {
  score: number;
  level: HiracRiskLevel;
}

export function clampRiskScale(value: number): 1 | 2 | 3 | 4 | 5 {
  const rounded = Math.round(Number(value) || 1);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as 1 | 2 | 3 | 4 | 5;
}

/**
 * Standard 5x5 OSH Risk Matrix (DOLE / ISO 45001 aligned):
 * 1-4 = Low, 5-9 = Medium, 10-15 = High, 16-25 = Extreme
 */
export function computeHiracRiskScore(
  likelihood: number,
  severity: number
): HiracRiskResult {
  const l = clampRiskScale(likelihood);
  const s = clampRiskScale(severity);
  const score = l * s;
  let level: HiracRiskLevel = 'Low';
  if (score >= 16) level = 'Extreme';
  else if (score >= 10) level = 'High';
  else if (score >= 5) level = 'Medium';
  return { score, level };
}

export interface HiracSummaryMetrics {
  totalHazards: number;
  lowCount: number;
  mediumCount: number;
  highCount: number;
  extremeCount: number;
  openCount: number;
  ongoingCount: number;
  closedCount: number;
  residualHighOrExtremeCount: number;
}

export function computeHiracSummary(rows: HiracHazardRow[]): HiracSummaryMetrics {
  const summary: HiracSummaryMetrics = {
    totalHazards: 0,
    lowCount: 0,
    mediumCount: 0,
    highCount: 0,
    extremeCount: 0,
    openCount: 0,
    ongoingCount: 0,
    closedCount: 0,
    residualHighOrExtremeCount: 0,
  };

  for (const row of rows) {
    if (!row.workActivity.trim() && !row.hazardDescription.trim()) continue;
    summary.totalHazards += 1;
    const initial = computeHiracRiskScore(row.likelihood, row.severity);
    if (initial.level === 'Low') summary.lowCount += 1;
    else if (initial.level === 'Medium') summary.mediumCount += 1;
    else if (initial.level === 'High') summary.highCount += 1;
    else summary.extremeCount += 1;

    const residual = computeHiracRiskScore(
      row.residualLikelihood,
      row.residualSeverity
    );
    if (residual.level === 'High' || residual.level === 'Extreme') {
      summary.residualHighOrExtremeCount += 1;
    }

    if (row.status === 'Closed') summary.closedCount += 1;
    else if (row.status === 'Ongoing') summary.ongoingCount += 1;
    else summary.openCount += 1;
  }

  return summary;
}

export function computePpeCompliancePct(
  totalInspected: number,
  goodCount: number
): number {
  const inspected = Math.max(0, Number(totalInspected) || 0);
  if (inspected === 0) return 100;
  const good = Math.max(0, Math.min(inspected, Number(goodCount) || 0));
  return Math.round((good / inspected) * 1000) / 10;
}

export interface ShesSummaryMetrics {
  totalTbmSessions: number;
  totalTbmAttendees: number;
  totalPpeInspected: number;
  totalPpeGood: number;
  totalPpeDamaged: number;
  overallPpeCompliancePct: number;
  totalHazardsLogged: number;
  openHazardsCount: number;
  closedHazardsCount: number;
  totalIncidentsCount: number;
  wairRecordableCount: number;
}

export function computeShesSummary(report: ShesReportEntry): ShesSummaryMetrics {
  const validTbm = (report.toolboxMeetings ?? []).filter(
    (row) => row.topic.trim().length > 0 || (Number(row.attendeesCount) || 0) > 0
  );
  const totalTbmAttendees = validTbm.reduce(
    (sum, row) => sum + Math.max(0, Number(row.attendeesCount) || 0),
    0
  );

  const validPpe = (report.ppeInspections ?? []).filter(
    (row) => row.ppeType.trim().length > 0 || (Number(row.totalInspected) || 0) > 0
  );
  const totalPpeInspected = validPpe.reduce(
    (sum, row) => sum + Math.max(0, Number(row.totalInspected) || 0),
    0
  );
  const totalPpeGood = validPpe.reduce(
    (sum, row) => sum + Math.max(0, Number(row.goodCount) || 0),
    0
  );
  const totalPpeDamaged = validPpe.reduce(
    (sum, row) => sum + Math.max(0, Number(row.damagedCount) || 0),
    0
  );

  const validHazards = (report.ehsHazards ?? []).filter(
    (row) => row.observation.trim().length > 0 || row.areaLocation.trim().length > 0
  );
  const closedHazardsCount = validHazards.filter((h) => h.status === 'Closed').length;
  const openHazardsCount = validHazards.length - closedHazardsCount;

  const wairRecordableCount = (report.wairSummary ?? []).filter(
    (row) =>
      row.classification !== 'Nil / Zero Incident' &&
      (row.involvedPerson.trim().length > 0 || row.natureOfInjury.trim().length > 0)
  ).length;

  const totalIncidentsCount =
    Math.max(0, Number(report.ltiCount) || 0) +
    Math.max(0, Number(report.nearMissCount) || 0) +
    Math.max(0, Number(report.firstAidCount) || 0) +
    Math.max(0, Number(report.medicalTreatmentCount) || 0) +
    Math.max(0, Number(report.propertyDamageCount) || 0);

  return {
    totalTbmSessions: validTbm.length,
    totalTbmAttendees,
    totalPpeInspected,
    totalPpeGood,
    totalPpeDamaged,
    overallPpeCompliancePct: computePpeCompliancePct(totalPpeInspected, totalPpeGood),
    totalHazardsLogged: validHazards.length,
    openHazardsCount,
    closedHazardsCount,
    totalIncidentsCount,
    wairRecordableCount,
  };
}

export function createEmptySafetyPhoto(date?: string): SafetyReportPhotoItem {
  return {
    id: makeId('sph'),
    caption: '',
    location: '',
    date: date || defaultIsoDate(),
    remarks: '',
    photoDataUrl: undefined,
    photoName: undefined,
  };
}

export function createEmptyHiracRow(
  overrides?: Partial<HiracHazardRow>
): HiracHazardRow {
  return {
    id: makeId('hrow'),
    workActivity: '',
    hazardCategory: 'Physical',
    hazardDescription: '',
    possibleEffects: '',
    existingControls: '',
    likelihood: 3,
    severity: 3,
    controlHierarchy: 'Combined',
    proposedControls: '',
    residualLikelihood: 1,
    residualSeverity: 2,
    personInCharge: 'Safety Officer / Site Foreman',
    targetDate: defaultIsoDate(),
    status: 'Open',
    ...overrides,
  };
}

export const HIRAC_STARTER_PRESETS: Array<{
  label: string;
  row: Omit<HiracHazardRow, 'id' | 'targetDate'>;
}> = [
  {
    label: 'Excavation & Trenching',
    row: {
      workActivity: 'Excavation & Foundation Trenching',
      hazardCategory: 'Physical',
      hazardDescription: 'Cave-in / soil collapse, falling into open pit, underground utilities',
      possibleEffects: 'Crushing injury, suffocation, fractures, fatal burial',
      existingControls: 'Warning barricade tape and toolbox briefing',
      likelihood: 3,
      severity: 5,
      controlHierarchy: 'Engineering',
      proposedControls: 'Install shoring/benching for pits >1.5m, rigid barricades, ladder egress within 7.5m, daily soil inspection',
      residualLikelihood: 1,
      residualSeverity: 3,
      personInCharge: 'Site Engineer / Safety Officer',
      status: 'Ongoing',
    },
  },
  {
    label: 'Working at Heights / Tower Erection',
    row: {
      workActivity: 'Tower / Mast Erection & Working at Heights',
      hazardCategory: 'Working at Heights',
      hazardDescription: 'Fall from height (>2m), dropped tools/bolts, high wind gusts',
      possibleEffects: 'Severe trauma, head injury, fatality to climber or ground crew',
      existingControls: 'Hard hats and perimeter exclusion zone',
      likelihood: 4,
      severity: 5,
      controlHierarchy: 'Combined',
      proposedControls: 'Mandatory Work-at-Height PTW, 100% tie-off full body harness with double lanyard, tool lanyards, wind speed monitoring (<30 kph)',
      residualLikelihood: 1,
      residualSeverity: 3,
      personInCharge: 'Safety Officer / Rigging Lead',
      status: 'Ongoing',
    },
  },
  {
    label: 'Rebar & Formwork Installation',
    row: {
      workActivity: 'Rebar Cutting, Bending & Formwork Erection',
      hazardCategory: 'Mechanical',
      hazardDescription: 'Protruding exposed rebar, sharp wire ends, pinch points, abrasive wheel kickback',
      possibleEffects: 'Impalement, lacerations, eye injury, hand crushing',
      existingControls: 'Basic gloves and safety shoes',
      likelihood: 3,
      severity: 4,
      controlHierarchy: 'Engineering',
      proposedControls: 'Install rebar impalement caps on all vertical dowels, machine guards on bar cutters, cut-resistant gloves & face shields',
      residualLikelihood: 1,
      residualSeverity: 2,
      personInCharge: 'Foreman / Safety Officer',
      status: 'Open',
    },
  },
  {
    label: 'Concrete Mixing & Pouring',
    row: {
      workActivity: 'Concrete Mixing, Hauling & Pouring',
      hazardCategory: 'Chemical',
      hazardDescription: 'Wet cement alkaline skin/eye contact, silica dust inhalation, vibrating poker',
      possibleEffects: 'Chemical burns, dermatitis, eye irritation, respiratory illness',
      existingControls: 'Rubber boots and dust masks',
      likelihood: 3,
      severity: 3,
      controlHierarchy: 'PPE',
      proposedControls: 'Provide alkali-resistant gloves, chemical goggles, N95 masks during cement handling, eyewash station on site',
      residualLikelihood: 1,
      residualSeverity: 2,
      personInCharge: 'Safety Officer / Concrete Crew Lead',
      status: 'Ongoing',
    },
  },
  {
    label: 'Electrical & Power Tools',
    row: {
      workActivity: 'Temporary Power Supply & Portable Electrical Tools',
      hazardCategory: 'Electrical',
      hazardDescription: 'Damaged cords, ungrounded generator, wet ground conditions',
      possibleEffects: 'Electric shock, electrocution, electrical fire',
      existingControls: 'Visual check before shift',
      likelihood: 3,
      severity: 5,
      controlHierarchy: 'Engineering',
      proposedControls: 'Install ELCB/GFCI (30mA), elevate cables on insulated hooks, monthly color-coded electrical inspection tags, LOTO procedure',
      residualLikelihood: 1,
      residualSeverity: 3,
      personInCharge: 'Site Electrician / Safety Officer',
      status: 'Open',
    },
  },
];

export function buildStarterHiracRows(targetDate?: string): HiracHazardRow[] {
  const date = targetDate || defaultIsoDate();
  return HIRAC_STARTER_PRESETS.slice(0, 3).map((preset) =>
    createEmptyHiracRow({
      ...preset.row,
      targetDate: date,
    })
  );
}

export function createEmptyHiracReport(options?: {
  index?: number;
  assessedBy?: string;
  locationArea?: string;
  includeStarterRows?: boolean;
}): HiracReportEntry {
  const today = defaultIsoDate();
  const now = new Date().toISOString();
  const seq = String(options?.index ?? 1).padStart(3, '0');
  return {
    id: makeId('hirac'),
    documentNo: `OSH-HIRAC-${seq}`,
    revision: 'Rev 0',
    assessmentDate: today,
    workScope: 'Site Construction & Civil/Erection Operations',
    locationArea: options?.locationArea || 'Project Site',
    assessedBy: options?.assessedBy || 'Safety Officer',
    reviewedBy: '',
    approvedBy: '',
    notes:
      'All identified High/Extreme risks require signed Permit-to-Work (PTW) and engineering controls verified prior to activity start.',
    showResidualRiskOnPrint: true,
    showPhotosOnPrint: true,
    rows: options?.includeStarterRows
      ? buildStarterHiracRows(today)
      : [createEmptyHiracRow({ targetDate: today })],
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDefaultShesPpeRows(): ShesPpeRow[] {
  return [
    {
      id: makeId('ppe'),
      ppeType: 'Safety Helmet (Hard Hat)',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: 'Verified chin strap & shell integrity',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Safety Shoes (Steel Toe)',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: 'Checked sole grip & toe cap',
    },
    {
      id: makeId('ppe'),
      ppeType: 'High-Visibility Reflector Vest',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: 'Checked reflective strips',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Full Body Harness & Lanyard',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: 'Inspected webbing, D-ring & snap hooks',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Safety Glasses & Work Gloves',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: 'Issued replacements as needed',
    },
  ];
}

export function createEmptyShesToolboxRow(
  date?: string,
  conductedBy?: string
): ShesToolboxRow {
  return {
    id: makeId('stbm'),
    date: date || defaultIsoDate(),
    time: '07:30',
    tradeOrCrew: 'All Site Crew',
    topic: '',
    attendeesCount: 0,
    conductedBy: conductedBy || 'Safety Officer',
  };
}

export function createEmptyShesPpeRow(): ShesPpeRow {
  return {
    id: makeId('ppe'),
    ppeType: '',
    totalInspected: 0,
    goodCount: 0,
    damagedCount: 0,
    actionTaken: '',
  };
}

export function createEmptyShesHazardRow(date?: string): ShesHazardLogRow {
  return {
    id: makeId('shaz'),
    areaLocation: '',
    observation: '',
    category: 'Unsafe Condition',
    riskLevel: 'Medium',
    correctiveAction: '',
    personResponsible: 'Site Foreman',
    targetDate: date || defaultIsoDate(),
    status: 'Open',
  };
}

export function createEmptyShesWairRow(date?: string): ShesWairRow {
  return {
    id: makeId('swair'),
    incidentNo: 'NIL',
    dateTime: date || defaultIsoDate(),
    involvedPerson: 'None (Zero Incident)',
    natureOfInjury: 'None',
    classification: 'Nil / Zero Incident',
    rootCause: 'N/A',
    doleErsStatus: 'Not Applicable',
  };
}

export function createEmptyShesReport(options?: {
  index?: number;
  preparedBy?: string;
}): ShesReportEntry {
  const today = defaultIsoDate();
  const now = new Date().toISOString();
  const seq = String(options?.index ?? 1).padStart(3, '0');
  const officer = options?.preparedBy || 'Safety Officer';
  return {
    id: makeId('shes'),
    reportNo: `OSH-SHES-${seq}`,
    reportingPeriodType: 'Weekly',
    periodStartDate: today,
    periodEndDate: today,
    preparedBy: officer,
    manpowerCount: 0,
    manHoursPeriod: 0,
    cumulativeSafeManHours: 0,
    ltiCount: 0,
    nearMissCount: 0,
    firstAidCount: 0,
    medicalTreatmentCount: 0,
    propertyDamageCount: 0,
    toolboxMeetings: [createEmptyShesToolboxRow(today, officer)],
    ppeInspections: buildDefaultShesPpeRows(),
    ehsHazards: [],
    wairSummary: [createEmptyShesWairRow(today)],
    remarks:
      'Daily pre-shift toolbox meetings, PPE compliance verification, and site housekeeping inspections conducted in compliance with RA 11058 / DOLE DO 198-18.',
    showPhotosOnPrint: true,
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyToolboxAttendee(): ToolboxAttendeeRow {
  return {
    id: makeId('att'),
    name: '',
    designation: 'Worker',
    company: '',
    ppeVerified: true,
    remarks: '',
  };
}

export function createEmptyToolboxReport(options?: {
  index?: number;
  conductedBy?: string;
  location?: string;
}): ToolboxMeetingReportEntry {
  const today = defaultIsoDate();
  const now = new Date().toISOString();
  const seq = String(options?.index ?? 1).padStart(3, '0');
  return {
    id: makeId('tbm'),
    tbmNo: `OSH-TBM-${seq}`,
    date: today,
    timeStart: '07:30',
    timeEnd: '07:45',
    location: options?.location || 'Site Assembly Area',
    tradeOrCrew: 'Civil / Construction Crew',
    topic: 'Mandatory PPE, Excavation Barricades & Safe Lifting Practices',
    conductedBy: options?.conductedBy || 'Safety Officer',
    safetyReminders: [
      'Inspect all PPE (hard hat, safety shoes, harness, gloves) before starting shift.',
      'Maintain safe clearance around active excavation pits and suspended loads.',
      'Report any near-miss, unsafe act, or damaged tool immediately to the Safety Officer.',
    ],
    attendees: [createEmptyToolboxAttendee()],
    remarks: '',
    showPhotosOnPrint: true,
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyInvolvedPerson(): SafetyInvolvedPersonRow {
  return {
    id: makeId('inv'),
    name: '',
    role: '',
    injuryOrInvolvement: '',
    medicalAction: '',
  };
}

export function createEmptyCorrectiveAction(
  date?: string
): SafetyCorrectiveActionRow {
  return {
    id: makeId('cap'),
    action: '',
    responsible: 'Site Foreman',
    targetDate: date || defaultIsoDate(),
    status: 'Open',
  };
}

export function createEmptyIncidentReport(options?: {
  index?: number;
  reportedBy?: string;
  location?: string;
  recordType?: SafetyIncidentRecordType;
}): SafetyIncidentWairEntry {
  const today = defaultIsoDate();
  const now = new Date().toISOString();
  const seq = String(options?.index ?? 1).padStart(3, '0');
  return {
    id: makeId('inc'),
    reportNo: `OSH-IR-${seq}`,
    recordType: options?.recordType || 'Site Safety Inspection',
    date: today,
    time: '09:00',
    location: options?.location || 'Project Site',
    severity: 'Medium',
    title: '',
    reportedBy: options?.reportedBy || 'Safety Officer',
    doleErsStatus: 'Not Applicable',
    description: '',
    rootCause: '',
    immediateAction: '',
    involvedPersons: [],
    correctiveActions: [createEmptyCorrectiveAction(today)],
    remarks: '',
    showPhotosOnPrint: true,
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function ensureSafetyData(
  data?: SafetyOfficerWorkspaceData
): SafetyOfficerWorkspaceData {
  return {
    hiracReports: Array.isArray(data?.hiracReports) ? data.hiracReports : [],
    shesReports: Array.isArray(data?.shesReports) ? data.shesReports : [],
    toolboxReports: Array.isArray(data?.toolboxReports) ? data.toolboxReports : [],
    incidentReports: Array.isArray(data?.incidentReports) ? data.incidentReports : [],
  };
}

export function createCleanSafetyOfficerProject(options?: {
  projectName?: string;
  location?: string;
  contractor?: string;
  preparedBy?: string;
  includeStarterReports?: boolean;
}): MastProjectState {
  const today = defaultIsoDate();
  const projectName = options?.projectName?.trim() || 'New OSH & Safety Project';
  const location = options?.location?.trim() || 'Project Site';
  const contractor = options?.contractor?.trim() || 'Contractor';
  const preparedBy = options?.preparedBy?.trim() || 'Safety Officer';
  const includeStarters = options?.includeStarterReports !== false;

  return {
    projectType: 'safety_officer',
    projectName,
    location,
    preparedBy,
    contractor,
    towerHeightM: 0,
    lastUpdated: today,
    reportDetails: {
      projectName,
      projectLocation: location,
      contractor,
      preparedBy,
      preparedTitle: 'Safety Officer (DOLE Accredited)',
      safetyOfficerBy: preparedBy,
      reportDate: today,
      revision: 'Rev 0',
      logoHeightPx: 52,
    },
    foundations: [],
    haulingLogs: [],
    dailyLogs: [],
    weeklyReports: [],
    inventory: [],
    safetyData: includeStarters
      ? {
          hiracReports: [
            createEmptyHiracReport({
              index: 1,
              assessedBy: preparedBy,
              locationArea: location,
              includeStarterRows: true,
            }),
          ],
          shesReports: [
            createEmptyShesReport({
              index: 1,
              preparedBy,
            }),
          ],
          toolboxReports: [
            createEmptyToolboxReport({
              index: 1,
              conductedBy: preparedBy,
              location,
            }),
          ],
          incidentReports: [],
        }
      : {
          hiracReports: [],
          shesReports: [],
          toolboxReports: [],
          incidentReports: [],
        },
  };
}

export function countSafetyProjectReports(
  state: Pick<MastProjectState, 'safetyData'>
): {
  hirac: number;
  shes: number;
  tbm: number;
  incidents: number;
  total: number;
} {
  const data = ensureSafetyData(state.safetyData);
  const hirac = data.hiracReports.length;
  const shes = data.shesReports.length;
  const tbm = data.toolboxReports.length;
  const incidents = data.incidentReports.length;
  return {
    hirac,
    shes,
    tbm,
    incidents,
    total: hirac + shes + tbm + incidents,
  };
}
