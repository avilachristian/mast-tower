import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  createCleanLidarProject,
  createInitialLidarStationState,
  createSampleLidarProject,
  LIDAR_DESIGN_SPECS,
  normalizeLidarStationState,
} from './lidarBaseline';
import {
  buildLidarInspectionRows,
  buildLidarOverviewData,
  buildLidarWeeklySummaryNarrative,
  computeLidarMetrics,
  getLidarLocationOptions,
} from './lidarCalculations';
import { buildUnifiedMaterialsReportProjection } from './materialsTracking';
import { buildClientShowcaseDto } from './clientProjection';
import type { LidarFootingRecord, SavedProjectRecord } from './types';

test('clean lidar baseline initializes 9 footings and 6 weighted subsystems at 0%', () => {
  const proj = createCleanLidarProject();
  assert.equal(proj.projectType, 'lidar');
  assert.equal(proj.lidar?.footings.length, LIDAR_DESIGN_SPECS.totalFootings);
  assert.equal(proj.lidar?.subsystems.length, LIDAR_DESIGN_SPECS.totalSubsystems);

  const pvFootings = proj.lidar!.footings.filter((f) => f.role === 'pv_footing');
  assert.equal(pvFootings.length, 8);
  assert.equal(pvFootings[0].widthMm, 400);
  assert.equal(pvFootings[0].heightMm, 300);

  const plinth = proj.lidar!.footings.find((f) => f.id === 'LDR-PAD');
  assert.ok(plinth);
  assert.equal(plinth.widthMm, 600);
  assert.equal(plinth.lengthMm, 600);
  assert.equal(plinth.heightMm, 200);

  const metrics = computeLidarMetrics(proj);
  assert.equal(metrics.overallProgressPct, 0);
  assert.equal(metrics.completedFootings, 0);
  assert.equal(metrics.commissionedSubsystems, 0);
  assert.ok(Math.abs(metrics.totalConcreteCuM - (8 * 0.048 + 0.072)) < 0.002);
});

test('sample lidar project computes weighted civil and subsystem metrics accurately', () => {
  const sample = createSampleLidarProject();
  const { metrics } = buildLidarOverviewData(sample);
  assert.equal(metrics.totalFootings, 9);
  assert.equal(metrics.pvFootingsCompleted, 4);
  assert.equal(metrics.commissionedSubsystems, 1);
  assert.ok(metrics.overallProgressPct > 0 && metrics.overallProgressPct < 100);
  assert.equal(metrics.totalManDays, 8);
  assert.equal(metrics.totalManHours, 64);

  const narrative = buildLidarWeeklySummaryNarrative(sample);
  assert.ok(narrative.includes('PV LiDAR Station'));
  assert.ok(narrative.includes('COMPOUND-PAD'));
});

test('normalizeLidarStationState backfills missing footings or subsystems cleanly', () => {
  const seed = createInitialLidarStationState('clean');
  const { checklist: _omit, ...partialFooting } = seed.footings[0];
  void _omit;
  const normalized = normalizeLidarStationState({
    footings: [
      {
        ...partialFooting,
        status: 'completed',
      } as LidarFootingRecord,
    ],
    subsystems: [],
  });
  assert.equal(normalized.footings.length, 9);
  assert.equal(normalized.subsystems.length, 6);
  assert.equal(normalized.footings[0].status, 'completed');
  assert.equal(normalized.footings[0].checklist.curingAndBackfillDone, true);
});

test('lidar location options, inspection rows, materials projection, and client showcase DTO work cleanly', () => {
  const sample = createSampleLidarProject();
  const locs = getLidarLocationOptions(sample);
  assert.equal(locs.length, 1 + 9 + 6);
  assert.equal(locs[0].id, 'SITE');

  const padRows = buildLidarInspectionRows('footing', 'LDR-PAD', sample.lidar!.footings[8]);
  assert.equal(padRows.length, 5);
  assert.ok(padRows[2].description.includes('M12'));

  const rackRows = buildLidarInspectionRows('subsystem', 'PV-RACK', sample.lidar!.subsystems[3]);
  assert.equal(rackRows.length, 3);
  assert.ok(rackRows[0].planMeasurement.includes('4600'));

  const matProj = buildUnifiedMaterialsReportProjection(sample, 'active');
  assert.ok(matProj.centralBalances.length >= 9);

  const record: SavedProjectRecord = {
    id: 'lidar-test-1',
    createdAt: '2026-12-26T00:00:00Z',
    updatedAt: '2026-12-26T00:00:00Z',
    clientSettings: {
      enabled: true,
      featured: false,
      phaseMode: 'lidar',
      showPhotos: true,
      showReports: true,
      show3DModel: true,
    },
    state: sample,
  };
  const dto = buildClientShowcaseDto(record);
  assert.equal(dto.projectType, 'lidar');
  assert.equal(dto.settings.phaseMode, 'lidar');
  assert.equal(dto.settings.show3DModel, false);
  assert.equal(dto.lidarSummary?.footings.length, 9);
  assert.equal(dto.lidarSummary?.subsystems.length, 6);
});

test('supports 12-foundation single row and 2-row split layouts with state preservation', () => {
  const single12 = createCleanLidarProject('pv_12_single_row');
  const mSingle = computeLidarMetrics(single12);
  assert.equal(mSingle.layoutVariant, 'pv_12_single_row');
  assert.equal(mSingle.pvFootingsTotal, 12);
  assert.equal(mSingle.totalFootings, 13);
  const singlePad = single12.lidar!.footings.find((f) => f.id === 'LDR-PAD');
  assert.equal(singlePad?.xMm, 3000);

  const split12 = createCleanLidarProject('pv_12_split_two_row');
  const mSplit = computeLidarMetrics(split12);
  assert.equal(mSplit.layoutVariant, 'pv_12_split_two_row');
  assert.equal(mSplit.pvFootingsTotal, 12);
  assert.equal(mSplit.totalFootings, 13);
  // Row 2 has PV-F9..PV-F12 on left (x <= 2350) and LiDAR plinth beside them on right (x = 4300)
  const splitPad = split12.lidar!.footings.find((f) => f.id === 'LDR-PAD');
  const f9 = split12.lidar!.footings.find((f) => f.id === 'PV-F9');
  assert.ok(splitPad && f9);
  assert.equal(splitPad.xMm, 4300);
  assert.ok(splitPad.xMm > f9.xMm);

  // Switching layout preserves completion on existing shared footings
  const existing = createSampleLidarProject('pv_8');
  const switched = normalizeLidarStationState({
    ...existing.lidar,
    layoutVariant: 'pv_12_split_two_row',
  });
  assert.equal(switched.footings.length, 13);
  assert.equal(switched.footings.find((f) => f.id === 'PV-F1')?.status, 'completed');
  assert.equal(switched.footings.find((f) => f.id === 'PV-F9')?.status, 'not_started');
});
