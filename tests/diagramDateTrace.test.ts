import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDiagramTraceSummary,
  projectStateAsOfDate,
  stampFoundationStageDates,
  stampGuyLayerDates,
  stampLidarSubsystemStageDates,
  stampTowerSectionStageDates,
  syncFoundationDetailsWithStageDates,
} from '../src/entities/project/diagramDateTrace';
import type {
  FoundationRecord,
  FoundationStageChecklist,
  GuyLayerRecord,
  LidarFootingRecord,
  LidarSubsystemRecord,
  MastProjectState,
  TowerSectionRecord,
} from '../src/entities/project/types';

function emptyFoundationChecklist(): FoundationStageChecklist {
  return {
    excavationVerified: false,
    excavationInspectionDone: false,
    leanConcretePoured: false,
    rebarCageInstalled: false,
    anchorHardwareAligned: false,
    formworkBraced: false,
    concretePoured: false,
    curingStarted: false,
    curingAndBackfillDone: false,
  };
}

function makeFoundation(
  id: string,
  overrides: Partial<FoundationRecord> = {}
): FoundationRecord {
  return {
    id,
    code: id,
    name: id,
    type: id === 'PF-0' ? 'principal' : 'anchor_a',
    sector: id === 'PF-0' ? 'CENTER' : 'I',
    radiusM: id === 'PF-0' ? 0 : 54,
    angleDeg: 0,
    xM: 0,
    zM: 0,
    status: 'not_started',
    checklist: emptyFoundationChecklist(),
    actualCementBagsUsed: 0,
    actualSandBagsUsed: 0,
    actualGravelBagsUsed: 0,
    notes: '',
    ...overrides,
  };
}

function makeProject(overrides: Partial<MastProjectState> = {}): MastProjectState {
  return {
    projectType: 'foundation',
    projectName: 'Site Test',
    location: 'Bukidnon',
    preparedBy: 'Engr. Test',
    contractor: 'ACME',
    towerHeightM: 120,
    lastUpdated: '2027-01-10',
    foundations: [],
    inventory: [],
    haulingLogs: [],
    dailyLogs: [],
    weeklyReports: [],
    ...overrides,
  };
}

test('auto-stamps and syncs Foundation stage dates and milestone dates', () => {
  const step1 = stampFoundationStageDates({
    nextChecklist: {
      ...emptyFoundationChecklist(),
      excavationVerified: true,
      concretePoured: true,
    },
    today: '2027-01-05',
  });
  assert.equal(step1.stageDates?.excavationVerified, '2027-01-05');
  assert.equal(step1.stageDates?.concretePoured, '2027-01-05');
  assert.equal(step1.pourDate, '2027-01-05');

  const base = makeFoundation('PF-0', {
    checklist: {
      ...emptyFoundationChecklist(),
      excavationVerified: true,
      concretePoured: true,
    },
    status: 'concreted',
    stageDates: step1.stageDates,
    pourDate: step1.pourDate,
  });

  // Editing pourDate updates stageDates.concretePoured
  const syncedPour = syncFoundationDetailsWithStageDates(base, {
    pourDate: '2027-01-02',
  });
  assert.equal(syncedPour.stageDates?.concretePoured, '2027-01-02');
  assert.equal(syncedPour.pourDate, '2027-01-02');

  // Editing stageDates.concretePoured updates pourDate
  const syncedStage = syncFoundationDetailsWithStageDates(syncedPour, {
    stageDates: { ...syncedPour.stageDates, concretePoured: '2027-01-04' },
  });
  assert.equal(syncedStage.pourDate, '2027-01-04');

  // Explicitly clearing pourDate clears stageDates.concretePoured
  const clearedPour = syncFoundationDetailsWithStageDates(syncedStage, {
    pourDate: undefined,
  });
  assert.equal(clearedPour.pourDate, undefined);
  assert.equal(clearedPour.stageDates?.concretePoured, undefined);

  // Explicitly clearing stageDates.concretePoured clears pourDate
  const clearedStage = syncFoundationDetailsWithStageDates(syncedStage, {
    stageDates: { ...syncedStage.stageDates, concretePoured: '' },
  });
  assert.equal(clearedStage.pourDate, undefined);
  assert.equal(clearedStage.stageDates?.concretePoured, undefined);
});

test('traces Foundations accurately across historical cutoff dates including legacy undated projects', () => {
  const pf0 = makeFoundation('PF-0', {
    status: 'completed',
    checklist: {
      excavationVerified: true,
      excavationInspectionDone: true,
      leanConcretePoured: true,
      rebarCageInstalled: true,
      anchorHardwareAligned: true,
      formworkBraced: true,
      concretePoured: true,
      curingStarted: true,
      curingAndBackfillDone: true,
    },
    stageDates: {
      excavationVerified: '2026-12-28',
      excavationInspectionDone: '2026-12-29',
      leanConcretePoured: '2026-12-30',
      rebarCageInstalled: '2027-01-02',
      formworkBraced: '2027-01-03',
      anchorHardwareAligned: '2027-01-03',
      concretePoured: '2027-01-04',
      curingStarted: '2027-01-05',
      curingAndBackfillDone: '2027-01-12',
    },
    pourDate: '2027-01-04',
    completedDate: '2027-01-12',
  });

  // Legacy in-progress anchor with NO stageDates at all except pourDate
  const legacyAnchor = makeFoundation('I-A1', {
    status: 'concreted',
    checklist: {
      ...emptyFoundationChecklist(),
      excavationVerified: true,
      excavationInspectionDone: true,
      leanConcretePoured: true,
      rebarCageInstalled: true,
      anchorHardwareAligned: true,
      formworkBraced: true,
      concretePoured: true,
    },
    pourDate: '2027-01-10',
  });

  const project = makeProject({ foundations: [pf0, legacyAnchor] });

  // Trace as of 2027-01-04 -> PF-0 is concreted (not curing yet), legacyAnchor is pre-pour (formwork)
  const asOfJan04 = projectStateAsOfDate(project, '2027-01-04');
  assert.equal(asOfJan04.foundations[0].status, 'concreted');
  assert.equal(asOfJan04.foundations[0].pourDate, '2027-01-04');
  assert.equal(asOfJan04.foundations[0].completedDate, undefined);
  assert.equal(asOfJan04.foundations[1].status, 'formwork');
  assert.equal(asOfJan04.foundations[1].pourDate, undefined);

  // Trace as of 2027-01-01 -> PF-0 is lean_concrete (before rebar on Jan 02)
  const asOfJan01 = projectStateAsOfDate(project, '2027-01-01');
  assert.equal(asOfJan01.foundations[0].status, 'lean_concrete');

  // Trace as of 2027-01-15 -> PF-0 completed, legacyAnchor concreted
  const asOfJan15 = projectStateAsOfDate(project, '2027-01-15');
  assert.equal(asOfJan15.foundations[0].status, 'completed');
  assert.equal(asOfJan15.foundations[1].status, 'concreted');

  const summary = getDiagramTraceSummary(project, '2027-01-04');
  assert.equal(summary.datedCheckedCount, 10);
  assert.equal(summary.undatedCheckedCount, 6);
});

test('traces Vertical Mast sections and Guy Layer sectors as of date', () => {
  const secChecklist = {
    stagedAndVerified: true,
    hoistedInPosition: true,
    flangeBolted: true,
    guyPlatesOrFixturesReady: true,
    plumbedAndInspected: true,
  };
  const secDates = stampTowerSectionStageDates({
    nextChecklist: secChecklist,
    installedDate: '2027-01-06',
    verifiedDate: '2027-01-10',
    today: '2027-01-10',
  });
  // Backfill pre-assembly to Jan 02 and bolting/guy plates to Jan 07
  secDates.stageDates!.stagedAndVerified = '2027-01-02';
  secDates.stageDates!.flangeBolted = '2027-01-07';
  secDates.stageDates!.guyPlatesOrFixturesReady = '2027-01-07';

  const section: TowerSectionRecord = {
    id: 'S03',
    sectionNo: 3,
    label: 'Section 03',
    kind: 'standard',
    elevationFromM: 6,
    elevationToM: 9,
    legSpec: '76mm',
    boltSpec: 'M16',
    guyLayerIds: ['L01'],
    guyElevationsM: [9],
    hasPlatform: true,
    status: 'plumbed_verified',
    checklist: secChecklist,
    ...secDates,
    notes: '',
  };

  const stampedGuy = stampGuyLayerDates({
    nextSectors: {
      I: { pulled: true, terminated: true, tensioned: true, pulledDate: '2027-01-04', terminatedDate: '2027-01-04', tensionedDate: '2027-01-09' },
      II: { pulled: true, terminated: true, tensioned: true, pulledDate: '2027-01-05', terminatedDate: '2027-01-05', tensionedDate: '2027-01-09' },
      III: { pulled: true, terminated: true, tensioned: true, pulledDate: '2027-01-07', terminatedDate: '2027-01-08', tensionedDate: '2027-01-09' },
    },
    today: '2027-01-09',
  });

  const guyLayer: GuyLayerRecord = {
    id: 'L01',
    layerNo: 1,
    elevationM: 9,
    sectionId: 'S03',
    anchorRingType: 'anchor_c',
    anchorRingLabel: 'C',
    anchorRadiusM: 18,
    anchorIds: { I: 'I-C1', II: 'II-C1', III: 'III-C1' },
    cableSpec: '11.4mm',
    status: 'tensioned_verified',
    sectors: stampedGuy.sectors,
    installedDate: stampedGuy.installedDate,
    verifiedDate: stampedGuy.verifiedDate,
    notes: '',
  };

  const project = makeProject({
    projectType: 'vertical_mast',
    verticalMast: {
      sections: [section],
      guyLayers: [guyLayer],
      platformStatus: 'verified',
      lightningRodStatus: 'not_started',
    },
  });

  // On 2027-01-04: Section S03 was only pre_assembled (hoisted Jan 06), only Sector I terminated -> strands_pulled
  const jan04 = projectStateAsOfDate(project, '2027-01-04');
  assert.equal(jan04.verticalMast?.sections[0].status, 'pre_assembled');
  assert.equal(jan04.verticalMast?.platformStatus, 'not_started');
  assert.equal(jan04.verticalMast?.guyLayers[0].status, 'strands_pulled');
  assert.equal(jan04.verticalMast?.guyLayers[0].sectors.I.terminated, true);
  assert.equal(jan04.verticalMast?.guyLayers[0].sectors.II.pulled, false);

  // On 2027-01-08: All 3 sectors pulled+terminated (anchored), Section hoisted/bolted (missing verifiedDate Jan 10)
  const jan08 = projectStateAsOfDate(project, '2027-01-08');
  assert.equal(jan08.verticalMast?.guyLayers[0].status, 'anchored');
  assert.equal(jan08.verticalMast?.sections[0].status, 'bolted_torqued');
  assert.equal(jan08.verticalMast?.platformStatus, 'installed');

  // On 2027-01-10: Everything verified
  const jan10 = projectStateAsOfDate(project, '2027-01-10');
  assert.equal(jan10.verticalMast?.guyLayers[0].status, 'tensioned_verified');
  assert.equal(jan10.verticalMast?.sections[0].status, 'plumbed_verified');
  assert.equal(jan10.verticalMast?.platformStatus, 'verified');
});

test('traces LiDAR footings and subsystems accurately as of date', () => {
  const footing: LidarFootingRecord = {
    id: 'LDR-PAD',
    code: 'LDR-PAD',
    name: 'LiDAR Plinth',
    role: 'lidar_plinth',
    rowLabel: 'L',
    colIndex: 0,
    xMm: 3000,
    zMm: 1000,
    widthMm: 1200,
    lengthMm: 1200,
    heightMm: 500,
    anchorSpec: 'M16',
    concreteCuM: 0.72,
    status: 'completed',
    checklist: {
      ...emptyFoundationChecklist(),
      excavationVerified: true,
      excavationInspectionDone: true,
      leanConcretePoured: true,
      rebarCageInstalled: true,
      anchorHardwareAligned: true,
      formworkBraced: true,
      concretePoured: true,
      curingStarted: true,
      curingAndBackfillDone: true,
    },
    stageDates: {
      excavationVerified: '2027-01-01',
      excavationInspectionDone: '2027-01-01',
      leanConcretePoured: '2027-01-02',
      rebarCageInstalled: '2027-01-03',
      formworkBraced: '2027-01-03',
      anchorHardwareAligned: '2027-01-03',
      concretePoured: '2027-01-05',
      curingStarted: '2027-01-06',
      curingAndBackfillDone: '2027-01-12',
    },
    pourDate: '2027-01-05',
    completedDate: '2027-01-12',
    notes: '',
  };

  const subDates = stampLidarSubsystemStageDates({
    nextChecklist: {
      materialStaged: true,
      frameMounted: true,
      torquedAligned: true,
      wiredCommissioned: true,
    },
    prevStageDates: {
      materialStaged: '2027-01-02',
      frameMounted: '2027-01-07',
      torquedAligned: '2027-01-08',
      wiredCommissioned: '2027-01-11',
    },
    today: '2027-01-11',
  });

  const sub: LidarSubsystemRecord = {
    id: 'LDR-UNIT',
    code: 'LDR-UNIT',
    name: 'LiDAR Unit',
    specSummary: 'ZX300',
    dimensionsSummary: '1x1m',
    weightPct: 100,
    status: 'verified_commissioned',
    checklist: {
      materialStaged: true,
      frameMounted: true,
      torquedAligned: true,
      wiredCommissioned: true,
    },
    ...subDates,
    notes: '',
  };

  const project = makeProject({
    projectType: 'lidar',
    lidar: {
      footings: [footing],
      subsystems: [sub],
    },
  });

  const jan04 = projectStateAsOfDate(project, '2027-01-04');
  assert.equal(jan04.lidar?.footings[0].status, 'formwork');
  assert.equal(jan04.lidar?.subsystems[0].status, 'material_staged');

  const jan09 = projectStateAsOfDate(project, '2027-01-09');
  assert.equal(jan09.lidar?.footings[0].status, 'curing');
  assert.equal(jan09.lidar?.subsystems[0].status, 'wired_torqued');
});
