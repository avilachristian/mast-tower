import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  adjustWeekDatesOnEndChange,
  adjustWeekDatesOnStartChange,
  adjustWeekDatesOnStartDayChange,
  allocateFoundationFromCentralPool,
  allocateMaterialFromCentralPool,
  buildFoundationStandardMaterials,
  buildNextWeekLookaheadDays,
  buildWeekActivityDayDates,
  buildWeekDelayDayDates,
  cloneWeeklyReportLogHaulingConfiguration,
  cloneWeeklyReportMaterialConfiguration,
  collectActivitiesForDateFromDailyLogs,
  collectDelaysForDateFromDailyLogs,
  collectWeeklyEntriesFromDailyLogs,
  computeCentralMaterialPoolBalances,
  computeLogHaulingPct,
  computeLogRemainingOnSiteQty,
  computeMaterialDeliveryPct,
  computeWeeklyActivityStats,
  computeWeeklyLogHaulingSummary,
  computeWeeklyMaterialDeliverySummary,
  countLookaheadActivities,
  countUniqueWeeklyActivities,
  countUniqueWeeklyMaterials,
  createDefaultWeeklyReportDraft,
  createEmptyWeeklyDelay,
  createEmptyWeeklyLogHaulingItem,
  findPrecedingWeeklyReportWithLogHauling,
  findPrecedingWeeklyReportWithMaterials,
  formatMaterialDeliveryPct,
  formatWeekRangeLabel,
  getDefaultWeekBounds,
  getNextLookaheadDate,
  getNextWeeklyActivityDate,
  getNextWeeklyDelayDate,
  getNextWeeklyReportNumber,
  getSaturdayOfWeek,
  getWeekMaxEndDate,
  groupWeeklyActivitiesByDate,
  groupWeeklyDelaysByDate,
  groupWeeklyMaterialsByFoundation,
  inferWeeklyDelayCategory,
  mergeImportedWeeklyActivities,
  mergeImportedWeeklyDelays,
  normalizeLookaheadDays,
  normalizeWeeklyDelayItems,
  normalizeWeeklyLogHaulingItems,
  resolveWeeklyMaterialDisplayName,
  sortLookaheadDaysChronologically,
  sortWeeklyReportsNewestFirst,
  syncFoundationMaterialItemsWithCentralPool,
  validateWeeklyReportDraft,
} from './weeklyReport';
import type {
  DailyActivityLogEntry,
  WeeklyProgressReportEntry,
  WeeklyReportMaterialDeliveryItem,
} from './types';

test('getDefaultWeekBounds defaults to Monday-Saturday and supports optional extendToSunday', () => {
  // 2026-11-25 is a Wednesday
  assert.deepEqual(getDefaultWeekBounds('2026-11-25'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
  });
  // With extendToSunday = true -> Monday to Sunday
  assert.deepEqual(getDefaultWeekBounds('2026-11-25', true), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
  // 2026-11-28 is a Saturday
  assert.deepEqual(getDefaultWeekBounds('2026-11-28'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
  });
  // 2026-11-29 is a Sunday -> Mon-Sat by default, Mon-Sun when extended
  assert.deepEqual(getDefaultWeekBounds('2026-11-29'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
  });
  assert.deepEqual(getDefaultWeekBounds('2026-11-29', true), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
  assert.equal(getSaturdayOfWeek('2026-11-25'), '2026-11-28');
  assert.equal(getWeekMaxEndDate('2026-11-25', false), '2026-11-28');
  assert.equal(getWeekMaxEndDate('2026-11-25', true), '2026-11-29');
});

test('getNextWeeklyReportNumber increments from highest existing week number', () => {
  assert.equal(getNextWeeklyReportNumber(undefined), 1);
  assert.equal(getNextWeeklyReportNumber([]), 1);
  const reports: WeeklyProgressReportEntry[] = [
    {
      id: 'w1',
      weekNumber: 2,
      weekStartDate: '2026-11-09',
      weekEndDate: '2026-11-14',
      activities: [],
      documentationItems: [],
      createdAt: '2026-11-14T00:00:00Z',
      updatedAt: '2026-11-14T00:00:00Z',
    },
    {
      id: 'w2',
      weekNumber: 5,
      weekStartDate: '2026-11-23',
      weekEndDate: '2026-11-28',
      activities: [],
      documentationItems: [],
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    },
  ];
  assert.equal(getNextWeeklyReportNumber(reports), 6);
});

test('sortWeeklyReportsNewestFirst orders by weekEndDate desc then weekNumber desc', () => {
  const base = {
    activities: [],
    documentationItems: [],
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };
  const sorted = sortWeeklyReportsNewestFirst([
    { ...base, id: 'a', weekNumber: 1, weekStartDate: '2026-11-02', weekEndDate: '2026-11-07' },
    { ...base, id: 'b', weekNumber: 3, weekStartDate: '2026-11-16', weekEndDate: '2026-11-21' },
    { ...base, id: 'c', weekNumber: 2, weekStartDate: '2026-11-09', weekEndDate: '2026-11-14' },
  ]);
  assert.deepEqual(
    sorted.map((r) => r.id),
    ['b', 'c', 'a']
  );
});

test('computeWeeklyActivityStats counts statuses and ignores blank rows', () => {
  const stats = computeWeeklyActivityStats([
    { id: '1', description: 'Pour PF-0 concrete', status: 'Completed' },
    { id: '2', description: 'Rebar cage I-A1', status: 'Completed' },
    { id: '3', description: 'Formwork I-B1', status: 'Ongoing' },
    { id: '4', description: 'Excavation II-C1', status: 'Delayed' },
    { id: '5', description: '   ', status: 'Pending' },
  ]);
  assert.deepEqual(stats, {
    total: 4,
    entryCount: 4,
    completed: 2,
    ongoing: 1,
    pending: 0,
    delayed: 1,
    completionPct: 50,
  });

  // Repeated multi-day activities with the same description deduplicate and adopt the latest day's status
  const multiDay = computeWeeklyActivityStats([
    { id: 'd1', date: '2026-11-30', description: 'Foundation Excavation', status: 'Ongoing' },
    { id: 'd2', date: '2026-12-01', description: '  foundation   excavation ', status: 'Ongoing' },
    { id: 'd3', date: '2026-12-02', description: 'Foundation Excavation', status: 'Completed' },
    { id: 'd4', date: '2026-11-30', description: 'Rebar Fabrication', status: 'Ongoing' },
    { id: 'd5', date: '2026-12-01', description: 'Rebar fabrication', status: 'Ongoing' },
    { id: 'd6', date: '2026-12-02', description: 'Rebar Fabrication', status: 'Ongoing' },
    { id: 'd7', date: '2026-12-01', description: 'Formwork Setup', status: 'Ongoing' },
    { id: 'd8', date: '2026-12-02', description: 'Formwork Setup', status: 'Delayed' },
  ]);

  assert.deepEqual(multiDay, {
    total: 3,
    entryCount: 8,
    completed: 1,
    ongoing: 1,
    pending: 0,
    delayed: 1,
    completionPct: 33,
  });
  assert.equal(
    countUniqueWeeklyActivities([
      { description: 'Foundation Excavation' },
      { description: '  foundation  excavation' },
      { description: 'Rebar Fabrication' },
      { description: '   ' },
    ]),
    2
  );
});

test('collectWeeklyEntriesFromDailyLogs excludes Sunday by default and includes Sunday when extendToSunday is true', () => {
  const logs: DailyActivityLogEntry[] = [
    {
      id: 'dl-1',
      date: '2026-11-16',
      dayNumber: 1,
      weather: 'Sunny',
      activitiesSummary: 'Outside week range',
      activities: [{ id: 'a0', description: 'Old task', status: 'Completed' }],
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
    {
      id: 'dl-2',
      date: '2026-11-24',
      dayNumber: 2,
      weather: 'Cloudy',
      activitiesSummary: 'Excavation and pouring',
      activities: [
        { id: 'a1', foundationId: 'PF-0', description: 'Concrete pouring', status: 'Completed', remarks: 'Slump 100mm' },
      ],
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
      documentationItems: [
        {
          id: 'doc-1',
          photoDataUrl: 'data:image/jpeg;base64,abc',
          photoName: 'pour.jpg',
          description: 'PF-0 pouring progress',
          remarks: 'Sector center',
        },
      ],
    },
    {
      id: 'dl-3',
      date: '2026-11-28',
      dayNumber: 3,
      weather: 'Sunny',
      activitiesSummary: 'Backfilling I-A1 completed',
      foundationsWorked: ['I-A1'],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
    {
      id: 'dl-4',
      date: '2026-11-29', // Sunday
      dayNumber: 4,
      weather: 'Sunny',
      activitiesSummary: 'Sunday overtime curing check',
      foundationsWorked: ['I-B1'],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
  ];

  const importedDefault = collectWeeklyEntriesFromDailyLogs(logs, '2026-11-23', '2026-11-28');
  assert.equal(importedDefault.matchedLogCount, 2);
  assert.equal(importedDefault.activities.length, 2);
  assert.equal(importedDefault.documentationItems.length, 1);

  // Sunday excluded when extendToSunday is false
  const importedNoSun = collectWeeklyEntriesFromDailyLogs(logs, '2026-11-23', '2026-11-29', {
    extendToSunday: false,
  });
  assert.equal(importedNoSun.matchedLogCount, 2);

  // Sunday included when extendToSunday is true
  const importedWithSun = collectWeeklyEntriesFromDailyLogs(logs, '2026-11-23', '2026-11-29', {
    extendToSunday: true,
  });
  assert.equal(importedWithSun.matchedLogCount, 3);
  assert.equal(importedWithSun.activities[2].description, 'Sunday overtime curing check');
});

test('validateWeeklyReportDraft warns when exceeding standard week while still allowing save, and blocks inverted dates', () => {
  // Valid Mon-Sat -> no errors, no warnings
  const monSat = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
  });
  assert.equal(monSat.valid, true);
  assert.equal(monSat.warnings.length, 0);

  // Ending on Sunday when extendToSunday is false -> non-blocking warning (still saveable)
  const endsSundayWarn = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
    extendToSunday: false,
  });
  assert.equal(endsSundayWarn.valid, true);
  assert.equal(endsSundayWarn.errors.length, 0);
  assert.ok(endsSundayWarn.warnings.some((w) => w.includes('Saturday')));

  // Valid Mon-Sun when extendToSunday is true -> no warnings
  const monSun = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
    extendToSunday: true,
  });
  assert.equal(monSun.valid, true);
  assert.equal(monSun.warnings.length, 0);

  // Extending past Sunday into next week -> non-blocking warning showing span days
  const pastSunday = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-30',
    extendToSunday: true,
  });
  assert.equal(pastSunday.valid, true);
  assert.equal(pastSunday.errors.length, 0);
  assert.ok(pastSunday.warnings.some((w) => w.includes('8 days') && w.includes('Sunday')));

  // Hard blocking error: inverted dates
  const inverted = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-28',
    weekEndDate: '2026-11-23',
  });
  assert.equal(inverted.valid, false);
  assert.ok(inverted.errors.some((e) => e.includes('cannot be after')));
});

test('computeMaterialDeliveryPct and computeWeeklyMaterialDeliverySummary auto-compute delivery % from required and site qty', () => {
  assert.equal(computeMaterialDeliveryPct(400, 200), 50);
  assert.equal(computeMaterialDeliveryPct(300, 100), 33.3);
  assert.equal(computeMaterialDeliveryPct(0, 50), 0);
  assert.equal(computeMaterialDeliveryPct(100, 0), 0);
  assert.equal(formatMaterialDeliveryPct(50), '50%');
  assert.equal(formatMaterialDeliveryPct(33.3), '33.3%');

  const summary = computeWeeklyMaterialDeliverySummary([
    {
      id: 'm1',
      materialName: 'Cement',
      unit: 'bags',
      estimatedRequiredQty: 400,
      stockyardQty: 150,
      siteQty: 200,
    },
    {
      id: 'm2',
      materialName: 'Sand',
      unit: 'bags',
      estimatedRequiredQty: 600,
      stockyardQty: 100,
      siteQty: 300,
    },
    {
      id: 'm3',
      materialName: '   ',
      unit: 'bags',
      estimatedRequiredQty: 0,
      stockyardQty: 0,
      siteQty: 0,
    },
  ]);

  assert.deepEqual(summary, {
    itemCount: 2,
    entryCount: 2,
    totalEstimatedRequired: 1000,
    totalStockyardQty: 250,
    totalSiteQty: 500,
    overallDeliveryPct: 50,
  });

  // Duplicate material names across 13 foundations (52 rows) count as 4 unique materials, not 52
  const foundations13 = [
    'PF-0',
    'I-A1', 'I-B1', 'I-B2', 'I-C1',
    'II-A1', 'II-B1', 'II-B2', 'II-C1',
    'III-A1', 'III-B1', 'III-B2', 'III-C1',
  ];
  const repeatedRows: WeeklyReportMaterialDeliveryItem[] = foundations13.flatMap(
    (fid, fIdx) => [
      {
        id: `${fid}-cement`,
        foundationId: fid,
        materialName: fIdx % 2 === 0 ? 'Portland Cement' : '  portland   cement ',
        unit: 'bags',
        estimatedRequiredQty: 100,
        stockyardQty: 10,
        siteQty: 50,
      },
      {
        id: `${fid}-sand`,
        foundationId: fid,
        materialName: 'Washed Sand',
        unit: 'bags',
        estimatedRequiredQty: 100,
        stockyardQty: 0,
        siteQty: 50,
      },
      {
        id: `${fid}-gravel`,
        foundationId: fid,
        materialName: 'Crushed Gravel',
        unit: 'bags',
        estimatedRequiredQty: 100,
        stockyardQty: 0,
        siteQty: 50,
      },
      {
        id: `${fid}-rebars`,
        foundationId: fid,
        materialName: 'Rebars',
        unit: 'pcs',
        estimatedRequiredQty: 100,
        stockyardQty: 0,
        siteQty: 50,
      },
    ]
  );

  const multiPadSummary = computeWeeklyMaterialDeliverySummary(repeatedRows);
  assert.equal(multiPadSummary.itemCount, 4);
  assert.equal(multiPadSummary.entryCount, 52);
  assert.equal(multiPadSummary.totalEstimatedRequired, 5200);
  assert.equal(multiPadSummary.totalSiteQty, 2600);
  assert.equal(multiPadSummary.overallDeliveryPct, 50);
  assert.equal(countUniqueWeeklyMaterials(repeatedRows), 4);
});

test('formatWeekRangeLabel formats both start and end dates with weekdays', () => {
  const label = formatWeekRangeLabel('2026-11-23', '2026-11-28');
  assert.ok(label.includes('2026-11-23'));
  assert.ok(label.includes('2026-11-28'));
  assert.ok(label.includes('Saturday'));
  assert.ok(label.includes('–'));
});

test('adjustWeekDatesOnStartChange and adjustWeekDatesOnEndChange keep week ranges valid and saveable', () => {
  // Moving start date to an earlier week auto-updates end date to that week's Saturday
  const earlier = adjustWeekDatesOnStartChange('2026-11-16', '2026-11-28', false);
  assert.deepEqual(earlier, {
    weekStartDate: '2026-11-16',
    weekEndDate: '2026-11-21',
    extendToSunday: false,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...earlier }).valid, true);

  // Moving start date to a later week with extendToSunday=true auto-updates end date to Sunday
  const laterSun = adjustWeekDatesOnStartChange('2026-11-30', '2026-11-28', true);
  assert.deepEqual(laterSun, {
    weekStartDate: '2026-11-30',
    weekEndDate: '2026-12-06',
    extendToSunday: true,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 2, ...laterSun }).valid, true);

  // Picking Sunday as start date automatically enables extendToSunday and keeps draft valid
  const startSunday = adjustWeekDatesOnStartChange('2026-11-29', '2026-11-28', false);
  assert.deepEqual(startSunday, {
    weekStartDate: '2026-11-29',
    weekEndDate: '2026-11-29',
    extendToSunday: true,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...startSunday }).valid, true);

  // Picking Sunday as end date within the same week auto-enables extendToSunday
  const endSunday = adjustWeekDatesOnEndChange('2026-11-23', '2026-11-29', false);
  assert.deepEqual(endSunday, {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
    extendToSunday: true,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...endSunday }).valid, true);

  // Picking an end date in a different week aligns start date to that week's Monday
  const endOtherWeek = adjustWeekDatesOnEndChange('2026-11-23', '2026-11-14', false);
  assert.deepEqual(endOtherWeek, {
    weekStartDate: '2026-11-09',
    weekEndDate: '2026-11-14',
    extendToSunday: false,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...endOtherWeek }).valid, true);
});

test('custom weekStartDay supports Tuesday, Wednesday, and Sunday starts without blocking saves', () => {
  // 2026-11-25 is Wednesday
  // Tuesday-start week containing Wed 2026-11-25 -> Tue 2026-11-24 to Mon 2026-11-30
  assert.deepEqual(getDefaultWeekBounds('2026-11-25', true, 2), {
    weekStartDate: '2026-11-24',
    weekEndDate: '2026-11-30',
  });
  // Wednesday-start week containing Wed 2026-11-25 -> Wed 2026-11-25 to Tue 2026-12-01
  assert.deepEqual(getDefaultWeekBounds('2026-11-25', true, 3), {
    weekStartDate: '2026-11-25',
    weekEndDate: '2026-12-01',
  });
  // Sunday-start week containing Sun 2026-11-29 -> Sun 2026-11-29 to Sat 2026-12-05
  assert.deepEqual(getDefaultWeekBounds('2026-11-29', true, 0), {
    weekStartDate: '2026-11-29',
    weekEndDate: '2026-12-05',
  });

  // Switching Week Starts On from Monday (2026-11-23) to Tuesday snaps to Tue 2026-11-24 .. Mon 2026-11-30
  const toTue = adjustWeekDatesOnStartDayChange(2, '2026-11-23', false);
  assert.deepEqual(toTue, {
    weekStartDay: 2,
    weekStartDate: '2026-11-24',
    weekEndDate: '2026-11-30',
    extendToSunday: true,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...toTue }).valid, true);

  // Switching back from Tuesday (2026-11-24) to Monday returns to Mon 2026-11-23 .. Sat 2026-11-28
  const backToMon = adjustWeekDatesOnStartDayChange(1, '2026-11-24', true);
  assert.deepEqual(backToMon, {
    weekStartDay: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
    extendToSunday: false,
  });

  // Switching from Monday (2026-11-23) to Sunday snaps to Sun 2026-11-22 .. Sat 2026-11-28
  const toSun = adjustWeekDatesOnStartDayChange(0, '2026-11-23', false);
  assert.deepEqual(toSun, {
    weekStartDay: 0,
    weekStartDate: '2026-11-22',
    weekEndDate: '2026-11-28',
    extendToSunday: true,
  });
  assert.equal(validateWeeklyReportDraft({ weekNumber: 1, ...toSun }).valid, true);

  // Validation allows Sunday end date on a Tuesday-start week even if Sunday daily log toggle is off
  assert.equal(
    validateWeeklyReportDraft({
      weekNumber: 1,
      weekStartDay: 2,
      weekStartDate: '2026-11-24',
      weekEndDate: '2026-11-29',
      extendToSunday: false,
    }).valid,
    true
  );

  // Validation warns (non-blocking) when dates exceed Monday (the 7th day) for a Tuesday-start week
  const pastTueCycle = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDay: 2,
    weekStartDate: '2026-11-24',
    weekEndDate: '2026-12-01',
    extendToSunday: true,
  });
  assert.equal(pastTueCycle.valid, true);
  assert.equal(pastTueCycle.errors.length, 0);
  assert.ok(pastTueCycle.warnings.some((w) => w.includes('Monday (2026-11-30)')));

  // Off-cycle custom start date (Week Starts On = Wednesday, user picks Tuesday 2026-11-24)
  // 5-day range (Tue..Sat) -> no false warning
  const offCycleShort = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDay: 3,
    weekStartDate: '2026-11-24',
    weekEndDate: '2026-11-28',
    extendToSunday: true,
  });
  assert.equal(offCycleShort.valid, true);
  assert.equal(offCycleShort.warnings.length, 0);

  // 10-day range (Tue 2026-11-24..Thu 2026-12-03) -> warns against 7-day rolling end Monday 2026-11-30
  const offCycleLong = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDay: 3,
    weekStartDate: '2026-11-24',
    weekEndDate: '2026-12-03',
    extendToSunday: true,
  });
  assert.equal(offCycleLong.valid, true);
  assert.ok(
    offCycleLong.warnings.some(
      (w) => w.includes('10 days') && w.includes('Monday, 2026-11-30')
    )
  );

  // createDefaultWeeklyReportDraft respects project.weeklyReportStartDay
  const tueDraft = createDefaultWeeklyReportDraft(
    {
      preparedBy: 'Engr. Cruz',
      weeklyReports: [],
      lastUpdated: '2026-11-25',
      weeklyReportStartDay: 2,
    },
    '2026-11-25'
  );
  assert.equal(tueDraft.weekStartDay, 2);
  assert.equal(tueDraft.weekStartDate, '2026-11-24');
  assert.equal(tueDraft.weekEndDate, '2026-11-30');
  assert.equal(tueDraft.extendToSunday, true);
  assert.equal(tueDraft.showIndividualFoundationStatusOnPrint, true);
});

test('buildFoundationStandardMaterials and groupWeeklyMaterialsByFoundation track per-foundation material delivery progress', () => {
  const pf0Standard = buildFoundationStandardMaterials({
    id: 'PF-0',
    type: 'principal',
  });
  assert.equal(pf0Standard.length, 4);
  assert.deepEqual(
    pf0Standard.map((m) => m.materialName),
    ['Portland Cement', 'Washed Sand', 'Crushed Gravel', 'Rebars']
  );
  assert.ok(pf0Standard.every((m) => m.foundationId === 'PF-0'));
  assert.ok(pf0Standard.every((m) => m.estimatedRequiredQty > 0));

  const groups = groupWeeklyMaterialsByFoundation(
    [
      {
        id: 'm-ia1-1',
        foundationId: 'I-A1',
        materialName: 'Portland Cement',
        unit: 'bags',
        estimatedRequiredQty: 100,
        stockyardQty: 20,
        siteQty: 50,
      },
      {
        id: 'm-gen-1',
        materialName: 'Tie Wire',
        unit: 'rolls',
        estimatedRequiredQty: 10,
        stockyardQty: 5,
        siteQty: 10,
      },
      {
        id: 'm-pf0-1',
        foundationId: 'PF-0',
        materialName: 'Portland Cement',
        unit: 'bags',
        estimatedRequiredQty: 80,
        stockyardQty: 0,
        siteQty: 80,
      },
      {
        id: 'm-pf0-2',
        foundationId: 'PF-0',
        materialName: 'Rebars',
        unit: 'pcs',
        estimatedRequiredQty: 20,
        stockyardQty: 10,
        siteQty: 10,
      },
    ],
    [
      { id: 'PF-0', type: 'principal', sector: 'CENTER' },
      { id: 'I-A1', type: 'anchor_a', sector: 'I' },
    ]
  );

  // Ordered by project foundation order, with General / Site Wide last
  assert.deepEqual(
    groups.map((g) => g.foundationId),
    ['PF-0', 'I-A1', '']
  );
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].summary.overallDeliveryPct, 90); // (80+10) / (80+20)
  assert.equal(groups[1].items.length, 1);
  assert.equal(groups[1].summary.overallDeliveryPct, 50); // 50 / 100
  assert.equal(groups[2].label, 'General / Site Wide');
  assert.equal(groups[2].summary.overallDeliveryPct, 100);
});

test('central sitewide material pool tracks free unused stock and fills foundation requirements sequentially', () => {
  const pool = [
    {
      id: 'pool-sand',
      materialName: 'Sand',
      unit: 'bags',
      stockyardQty: 50,
      siteQty: 100,
    },
    {
      id: 'pool-gravel',
      materialName: 'Gravel',
      unit: 'bags',
      stockyardQty: 80,
      siteQty: 150,
    },
  ];

  // PF-0 uses canonical alias "Washed Sand" (matches "Sand" in central pool) and explicit link on Gravel
  let items: WeeklyReportMaterialDeliveryItem[] = [
    {
      id: 'pf0-sand',
      foundationId: 'PF-0',
      materialName: 'Washed Sand',
      unit: 'bags',
      estimatedRequiredQty: 60,
      stockyardQty: 0,
      siteQty: 0,
    },
    {
      id: 'pf0-gravel',
      foundationId: 'PF-0',
      sourceMaterialId: 'pool-gravel',
      materialName: 'Gravel',
      unit: 'bags',
      estimatedRequiredQty: 100,
      stockyardQty: 0,
      siteQty: 0,
    },
    {
      id: 'ia1-sand',
      foundationId: 'I-A1',
      sourceMaterialId: 'pool-sand',
      materialName: 'Sand',
      unit: 'bags',
      estimatedRequiredQty: 70,
      stockyardQty: 0,
      siteQty: 0,
    },
    {
      id: 'ib1-sand',
      foundationId: 'I-B1',
      sourceMaterialId: 'pool-sand',
      materialName: 'Sand',
      unit: 'bags',
      estimatedRequiredQty: 30,
      stockyardQty: 0,
      siteQty: 0,
    },
  ];

  // Initial balances: 100 free sand, 150 free gravel
  const initialBal = computeCentralMaterialPoolBalances(pool, items);
  assert.equal(initialBal[0].freeSiteQty, 100);
  assert.equal(initialBal[1].freeSiteQty, 150);

  // Fill all materials for PF-0 -> Sand takes 60 (40 left), Gravel takes 100 (50 left)
  const pf0Fill = allocateFoundationFromCentralPool(items, pool, 'PF-0');
  assert.equal(pf0Fill.filledCount, 2);
  assert.equal(pf0Fill.partialCount, 0);
  items = pf0Fill.items;

  const afterPf0 = computeCentralMaterialPoolBalances(pool, items);
  assert.equal(afterPf0[0].allocatedSiteQty, 60);
  assert.equal(afterPf0[0].freeSiteQty, 40);
  assert.equal(afterPf0[1].allocatedSiteQty, 100);
  assert.equal(afterPf0[1].freeSiteQty, 50);

  // Fill I-A1 Sand (needs 70, only 40 free -> partial fill of 40, 0 free left)
  const ia1Fill = allocateMaterialFromCentralPool(items, pool, 'ia1-sand');
  assert.equal(ia1Fill.status, 'partial');
  assert.equal(ia1Fill.filledQty, 40);
  assert.equal(ia1Fill.remainingNeeded, 30);
  assert.equal(ia1Fill.freeAfter, 0);
  items = ia1Fill.items;
  assert.equal(items.find((i) => i.id === 'ia1-sand')?.siteQty, 40);

  // Fill I-B1 Sand (0 free left -> no_free_stock, siteQty remains 0)
  const ib1Fill = allocateMaterialFromCentralPool(items, pool, 'ib1-sand');
  assert.equal(ib1Fill.status, 'no_free_stock');
  assert.equal(ib1Fill.filledQty, 0);
  assert.equal(items.find((i) => i.id === 'ib1-sand')?.siteQty, 0);

  // Re-filling already full PF-0 Sand returns already_full
  const refull = allocateMaterialFromCentralPool(items, pool, 'pf0-sand');
  assert.equal(refull.status, 'already_full');

  // Lowering PF-0 Sand siteQty from 60 to 35 immediately releases 25 back to free pool for I-B1
  items = items.map((i) => (i.id === 'pf0-sand' ? { ...i, siteQty: 35 } : i));
  const afterRelease = computeCentralMaterialPoolBalances(pool, items);
  assert.equal(afterRelease[0].freeSiteQty, 25);

  const ib1Retry = allocateMaterialFromCentralPool(items, pool, 'ib1-sand');
  assert.equal(ib1Retry.status, 'partial');
  assert.equal(ib1Retry.filledQty, 25);
  assert.equal(ib1Retry.items.find((i) => i.id === 'ib1-sand')?.siteQty, 25);
});

test('per-day next week plan lookahead helpers compute dates, generate next week, normalize, and sort cleanly', () => {
  // 2026-12-05 is Saturday
  assert.equal(addDaysToIsoDate('2026-12-05', 2), '2026-12-07');

  // Mon–Sat week ending Saturday 2026-12-05 skips Sunday -> starts Monday 2026-12-07
  assert.equal(getNextLookaheadDate([], '2026-12-05', false), '2026-12-07');
  // Extended week ending Saturday with extendToSunday=true -> Sunday 2026-12-06
  assert.equal(getNextLookaheadDate([], '2026-12-05', true), '2026-12-06');
  // With existing days, returns latest date + 1
  assert.equal(
    getNextLookaheadDate(
      [
        { id: 'd1', date: '2026-12-07', activities: ['Excavation'] },
        { id: 'd2', date: '2026-12-09', activities: ['Pouring'] },
      ],
      '2026-12-05',
      false
    ),
    '2026-12-10'
  );

  // Generate standard 6-day Mon–Sat next week starting Mon 2026-12-07, preserving existing Mon entry
  const generated = buildNextWeekLookaheadDays('2026-12-05', {
    extendToSunday: false,
    weekStartDay: 1,
    existingDays: [{ id: 'existing', date: '2026-12-07', activities: ['Existing task'] }],
  });
  assert.deepEqual(
    generated.map((d) => d.date),
    ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']
  );

  // Generate 7-day next week when extendToSunday is true (after Sunday 2026-12-06)
  const generatedSeven = buildNextWeekLookaheadDays('2026-12-06', {
    extendToSunday: true,
    weekStartDay: 1,
  });
  assert.equal(generatedSeven.length, 7);
  assert.equal(generatedSeven[0].date, '2026-12-07');
  assert.equal(generatedSeven[6].date, '2026-12-13');

  // Normalization drops blank lines and days with zero non-empty activities; sorting orders chronologically
  const rawDays = [
    { id: 'day-wed', date: '2026-12-09', activities: ['  Pour PF-0 ', '', '   '] },
    { id: 'day-empty', date: '2026-12-08', activities: ['', '  '] },
    { id: 'day-undated', date: '', activities: ['Prepare safety permits'] },
    { id: 'day-mon', date: '2026-12-07', activities: ['Excavate I-A1', 'Haul cement'] },
  ];
  const normalized = sortLookaheadDaysChronologically(normalizeLookaheadDays(rawDays));
  assert.deepEqual(
    normalized.map((d) => ({ id: d.id, date: d.date, activities: d.activities })),
    [
      { id: 'day-mon', date: '2026-12-07', activities: ['Excavate I-A1', 'Haul cement'] },
      { id: 'day-wed', date: '2026-12-09', activities: ['Pour PF-0'] },
      { id: 'day-undated', date: '', activities: ['Prepare safety permits'] },
    ]
  );
  assert.deepEqual(countLookaheadActivities(rawDays), {
    dayCount: 3,
    activityCount: 4,
  });
});

test('per-day weekly activities helpers group by date, generate week dates, and merge daily log imports cleanly', () => {
  const logs: DailyActivityLogEntry[] = [
    {
      id: 'dl-mon',
      date: '2026-11-30',
      dayNumber: 10,
      weather: 'Sunny',
      activitiesSummary: 'Monday site works',
      activities: [
        { id: 'a1', foundationId: 'PF-0', description: 'Pour lean concrete', status: 'Completed', remarks: '50mm' },
        { id: 'a2', foundationId: 'I-A1', description: 'Excavate anchor pit', status: 'Ongoing' },
      ],
      foundationsWorked: ['PF-0', 'I-A1'],
      workers: [],
      totalWorkers: 6,
      totalManHours: 48,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
    {
      id: 'dl-wed',
      date: '2026-12-02',
      dayNumber: 12,
      weather: 'Cloudy',
      activitiesSummary: 'Rebar cage installation for I-B1',
      foundationsWorked: ['I-B1'],
      workers: [],
      totalWorkers: 5,
      totalManHours: 40,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
  ];

  // Importing weekly bundle attaches exact log dates to every activity
  const imported = collectWeeklyEntriesFromDailyLogs(logs, '2026-11-30', '2026-12-05');
  assert.equal(imported.matchedLogCount, 2);
  assert.deepEqual(
    imported.activities.map((a) => ({ date: a.date, description: a.description })),
    [
      { date: '2026-11-30', description: 'Pour lean concrete' },
      { date: '2026-11-30', description: 'Excavate anchor pit' },
      { date: '2026-12-02', description: 'Rebar cage installation for I-B1' },
    ]
  );

  // Single-day import pulls only that date
  const singleDay = collectActivitiesForDateFromDailyLogs(logs, '2026-12-02');
  assert.equal(singleDay.matchedLogCount, 1);
  assert.equal(singleDay.activities.length, 1);
  assert.equal(singleDay.activities[0].date, '2026-12-02');

  // Merge drops blank placeholder on imported date and deduplicates repeat imports
  const existingWithPlaceholder = [
    { id: 'blank-mon', date: '2026-11-30', description: '', status: 'Ongoing' as const },
    { id: 'manual-tue', date: '2026-12-01', description: 'Formwork bracing', status: 'Completed' as const },
    { id: 'legacy-undated', date: '', description: 'Site safety orientation', status: 'Completed' as const },
  ];
  const mergedFirst = mergeImportedWeeklyActivities(
    existingWithPlaceholder,
    imported.activities
  );
  assert.equal(mergedFirst.addedCount, 3);

  const grouped = groupWeeklyActivitiesByDate(mergedFirst.merged);
  assert.deepEqual(
    grouped.map((g) => ({ date: g.date, count: g.items.length })),
    [
      { date: '2026-11-30', count: 2 },
      { date: '2026-12-01', count: 1 },
      { date: '2026-12-02', count: 1 },
      { date: '', count: 1 },
    ]
  );

  // Re-importing the exact same logs adds 0 duplicates
  const mergedSecond = mergeImportedWeeklyActivities(
    mergedFirst.merged,
    imported.activities
  );
  assert.equal(mergedSecond.addedCount, 0);

  // Next activity date and missing week dates
  assert.equal(getNextWeeklyActivityDate([], '2026-11-30'), '2026-11-30');
  assert.equal(getNextWeeklyActivityDate(mergedFirst.merged, '2026-11-30'), '2026-12-03');
  assert.deepEqual(
    buildWeekActivityDayDates('2026-11-30', '2026-12-05', {
      existingActivities: mergedFirst.merged,
    }),
    ['2026-12-03', '2026-12-04', '2026-12-05']
  );
});

test('createDefaultWeeklyReportDraft automatically copies preceding week material configuration with isolated IDs and remapped pool links', () => {
  const week1: WeeklyProgressReportEntry = {
    id: 'wr-1',
    weekNumber: 1,
    title: 'Week 1 Progress Report',
    weekStartDay: 1,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-28',
    extendToSunday: false,
    preparedBy: 'Engr. Cruz',
    summaryNotes: 'Week 1 summary',
    nextWeekPlan: '',
    nextWeekPlanDays: [],
    activities: [],
    centralMaterialPool: [
      {
        id: 'pool-w1-sand',
        materialName: 'Sand',
        unit: 'bags',
        stockyardQty: 40,
        siteQty: 100,
        remarks: 'River washed',
      },
      {
        id: 'pool-w1-gravel',
        materialName: 'Gravel',
        unit: 'bags',
        stockyardQty: 60,
        siteQty: 150,
      },
    ],
    materialDeliveryItems: [
      {
        id: 'mat-w1-pf0-sand',
        foundationId: 'PF-0',
        sourceMaterialId: 'pool-w1-sand',
        materialName: 'Sand',
        unit: 'bags',
        estimatedRequiredQty: 60,
        stockyardQty: 0,
        siteQty: 60,
        remarks: 'Complete for PF-0',
      },
      {
        id: 'mat-w1-ia1-sand',
        foundationId: 'I-A1',
        sourceMaterialId: 'pool-w1-sand',
        materialName: 'Sand',
        unit: 'bags',
        estimatedRequiredQty: 70,
        stockyardQty: 0,
        siteQty: 40,
      },
    ],
    materialDeliveryNotes: 'Week 1 delivery note',
    showMaterialDeliveryOnPrint: true,
    showIndividualFoundationStatusOnPrint: false,
    documentationItems: [],
    createdAt: '2026-11-28T08:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };

  // Week 2 draft automatically carries over Week 1's materials
  const week2Draft = createDefaultWeeklyReportDraft(
    {
      preparedBy: 'Engr. Cruz',
      weeklyReports: [week1],
      lastUpdated: '2026-12-02',
      weeklyReportStartDay: 1,
    },
    '2026-12-02'
  );

  assert.equal(week2Draft.weekNumber, 2);
  assert.equal(week2Draft.centralMaterialPool?.length, 2);
  assert.equal(week2Draft.materialDeliveryItems?.length, 2);
  assert.equal(week2Draft.showIndividualFoundationStatusOnPrint, false);
  assert.equal(week2Draft.materialDeliveryNotes, '');

  const w2SandPool = week2Draft.centralMaterialPool![0];
  const w2Pf0Sand = week2Draft.materialDeliveryItems![0];
  const w2Ia1Sand = week2Draft.materialDeliveryItems![1];

  // Fresh IDs (never aliased to Week 1) and remapped sourceMaterialId
  assert.notEqual(w2SandPool.id, 'pool-w1-sand');
  assert.notEqual(w2Pf0Sand.id, 'mat-w1-pf0-sand');
  assert.equal(w2Pf0Sand.sourceMaterialId, w2SandPool.id);
  assert.equal(w2Ia1Sand.sourceMaterialId, w2SandPool.id);

  // Updating Week 2 central stock and filling I-A1 works with remapped IDs and leaves Week 1 untouched
  w2SandPool.siteQty = 150;
  const fillRes = allocateMaterialFromCentralPool(
    week2Draft.materialDeliveryItems!,
    week2Draft.centralMaterialPool!,
    w2Ia1Sand.id
  );
  assert.equal(fillRes.status, 'filled');
  assert.equal(fillRes.filledQty, 30);
  assert.equal(fillRes.items[1].siteQty, 70);

  const w2Balances = computeCentralMaterialPoolBalances(
    week2Draft.centralMaterialPool,
    fillRes.items
  );
  assert.equal(w2Balances[0].allocatedSiteQty, 130);
  assert.equal(w2Balances[0].freeSiteQty, 20);

  // Week 1 remains completely unchanged
  assert.equal(week1.centralMaterialPool![0].siteQty, 100);
  assert.equal(week1.materialDeliveryItems![1].siteQty, 40);

  // Preceding lookup skips an empty intermediate week and respects excludeId / beforeWeekNumber
  const emptyWeek2: WeeklyProgressReportEntry = {
    ...week1,
    id: 'wr-2',
    weekNumber: 2,
    weekStartDate: '2026-11-30',
    weekEndDate: '2026-12-05',
    centralMaterialPool: [],
    materialDeliveryItems: [],
  };
  const foundForWeek3 = findPrecedingWeeklyReportWithMaterials(
    [week1, emptyWeek2],
    { beforeWeekNumber: 3 }
  );
  assert.equal(foundForWeek3?.id, 'wr-1');

  const foundForWeek1 = findPrecedingWeeklyReportWithMaterials(
    [week1, emptyWeek2],
    { excludeId: 'wr-1', beforeWeekNumber: 1 }
  );
  assert.equal(foundForWeek1, null);

  // Direct clone helper preserves sourceWeekNumber and produces independent arrays
  const cloned = cloneWeeklyReportMaterialConfiguration(week1);
  assert.equal(cloned.sourceWeekNumber, 1);
  assert.equal(cloned.centralMaterialPool.length, 2);
  assert.equal(cloned.materialDeliveryItems.length, 2);
});

test('weekly delay helpers normalize, sort, infer categories, and deduplicate daily log imports', () => {
  const empty = createEmptyWeeklyDelay('2026-12-08', 'PF-0', 'Weather');
  assert.equal(empty.date, '2026-12-08');
  assert.equal(empty.location, 'PF-0');
  assert.equal(empty.category, 'Weather');

  assert.equal(inferWeeklyDelayCategory('Continuous heavy rain & fog'), 'Weather');
  assert.equal(inferWeeklyDelayCategory('Late cement delivery from supplier'), 'Materials');
  assert.equal(inferWeeklyDelayCategory('Muddy haul trail blocked dump trucks'), 'Site Access / Logistics');
  assert.equal(inferWeeklyDelayCategory('Concrete mixer breakdown'), 'Equipment');
  assert.equal(inferWeeklyDelayCategory('Waiting for barangay ROW clearance'), 'Permit / Client / ROW');
  assert.equal(inferWeeklyDelayCategory('Crew short-staffed due to absences'), 'Manpower');
  assert.equal(inferWeeklyDelayCategory('Pending structural drawing revision'), 'Technical / Design');

  // normalizeWeeklyDelayItems trims fields, removes empty rows, and sorts dated entries chronologically
  const normalized = normalizeWeeklyDelayItems([
    {
      id: 'd-empty',
      date: '2026-12-07',
      category: 'Weather',
      description: '   ',
      impact: '',
      mitigation: '',
    },
    {
      id: 'd-undated',
      date: '',
      category: 'Materials',
      description: '  Awaiting anchor bolts  ',
      impact: '  2 days slip ',
    },
    {
      id: 'd-later',
      date: '2026-12-09',
      category: 'Equipment',
      description: 'Vibrator repair',
    },
    {
      id: 'd-earlier',
      date: '2026-12-07',
      category: 'Weather',
      description: 'Heavy monsoon rain',
      impact: 'Halted PF-0 pour',
      mitigation: 'Installed tarpaulin canopy',
    },
  ]);

  assert.deepEqual(
    normalized.map((d) => d.id),
    ['d-earlier', 'd-later', 'd-undated']
  );
  assert.equal(normalized[0].mitigation, 'Installed tarpaulin canopy');
  assert.equal(normalized[2].description, 'Awaiting anchor bolts');
  assert.equal(normalized[2].impact, '2 days slip');

  // collectWeeklyEntriesFromDailyLogs extracts structured delayItems and meaningful legacy issuesOrDelays
  const dailyLogs: DailyActivityLogEntry[] = [
    {
      id: 'log-1',
      date: '2026-12-07',
      dayNumber: 10,
      weather: 'Heavy Rain',
      activitiesSummary: 'Excavation halted',
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 6,
      totalManHours: 48,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      delayItems: [
        {
          id: 'dl-1',
          description: 'Heavy rain flooded pit',
          impact: 'Lost 4 hours',
          remarks: 'Pumped out water in afternoon',
        },
      ],
      issuesOrDelays: 'Heavy rain',
    },
    {
      id: 'log-2',
      date: '2026-12-08',
      dayNumber: 11,
      weather: 'Sunny',
      activitiesSummary: 'Rebar tying',
      foundationsWorked: ['I-A1'],
      workers: [],
      totalWorkers: 8,
      totalManHours: 64,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: 'Delayed rebar delivery from hardware supplier',
    },
    {
      id: 'log-3',
      date: '2026-12-09',
      dayNumber: 12,
      weather: 'Sunny',
      activitiesSummary: 'Formwork',
      foundationsWorked: ['I-A1'],
      workers: [],
      totalWorkers: 8,
      totalManHours: 64,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: 'None',
    },
  ];

  const bundle = collectWeeklyEntriesFromDailyLogs(
    dailyLogs,
    '2026-12-07',
    '2026-12-12'
  );
  assert.equal(bundle.delayItems.length, 2);
  assert.equal(bundle.delayItems[0].category, 'Weather');
  assert.equal(bundle.delayItems[0].location, 'PF-0');
  assert.equal(bundle.delayItems[0].impact, 'Lost 4 hours');
  assert.equal(bundle.delayItems[0].mitigation, 'Pumped out water in afternoon');
  assert.equal(bundle.delayItems[1].category, 'Materials');
  assert.equal(bundle.delayItems[1].location, 'I-A1');

  // mergeImportedWeeklyDelays drops blank placeholders and avoids duplicates on re-import
  const merged1 = mergeImportedWeeklyDelays([empty], bundle.delayItems);
  assert.equal(merged1.addedCount, 2);
  assert.equal(merged1.merged.length, 2);

  const merged2 = mergeImportedWeeklyDelays(merged1.merged, bundle.delayItems);
  assert.equal(merged2.addedCount, 0);
  assert.equal(merged2.merged.length, 2);
});

test('Standard Set and central pool name resolution sync foundation names with custom central pool labels (e.g. Sand vs Washed Sand)', () => {
  const pool = [
    {
      id: 'pool-cement',
      materialName: 'Cement',
      unit: 'bags',
      stockyardQty: 20,
      siteQty: 100,
    },
    {
      id: 'pool-sand',
      materialName: 'Sand',
      unit: 'bags',
      stockyardQty: 50,
      siteQty: 200,
    },
    {
      id: 'pool-gravel',
      materialName: 'Gravel',
      unit: 'cu.m',
      stockyardQty: 10,
      siteQty: 40,
    },
  ];

  // Passing centralPool to buildFoundationStandardMaterials adopts "Sand", "Cement", "Gravel"
  const std = buildFoundationStandardMaterials(
    { id: 'PF-0', type: 'principal' },
    pool
  );
  const sandRow = std.find((m) => m.sourceMaterialId === 'pool-sand');
  const cementRow = std.find((m) => m.sourceMaterialId === 'pool-cement');
  const gravelRow = std.find((m) => m.sourceMaterialId === 'pool-gravel');
  const rebarRow = std.find((m) => m.materialName === 'Rebars');

  assert.equal(sandRow?.materialName, 'Sand');
  assert.equal(cementRow?.materialName, 'Cement');
  assert.equal(gravelRow?.materialName, 'Gravel');
  assert.equal(gravelRow?.unit, 'cu.m');
  assert.equal(rebarRow?.sourceMaterialId, undefined);

  // Legacy saved rows that still hold "Washed Sand" resolve & sync cleanly to "Sand"
  const legacyRow = {
    id: 'wmat-legacy-sand',
    foundationId: 'PF-0',
    sourceMaterialId: 'pool-sand',
    materialName: 'Washed Sand',
    unit: 'bags',
    estimatedRequiredQty: 120,
    stockyardQty: 0,
    siteQty: 0,
  };
  assert.equal(resolveWeeklyMaterialDisplayName(legacyRow, pool), 'Sand');

  const synced = syncFoundationMaterialItemsWithCentralPool([legacyRow], pool);
  assert.equal(synced[0].materialName, 'Sand');
  assert.equal(synced[0].sourceMaterialId, 'pool-sand');

  // allocateMaterialFromCentralPool also updates materialName from matched central pool item
  const allocated = allocateMaterialFromCentralPool(
    [legacyRow],
    pool,
    'wmat-legacy-sand'
  );
  assert.equal(allocated.status, 'filled');
  assert.equal(allocated.items[0].materialName, 'Sand');
  assert.equal(allocated.items[0].siteQty, 120);
});

test('Log Hauling Progress helpers compute Site -> Stockyard percentages, remaining logs, summaries, and carry-over', () => {
  const empty = createEmptyWeeklyLogHaulingItem();
  assert.equal(empty.unit, 'logs');
  assert.equal(empty.felledSiteQty, 0);
  assert.equal(empty.hauledToStockyardQty, 0);

  assert.equal(computeLogHaulingPct(0, 10), 0);
  assert.equal(computeLogHaulingPct(40, 0), 0);
  assert.equal(computeLogHaulingPct(40, 25), 62.5);
  assert.equal(computeLogHaulingPct(20, 20), 100);

  assert.equal(computeLogRemainingOnSiteQty(40, 25), 15);
  assert.equal(computeLogRemainingOnSiteQty(20, 24), 0);

  const rawItems = [
    empty,
    {
      id: 'log-1',
      location: 'PF-0',
      logDescription: '  Hardwood Logs  ',
      unit: 'logs',
      felledSiteQty: 40,
      hauledToStockyardQty: 25,
      remarks: '  Winch hauling active  ',
    },
    {
      id: 'log-2',
      location: 'Access Trail',
      logDescription: 'Assorted Felled Logs',
      unit: 'logs',
      felledSiteQty: 20,
      hauledToStockyardQty: 20,
      remarks: '',
    },
  ];

  const normalized = normalizeWeeklyLogHaulingItems(rawItems);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].logDescription, 'Hardwood Logs');
  assert.equal(normalized[0].remarks, 'Winch hauling active');

  const summary = computeWeeklyLogHaulingSummary(rawItems);
  assert.equal(summary.itemCount, 2);
  assert.equal(summary.totalFelledSiteQty, 60);
  assert.equal(summary.totalHauledToStockyardQty, 45);
  assert.equal(summary.totalRemainingOnSiteQty, 15);
  assert.equal(summary.overallHaulingPct, 75);

  const week1Report = {
    id: 'wk-1',
    weekNumber: 1,
    weekStartDate: '2026-12-07',
    weekEndDate: '2026-12-12',
    activities: [],
    documentationItems: [],
    logHaulingItems: normalized,
    showLogHaulingOnPrint: true,
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
  };

  const preceding = findPrecedingWeeklyReportWithLogHauling([week1Report], {
    beforeWeekNumber: 2,
  });
  assert.equal(preceding?.id, 'wk-1');

  const cloned = cloneWeeklyReportLogHaulingConfiguration(week1Report);
  assert.equal(cloned.sourceWeekNumber, 1);
  assert.equal(cloned.logHaulingItems.length, 2);
  assert.notEqual(cloned.logHaulingItems[0].id, 'log-1');
  assert.equal(cloned.logHaulingItems[0].hauledToStockyardQty, 25);

  const nextDraft = createDefaultWeeklyReportDraft({
    preparedBy: 'Engr. Test',
    weeklyReports: [week1Report],
    lastUpdated: '2026-12-12',
  });
  assert.equal(nextDraft.weekNumber, 2);
  assert.equal(nextDraft.logHaulingItems?.length, 2);
  assert.equal(nextDraft.logHaulingItems?.[0].logDescription, 'Hardwood Logs');
});

test('per-day weekly delay helpers support multiple delays per day, chronological grouping, week day generation, and single-day imports', () => {
  const delays = [
    {
      id: 'del-wed-1',
      date: '2026-12-09',
      location: 'I-A1',
      category: 'Equipment' as const,
      description: 'Concrete vibrator belt snapped',
      impact: '2 hours lost',
    },
    {
      id: 'del-mon-1',
      date: '2026-12-07',
      location: 'PF-0',
      category: 'Weather' as const,
      description: 'Morning monsoon rain halted excavation',
      impact: '3 hours lost',
    },
    {
      id: 'del-undated',
      date: '',
      location: '',
      category: 'Permit / Client / ROW' as const,
      description: 'Awaiting barangay road pass renewal',
    },
    {
      id: 'del-mon-2',
      date: '2026-12-07',
      location: 'Access Trail',
      category: 'Site Access / Logistics' as const,
      description: 'Muddy slope delayed gravel hauling truck',
      impact: '2 trips deferred',
    },
  ];

  // Groups chronologically with multiple delays preserved in order per day and undated last
  const grouped = groupWeeklyDelaysByDate(delays);
  assert.deepEqual(
    grouped.map((g) => ({
      date: g.date,
      ids: g.items.map((i) => i.id),
    })),
    [
      { date: '2026-12-07', ids: ['del-mon-1', 'del-mon-2'] },
      { date: '2026-12-09', ids: ['del-wed-1'] },
      { date: '', ids: ['del-undated'] },
    ]
  );

  // Next delay date advances +1 past latest dated delay, or starts at weekStartDate when empty
  assert.equal(getNextWeeklyDelayDate([], '2026-12-07'), '2026-12-07');
  assert.equal(getNextWeeklyDelayDate(delays, '2026-12-07'), '2026-12-10');

  // Missing week delay day dates skip dates already present
  assert.deepEqual(
    buildWeekDelayDayDates('2026-12-07', '2026-12-12', {
      existingDelays: delays,
    }),
    ['2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12']
  );

  // Single-day daily log delay import returns multiple delays from that specific date only
  const logs: DailyActivityLogEntry[] = [
    {
      id: 'dl-mon',
      date: '2026-12-07',
      dayNumber: 10,
      weather: 'Heavy Rain',
      activitiesSummary: 'Excavation',
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 6,
      totalManHours: 48,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      delayItems: [
        {
          id: 'dl-d1',
          description: 'Morning monsoon rain halted excavation',
          impact: '3 hours lost',
        },
        {
          id: 'dl-d2',
          description: 'Generator failed to start during afternoon dewatering',
          impact: '1.5 hours lost',
          remarks: 'Replaced spark plug',
        },
      ],
      issuesOrDelays: '',
    },
    {
      id: 'dl-tue',
      date: '2026-12-08',
      dayNumber: 11,
      weather: 'Sunny',
      activitiesSummary: 'Rebar',
      foundationsWorked: ['I-A1'],
      workers: [],
      totalWorkers: 6,
      totalManHours: 48,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: 'Late cement delivery from hardware supplier',
    },
  ];

  const monDelays = collectDelaysForDateFromDailyLogs(logs, '2026-12-07');
  assert.equal(monDelays.matchedLogCount, 1);
  assert.equal(monDelays.delayItems.length, 2);
  assert.equal(monDelays.delayItems[1].category, 'Equipment');

  // Merging single-day import deduplicates existing Mon delay, adds the 2nd Mon delay,
  // and keeps an empty Tue day placeholder intact
  const tuePlaceholder = createEmptyWeeklyDelay('2026-12-08', '', 'Weather');
  const merged = mergeImportedWeeklyDelays(
    [...delays, tuePlaceholder],
    monDelays.delayItems
  );
  assert.equal(merged.addedCount, 1);
  const mergedGroups = groupWeeklyDelaysByDate(merged.merged);
  assert.deepEqual(
    mergedGroups.map((g) => ({ date: g.date, count: g.items.length })),
    [
      { date: '2026-12-07', count: 3 },
      { date: '2026-12-08', count: 1 },
      { date: '2026-12-09', count: 1 },
      { date: '', count: 1 },
    ]
  );
});






