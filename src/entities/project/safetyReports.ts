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
): number | null {
  const inspected = Math.max(0, Number(totalInspected) || 0);
  if (inspected === 0) return null;
  const good = Math.max(0, Math.min(inspected, Number(goodCount) || 0));
  return Math.round((good / inspected) * 1000) / 10;
}

export function formatPpeCompliancePct(pct: number | null): string {
  return pct === null ? '—' : `${pct}%`;
}

export function getValidHiracRows(rows: HiracHazardRow[] | undefined): HiracHazardRow[] {
  return (rows ?? []).filter(
    (r) => r.workActivity.trim().length > 0 || r.hazardDescription.trim().length > 0
  );
}

export function getValidShesToolboxRows(
  rows: ShesToolboxRow[] | undefined
): ShesToolboxRow[] {
  return (rows ?? []).filter(
    (row) => row.topic.trim().length > 0 || (Number(row.attendeesCount) || 0) > 0
  );
}

export function getValidShesPpeRows(rows: ShesPpeRow[] | undefined): ShesPpeRow[] {
  return (rows ?? []).filter((row) => Math.max(0, Number(row.totalInspected) || 0) > 0);
}

export function getValidShesHazardRows(
  rows: ShesHazardLogRow[] | undefined
): ShesHazardLogRow[] {
  return (rows ?? []).filter(
    (row) => row.observation.trim().length > 0 || row.areaLocation.trim().length > 0
  );
}

export function getValidShesWairRows(rows: ShesWairRow[] | undefined): ShesWairRow[] {
  return (rows ?? []).filter((row) => {
    const incidentNo = row.incidentNo.trim();
    const isNilPlaceholder =
      row.classification === 'Nil / Zero Incident' &&
      (!incidentNo || incidentNo.toUpperCase() === 'NIL') &&
      !row.involvedPerson.trim() &&
      !row.natureOfInjury.trim() &&
      !row.rootCause.trim();
    if (isNilPlaceholder) return false;
    const hasContent =
      incidentNo.length > 0 ||
      row.involvedPerson.trim().length > 0 ||
      row.natureOfInjury.trim().length > 0 ||
      row.rootCause.trim().length > 0 ||
      (row.classification !== 'Nil / Zero Incident' &&
        (row.dateTime.trim().length > 0 ||
          row.doleErsStatus !== 'Not Applicable'));
    return hasContent;
  });
}

export function getValidIncidentPersons(
  rows: SafetyInvolvedPersonRow[] | undefined
): SafetyInvolvedPersonRow[] {
  return (rows ?? []).filter(
    (p) =>
      p.name.trim().length > 0 ||
      p.role.trim().length > 0 ||
      p.injuryOrInvolvement.trim().length > 0 ||
      p.medicalAction.trim().length > 0
  );
}

export function getValidIncidentActions(
  rows: SafetyCorrectiveActionRow[] | undefined
): SafetyCorrectiveActionRow[] {
  return (rows ?? []).filter((a) => a.action.trim().length > 0);
}

export interface ShesSummaryMetrics {
  totalTbmSessions: number;
  totalTbmAttendees: number;
  totalPpeInspected: number;
  totalPpeGood: number;
  totalPpeDamaged: number;
  inspectedPpeCategoriesCount: number;
  overallPpeCompliancePct: number | null;
  totalHazardsLogged: number;
  openHazardsCount: number;
  closedHazardsCount: number;
  totalIncidentsCount: number;
  wairRecordableCount: number;
}

export function computeShesSummary(report: ShesReportEntry): ShesSummaryMetrics {
  const validTbm = getValidShesToolboxRows(report.toolboxMeetings);
  const totalTbmAttendees = validTbm.reduce(
    (sum, row) => sum + Math.max(0, Number(row.attendeesCount) || 0),
    0
  );

  const validPpe = getValidShesPpeRows(report.ppeInspections);
  const totalPpeInspected = validPpe.reduce(
    (sum, row) => sum + Math.max(0, Number(row.totalInspected) || 0),
    0
  );
  const totalPpeGood = validPpe.reduce((sum, row) => {
    const inspected = Math.max(0, Number(row.totalInspected) || 0);
    const good = Math.max(0, Math.min(inspected, Number(row.goodCount) || 0));
    return sum + good;
  }, 0);
  const totalPpeDamaged = validPpe.reduce(
    (sum, row) => sum + Math.max(0, Number(row.damagedCount) || 0),
    0
  );

  const validHazards = getValidShesHazardRows(report.ehsHazards);
  const closedHazardsCount = validHazards.filter((h) => h.status === 'Closed').length;
  const openHazardsCount = validHazards.length - closedHazardsCount;

  const wairRecordableCount = getValidShesWairRows(report.wairSummary).filter(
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
    inspectedPpeCategoriesCount: validPpe.length,
    overallPpeCompliancePct: computePpeCompliancePct(totalPpeInspected, totalPpeGood),
    totalHazardsLogged: validHazards.length,
    openHazardsCount,
    closedHazardsCount,
    totalIncidentsCount,
    wairRecordableCount,
  };
}

export type SafetyReportPrintTarget =
  | { kind: 'hirac'; report: HiracReportEntry }
  | { kind: 'shes'; report: ShesReportEntry }
  | { kind: 'tbm'; report: ToolboxMeetingReportEntry }
  | { kind: 'incident'; report: SafetyIncidentWairEntry };

function normalizeLegacySafetyAuthor(
  rawOverride: string | undefined,
  projectPreparedBy: string
): string {
  const trimmed = rawOverride?.trim() ?? '';
  if (!trimmed) return '';
  // Treat legacy placeholder "Safety Officer" as inheriting Project Info when a real name is configured
  if (
    trimmed.toLowerCase() === 'safety officer' &&
    projectPreparedBy &&
    projectPreparedBy.toLowerCase() !== 'safety officer'
  ) {
    return '';
  }
  return trimmed;
}

function matchSignatureByName(
  resolvedName: string,
  baseName: string,
  baseSignature?: string
): string | undefined {
  const sig = baseSignature?.trim();
  if (!sig) return undefined;
  const cleanResolved = resolvedName.trim();
  const cleanBase = baseName.trim();
  if (!cleanResolved) return undefined;
  return cleanBase && cleanResolved.toLowerCase() === cleanBase.toLowerCase()
    ? sig
    : undefined;
}

export interface ResolvedSafetyReportPrintDetails {
  reportDetails: NonNullable<MastProjectState['reportDetails']>;
  resolvedTitle: string;
  resolvedPreparedBy: string;
  resolvedSafetyOfficerBy: string;
  includeSafetyOfficerByDefault: boolean;
  signoffDefaults: {
    preparedBy: string;
    preparedTitle: string;
    preparedSignatureUrl?: string;
    checkedBy: string;
    checkedTitle: string;
    checkedSignatureUrl?: string;
    approvedBy: string;
    approvedTitle: string;
    approvedSignatureUrl?: string;
    safetyOfficerBy: string;
    safetyOfficerSignatureUrl?: string;
  };
}

export function resolveSafetyReportPrintDetails(
  project: Pick<
    MastProjectState,
    'projectType' | 'projectName' | 'location' | 'contractor' | 'preparedBy' | 'lastUpdated' | 'reportDetails'
  >,
  target: SafetyReportPrintTarget
): ResolvedSafetyReportPrintDetails {
  const base = project.reportDetails ?? {};

  const projectName =
    base.projectName !== undefined
      ? base.projectName.trim()
      : project.projectName?.trim() || '';
  const projectLocation =
    base.projectLocation !== undefined
      ? base.projectLocation.trim()
      : project.location?.trim() || '';
  const contractor =
    base.contractor !== undefined
      ? base.contractor.trim()
      : project.contractor?.trim() || '';
  const basePreparedBy =
    base.preparedBy !== undefined
      ? base.preparedBy.trim()
      : project.preparedBy?.trim() || '';
  const baseCheckedBy = base.checkedBy?.trim() || '';
  const baseApprovedBy = base.approvedBy?.trim() || '';
  const baseSafetyOfficerBy = base.safetyOfficerBy?.trim() || '';

  let defaultTitle = '';
  let customTitle = '';
  let reportDate = '';
  let referenceNo = '';
  let revision = '';
  let notes = '';
  let rawPreparedOverride: string | undefined;
  let rawCheckedOverride: string | undefined;
  let rawApprovedOverride: string | undefined;
  let rawSafetyOfficerOverride: string | undefined;

  if (target.kind === 'hirac') {
    defaultTitle = 'HAZARD IDENTIFICATION, RISK ASSESSMENT & CONTROL (HIRAC)';
    customTitle = target.report.customTitle?.trim() || '';
    reportDate = target.report.assessmentDate?.trim() || '';
    referenceNo = target.report.documentNo?.trim() || '';
    revision = target.report.revision?.trim() || '';
    notes = target.report.notes?.trim() || '';
    rawPreparedOverride = target.report.assessedBy;
    rawCheckedOverride = target.report.reviewedBy;
    rawApprovedOverride = target.report.approvedBy;
    rawSafetyOfficerOverride = target.report.safetyOfficerBy;
  } else if (target.kind === 'shes') {
    defaultTitle = 'SAFETY, HEALTH & ENVIRONMENT SUMMARY (SHES) REPORT';
    customTitle = target.report.customTitle?.trim() || '';
    reportDate =
      target.report.periodEndDate?.trim() ||
      target.report.periodStartDate?.trim() ||
      '';
    referenceNo = target.report.reportNo?.trim() || '';
    revision = target.report.revision?.trim() || '';
    notes = target.report.remarks?.trim() || '';
    rawPreparedOverride = target.report.preparedBy;
    rawCheckedOverride = target.report.reviewedBy;
    rawApprovedOverride = target.report.approvedBy;
    rawSafetyOfficerOverride = target.report.safetyOfficerBy;
  } else if (target.kind === 'tbm') {
    defaultTitle = 'TOOLBOX MEETING (TBM) & SAFETY BRIEFING RECORD';
    customTitle = target.report.customTitle?.trim() || '';
    reportDate = target.report.date?.trim() || '';
    referenceNo = target.report.tbmNo?.trim() || '';
    revision = target.report.revision?.trim() || '';
    notes = target.report.remarks?.trim() || '';
    rawPreparedOverride = target.report.conductedBy;
    rawCheckedOverride = target.report.reviewedBy;
    rawApprovedOverride = target.report.approvedBy;
    rawSafetyOfficerOverride = target.report.safetyOfficerBy;
  } else {
    defaultTitle = `${target.report.recordType.toUpperCase()} REPORT`;
    customTitle = target.report.customTitle?.trim() || '';
    reportDate = target.report.date?.trim() || '';
    referenceNo = target.report.reportNo?.trim() || '';
    revision = target.report.revision?.trim() || '';
    notes = target.report.remarks?.trim() || '';
    rawPreparedOverride = target.report.reportedBy;
    rawCheckedOverride = target.report.reviewedBy;
    rawApprovedOverride = target.report.approvedBy;
    rawSafetyOfficerOverride = target.report.safetyOfficerBy;
  }

  const preparedOverride = normalizeLegacySafetyAuthor(
    rawPreparedOverride,
    basePreparedBy
  );
  const resolvedPreparedBy = preparedOverride || basePreparedBy;
  const resolvedCheckedBy = rawCheckedOverride?.trim() || baseCheckedBy;
  const resolvedApprovedBy = rawApprovedOverride?.trim() || baseApprovedBy;
  const resolvedSafetyOfficerBy =
    rawSafetyOfficerOverride?.trim() || baseSafetyOfficerBy;

  const isDuplicateSafetyOfficer =
    Boolean(resolvedPreparedBy && resolvedSafetyOfficerBy) &&
    resolvedPreparedBy.toLowerCase() === resolvedSafetyOfficerBy.toLowerCase();

  const matchedSafetyOfficerSig = matchSignatureByName(
    resolvedSafetyOfficerBy,
    baseSafetyOfficerBy,
    base.safetyOfficerSignatureUrl
  );
  const matchedPreparedSig =
    matchSignatureByName(
      resolvedPreparedBy,
      basePreparedBy,
      base.preparedSignatureUrl
    ) ||
    (isDuplicateSafetyOfficer ? matchedSafetyOfficerSig : undefined);
  const matchedCheckedSig = matchSignatureByName(
    resolvedCheckedBy,
    baseCheckedBy,
    base.checkedSignatureUrl
  );
  const matchedApprovedSig = matchSignatureByName(
    resolvedApprovedBy,
    baseApprovedBy,
    base.approvedSignatureUrl
  );

  const resolvedPreparedTitle =
    resolvedPreparedBy &&
    basePreparedBy &&
    resolvedPreparedBy.toLowerCase() === basePreparedBy.toLowerCase()
      ? base.preparedTitle?.trim() || ''
      : !preparedOverride
        ? base.preparedTitle?.trim() || ''
        : '';
  const resolvedCheckedTitle =
    resolvedCheckedBy &&
    baseCheckedBy &&
    resolvedCheckedBy.toLowerCase() === baseCheckedBy.toLowerCase()
      ? base.checkedTitle?.trim() || ''
      : '';
  const resolvedApprovedTitle =
    resolvedApprovedBy &&
    baseApprovedBy &&
    resolvedApprovedBy.toLowerCase() === baseApprovedBy.toLowerCase()
      ? base.approvedTitle?.trim() || ''
      : '';

  const includeSafetyOfficerByDefault =
    Boolean(resolvedSafetyOfficerBy) && !isDuplicateSafetyOfficer;

  const resolvedTitle = customTitle || defaultTitle;

  const reportDetails: NonNullable<MastProjectState['reportDetails']> = {
    ...base,
    projectName,
    projectLocation,
    contractor,
    documentTitle: customTitle,
    referenceNo,
    revision,
    reportDate,
    preparedBy: resolvedPreparedBy,
    preparedTitle: resolvedPreparedTitle,
    preparedSignatureUrl: matchedPreparedSig,
    checkedBy: resolvedCheckedBy,
    checkedTitle: resolvedCheckedTitle,
    checkedSignatureUrl: matchedCheckedSig,
    approvedBy: resolvedApprovedBy,
    approvedTitle: resolvedApprovedTitle,
    approvedSignatureUrl: matchedApprovedSig,
    safetyOfficerBy: resolvedSafetyOfficerBy,
    safetyOfficerSignatureUrl: matchedSafetyOfficerSig,
    notes,
  };

  return {
    reportDetails,
    resolvedTitle,
    resolvedPreparedBy,
    resolvedSafetyOfficerBy,
    includeSafetyOfficerByDefault,
    signoffDefaults: {
      preparedBy: resolvedPreparedBy,
      preparedTitle: resolvedPreparedTitle,
      preparedSignatureUrl: matchedPreparedSig,
      checkedBy: resolvedCheckedBy,
      checkedTitle: resolvedCheckedTitle,
      checkedSignatureUrl: matchedCheckedSig,
      approvedBy: resolvedApprovedBy,
      approvedTitle: resolvedApprovedTitle,
      approvedSignatureUrl: matchedApprovedSig,
      safetyOfficerBy: resolvedSafetyOfficerBy,
      safetyOfficerSignatureUrl: matchedSafetyOfficerSig,
    },
  };
}

export function buildHiracSubtitle(
  report: Pick<HiracReportEntry, 'workScope' | 'locationArea'>
): string {
  const parts: string[] = [];
  const scope = report.workScope?.trim();
  const area = report.locationArea?.trim();
  if (scope) parts.push(`Work Scope: ${scope}`);
  if (area) parts.push(`Area: ${area}`);
  return parts.join(' · ');
}

export function buildShesSubtitle(
  report: Pick<ShesReportEntry, 'periodStartDate' | 'periodEndDate'>,
  formatDate: (iso: string) => string
): string {
  const start = report.periodStartDate?.trim();
  const end = report.periodEndDate?.trim();
  if (start && end) {
    return start === end
      ? `Reporting Date: ${formatDate(start)}`
      : `Reporting Period: ${formatDate(start)} to ${formatDate(end)}`;
  }
  if (start) return `Reporting Period: From ${formatDate(start)}`;
  if (end) return `Reporting Period: Through ${formatDate(end)}`;
  return '';
}

export function buildTbmSubtitle(
  report: Pick<ToolboxMeetingReportEntry, 'date' | 'timeStart' | 'timeEnd' | 'location'>,
  formatDate: (iso: string) => string
): string {
  const parts: string[] = [];
  const dateStr = report.date?.trim() ? formatDate(report.date.trim()) : '';
  const start = report.timeStart?.trim() || '';
  const end = report.timeEnd?.trim() || '';
  const timeRange =
    start && end ? `${start} – ${end}` : start || end;
  if (dateStr && timeRange) {
    parts.push(`${dateStr} (${timeRange})`);
  } else if (dateStr) {
    parts.push(dateStr);
  } else if (timeRange) {
    parts.push(timeRange);
  }
  const loc = report.location?.trim();
  if (loc) parts.push(loc);
  return parts.join(' · ');
}

export function buildIncidentSubtitle(
  report: Pick<SafetyIncidentWairEntry, 'title' | 'recordType' | 'location'>
): string {
  const title = report.title?.trim();
  if (title) return title;
  const loc = report.location?.trim();
  if (loc) return `${report.recordType} — ${loc}`;
  return '';
}

export function formatSafetyReportChipLabel(
  parts: Array<string | undefined | null>,
  fallback: string
): string {
  const clean = parts.map((p) => p?.trim() || '').filter(Boolean);
  return clean.length > 0 ? clean.join(' · ') : fallback;
}

export function formatSafetyPrintLabel(target: SafetyReportPrintTarget): string {
  if (target.kind === 'hirac') {
    const custom = target.report.customTitle?.trim();
    const base = custom || 'HIRAC';
    const ref = target.report.documentNo?.trim();
    return ref ? `${base} (${ref})` : base;
  }
  if (target.kind === 'shes') {
    const custom = target.report.customTitle?.trim();
    const base = custom || 'SHES Report';
    const ref = target.report.reportNo?.trim();
    return ref ? `${base} (${ref})` : base;
  }
  if (target.kind === 'tbm') {
    const custom = target.report.customTitle?.trim();
    const base = custom || 'Toolbox Meeting';
    const ref = target.report.tbmNo?.trim();
    return ref ? `${base} (${ref})` : base;
  }
  const custom = target.report.customTitle?.trim();
  const base = custom || target.report.recordType;
  const ref = target.report.reportNo?.trim();
  return ref ? `${base} (${ref})` : base;
}

export function createEmptySafetyPhoto(date?: string): SafetyReportPhotoItem {
  return {
    id: makeId('sph'),
    caption: '',
    location: '',
    date: date ?? '',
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
    personInCharge: '',
    targetDate: '',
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
    customTitle: '',
    documentNo: `OSH-HIRAC-${seq}`,
    revision: '',
    assessmentDate: today,
    workScope: '',
    locationArea: options?.locationArea?.trim() ?? '',
    assessedBy: options?.assessedBy?.trim() ?? '',
    reviewedBy: '',
    approvedBy: '',
    safetyOfficerBy: '',
    notes: '',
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
      actionTaken: '',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Safety Shoes (Steel Toe)',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: '',
    },
    {
      id: makeId('ppe'),
      ppeType: 'High-Visibility Reflector Vest',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: '',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Full Body Harness & Lanyard',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: '',
    },
    {
      id: makeId('ppe'),
      ppeType: 'Safety Glasses & Work Gloves',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: '',
    },
  ];
}

export function createEmptyShesToolboxRow(
  date?: string,
  conductedBy?: string
): ShesToolboxRow {
  return {
    id: makeId('stbm'),
    date: date ?? defaultIsoDate(),
    time: '',
    tradeOrCrew: '',
    topic: '',
    attendeesCount: 0,
    conductedBy: conductedBy?.trim() ?? '',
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
    personResponsible: '',
    targetDate: date ?? '',
    status: 'Open',
  };
}

export function createEmptyShesWairRow(date?: string): ShesWairRow {
  return {
    id: makeId('swair'),
    incidentNo: '',
    dateTime: date ?? defaultIsoDate(),
    involvedPerson: '',
    natureOfInjury: '',
    classification: 'Near Miss',
    rootCause: '',
    doleErsStatus: 'Pending Filing',
  };
}

export function createEmptyShesReport(options?: {
  index?: number;
  preparedBy?: string;
}): ShesReportEntry {
  const today = defaultIsoDate();
  const now = new Date().toISOString();
  const seq = String(options?.index ?? 1).padStart(3, '0');
  return {
    id: makeId('shes'),
    customTitle: '',
    reportNo: `OSH-SHES-${seq}`,
    revision: '',
    reportingPeriodType: 'Weekly',
    periodStartDate: today,
    periodEndDate: today,
    preparedBy: options?.preparedBy?.trim() ?? '',
    reviewedBy: '',
    approvedBy: '',
    safetyOfficerBy: '',
    manpowerCount: 0,
    manHoursPeriod: 0,
    cumulativeSafeManHours: 0,
    ltiCount: 0,
    nearMissCount: 0,
    firstAidCount: 0,
    medicalTreatmentCount: 0,
    propertyDamageCount: 0,
    toolboxMeetings: [],
    ppeInspections: buildDefaultShesPpeRows(),
    ehsHazards: [],
    wairSummary: [],
    remarks: '',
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
    designation: '',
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
    customTitle: '',
    tbmNo: `OSH-TBM-${seq}`,
    revision: '',
    date: today,
    timeStart: '',
    timeEnd: '',
    location: options?.location?.trim() ?? '',
    tradeOrCrew: '',
    topic: '',
    conductedBy: options?.conductedBy?.trim() ?? '',
    reviewedBy: '',
    approvedBy: '',
    safetyOfficerBy: '',
    safetyReminders: [],
    attendees: [],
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
    responsible: '',
    targetDate: date ?? '',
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
    customTitle: '',
    reportNo: `OSH-IR-${seq}`,
    revision: '',
    recordType: options?.recordType || 'Site Safety Inspection',
    date: today,
    time: '',
    location: options?.location?.trim() ?? '',
    severity: 'Medium',
    title: '',
    reportedBy: options?.reportedBy?.trim() ?? '',
    reviewedBy: '',
    approvedBy: '',
    safetyOfficerBy: '',
    doleErsStatus: 'Not Applicable',
    description: '',
    rootCause: '',
    immediateAction: '',
    involvedPersons: [],
    correctiveActions: [],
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
  const location = options?.location?.trim() ?? '';
  const contractor = options?.contractor?.trim() ?? '';
  const preparedBy = options?.preparedBy?.trim() ?? '';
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
      preparedTitle: preparedBy ? 'Safety Officer (DOLE Accredited)' : '',
      safetyOfficerBy: '',
      reportDate: today,
      referenceNo: '',
      revision: '',
      notes: '',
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
              locationArea: location,
              includeStarterRows: true,
            }),
          ],
          shesReports: [
            createEmptyShesReport({
              index: 1,
            }),
          ],
          toolboxReports: [
            createEmptyToolboxReport({
              index: 1,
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
