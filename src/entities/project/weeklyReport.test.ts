import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustWeekDatesOnEndChange,
  adjustWeekDatesOnStartChange,
  adjustWeekDatesOnStartDayChange,
  buildFoundationStandardMaterials,
  collectWeeklyEntriesFromDailyLogs,
  computeMaterialDeliveryPct,
  computeWeeklyActivityStats,
  computeWeeklyMaterialDeliverySummary,
  createDefaultWeeklyReportDraft,
  formatMaterialDeliveryPct,
  formatWeekRangeLabel,
  getDefaultWeekBounds,
  getNextWeeklyReportNumber,
  getSaturdayOfWeek,
  getWeekMaxEndDate,
  groupWeeklyMaterialsByFoundation,
  sortWeeklyReportsNewestFirst,
  validateWeeklyReportDraft,
} from './weeklyReport';
import type { DailyActivityLogEntry, WeeklyProgressReportEntry } from './types';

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
    completed: 2,
    ongoing: 1,
    pending: 0,
    delayed: 1,
    completionPct: 50,
  });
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
    totalEstimatedRequired: 1000,
    totalStockyardQty: 250,
    totalSiteQty: 500,
    overallDeliveryPct: 50,
  });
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



