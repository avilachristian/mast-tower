import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildDefaultShesPpeRows,
  buildHiracSubtitle,
  buildIncidentSubtitle,
  buildShesSubtitle,
  buildStarterHiracRows,
  buildTbmSubtitle,
  clampRiskScale,
  computeHiracRiskScore,
  computeHiracSummary,
  computePpeCompliancePct,
  computeShesSummary,
  countSafetyProjectReports,
  createCleanSafetyOfficerProject,
  createEmptyHiracReport,
  createEmptyHiracRow,
  createEmptyIncidentReport,
  createEmptyShesReport,
  createEmptyToolboxReport,
  formatPpeCompliancePct,
  formatSafetyPrintLabel,
  formatSafetyReportChipLabel,
  getValidIncidentActions,
  getValidIncidentPersons,
  getValidShesHazardRows,
  getValidShesPpeRows,
  getValidShesToolboxRows,
  getValidShesWairRows,
  resolveSafetyReportPrintDetails,
} from './safetyReports';

test('computeHiracRiskScore maps 5x5 risk matrix thresholds accurately', () => {
  assert.deepEqual(computeHiracRiskScore(1, 4), { score: 4, level: 'Low' });
  assert.deepEqual(computeHiracRiskScore(2, 3), { score: 6, level: 'Medium' });
  assert.deepEqual(computeHiracRiskScore(3, 3), { score: 9, level: 'Medium' });
  assert.deepEqual(computeHiracRiskScore(2, 5), { score: 10, level: 'High' });
  assert.deepEqual(computeHiracRiskScore(3, 5), { score: 15, level: 'High' });
  assert.deepEqual(computeHiracRiskScore(4, 4), { score: 16, level: 'Extreme' });
  assert.deepEqual(computeHiracRiskScore(5, 5), { score: 25, level: 'Extreme' });
});

test('clampRiskScale clamps out-of-range values safely to 1..5', () => {
  assert.equal(clampRiskScale(0), 1);
  assert.equal(clampRiskScale(-4), 1);
  assert.equal(clampRiskScale(9), 5);
  assert.equal(clampRiskScale(3.6), 4);
});

test('computeHiracSummary aggregates risk levels, statuses, and residual high risks', () => {
  const rows = [
    createEmptyHiracRow({
      workActivity: 'Excavation',
      hazardDescription: 'Cave-in',
      likelihood: 4,
      severity: 5, // 20 = Extreme
      residualLikelihood: 1,
      residualSeverity: 3, // 3 = Low
      status: 'Ongoing',
    }),
    createEmptyHiracRow({
      workActivity: 'Electrical',
      hazardDescription: 'Exposed wire',
      likelihood: 3,
      severity: 4, // 12 = High
      residualLikelihood: 2,
      residualSeverity: 5, // 10 = High residual!
      status: 'Open',
    }),
    createEmptyHiracRow({
      workActivity: 'Housekeeping',
      hazardDescription: 'Trip hazard',
      likelihood: 2,
      severity: 2, // 4 = Low
      residualLikelihood: 1,
      residualSeverity: 1,
      status: 'Closed',
    }),
    // Blank row should be ignored
    createEmptyHiracRow({ workActivity: '', hazardDescription: '' }),
  ];

  const summary = computeHiracSummary(rows);
  assert.equal(summary.totalHazards, 3);
  assert.equal(summary.extremeCount, 1);
  assert.equal(summary.highCount, 1);
  assert.equal(summary.lowCount, 1);
  assert.equal(summary.mediumCount, 0);
  assert.equal(summary.openCount, 1);
  assert.equal(summary.ongoingCount, 1);
  assert.equal(summary.closedCount, 1);
  assert.equal(summary.residualHighOrExtremeCount, 1);
});

test('computePpeCompliancePct returns null when uninspected and bounded percentage otherwise', () => {
  assert.equal(computePpeCompliancePct(0, 0), null);
  assert.equal(formatPpeCompliancePct(null), '—');
  assert.equal(computePpeCompliancePct(20, 19), 95);
  assert.equal(formatPpeCompliancePct(95), '95%');
  assert.equal(computePpeCompliancePct(15, 14), 93.3);
  assert.equal(computePpeCompliancePct(10, 15), 100);
});

test('computeShesSummary aggregates TBM attendees, PPE compliance, hazards, and WAIR and excludes uninspected PPE', () => {
  const fresh = createEmptyShesReport({ index: 1 });
  const freshSummary = computeShesSummary(fresh);
  assert.equal(freshSummary.overallPpeCompliancePct, null);
  assert.equal(freshSummary.inspectedPpeCategoriesCount, 0);
  assert.equal(freshSummary.totalTbmSessions, 0);
  assert.equal(freshSummary.wairRecordableCount, 0);
  assert.equal(getValidShesPpeRows(fresh.ppeInspections).length, 0);

  const report = createEmptyShesReport({ index: 1, preparedBy: 'SO Juan' });
  report.ltiCount = 0;
  report.nearMissCount = 1;
  report.firstAidCount = 1;
  report.toolboxMeetings = [
    {
      id: 't1',
      date: '2026-04-01',
      time: '07:30',
      tradeOrCrew: 'Civil',
      topic: 'Excavation Safety',
      attendeesCount: 14,
      conductedBy: 'SO Juan',
    },
    {
      id: 't2',
      date: '2026-04-02',
      time: '07:30',
      tradeOrCrew: 'Riggers',
      topic: 'Harness Inspection',
      attendeesCount: 8,
      conductedBy: 'SO Juan',
    },
  ];
  report.ppeInspections = [
    {
      id: 'p1',
      ppeType: 'Hard Hats',
      totalInspected: 20,
      goodCount: 20,
      damagedCount: 0,
      actionTaken: 'All passed',
    },
    {
      id: 'p2',
      ppeType: 'Safety Shoes',
      totalInspected: 20,
      goodCount: 18,
      damagedCount: 2,
      actionTaken: '2 replaced',
    },
    {
      id: 'p3',
      ppeType: 'Harnesses (Uninspected)',
      totalInspected: 0,
      goodCount: 0,
      damagedCount: 0,
      actionTaken: '',
    },
  ];
  report.ehsHazards = [
    {
      id: 'h1',
      areaLocation: 'Pit A',
      observation: 'Missing toe-board',
      category: 'Unsafe Condition',
      riskLevel: 'High',
      correctiveAction: 'Installed toe-board',
      personResponsible: 'Foreman',
      targetDate: '2026-04-02',
      status: 'Closed',
    },
    {
      id: 'h2',
      areaLocation: 'GenSet',
      observation: 'Drip tray full',
      category: 'Environmental',
      riskLevel: 'Medium',
      correctiveAction: 'Pump and dispose properly',
      personResponsible: 'Mechanic',
      targetDate: '2026-04-03',
      status: 'Open',
    },
  ];
  report.wairSummary = [
    {
      id: 'w1',
      incidentNo: 'IR-001',
      dateTime: '2026-04-02 10:15',
      involvedPerson: 'Pedro Cruz',
      natureOfInjury: 'Minor finger abrasion',
      classification: 'First Aid',
      rootCause: 'No gloves worn during tie-wire cutting',
      doleErsStatus: 'Not Applicable',
    },
  ];

  const summary = computeShesSummary(report);
  assert.equal(summary.totalTbmSessions, 2);
  assert.equal(summary.totalTbmAttendees, 22);
  assert.equal(summary.totalPpeInspected, 40);
  assert.equal(summary.totalPpeGood, 38);
  assert.equal(summary.totalPpeDamaged, 2);
  assert.equal(summary.inspectedPpeCategoriesCount, 2);
  assert.equal(summary.overallPpeCompliancePct, 95);
  assert.equal(summary.totalHazardsLogged, 2);
  assert.equal(summary.openHazardsCount, 1);
  assert.equal(summary.closedHazardsCount, 1);
  assert.equal(summary.totalIncidentsCount, 2);
  assert.equal(summary.wairRecordableCount, 1);
});

test('createCleanSafetyOfficerProject starts clean with blank optional fields and starter reports', () => {
  const proj = createCleanSafetyOfficerProject({
    projectName: 'Site A Safety Program',
    location: 'Albay',
    contractor: 'GSL Builders',
    preparedBy: 'SO Maria Santos',
  });

  assert.equal(proj.projectType, 'safety_officer');
  assert.equal(proj.foundations.length, 0);
  assert.equal(proj.reportDetails?.preparedBy, 'SO Maria Santos');
  assert.equal(proj.reportDetails?.safetyOfficerBy, '');
  assert.equal(proj.reportDetails?.revision, '');
  assert.equal(proj.reportDetails?.notes, '');
  assert.equal(proj.reportDetails?.projectName, 'Site A Safety Program');

  const hirac = proj.safetyData?.hiracReports[0];
  assert.equal(hirac?.revision, '');
  assert.equal(hirac?.notes, '');
  assert.equal(hirac?.assessedBy, '');

  const shes = proj.safetyData?.shesReports[0];
  assert.equal(shes?.revision, '');
  assert.equal(shes?.remarks, '');
  assert.equal(shes?.wairSummary.length, 0);
  assert.equal(shes?.toolboxMeetings.length, 0);

  const tbm = proj.safetyData?.toolboxReports[0];
  assert.equal(tbm?.attendees.length, 0);
  assert.equal(tbm?.safetyReminders.length, 0);

  const blankProj = createCleanSafetyOfficerProject({
    projectName: 'Minimal Project',
  });
  assert.equal(blankProj.location, '');
  assert.equal(blankProj.contractor, '');
  assert.equal(blankProj.preparedBy, '');

  const counts = countSafetyProjectReports(proj);
  assert.equal(counts.hirac, 1);
  assert.equal(counts.shes, 1);
  assert.equal(counts.tbm, 1);
  assert.equal(counts.incidents, 0);
  assert.equal(counts.total, 3);
  assert.equal(buildStarterHiracRows().length, 3);
  assert.equal(buildDefaultShesPpeRows().length, 5);
  assert.equal(createEmptyHiracReport({ includeStarterRows: true }).rows.length, 3);
});

test('resolveSafetyReportPrintDetails follows Project Info, deduplicates Safety Officer, and applies per-report overrides', () => {
  const project = createCleanSafetyOfficerProject({
    projectName: 'Cebu Tower OSH',
    location: 'Cebu City',
    contractor: 'Apex Builders',
    preparedBy: 'Engr. Ana Cruz',
  });
  project.reportDetails = {
    ...project.reportDetails,
    preparedBy: 'Engr. Ana Cruz',
    preparedTitle: 'Lead Safety Officer',
    preparedSignatureUrl: 'data:image/png;base64,PREP',
    checkedBy: 'Engr. Ben Reyes',
    checkedTitle: 'Site Engineer',
    checkedSignatureUrl: 'data:image/png;base64,CHK',
    approvedBy: 'Engr. Carlo Lim',
    approvedTitle: 'Project Manager',
    approvedSignatureUrl: 'data:image/png;base64,APP',
    safetyOfficerBy: 'Engr. Ana Cruz',
    safetyOfficerSignatureUrl: 'data:image/png;base64,SO',
    documentTitle: 'Stale Civil Title Should Not Leak',
    revision: 'Rev 99',
    notes: 'Stale project note',
  };

  // 1) Default inheritance & duplicate Safety Officer omission (case-insensitive)
  const hirac = createEmptyHiracReport({ index: 1 });
  hirac.assessedBy = 'Safety Officer'; // legacy placeholder should fall back to Project Info
  const resolvedDefault = resolveSafetyReportPrintDetails(project, {
    kind: 'hirac',
    report: hirac,
  });

  assert.equal(
    resolvedDefault.resolvedTitle,
    'HAZARD IDENTIFICATION, RISK ASSESSMENT & CONTROL (HIRAC)'
  );
  assert.equal(resolvedDefault.resolvedPreparedBy, 'Engr. Ana Cruz');
  assert.equal(resolvedDefault.reportDetails.preparedBy, 'Engr. Ana Cruz');
  assert.equal(resolvedDefault.reportDetails.preparedTitle, 'Lead Safety Officer');
  assert.equal(
    resolvedDefault.reportDetails.preparedSignatureUrl,
    'data:image/png;base64,PREP'
  );
  assert.equal(resolvedDefault.reportDetails.checkedBy, 'Engr. Ben Reyes');
  assert.equal(resolvedDefault.reportDetails.approvedBy, 'Engr. Carlo Lim');
  assert.equal(resolvedDefault.includeSafetyOfficerByDefault, false);
  // Report-level revision and notes stay blank when not set on the report
  assert.equal(resolvedDefault.reportDetails.revision, '');
  assert.equal(resolvedDefault.reportDetails.notes, '');

  // 2) Duplicate Safety Officer carries over SO signature when Prepared signature is absent
  const projectOnlySoSig = {
    ...project,
    reportDetails: {
      ...project.reportDetails,
      preparedSignatureUrl: undefined,
      safetyOfficerSignatureUrl: 'data:image/png;base64,SO_CARRY',
    },
  };
  const resolvedCarry = resolveSafetyReportPrintDetails(projectOnlySoSig, {
    kind: 'hirac',
    report: hirac,
  });
  assert.equal(resolvedCarry.includeSafetyOfficerByDefault, false);
  assert.equal(
    resolvedCarry.reportDetails.preparedSignatureUrl,
    'data:image/png;base64,SO_CARRY'
  );

  // 3) Per-report overrides (customTitle, revision, distinct Safety Officer, overridden Prepared By clears mismatched signature)
  const customIncident = createEmptyIncidentReport({
    index: 2,
    recordType: 'Near Miss',
  });
  customIncident.customTitle = 'SPECIAL CRANE RIGGING AUDIT';
  customIncident.revision = 'Rev 2';
  customIncident.reportedBy = 'SO Marco Diaz';
  customIncident.reviewedBy = 'Engr. Lea Tan';
  customIncident.safetyOfficerBy = 'SO Nina Gomez';
  customIncident.remarks = 'Immediate barricading completed.';

  const resolvedOverride = resolveSafetyReportPrintDetails(project, {
    kind: 'incident',
    report: customIncident,
  });
  assert.equal(resolvedOverride.resolvedTitle, 'SPECIAL CRANE RIGGING AUDIT');
  assert.equal(resolvedOverride.reportDetails.revision, 'Rev 2');
  assert.equal(resolvedOverride.reportDetails.preparedBy, 'SO Marco Diaz');
  assert.equal(resolvedOverride.reportDetails.preparedSignatureUrl, undefined);
  assert.equal(resolvedOverride.reportDetails.checkedBy, 'Engr. Lea Tan');
  assert.equal(resolvedOverride.reportDetails.checkedSignatureUrl, undefined);
  assert.equal(resolvedOverride.reportDetails.approvedBy, 'Engr. Carlo Lim');
  assert.equal(
    resolvedOverride.reportDetails.approvedSignatureUrl,
    'data:image/png;base64,APP'
  );
  assert.equal(resolvedOverride.reportDetails.safetyOfficerBy, 'SO Nina Gomez');
  assert.equal(resolvedOverride.includeSafetyOfficerByDefault, true);
  assert.equal(
    resolvedOverride.reportDetails.notes,
    'Immediate barricading completed.'
  );
});

test('subtitle, chip label, and print label helpers omit blank segments cleanly', () => {
  const fmt = (iso: string) => iso;
  assert.equal(buildHiracSubtitle({ workScope: '', locationArea: '' }), '');
  assert.equal(
    buildHiracSubtitle({ workScope: 'Tower Erection', locationArea: '' }),
    'Work Scope: Tower Erection'
  );
  assert.equal(
    buildHiracSubtitle({ workScope: '', locationArea: 'North Pad' }),
    'Area: North Pad'
  );
  assert.equal(
    buildHiracSubtitle({ workScope: 'Excavation', locationArea: 'Pit A' }),
    'Work Scope: Excavation · Area: Pit A'
  );

  assert.equal(
    buildShesSubtitle({ periodStartDate: '', periodEndDate: '' }, fmt),
    ''
  );
  assert.equal(
    buildShesSubtitle(
      { periodStartDate: '2026-04-01', periodEndDate: '2026-04-01' },
      fmt
    ),
    'Reporting Date: 2026-04-01'
  );
  assert.equal(
    buildShesSubtitle(
      { periodStartDate: '2026-04-01', periodEndDate: '2026-04-07' },
      fmt
    ),
    'Reporting Period: 2026-04-01 to 2026-04-07'
  );

  assert.equal(
    buildTbmSubtitle({ date: '', timeStart: '', timeEnd: '', location: '' }, fmt),
    ''
  );
  assert.equal(
    buildTbmSubtitle(
      { date: '2026-04-05', timeStart: '07:00', timeEnd: '07:15', location: '' },
      fmt
    ),
    '2026-04-05 (07:00 – 07:15)'
  );
  assert.equal(
    buildTbmSubtitle(
      { date: '2026-04-05', timeStart: '', timeEnd: '', location: 'Staging Area' },
      fmt
    ),
    '2026-04-05 · Staging Area'
  );

  assert.equal(
    buildIncidentSubtitle({ title: '', recordType: 'Near Miss', location: '' }),
    ''
  );
  assert.equal(
    buildIncidentSubtitle({
      title: '',
      recordType: 'Near Miss',
      location: 'Pad 2',
    }),
    'Near Miss — Pad 2'
  );

  assert.equal(formatSafetyReportChipLabel(['', '   '], 'Untitled'), 'Untitled');
  assert.equal(
    formatSafetyReportChipLabel(['OSH-HIRAC-001', '', '2026-04-01'], 'HIRAC'),
    'OSH-HIRAC-001 · 2026-04-01'
  );

  const blankTbm = createEmptyToolboxReport({ index: 1 });
  blankTbm.tbmNo = '';
  assert.equal(
    formatSafetyPrintLabel({ kind: 'tbm', report: blankTbm }),
    'Toolbox Meeting'
  );
  blankTbm.customTitle = 'Daily Safety Briefing';
  blankTbm.tbmNo = 'TBM-09';
  assert.equal(
    formatSafetyPrintLabel({ kind: 'tbm', report: blankTbm }),
    'Daily Safety Briefing (TBM-09)'
  );
});

test('valid row filters strip empty and dummy entries cleanly', () => {
  assert.equal(
    getValidShesToolboxRows([
      {
        id: '1',
        date: '2026-04-01',
        time: '',
        tradeOrCrew: '',
        topic: '',
        attendeesCount: 0,
        conductedBy: '',
      },
      {
        id: '2',
        date: '2026-04-01',
        time: '07:30',
        tradeOrCrew: 'Civil',
        topic: 'PPE Check',
        attendeesCount: 10,
        conductedBy: 'Ana',
      },
    ]).length,
    1
  );

  assert.equal(
    getValidShesHazardRows([
      {
        id: '1',
        areaLocation: '',
        observation: '',
        category: 'Unsafe Condition',
        riskLevel: 'Low',
        correctiveAction: '',
        personResponsible: '',
        targetDate: '',
        status: 'Open',
      },
      {
        id: '2',
        areaLocation: 'Pad B',
        observation: 'Unsecured ladder',
        category: 'Unsafe Condition',
        riskLevel: 'High',
        correctiveAction: 'Tie off ladder',
        personResponsible: 'Foreman',
        targetDate: '2026-04-02',
        status: 'Open',
      },
    ]).length,
    1
  );

  assert.equal(
    getValidShesWairRows([
      {
        id: '1',
        incidentNo: 'NIL',
        dateTime: '2026-04-01',
        involvedPerson: '',
        natureOfInjury: '',
        classification: 'Nil / Zero Incident',
        rootCause: '',
        doleErsStatus: 'Not Applicable',
      },
    ]).length,
    0
  );

  assert.equal(
    getValidIncidentPersons([
      { id: '1', name: '', role: '', injuryOrInvolvement: '', medicalAction: '' },
      { id: '2', name: 'Juan', role: 'Rigger', injuryOrInvolvement: 'Witness', medicalAction: '' },
    ]).length,
    1
  );

  assert.equal(
    getValidIncidentActions([
      { id: '1', action: '', responsible: 'Foreman', targetDate: '2026-04-01', status: 'Open' },
      { id: '2', action: 'Install guardrail', responsible: 'Foreman', targetDate: '2026-04-02', status: 'Open' },
    ]).length,
    1
  );
});
