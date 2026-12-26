import type { FoundationActivityInspectionRow } from './calculations';
import { STATUS_META } from './mast2Baseline';
import {
  LIDAR_FOOTING_STATUS_ORDER,
  LIDAR_LAYOUT_VARIANTS,
  LIDAR_SUBSYSTEM_STAGE_ORDER,
  LIDAR_SUBSYSTEM_STATUS_META,
  createInitialLidarStationState,
  getLidarInspectionItemsForTarget,
  normalizeLidarStationState,
  resolveLidarLayoutVariant,
} from './lidarBaseline';
import type {
  FoundationStatus,
  LidarFootingRecord,
  LidarLayoutVariant,
  LidarStationState,
  LidarSubsystemRecord,
  LidarSubsystemStatus,
  MastProjectState,
} from './types';

export function resolveLidarState(state: MastProjectState): LidarStationState {
  return state.lidar
    ? normalizeLidarStationState(state.lidar)
    : createInitialLidarStationState('clean');
}

export interface LidarMetrics {
  layoutVariant: LidarLayoutVariant;
  layoutLabel: string;
  overallProgressPct: number;
  civilProgressPct: number;
  subsystemProgressPct: number;
  totalFootings: number;
  pvFootingsCompleted: number;
  pvFootingsTotal: number;
  lidarPlinthCompleted: boolean;
  completedFootings: number;
  concretedOrBeyondFootings: number;
  totalSubsystems: number;
  commissionedSubsystems: number;
  erectedOrBeyondSubsystems: number;
  totalConcreteCuM: number;
  pouredConcreteCuM: number;
  totalManDays: number;
  totalManHours: number;
}

export interface LidarStageCountRow<TStatus extends string> {
  status: TStatus;
  label: string;
  color: string;
  count: number;
  pct: number;
  ids: string[];
}

export interface LidarOverviewData {
  lidar: LidarStationState;
  metrics: LidarMetrics;
  footingStageCounts: LidarStageCountRow<FoundationStatus>[];
  subsystemStageCounts: LidarStageCountRow<LidarSubsystemStatus>[];
}

function isConcretedOrBeyond(status: FoundationStatus): boolean {
  return status === 'concreted' || status === 'curing' || status === 'completed';
}

export function computeLidarMetrics(state: MastProjectState): LidarMetrics {
  const lidar = resolveLidarState(state);
  const layoutVariant = resolveLidarLayoutVariant(lidar.layoutVariant);
  const layoutLabel =
    LIDAR_LAYOUT_VARIANTS.find((v) => v.id === layoutVariant)?.shortLabel ??
    '8 PV (1 Row)';
  const footingCount = lidar.footings.length;

  const footingSum = lidar.footings.reduce(
    (sum, f) => sum + (STATUS_META[f.status]?.pct ?? 0),
    0
  );
  const civilProgressPct =
    footingCount > 0 ? Math.round(footingSum / footingCount) : 0;

  const subsystemWeightSum = lidar.subsystems.reduce(
    (sum, s) => sum + Math.max(1, s.weightPct || 1),
    0
  );
  const subsystemWeightedPct = lidar.subsystems.reduce(
    (sum, s) =>
      sum +
      (LIDAR_SUBSYSTEM_STATUS_META[s.status]?.pct ?? 0) *
        Math.max(1, s.weightPct || 1),
    0
  );
  const subsystemProgressPct =
    subsystemWeightSum > 0
      ? Math.round(subsystemWeightedPct / subsystemWeightSum)
      : 0;

  // 40% Civil Footings & Plinth + 60% Compound / Fence / Pole / PV / LiDAR Systems
  const overallProgressPct = Math.round(
    civilProgressPct * 0.4 + subsystemProgressPct * 0.6
  );

  const pvFootings = lidar.footings.filter((f) => f.role === 'pv_footing');
  const pvFootingsCompleted = pvFootings.filter(
    (f) => f.status === 'completed'
  ).length;
  const lidarPlinth = lidar.footings.find((f) => f.id === 'LDR-PAD');
  const lidarPlinthCompleted = lidarPlinth?.status === 'completed';

  const completedFootings = lidar.footings.filter(
    (f) => f.status === 'completed'
  ).length;
  const concretedOrBeyondFootings = lidar.footings.filter((f) =>
    isConcretedOrBeyond(f.status)
  ).length;

  const commissionedSubsystems = lidar.subsystems.filter(
    (s) => s.status === 'verified_commissioned'
  ).length;
  const erectedOrBeyondSubsystems = lidar.subsystems.filter(
    (s) =>
      s.status === 'erected_mounted' ||
      s.status === 'wired_torqued' ||
      s.status === 'verified_commissioned'
  ).length;

  const totalConcreteCuM = Number(
    lidar.footings.reduce((s, f) => s + f.concreteCuM, 0).toFixed(3)
  );
  const pouredConcreteCuM = Number(
    lidar.footings
      .filter((f) => isConcretedOrBeyond(f.status))
      .reduce((s, f) => s + f.concreteCuM, 0)
      .toFixed(3)
  );

  const totalManDays = (state.dailyLogs ?? []).reduce(
    (sum, log) =>
      sum +
      (log.workers ?? []).reduce((wSum, w) => wSum + (w.count || 0), 0),
    0
  );

  return {
    layoutVariant,
    layoutLabel,
    overallProgressPct,
    civilProgressPct,
    subsystemProgressPct,
    totalFootings: footingCount,
    pvFootingsCompleted,
    pvFootingsTotal: pvFootings.length,
    lidarPlinthCompleted,
    completedFootings,
    concretedOrBeyondFootings,
    totalSubsystems: lidar.subsystems.length,
    commissionedSubsystems,
    erectedOrBeyondSubsystems,
    totalConcreteCuM,
    pouredConcreteCuM,
    totalManDays,
    totalManHours: totalManDays * 8,
  };
}

export function buildLidarOverviewData(
  project: MastProjectState
): LidarOverviewData {
  const lidar = resolveLidarState(project);
  const metrics = computeLidarMetrics(project);

  const footingStageCounts: LidarStageCountRow<FoundationStatus>[] =
    LIDAR_FOOTING_STATUS_ORDER.map((status) => {
      const matched = lidar.footings.filter((f) => f.status === status);
      return {
        status,
        label: STATUS_META[status].label,
        color: STATUS_META[status].color,
        count: matched.length,
        pct:
          lidar.footings.length > 0
            ? Math.round((matched.length / lidar.footings.length) * 100)
            : 0,
        ids: matched.map((f) => f.id),
      };
    });

  const subsystemStageCounts: LidarStageCountRow<LidarSubsystemStatus>[] =
    LIDAR_SUBSYSTEM_STAGE_ORDER.map((status) => {
      const matched = lidar.subsystems.filter((s) => s.status === status);
      return {
        status,
        label: LIDAR_SUBSYSTEM_STATUS_META[status].label,
        color: LIDAR_SUBSYSTEM_STATUS_META[status].color,
        count: matched.length,
        pct:
          lidar.subsystems.length > 0
            ? Math.round((matched.length / lidar.subsystems.length) * 100)
            : 0,
        ids: matched.map((s) => s.id),
      };
    });

  return {
    lidar,
    metrics,
    footingStageCounts,
    subsystemStageCounts,
  };
}

export function getLidarLocationOptions(
  project?: Pick<MastProjectState, 'lidar'> | null
): Array<{ id: string; label: string }> {
  const lidar = project?.lidar
    ? normalizeLidarStationState(project.lidar)
    : createInitialLidarStationState('clean');

  return [
    {
      id: 'SITE',
      label: 'SITE — General Compound (6000×4000 mm)',
    },
    ...lidar.footings.map((f: LidarFootingRecord) => ({
      id: f.id,
      label: `${f.id} — ${f.name}`,
    })),
    ...lidar.subsystems.map((s: LidarSubsystemRecord) => ({
      id: s.id,
      label: `${s.id} — ${s.name}`,
    })),
  ];
}

export function buildLidarWeeklySummaryNarrative(
  project: MastProjectState
): string {
  const { metrics, lidar } = buildLidarOverviewData(project);
  const completedSys = lidar.subsystems
    .filter((s) => s.status === 'verified_commissioned')
    .map((s) => s.id);
  const activeSys = lidar.subsystems
    .filter(
      (s) =>
        s.status !== 'not_started' && s.status !== 'verified_commissioned'
    )
    .map((s) => `${s.id} (${LIDAR_SUBSYSTEM_STATUS_META[s.status].shortLabel})`);

  const parts: string[] = [
    `PV LiDAR Station overall progress stands at ${metrics.overallProgressPct}% (Civil Footings: ${metrics.civilProgressPct}%, Station Systems: ${metrics.subsystemProgressPct}%).`,
    `Concrete Footings: ${metrics.completedFootings}/${metrics.totalFootings} completed (${metrics.concretedOrBeyondFootings}/${metrics.totalFootings} poured, ${metrics.pouredConcreteCuM}/${metrics.totalConcreteCuM} cu.m).`,
  ];
  if (completedSys.length > 0) {
    parts.push(`Commissioned systems: ${completedSys.join(', ')}.`);
  }
  if (activeSys.length > 0) {
    parts.push(`Works in progress: ${activeSys.join(', ')}.`);
  }
  return parts.join(' ');
}

export function buildLidarInspectionRows(
  kind: 'footing' | 'subsystem',
  id: string,
  holder?: LidarFootingRecord | LidarSubsystemRecord
): FoundationActivityInspectionRow[] {
  const removed = new Set(holder?.removedInspectionKeys ?? []);
  const builtIn = getLidarInspectionItemsForTarget(kind, id)
    .filter((item) => !removed.has(item.key))
    .map((item) => ({
      key: item.key,
      description: item.label,
      planMeasurement: item.spec,
      isCustom: false,
    }));

  const custom = (holder?.customInspectionItems ?? []).map((item) => ({
    key: item.key,
    description: item.description,
    planMeasurement: item.planMeasurement,
    isCustom: true,
  }));

  return [...builtIn, ...custom].map((item) => {
    const entry = holder?.inspectionChecklist?.[item.key];
    return {
      key: item.key,
      description: entry?.description ?? item.description,
      planMeasurement: entry?.planMeasurement ?? item.planMeasurement,
      actualMeasurement: entry?.actualMeasurement ?? '',
      status: entry?.status ?? 'Pending',
      remarks: entry?.remarks ?? '',
      photoDataUrl: entry?.photoDataUrl,
      photoName: entry?.photoName,
      isCustom: item.isCustom,
    };
  });
}
