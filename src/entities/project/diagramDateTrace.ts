import { normalizeIsoDate } from './photoTakenDate';
import type {
  FoundationRecord,
  FoundationStageChecklist,
  FoundationStatus,
  GuyLayerRecord,
  GuyLayerStatus,
  GuySectorProgress,
  LidarFootingRecord,
  LidarSubsystemChecklist,
  LidarSubsystemRecord,
  LidarSubsystemStatus,
  MastProjectState,
  SectorId,
  TowerSectionChecklist,
  TowerSectionRecord,
  TowerSectionStatus,
  VerticalMastState,
} from './types';

export const FOUNDATION_STAGE_KEYS: readonly (keyof FoundationStageChecklist)[] = [
  'excavationVerified',
  'excavationInspectionDone',
  'leanConcretePoured',
  'rebarCageInstalled',
  'anchorHardwareAligned',
  'formworkBraced',
  'concretePoured',
  'curingStarted',
  'curingAndBackfillDone',
] as const;

export const TOWER_SECTION_STAGE_KEYS: readonly (keyof TowerSectionChecklist)[] = [
  'stagedAndVerified',
  'hoistedInPosition',
  'flangeBolted',
  'guyPlatesOrFixturesReady',
  'plumbedAndInspected',
] as const;

export const LIDAR_SUBSYSTEM_STAGE_KEYS: readonly (keyof LidarSubsystemChecklist)[] = [
  'materialStaged',
  'frameMounted',
  'torquedAligned',
  'wiredCommissioned',
] as const;

const GUY_SECTORS: readonly Exclude<SectorId, 'CENTER'>[] = ['I', 'II', 'III'] as const;

function deriveFoundationStatus(c: FoundationStageChecklist): FoundationStatus {
  if (c.curingAndBackfillDone && c.concretePoured) return 'completed';
  if (c.curingStarted && c.concretePoured) return 'curing';
  if (c.concretePoured) return 'concreted';
  if (c.formworkBraced) return 'formwork';
  if (c.rebarCageInstalled) return 'rebar_and_anchor';
  if (c.leanConcretePoured) return 'lean_concrete';
  if (c.excavationInspectionDone) return 'excavation_inspected';
  if (c.excavationVerified) return 'excavated';
  return 'not_started';
}

function deriveTowerSectionStatus(c: TowerSectionChecklist): TowerSectionStatus {
  if (c.plumbedAndInspected) return 'plumbed_verified';
  if (c.flangeBolted && c.guyPlatesOrFixturesReady) return 'bolted_torqued';
  if (c.hoistedInPosition) return 'hoisted';
  if (c.stagedAndVerified) return 'pre_assembled';
  return 'not_started';
}

function deriveGuyLayerStatus(
  sectors: Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>
): GuyLayerStatus {
  const list = [sectors.I, sectors.II, sectors.III];
  if (list.every((s) => s.tensioned)) return 'tensioned_verified';
  if (list.every((s) => s.terminated || s.tensioned)) return 'anchored';
  if (list.some((s) => s.pulled || s.terminated || s.tensioned)) return 'strands_pulled';
  return 'not_started';
}

function deriveLidarSubsystemStatus(c: LidarSubsystemChecklist): LidarSubsystemStatus {
  if (c.wiredCommissioned) return 'verified_commissioned';
  if (c.torquedAligned) return 'wired_torqued';
  if (c.frameMounted) return 'erected_mounted';
  if (c.materialStaged) return 'material_staged';
  return 'not_started';
}

function syncTracedVerticalMastFlags(vm: VerticalMastState): VerticalMastState {
  const s03 = vm.sections.find((s) => s.hasPlatform);
  const topSec = vm.sections.find((s) => s.hasLightningRod);
  return {
    ...vm,
    platformStatus:
      s03?.status === 'plumbed_verified'
        ? 'verified'
        : s03?.checklist.guyPlatesOrFixturesReady || s03?.status === 'bolted_torqued'
          ? 'installed'
          : 'not_started',
    lightningRodStatus:
      topSec?.status === 'plumbed_verified'
        ? 'verified'
        : topSec?.checklist.guyPlatesOrFixturesReady || topSec?.status === 'bolted_torqued'
          ? 'installed'
          : 'not_started',
  };
}

function cleanStageDatesMap<K extends string>(
  raw: Partial<Record<K, string>> | undefined
): Partial<Record<K, string>> | undefined {
  if (!raw) return undefined;
  const cleaned: Partial<Record<K, string>> = {};
  let hasEntry = false;
  for (const [k, v] of Object.entries(raw) as Array<[K, string | undefined]>) {
    const iso = normalizeIsoDate(v);
    if (iso) {
      cleaned[k] = iso;
      hasEntry = true;
    }
  }
  return hasEntry ? cleaned : undefined;
}

function hasOwn(obj: unknown, key: string): boolean {
  return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
}

/* -------------------------------------------------------------------------- */
/* Date Auto-Stamping & Milestone Sync Helpers                                */
/* -------------------------------------------------------------------------- */

export function stampFoundationStageDates(params: {
  nextChecklist: FoundationStageChecklist;
  prevStageDates?: Partial<Record<keyof FoundationStageChecklist, string>>;
  pourDate?: string;
  completedDate?: string;
  today: string;
}): {
  stageDates: Partial<Record<keyof FoundationStageChecklist, string>> | undefined;
  pourDate?: string;
  completedDate?: string;
} {
  const { nextChecklist, prevStageDates, today } = params;
  const nextDates: Partial<Record<keyof FoundationStageChecklist, string>> = {};
  const existingPour = normalizeIsoDate(params.pourDate);
  const existingCompleted = normalizeIsoDate(params.completedDate);

  for (const key of FOUNDATION_STAGE_KEYS) {
    if (!nextChecklist[key]) continue;
    if (key === 'concretePoured') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingPour || today;
    } else if (key === 'curingAndBackfillDone') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingCompleted || today;
    } else {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || today;
    }
  }

  const nextPourDate = nextChecklist.concretePoured
    ? nextDates.concretePoured || existingPour || today
    : existingPour || undefined;
  const nextCompletedDate = nextChecklist.curingAndBackfillDone
    ? nextDates.curingAndBackfillDone || existingCompleted || today
    : undefined;

  return {
    stageDates: cleanStageDatesMap(nextDates),
    pourDate: nextPourDate,
    completedDate: nextCompletedDate,
  };
}

export function syncFoundationDetailsWithStageDates<
  T extends Pick<FoundationRecord, 'checklist' | 'stageDates' | 'pourDate' | 'completedDate'>
>(prev: T, patch: NoInfer<Partial<T>>): T {
  const next = { ...prev, ...patch };
  const mergedStageDates: Partial<Record<keyof FoundationStageChecklist, string>> = {
    ...(prev.stageDates ?? {}),
    ...(patch.stageDates ?? {}),
  };

  const hasPourPatch = hasOwn(patch, 'pourDate');
  const hasStagePourPatch = hasOwn(patch.stageDates, 'concretePoured');
  if (hasPourPatch && !hasStagePourPatch) {
    const iso = normalizeIsoDate(patch.pourDate);
    next.pourDate = iso || undefined;
    if (iso) {
      mergedStageDates.concretePoured = iso;
    } else {
      delete mergedStageDates.concretePoured;
    }
  } else if (hasStagePourPatch && !hasPourPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.concretePoured);
    next.pourDate = iso || undefined;
  }

  const hasCompletedPatch = hasOwn(patch, 'completedDate');
  const hasStageCompletedPatch = hasOwn(patch.stageDates, 'curingAndBackfillDone');
  if (hasCompletedPatch && !hasStageCompletedPatch) {
    const iso = normalizeIsoDate(patch.completedDate);
    next.completedDate = iso || undefined;
    if (iso) {
      mergedStageDates.curingAndBackfillDone = iso;
    } else {
      delete mergedStageDates.curingAndBackfillDone;
    }
  } else if (hasStageCompletedPatch && !hasCompletedPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.curingAndBackfillDone);
    next.completedDate = iso || undefined;
  }

  next.stageDates = cleanStageDatesMap(mergedStageDates);
  return next;
}

export function stampTowerSectionStageDates(params: {
  nextChecklist: TowerSectionChecklist;
  prevStageDates?: Partial<Record<keyof TowerSectionChecklist, string>>;
  installedDate?: string;
  verifiedDate?: string;
  today: string;
}): {
  stageDates: Partial<Record<keyof TowerSectionChecklist, string>> | undefined;
  installedDate?: string;
  verifiedDate?: string;
} {
  const { nextChecklist, prevStageDates, today } = params;
  const nextDates: Partial<Record<keyof TowerSectionChecklist, string>> = {};
  const existingInstalled = normalizeIsoDate(params.installedDate);
  const existingVerified = normalizeIsoDate(params.verifiedDate);

  for (const key of TOWER_SECTION_STAGE_KEYS) {
    if (!nextChecklist[key]) continue;
    if (key === 'hoistedInPosition') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingInstalled || today;
    } else if (key === 'plumbedAndInspected') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingVerified || today;
    } else {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || today;
    }
  }

  const isInstalled = nextChecklist.hoistedInPosition || nextChecklist.plumbedAndInspected;
  const nextInstalledDate = isInstalled
    ? nextDates.hoistedInPosition || existingInstalled || today
    : undefined;
  const nextVerifiedDate = nextChecklist.plumbedAndInspected
    ? nextDates.plumbedAndInspected || existingVerified || today
    : undefined;

  return {
    stageDates: cleanStageDatesMap(nextDates),
    installedDate: nextInstalledDate,
    verifiedDate: nextVerifiedDate,
  };
}

export function syncSectionDetailsWithStageDates(
  prev: TowerSectionRecord,
  patch: Partial<TowerSectionRecord>
): TowerSectionRecord {
  const next: TowerSectionRecord = { ...prev, ...patch };
  const mergedStageDates: Partial<Record<keyof TowerSectionChecklist, string>> = {
    ...(prev.stageDates ?? {}),
    ...(patch.stageDates ?? {}),
  };

  const hasInstalledPatch = hasOwn(patch, 'installedDate');
  const hasStageInstalledPatch = hasOwn(patch.stageDates, 'hoistedInPosition');
  if (hasInstalledPatch && !hasStageInstalledPatch) {
    const iso = normalizeIsoDate(patch.installedDate);
    next.installedDate = iso || undefined;
    if (iso) {
      mergedStageDates.hoistedInPosition = iso;
    } else {
      delete mergedStageDates.hoistedInPosition;
    }
  } else if (hasStageInstalledPatch && !hasInstalledPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.hoistedInPosition);
    next.installedDate = iso || undefined;
  }

  const hasVerifiedPatch = hasOwn(patch, 'verifiedDate');
  const hasStageVerifiedPatch = hasOwn(patch.stageDates, 'plumbedAndInspected');
  if (hasVerifiedPatch && !hasStageVerifiedPatch) {
    const iso = normalizeIsoDate(patch.verifiedDate);
    next.verifiedDate = iso || undefined;
    if (iso) {
      mergedStageDates.plumbedAndInspected = iso;
    } else {
      delete mergedStageDates.plumbedAndInspected;
    }
  } else if (hasStageVerifiedPatch && !hasVerifiedPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.plumbedAndInspected);
    next.verifiedDate = iso || undefined;
  }

  next.stageDates = cleanStageDatesMap(mergedStageDates);
  return next;
}

export function stampGuyLayerDates(params: {
  nextSectors: Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;
  prevSectors?: Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;
  installedDate?: string;
  verifiedDate?: string;
  today: string;
}): {
  sectors: Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;
  installedDate?: string;
  verifiedDate?: string;
} {
  const { nextSectors, prevSectors, today } = params;
  const existingInstalled = normalizeIsoDate(params.installedDate);
  const existingVerified = normalizeIsoDate(params.verifiedDate);

  const stampedSectors = {} as Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;
  const installedDates: string[] = [];
  const verifiedDates: string[] = [];

  for (const sectorId of GUY_SECTORS) {
    const curr = nextSectors[sectorId];
    const prev = prevSectors?.[sectorId];
    const pulled = Boolean(curr.pulled || curr.terminated || curr.tensioned);
    const terminated = Boolean(curr.terminated || curr.tensioned);
    const tensioned = Boolean(curr.tensioned);

    const pulledDate = pulled
      ? normalizeIsoDate(curr.pulledDate) ||
        normalizeIsoDate(prev?.pulledDate) ||
        existingInstalled ||
        today
      : undefined;
    const terminatedDate = terminated
      ? normalizeIsoDate(curr.terminatedDate) ||
        normalizeIsoDate(prev?.terminatedDate) ||
        pulledDate ||
        existingInstalled ||
        today
      : undefined;
    const tensionedDate = tensioned
      ? normalizeIsoDate(curr.tensionedDate) ||
        normalizeIsoDate(prev?.tensionedDate) ||
        existingVerified ||
        today
      : undefined;

    if (terminatedDate) installedDates.push(terminatedDate);
    else if (pulledDate) installedDates.push(pulledDate);
    if (tensionedDate) verifiedDates.push(tensionedDate);

    stampedSectors[sectorId] = {
      ...curr,
      pulled,
      terminated,
      tensioned,
      pulledDate,
      terminatedDate,
      tensionedDate,
    };
  }

  const derivedStatus = deriveGuyLayerStatus(stampedSectors);
  const nextInstalledDate =
    derivedStatus !== 'not_started'
      ? existingInstalled || installedDates.sort()[installedDates.length - 1] || today
      : undefined;
  const nextVerifiedDate =
    derivedStatus === 'tensioned_verified'
      ? existingVerified || verifiedDates.sort()[verifiedDates.length - 1] || today
      : undefined;

  return {
    sectors: stampedSectors,
    installedDate: nextInstalledDate,
    verifiedDate: nextVerifiedDate,
  };
}

export function stampLidarSubsystemStageDates(params: {
  nextChecklist: LidarSubsystemChecklist;
  prevStageDates?: Partial<Record<keyof LidarSubsystemChecklist, string>>;
  installedDate?: string;
  verifiedDate?: string;
  today: string;
}): {
  stageDates: Partial<Record<keyof LidarSubsystemChecklist, string>> | undefined;
  installedDate?: string;
  verifiedDate?: string;
} {
  const { nextChecklist, prevStageDates, today } = params;
  const nextDates: Partial<Record<keyof LidarSubsystemChecklist, string>> = {};
  const existingInstalled = normalizeIsoDate(params.installedDate);
  const existingVerified = normalizeIsoDate(params.verifiedDate);

  for (const key of LIDAR_SUBSYSTEM_STAGE_KEYS) {
    if (!nextChecklist[key]) continue;
    if (key === 'frameMounted') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingInstalled || today;
    } else if (key === 'wiredCommissioned') {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || existingVerified || today;
    } else {
      nextDates[key] = normalizeIsoDate(prevStageDates?.[key]) || today;
    }
  }

  const derivedStatus = deriveLidarSubsystemStatus(nextChecklist);
  const nextInstalledDate =
    derivedStatus !== 'not_started'
      ? nextDates.frameMounted || existingInstalled || today
      : undefined;
  const nextVerifiedDate =
    derivedStatus === 'verified_commissioned'
      ? nextDates.wiredCommissioned || existingVerified || today
      : undefined;

  return {
    stageDates: cleanStageDatesMap(nextDates),
    installedDate: nextInstalledDate,
    verifiedDate: nextVerifiedDate,
  };
}

export function syncLidarSubsystemDetailsWithStageDates(
  prev: LidarSubsystemRecord,
  patch: Partial<LidarSubsystemRecord>
): LidarSubsystemRecord {
  const next: LidarSubsystemRecord = { ...prev, ...patch };
  const mergedStageDates: Partial<Record<keyof LidarSubsystemChecklist, string>> = {
    ...(prev.stageDates ?? {}),
    ...(patch.stageDates ?? {}),
  };

  const hasInstalledPatch = hasOwn(patch, 'installedDate');
  const hasStageInstalledPatch = hasOwn(patch.stageDates, 'frameMounted');
  if (hasInstalledPatch && !hasStageInstalledPatch) {
    const iso = normalizeIsoDate(patch.installedDate);
    next.installedDate = iso || undefined;
    if (iso) {
      mergedStageDates.frameMounted = iso;
    } else {
      delete mergedStageDates.frameMounted;
    }
  } else if (hasStageInstalledPatch && !hasInstalledPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.frameMounted);
    next.installedDate = iso || undefined;
  }

  const hasVerifiedPatch = hasOwn(patch, 'verifiedDate');
  const hasStageVerifiedPatch = hasOwn(patch.stageDates, 'wiredCommissioned');
  if (hasVerifiedPatch && !hasStageVerifiedPatch) {
    const iso = normalizeIsoDate(patch.verifiedDate);
    next.verifiedDate = iso || undefined;
    if (iso) {
      mergedStageDates.wiredCommissioned = iso;
    } else {
      delete mergedStageDates.wiredCommissioned;
    }
  } else if (hasStageVerifiedPatch && !hasVerifiedPatch) {
    const iso = normalizeIsoDate(patch.stageDates?.wiredCommissioned);
    next.verifiedDate = iso || undefined;
  }

  next.stageDates = cleanStageDatesMap(mergedStageDates);
  return next;
}

/* -------------------------------------------------------------------------- */
/* Historical "As-Of Date" Diagram Trace Reconstruction                       */
/* -------------------------------------------------------------------------- */

interface RankedStageStep<K extends string> {
  key: K;
  rank: number;
  fallbackDate?: string;
}

interface EvaluatedChecklist<K extends string> {
  checklist: Record<K, boolean>;
  undatedCheckedCount: number;
  datedCheckedCount: number;
}

function evaluateSequentialChecklistAsOf<K extends string>(
  steps: readonly RankedStageStep<K>[],
  checklist: Partial<Record<K, boolean>>,
  stageDates: Partial<Record<K, string>> | undefined,
  traceDateIso: string
): EvaluatedChecklist<K> {
  const result = { ...checklist } as Record<K, boolean>;
  let undatedCheckedCount = 0;
  let datedCheckedCount = 0;
  let futureBlockedRank: number | null = null;

  for (const step of steps) {
    const isChecked = Boolean(checklist[step.key]);
    if (!isChecked) {
      result[step.key] = false;
      continue;
    }

    const effDate =
      normalizeIsoDate(stageDates?.[step.key]) || normalizeIsoDate(step.fallbackDate);

    if (effDate) {
      datedCheckedCount += 1;
      if (effDate > traceDateIso) {
        result[step.key] = false;
        if (futureBlockedRank === null || step.rank < futureBlockedRank) {
          futureBlockedRank = step.rank;
        }
      } else {
        result[step.key] = true;
      }
      continue;
    }

    undatedCheckedCount += 1;
    if (futureBlockedRank !== null && step.rank > futureBlockedRank) {
      result[step.key] = false;
    } else {
      result[step.key] = true;
    }
  }

  return {
    checklist: result,
    undatedCheckedCount,
    datedCheckedCount,
  };
}

function buildFoundationSteps(f: {
  pourDate?: string;
  completedDate?: string;
}): readonly RankedStageStep<keyof FoundationStageChecklist>[] {
  return [
    { key: 'excavationVerified', rank: 1 },
    { key: 'excavationInspectionDone', rank: 2 },
    { key: 'leanConcretePoured', rank: 3 },
    { key: 'rebarCageInstalled', rank: 4 },
    { key: 'formworkBraced', rank: 5 },
    { key: 'anchorHardwareAligned', rank: 5 },
    { key: 'concretePoured', rank: 6, fallbackDate: f.pourDate },
    { key: 'curingStarted', rank: 7 },
    { key: 'curingAndBackfillDone', rank: 8, fallbackDate: f.completedDate },
  ];
}

export function traceFoundationAsOfDate(
  f: FoundationRecord,
  traceDateIso: string
): { record: FoundationRecord; undatedCheckedCount: number; datedCheckedCount: number } {
  const { checklist, undatedCheckedCount, datedCheckedCount } =
    evaluateSequentialChecklistAsOf(
      buildFoundationSteps(f),
      f.checklist,
      f.stageDates,
      traceDateIso
    );
  // Keep formworkBraced & anchorHardwareAligned synchronized if both existed before
  if (!checklist.formworkBraced) {
    checklist.anchorHardwareAligned = false;
  }
  const status = deriveFoundationStatus(checklist);
  const pourIso =
    normalizeIsoDate(f.stageDates?.concretePoured) || normalizeIsoDate(f.pourDate);
  const completedIso =
    normalizeIsoDate(f.stageDates?.curingAndBackfillDone) ||
    normalizeIsoDate(f.completedDate);

  return {
    record: {
      ...f,
      checklist,
      status,
      pourDate: checklist.concretePoured && (!pourIso || pourIso <= traceDateIso)
        ? pourIso || f.pourDate
        : undefined,
      completedDate:
        status === 'completed' && (!completedIso || completedIso <= traceDateIso)
          ? completedIso || f.completedDate
          : undefined,
    },
    undatedCheckedCount,
    datedCheckedCount,
  };
}

export function traceLidarFootingAsOfDate(
  f: LidarFootingRecord,
  traceDateIso: string
): { record: LidarFootingRecord; undatedCheckedCount: number; datedCheckedCount: number } {
  const { checklist, undatedCheckedCount, datedCheckedCount } =
    evaluateSequentialChecklistAsOf(
      buildFoundationSteps(f),
      f.checklist,
      f.stageDates,
      traceDateIso
    );
  if (!checklist.formworkBraced) {
    checklist.anchorHardwareAligned = false;
  }
  const status = deriveFoundationStatus(checklist);
  const pourIso =
    normalizeIsoDate(f.stageDates?.concretePoured) || normalizeIsoDate(f.pourDate);
  const completedIso =
    normalizeIsoDate(f.stageDates?.curingAndBackfillDone) ||
    normalizeIsoDate(f.completedDate);

  return {
    record: {
      ...f,
      checklist,
      status,
      pourDate: checklist.concretePoured && (!pourIso || pourIso <= traceDateIso)
        ? pourIso || f.pourDate
        : undefined,
      completedDate:
        status === 'completed' && (!completedIso || completedIso <= traceDateIso)
          ? completedIso || f.completedDate
          : undefined,
    },
    undatedCheckedCount,
    datedCheckedCount,
  };
}

export function traceTowerSectionAsOfDate(
  sec: TowerSectionRecord,
  traceDateIso: string
): { record: TowerSectionRecord; undatedCheckedCount: number; datedCheckedCount: number } {
  const steps: readonly RankedStageStep<keyof TowerSectionChecklist>[] = [
    { key: 'stagedAndVerified', rank: 1 },
    { key: 'hoistedInPosition', rank: 2, fallbackDate: sec.installedDate },
    { key: 'flangeBolted', rank: 3 },
    { key: 'guyPlatesOrFixturesReady', rank: 3 },
    { key: 'plumbedAndInspected', rank: 4, fallbackDate: sec.verifiedDate },
  ];
  const { checklist, undatedCheckedCount, datedCheckedCount } =
    evaluateSequentialChecklistAsOf(steps, sec.checklist, sec.stageDates, traceDateIso);
  const status = deriveTowerSectionStatus(checklist);
  const installedIso =
    normalizeIsoDate(sec.stageDates?.hoistedInPosition) ||
    normalizeIsoDate(sec.installedDate);
  const verifiedIso =
    normalizeIsoDate(sec.stageDates?.plumbedAndInspected) ||
    normalizeIsoDate(sec.verifiedDate);

  return {
    record: {
      ...sec,
      checklist,
      status,
      installedDate:
        (checklist.hoistedInPosition || checklist.plumbedAndInspected) &&
        (!installedIso || installedIso <= traceDateIso)
          ? installedIso || sec.installedDate
          : undefined,
      verifiedDate:
        status === 'plumbed_verified' && (!verifiedIso || verifiedIso <= traceDateIso)
          ? verifiedIso || sec.verifiedDate
          : undefined,
    },
    undatedCheckedCount,
    datedCheckedCount,
  };
}

export function traceGuyLayerAsOfDate(
  layer: GuyLayerRecord,
  traceDateIso: string
): { record: GuyLayerRecord; undatedCheckedCount: number; datedCheckedCount: number } {
  let undatedCheckedCount = 0;
  let datedCheckedCount = 0;
  const nextSectors = {} as Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;

  for (const sectorId of GUY_SECTORS) {
    const s = layer.sectors[sectorId];
    const pulledChecked = Boolean(s.pulled || s.terminated || s.tensioned);
    const terminatedChecked = Boolean(s.terminated || s.tensioned);
    const tensionedChecked = Boolean(s.tensioned);

    const pulledDate =
      normalizeIsoDate(s.pulledDate) || normalizeIsoDate(layer.installedDate);
    const terminatedDate =
      normalizeIsoDate(s.terminatedDate) || normalizeIsoDate(layer.installedDate);
    const tensionedDate =
      normalizeIsoDate(s.tensionedDate) || normalizeIsoDate(layer.verifiedDate);

    let futureBlocked = false;

    let tracedPulled = false;
    if (pulledChecked) {
      if (pulledDate) {
        datedCheckedCount += 1;
        if (pulledDate > traceDateIso) {
          futureBlocked = true;
        } else {
          tracedPulled = true;
        }
      } else {
        undatedCheckedCount += 1;
        tracedPulled = true;
      }
    }

    let tracedTerminated = false;
    if (terminatedChecked) {
      if (terminatedDate) {
        datedCheckedCount += 1;
        if (terminatedDate > traceDateIso) {
          futureBlocked = true;
        } else if (!futureBlocked) {
          tracedTerminated = true;
        }
      } else {
        undatedCheckedCount += 1;
        tracedTerminated = !futureBlocked;
      }
    }

    let tracedTensioned = false;
    if (tensionedChecked) {
      if (tensionedDate) {
        datedCheckedCount += 1;
        if (tensionedDate <= traceDateIso && !futureBlocked) {
          tracedTensioned = true;
        }
      } else {
        undatedCheckedCount += 1;
        tracedTensioned = !futureBlocked;
      }
    }

    nextSectors[sectorId] = {
      ...s,
      pulled: tracedPulled || tracedTerminated || tracedTensioned,
      terminated: tracedTerminated || tracedTensioned,
      tensioned: tracedTensioned,
    };
  }

  const status = deriveGuyLayerStatus(nextSectors);
  const installedIso = normalizeIsoDate(layer.installedDate);
  const verifiedIso = normalizeIsoDate(layer.verifiedDate);

  return {
    record: {
      ...layer,
      sectors: nextSectors,
      status,
      installedDate:
        status !== 'not_started' && (!installedIso || installedIso <= traceDateIso)
          ? layer.installedDate
          : undefined,
      verifiedDate:
        status === 'tensioned_verified' && (!verifiedIso || verifiedIso <= traceDateIso)
          ? layer.verifiedDate
          : undefined,
    },
    undatedCheckedCount,
    datedCheckedCount,
  };
}

export function traceLidarSubsystemAsOfDate(
  sub: LidarSubsystemRecord,
  traceDateIso: string
): { record: LidarSubsystemRecord; undatedCheckedCount: number; datedCheckedCount: number } {
  const steps: readonly RankedStageStep<keyof LidarSubsystemChecklist>[] = [
    {
      key: 'materialStaged',
      rank: 1,
      fallbackDate:
        !sub.checklist.frameMounted && sub.status === 'material_staged'
          ? sub.installedDate
          : undefined,
    },
    { key: 'frameMounted', rank: 2, fallbackDate: sub.installedDate },
    { key: 'torquedAligned', rank: 3 },
    { key: 'wiredCommissioned', rank: 4, fallbackDate: sub.verifiedDate },
  ];

  const { checklist, undatedCheckedCount, datedCheckedCount } =
    evaluateSequentialChecklistAsOf(steps, sub.checklist, sub.stageDates, traceDateIso);
  const status = deriveLidarSubsystemStatus(checklist);
  const installedIso =
    normalizeIsoDate(sub.stageDates?.frameMounted) ||
    normalizeIsoDate(sub.installedDate);
  const verifiedIso =
    normalizeIsoDate(sub.stageDates?.wiredCommissioned) ||
    normalizeIsoDate(sub.verifiedDate);

  return {
    record: {
      ...sub,
      checklist,
      status,
      installedDate:
        status !== 'not_started' && (!installedIso || installedIso <= traceDateIso)
          ? installedIso || sub.installedDate
          : undefined,
      verifiedDate:
        status === 'verified_commissioned' &&
        (!verifiedIso || verifiedIso <= traceDateIso)
          ? verifiedIso || sub.verifiedDate
          : undefined,
    },
    undatedCheckedCount,
    datedCheckedCount,
  };
}

export interface DiagramDateTraceSummary {
  traceDate: string;
  datedCheckedCount: number;
  undatedCheckedCount: number;
}

/**
 * Computes how many checked stages across the project have recorded dates vs
 * legacy checked stages without a date (so users know when to backfill stage dates).
 */
export function getDiagramTraceSummary(
  project: MastProjectState,
  traceDateIso?: string
): DiagramDateTraceSummary {
  const traceDate = normalizeIsoDate(traceDateIso);
  if (!traceDate) {
    return { traceDate: '', datedCheckedCount: 0, undatedCheckedCount: 0 };
  }

  let datedCheckedCount = 0;
  let undatedCheckedCount = 0;

  if (project.projectType === 'lidar' && project.lidar) {
    for (const f of project.lidar.footings) {
      const res = traceLidarFootingAsOfDate(f, traceDate);
      datedCheckedCount += res.datedCheckedCount;
      undatedCheckedCount += res.undatedCheckedCount;
    }
    for (const sub of project.lidar.subsystems) {
      const res = traceLidarSubsystemAsOfDate(sub, traceDate);
      datedCheckedCount += res.datedCheckedCount;
      undatedCheckedCount += res.undatedCheckedCount;
    }
  } else if (project.projectType === 'vertical_mast') {
    for (const sec of project.verticalMast?.sections ?? []) {
      const res = traceTowerSectionAsOfDate(sec, traceDate);
      datedCheckedCount += res.datedCheckedCount;
      undatedCheckedCount += res.undatedCheckedCount;
    }
    for (const layer of project.verticalMast?.guyLayers ?? []) {
      const res = traceGuyLayerAsOfDate(layer, traceDate);
      datedCheckedCount += res.datedCheckedCount;
      undatedCheckedCount += res.undatedCheckedCount;
    }
  } else {
    for (const f of project.foundations ?? []) {
      const res = traceFoundationAsOfDate(f, traceDate);
      datedCheckedCount += res.datedCheckedCount;
      undatedCheckedCount += res.undatedCheckedCount;
    }
  }

  return {
    traceDate,
    datedCheckedCount,
    undatedCheckedCount,
  };
}

/**
 * Reconstructs a `MastProjectState` snapshot showing structural foundation / mast / LiDAR
 * statuses accurately as of `traceDateIso` (YYYY-MM-DD).
 * Returns the original `project` unchanged if `traceDateIso` is empty or invalid.
 */
export function projectStateAsOfDate(
  project: MastProjectState,
  traceDateIso?: string | null
): MastProjectState {
  const traceDate = normalizeIsoDate(traceDateIso);
  if (!traceDate) return project;

  const foundations = (project.foundations ?? []).map(
    (f) => traceFoundationAsOfDate(f, traceDate).record
  );

  const verticalMast = project.verticalMast
    ? syncTracedVerticalMastFlags({
        ...project.verticalMast,
        sections: (project.verticalMast.sections ?? []).map(
          (sec) => traceTowerSectionAsOfDate(sec, traceDate).record
        ),
        guyLayers: (project.verticalMast.guyLayers ?? []).map(
          (layer) => traceGuyLayerAsOfDate(layer, traceDate).record
        ),
      })
    : undefined;

  const lidar = project.lidar
    ? {
        ...project.lidar,
        footings: (project.lidar.footings ?? []).map(
          (f) => traceLidarFootingAsOfDate(f, traceDate).record
        ),
        subsystems: (project.lidar.subsystems ?? []).map(
          (sub) => traceLidarSubsystemAsOfDate(sub, traceDate).record
        ),
      }
    : undefined;

  return {
    ...project,
    foundations,
    ...(verticalMast ? { verticalMast } : {}),
    ...(lidar ? { lidar } : {}),
  };
}
