import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultShesPpeRows,
  buildStarterHiracRows,
  clampRiskScale,
  computeHiracRiskScore,
  computeHiracSummary,
  computePpeCompliancePct,
  computeShesSummary,
  countSafetyProjectReports,
  createCleanSafetyOfficerProject,
  createEmptyHiracReport,
  createEmptyHiracRow,
  createEmptyShesReport,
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

test('computePpeCompliancePct computes bounded compliance percentage', () => {
  assert.equal(computePpeCompliancePct(0, 0), 100);
  assert.equal(computePpeCompliancePct(20, 19), 95);
  assert.equal(computePpeCompliancePct(15, 14), 93.3);
  assert.equal(computePpeCompliancePct(10, 15), 100);
});

test('computeShesSummary aggregates TBM attendees, PPE compliance, hazards, and WAIR', () => {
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
  assert.equal(summary.overallPpeCompliancePct, 95);
  assert.equal(summary.totalHazardsLogged, 2);
  assert.equal(summary.openHazardsCount, 1);
  assert.equal(summary.closedHazardsCount, 1);
  assert.equal(summary.totalIncidentsCount, 2);
  assert.equal(summary.wairRecordableCount, 1);
});

test('createCleanSafetyOfficerProject initializes safety_officer project with starter reports', () => {
  const proj = createCleanSafetyOfficerProject({
    projectName: 'Site A Safety Program',
    location: 'Albay',
    contractor: 'GSL Builders',
    preparedBy: 'SO Maria Santos',
  });

  assert.equal(proj.projectType, 'safety_officer');
  assert.equal(proj.foundations.length, 0);
  assert.equal(proj.reportDetails?.safetyOfficerBy, 'SO Maria Santos');
  assert.equal(proj.reportDetails?.projectName, 'Site A Safety Program');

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
