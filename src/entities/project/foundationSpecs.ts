import type {
  FoundationCustomSpecs,
  FoundationSpec,
  FoundationType,
} from './types';

export const FOUNDATION_SPECS: Record<FoundationType, FoundationSpec> = {
  principal: {
    type: 'principal',
    label: 'Principal Foundation',
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.0,
    overburdenDepthM: 0.0,
    leanThicknessM: 0.05,
    structuralConcreteCuM: 4.0,
    leanConcreteCuM: 0.2,
    cementBags: 50,
    sandCuM: 2.1,
    sandBags: 76,
    gravelCuM: 4.2,
    gravelBags: 152,
    rebarM02Count: 40,
    rebarM02CutM: 3.0,
    rebarM26Count: 9,
    rebarM26CutM: 2.24,
    anchorSummary: 'M27 Bolt Frame (3×M27 Embedded Bolts, 1200mm, 400×400 Locating Plate)',
    guyElevationsM: [],
  },
  anchor_a: {
    type: 'anchor_a',
    label: 'Pull Anchor A',
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.4,
    overburdenDepthM: 0.6,
    leanThicknessM: 0.05,
    structuralConcreteCuM: 5.6,
    leanConcreteCuM: 0.2,
    cementBags: 70,
    sandCuM: 3.0,
    sandBags: 110,
    gravelCuM: 6.0,
    gravelBags: 220,
    rebarM02Count: 40,
    rebarM02CutM: 3.5,
    rebarM26Count: 9,
    rebarM26CutM: 3.04,
    anchorSummary: 'Dual Ø25mm Ground Anchor Rods (2500mm, +300mm above N.G.L.)',
    guyElevationsM: [67.5, 75.0, 82.5, 90.0],
  },
  anchor_b: {
    type: 'anchor_b',
    label: 'Pull Anchor B',
    lengthM: 2.0,
    widthM: 2.0,
    thicknessM: 1.0,
    overburdenDepthM: 1.0,
    leanThicknessM: 0.05,
    structuralConcreteCuM: 4.0,
    leanConcreteCuM: 0.2,
    cementBags: 50,
    sandCuM: 2.1,
    sandBags: 80,
    gravelCuM: 4.2,
    gravelBags: 160,
    rebarM02Count: 40,
    rebarM02CutM: 3.0,
    rebarM26Count: 9,
    rebarM26CutM: 2.24,
    anchorSummary: 'Dual Ø25mm Ground Anchor Rods (2500mm, +300mm above N.G.L.)',
    guyElevationsM: [37.5, 45.0, 52.5, 60.0, 97.5, 105.0, 111.0, 117.0],
  },
  anchor_c: {
    type: 'anchor_c',
    label: 'Pull Anchor C',
    lengthM: 1.5,
    widthM: 1.5,
    thicknessM: 0.7,
    overburdenDepthM: 1.3,
    leanThicknessM: 0.05,
    structuralConcreteCuM: 1.6,
    leanConcreteCuM: 0.12,
    cementBags: 21,
    sandCuM: 1.0,
    sandBags: 36,
    gravelCuM: 1.8,
    gravelBags: 65,
    rebarM02Count: 32,
    rebarM02CutM: 2.2,
    rebarM26Count: 4,
    rebarM26CutM: 1.64,
    anchorSummary: 'Dual Ø25mm Ground Anchor Rods (2500mm, +300mm above N.G.L.)',
    guyElevationsM: [7.5, 15.0, 22.5, 30.0],
  },
};

/** 4ft × 8ft (1.22m × 2.44m) phenolic boards required to shutter all 4 sides of a single pad. */
export const FOUNDATION_PHENOLIC_BOARDS: Record<FoundationType, number> = {
  principal: 4,
  anchor_a: 5,
  anchor_b: 4,
  anchor_c: 2,
};

export interface ResolvedFoundationSpec {
  type: FoundationType;
  label: string;
  lengthM: number;
  widthM: number;
  thicknessM: number;
  overburdenDepthM: number;
  leanThicknessM: number;
  concreteCoverMm: number;
  totalExcavationDepthM: number;
  structuralConcreteCuM: number;
  leanConcreteCuM: number;
  totalConcreteCuM: number;
  cementBags: number;
  sandBags: number;
  gravelBags: number;
  rebarM02Count: number;
  rebarM26Count: number;
  phenolicBoards: number;
  anchorSummary: string;
  hasCustomDimensions: boolean;
}

function finitePositive(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : fallback;
}

function finiteNonNegative(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;
}

/** Formats dimension in meters using 1 decimal when clean (e.g. 2.0), 2 decimals otherwise (e.g. 2.25). */
export function formatDimensionM(val: number): string {
  return Math.abs(val * 10 - Math.round(val * 10)) < 1e-6
    ? val.toFixed(1)
    : val.toFixed(2);
}

/** Formats volume in m³ using 1 decimal when clean (e.g. 4.0), 2 decimals otherwise (e.g. 6.75). */
export function formatConcreteCuM(val: number): string {
  return Math.abs(val * 10 - Math.round(val * 10)) < 1e-6
    ? val.toFixed(1)
    : val.toFixed(2);
}

/**
 * Resolves a foundation's effective dimensions, excavation depth, dynamic concrete
 * pour volumes (L × W × Depth), and scaled concrete material estimates from either
 * per-foundation overrides or baseline engineering defaults.
 */
export function resolveFoundationSpec(
  foundationType: FoundationType,
  custom?: FoundationCustomSpecs
): ResolvedFoundationSpec {
  const defaults = FOUNDATION_SPECS[foundationType];
  const lengthM = finitePositive(custom?.lengthM, defaults.lengthM);
  const widthM = finitePositive(custom?.widthM, defaults.widthM);
  const thicknessM = finitePositive(custom?.thicknessM, defaults.thicknessM);
  const overburdenDepthM = finiteNonNegative(
    custom?.overburdenDepthM,
    defaults.overburdenDepthM
  );
  const leanThicknessM = finiteNonNegative(
    custom?.leanThicknessM,
    defaults.leanThicknessM
  );
  const concreteCoverMm = finiteNonNegative(custom?.concreteCoverMm, 50);

  const structuralDimsChanged =
    Math.abs(lengthM - defaults.lengthM) > 1e-6 ||
    Math.abs(widthM - defaults.widthM) > 1e-6 ||
    Math.abs(thicknessM - defaults.thicknessM) > 1e-6;
  const leanDimsChanged =
    Math.abs(lengthM - defaults.lengthM) > 1e-6 ||
    Math.abs(widthM - defaults.widthM) > 1e-6 ||
    Math.abs(leanThicknessM - defaults.leanThicknessM) > 1e-6;
  const hasCustomDimensions =
    structuralDimsChanged ||
    leanDimsChanged ||
    Math.abs(overburdenDepthM - defaults.overburdenDepthM) > 1e-6;

  const structuralConcreteCuM = structuralDimsChanged
    ? Number((lengthM * widthM * thicknessM).toFixed(2))
    : defaults.structuralConcreteCuM;
  const leanConcreteCuM = leanDimsChanged
    ? Number((lengthM * widthM * leanThicknessM).toFixed(2))
    : defaults.leanConcreteCuM;
  const totalConcreteCuM = Number(
    (structuralConcreteCuM + leanConcreteCuM).toFixed(2)
  );
  const totalExcavationDepthM = Number(
    (overburdenDepthM + thicknessM + leanThicknessM).toFixed(3)
  );

  const totalDefaultsVol =
    defaults.structuralConcreteCuM + defaults.leanConcreteCuM;
  const volRatio = structuralDimsChanged
    ? defaults.structuralConcreteCuM > 0
      ? structuralConcreteCuM / defaults.structuralConcreteCuM
      : 1
    : totalDefaultsVol > 0
      ? totalConcreteCuM / totalDefaultsVol
      : 1;
  const concreteDimsChanged = structuralDimsChanged || leanDimsChanged;

  const isFiniteCustom = (v: number | undefined): v is number =>
    typeof v === 'number' && Number.isFinite(v);

  const cementBags = isFiniteCustom(custom?.cementBags)
    ? Math.round(finiteNonNegative(custom.cementBags, defaults.cementBags))
    : concreteDimsChanged
      ? Math.round(defaults.cementBags * volRatio)
      : defaults.cementBags;
  const sandBags = isFiniteCustom(custom?.sandBags)
    ? Math.round(finiteNonNegative(custom.sandBags, defaults.sandBags))
    : concreteDimsChanged
      ? Math.round(defaults.sandBags * volRatio)
      : defaults.sandBags;
  const gravelBags = isFiniteCustom(custom?.gravelBags)
    ? Math.round(finiteNonNegative(custom.gravelBags, defaults.gravelBags))
    : concreteDimsChanged
      ? Math.round(defaults.gravelBags * volRatio)
      : defaults.gravelBags;

  const rebarM02Count = Math.round(
    finiteNonNegative(custom?.rebarM02Count, defaults.rebarM02Count)
  );
  const rebarM26Count = Math.round(
    finiteNonNegative(custom?.rebarM26Count, defaults.rebarM26Count)
  );
  const phenolicBoards = Math.round(
    finiteNonNegative(
      custom?.phenolicBoards,
      FOUNDATION_PHENOLIC_BOARDS[foundationType]
    )
  );

  return {
    type: foundationType,
    label: defaults.label,
    lengthM,
    widthM,
    thicknessM,
    overburdenDepthM,
    leanThicknessM,
    concreteCoverMm,
    totalExcavationDepthM,
    structuralConcreteCuM,
    leanConcreteCuM,
    totalConcreteCuM,
    cementBags,
    sandBags,
    gravelBags,
    rebarM02Count,
    rebarM26Count,
    phenolicBoards,
    anchorSummary: custom?.towerAccessories?.trim() || defaults.anchorSummary,
    hasCustomDimensions,
  };
}
