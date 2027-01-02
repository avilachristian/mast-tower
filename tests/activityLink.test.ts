import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectSharedDailyActivitiesForWeeklyRange,
  collectSharedWeeklyActivitiesForDailyDate,
  syncDailyLogActivitiesToWeeklyReports,
  syncWeeklyReportActivitiesToDailyLogs,
} from '../src/entities/project/activityLink';
import {
  collectWeeklyEntriesFromDailyLogs,
  mergeImportedWeeklyActivities,
} from '../src/entities/project/weeklyReport';
import type {
  DailyActivityLogEntry,
  WeeklyProgressReportEntry,
} from '../src/entities/project/types';

function makeDailyLog(
  overrides: Partial<DailyActivityLogEntry> = {}
): DailyActivityLogEntry {
  return {
    id: 'log-1',
    date: '2026-12-02',
    dayNumber: 1,
    projectName: 'Site Alpha',
    location: 'Ridge A',
    weather: 'Sunny',
    weatherNotes: '',
    preparedBy: 'Engr. Cruz',
    activitiesSummary: '',
    activities: [],
    foundationsWorked: ['PF-0'],
    workers: [],
    totalWorkers: 0,
    totalManHours: 0,
    cementUsedBags: 0,
    sandUsedBags: 0,
    gravelUsedBags: 0,
    issuesOrDelays: '',
    ...overrides,
  };
}

function makeWeeklyReport(
  overrides: Partial<WeeklyProgressReportEntry> = {}
): WeeklyProgressReportEntry {
  return {
    id: 'wk-1',
    weekNumber: 1,
    weekStartDay: 1,
    weekStartDate: '2026-11-30',
    weekEndDate: '2026-12-05',
    extendToSunday: false,
    activities: [],
    documentationItems: [],
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

test('links Daily Log shared activities to Weekly Report and excludes daily_only', () => {
  const daily = makeDailyLog({
    activities: [
      {
        id: 'd-shared',
        description: 'Excavation of PF-0 footing pit',
        foundationId: 'PF-0',
        status: 'Completed',
        remarks: 'Depth verified',
        planDate: '2026-12-01',
        pctComplete: 100,
      },
      {
        id: 'd-only',
        shareScope: 'daily_only',
        description: 'Internal toolbox housekeeping',
        foundationId: 'Sitewide',
        status: 'Completed',
      },
      {
        id: 'd-empty',
        description: '   ',
        foundationId: '',
        status: 'Pending',
      },
    ],
  });
  const weekly = makeWeeklyReport();

  const synced = syncDailyLogActivitiesToWeeklyReports([daily], [weekly], {
    targetLogId: daily.id,
  });

  assert.equal(synced.weeklyReports[0].activities.length, 1);
  const wAct = synced.weeklyReports[0].activities[0];
  assert.equal(wAct.description, 'Excavation of PF-0 footing pit');
  assert.equal(wAct.location, 'PF-0');
  assert.equal(wAct.date, '2026-12-02');
  assert.equal(wAct.shareScope, 'shared');
  assert.ok(wAct.sharedActivityId);
  assert.equal(
    synced.dailyLogs[0].activities?.[0].sharedActivityId,
    wAct.sharedActivityId
  );
});

test('syncs edits from Weekly Report back to Daily Log while preserving DSR fields', () => {
  const sharedId = 'sact-100';
  const daily = makeDailyLog({
    activities: [
      {
        id: 'd-1',
        sharedActivityId: sharedId,
        shareScope: 'shared',
        date: '2026-12-02',
        foundationId: 'PF-0',
        description: 'Initial excavation',
        status: 'Ongoing',
        remarks: '50% complete',
        planDate: '2026-12-01',
        actualDate: '2026-12-02',
        pctComplete: 50,
        delayDays: 1,
      },
    ],
  });
  const weekly = makeWeeklyReport({
    activities: [
      {
        id: 'w-1',
        sharedActivityId: sharedId,
        shareScope: 'shared',
        date: '2026-12-02',
        location: 'PF-0',
        description: 'Completed excavation and trimmed walls',
        status: 'Completed',
        remarks: 'Ready for lean concrete',
      },
      {
        id: 'w-new',
        date: '2026-12-02',
        location: 'I-A1',
        description: 'Started anchor A1 layout',
        status: 'Ongoing',
        remarks: 'Surveying pins set',
      },
    ],
  });

  const synced = syncWeeklyReportActivitiesToDailyLogs([weekly], [daily], {
    targetReportId: weekly.id,
  });

  const dActs = synced.dailyLogs[0].activities ?? [];
  assert.equal(dActs.length, 2);
  assert.equal(dActs[0].description, 'Completed excavation and trimmed walls');
  assert.equal(dActs[0].status, 'Completed');
  assert.equal(dActs[0].remarks, 'Ready for lean concrete');
  // Daily-only DSR scheduling fields stay intact
  assert.equal(dActs[0].planDate, '2026-12-01');
  assert.equal(dActs[0].actualDate, '2026-12-02');
  assert.equal(dActs[0].pctComplete, 50);
  assert.equal(dActs[0].delayDays, 1);

  // Newly added Weekly activity for 2026-12-02 also appeared on the Daily Log with sharedActivityId
  assert.equal(dActs[1].description, 'Started anchor A1 layout');
  assert.equal(dActs[1].foundationId, 'I-A1');
  assert.ok(dActs[1].sharedActivityId);
  assert.equal(
    synced.weeklyReports[0].activities[1].sharedActivityId,
    dActs[1].sharedActivityId
  );
});

test('handles scope switching (daily_only, weekly_only) and shared deletion cleanly', () => {
  const daily = makeDailyLog({
    activities: [
      {
        id: 'd-1',
        sharedActivityId: 'sact-1',
        shareScope: 'shared',
        description: 'Keep shared',
        status: 'Completed',
      },
      {
        id: 'd-2',
        sharedActivityId: 'sact-2',
        shareScope: 'daily_only',
        description: 'Demoted to daily only',
        status: 'Completed',
      },
      {
        id: 'd-3',
        sharedActivityId: 'sact-3',
        shareScope: 'weekly_only',
        description: 'Moved to weekly only',
        status: 'Ongoing',
      },
    ],
  });
  const weekly = makeWeeklyReport({
    activities: [
      {
        id: 'w-1',
        sharedActivityId: 'sact-1',
        shareScope: 'shared',
        date: '2026-12-02',
        description: 'Keep shared',
        status: 'Completed',
      },
      {
        id: 'w-2',
        sharedActivityId: 'sact-2',
        shareScope: 'shared',
        date: '2026-12-02',
        description: 'Demoted to daily only',
        status: 'Completed',
      },
      {
        id: 'w-del',
        sharedActivityId: 'sact-removed',
        shareScope: 'shared',
        date: '2026-12-02',
        description: 'Deleted in daily',
        status: 'Pending',
      },
    ],
  });

  const synced = syncDailyLogActivitiesToWeeklyReports([daily], [weekly], {
    targetLogId: daily.id,
    removedSharedActivityIds: ['sact-removed'],
  });

  // Daily retains shared + daily_only; weekly_only moved to weekly report
  assert.deepEqual(
    synced.dailyLogs[0].activities?.map((a) => a.description),
    ['Keep shared', 'Demoted to daily only']
  );

  // Weekly retains shared + moved weekly_only; daily_only & deleted removed
  assert.deepEqual(
    synced.weeklyReports[0].activities.map((a) => [a.description, a.shareScope]),
    [
      ['Keep shared', 'shared'],
      ['Moved to weekly only', 'weekly_only'],
    ]
  );

  // Switching an item to weekly_only directly on Weekly Report strips it from Daily Log
  const backSynced = syncWeeklyReportActivitiesToDailyLogs(
    [
      {
        ...synced.weeklyReports[0],
        activities: [
          {
            ...synced.weeklyReports[0].activities[0],
            shareScope: 'weekly_only',
          },
          synced.weeklyReports[0].activities[1],
        ],
      },
    ],
    synced.dailyLogs,
    { targetReportId: weekly.id }
  );

  assert.deepEqual(
    backSynced.dailyLogs[0].activities?.map((a) => a.description),
    ['Demoted to daily only']
  );
});

test('collectors and mergeImportedWeeklyActivities preserve links and avoid duplicates', () => {
  const daily = makeDailyLog({
    activities: [
      { id: '1', sharedActivityId: 's1', description: 'Visible row', status: 'Completed' },
      { id: '2', shareScope: 'weekly_only', description: 'Hidden on daily', status: 'Ongoing' },
    ],
  });

  const weekly = makeWeeklyReport({
    activities: [
      {
        id: 'w1',
        sharedActivityId: 's1',
        shareScope: 'shared',
        date: '2026-12-02',
        location: 'PF-0',
        description: 'Visible row',
        status: 'Completed',
      },
      {
        id: 'w2',
        sharedActivityId: 's2',
        shareScope: 'weekly_only',
        date: '2026-12-02',
        description: 'Weekly only row',
        status: 'Ongoing',
      },
    ],
  });

  const pulledForDaily = collectSharedWeeklyActivitiesForDailyDate([weekly], '2026-12-02');
  assert.equal(pulledForDaily.length, 1);
  assert.equal(pulledForDaily[0].sharedActivityId, 's1');

  const pulledForWeekly = collectSharedDailyActivitiesForWeeklyRange(
    [daily],
    '2026-11-30',
    '2026-12-05',
    false
  );
  assert.equal(pulledForWeekly.length, 1);
  assert.equal(pulledForWeekly[0].sharedActivityId, 's1');

  const bundle = collectWeeklyEntriesFromDailyLogs([daily], '2026-11-30', '2026-12-05');
  assert.equal(bundle.activities.length, 1);
  assert.equal(bundle.activities[0].sharedActivityId, 's1');

  const merged = mergeImportedWeeklyActivities(
    [weekly.activities[0]],
    pulledForWeekly
  );
  assert.equal(merged.addedCount, 0);
  assert.equal(merged.merged.length, 1);
});
