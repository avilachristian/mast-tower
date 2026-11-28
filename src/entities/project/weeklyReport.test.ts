import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectWeeklyEntriesFromDailyLogs,
  computeWeeklyActivityStats,
  formatWeekRangeLabel,
  getDefaultWeekBounds,
  getNextWeeklyReportNumber,
  sortWeeklyReportsNewestFirst,
  validateWeeklyReportDraft,
} from './weeklyReport';
import type { DailyActivityLogEntry, WeeklyProgressReportEntry } from './types';

test('getDefaultWeekBounds returns Monday through Sunday for mid-week and Sunday dates', () => {
  // 2026-11-25 is a Wednesday
  assert.deepEqual(getDefaultWeekBounds('2026-11-25'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
  // 2026-11-29 is a Sunday -> should stay in the same Mon-Sun week
  assert.deepEqual(getDefaultWeekBounds('2026-11-29'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
  // 2026-11-23 is a Monday
  assert.deepEqual(getDefaultWeekBounds('2026-11-23'), {
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
});

test('getNextWeeklyReportNumber increments from highest existing week number', () => {
  assert.equal(getNextWeeklyReportNumber(undefined), 1);
  assert.equal(getNextWeeklyReportNumber([]), 1);
  const reports: WeeklyProgressReportEntry[] = [
    {
      id: 'w1',
      weekNumber: 2,
      weekStartDate: '2026-11-09',
      weekEndDate: '2026-11-15',
      activities: [],
      documentationItems: [],
      createdAt: '2026-11-15T00:00:00Z',
      updatedAt: '2026-11-15T00:00:00Z',
    },
    {
      id: 'w2',
      weekNumber: 5,
      weekStartDate: '2026-11-23',
      weekEndDate: '2026-11-29',
      activities: [],
      documentationItems: [],
      createdAt: '2026-11-29T00:00:00Z',
      updatedAt: '2026-11-29T00:00:00Z',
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
    { ...base, id: 'a', weekNumber: 1, weekStartDate: '2026-11-02', weekEndDate: '2026-11-08' },
    { ...base, id: 'b', weekNumber: 3, weekStartDate: '2026-11-16', weekEndDate: '2026-11-22' },
    { ...base, id: 'c', weekNumber: 2, weekStartDate: '2026-11-09', weekEndDate: '2026-11-15' },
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

test('collectWeeklyEntriesFromDailyLogs filters by inclusive date range and extracts activities & photos', () => {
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
      date: '2026-11-27',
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
  ];

  const imported = collectWeeklyEntriesFromDailyLogs(logs, '2026-11-23', '2026-11-29');
  assert.equal(imported.matchedLogCount, 2);
  assert.equal(imported.activities.length, 2);
  assert.equal(imported.activities[0].location, 'PF-0');
  assert.equal(imported.activities[0].description, 'Concrete pouring');
  assert.equal(imported.activities[1].location, 'I-A1');
  assert.equal(imported.activities[1].description, 'Backfilling I-A1 completed');
  assert.equal(imported.documentationItems.length, 1);
  assert.equal(imported.documentationItems[0].photoName, 'pour.jpg');
  assert.equal(imported.documentationItems[0].date, '2026-11-24');
});

test('validateWeeklyReportDraft rejects inverted dates and invalid week numbers', () => {
  assert.equal(
    validateWeeklyReportDraft({
      weekNumber: 1,
      weekStartDate: '2026-11-23',
      weekEndDate: '2026-11-29',
    }).valid,
    true
  );

  const inverted = validateWeeklyReportDraft({
    weekNumber: 1,
    weekStartDate: '2026-11-30',
    weekEndDate: '2026-11-23',
  });
  assert.equal(inverted.valid, false);
  assert.ok(inverted.errors.some((e) => e.includes('cannot be after')));

  const badWeek = validateWeeklyReportDraft({
    weekNumber: 0,
    weekStartDate: '2026-11-23',
    weekEndDate: '2026-11-29',
  });
  assert.equal(badWeek.valid, false);
});

test('formatWeekRangeLabel formats both start and end dates with weekdays', () => {
  const label = formatWeekRangeLabel('2026-11-23', '2026-11-29');
  assert.ok(label.includes('2026-11-23'));
  assert.ok(label.includes('2026-11-29'));
  assert.ok(label.includes('–'));
});
