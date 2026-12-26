import { createDefaultReportLogos } from '@/shared/assets/defaultLogos';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  checklistFromStatus,
  createInitialInventory,
} from './mast2Baseline';
import { DEFAULT_SAFETY_OFFICER_NAME } from './materialConstants';
import type {
  FoundationStatus,
  LidarFootingRecord,
  LidarLayoutVariant,
  LidarStationState,
  LidarSubsystemChecklist,
  LidarSubsystemId,
  LidarSubsystemRecord,
  LidarSubsystemStatus,
  MastProjectState,
  ProjectMaterialsTracking,
  WeeklyReportCentralMaterialPoolItem,
} from './types';

export const LIDAR_LAYOUT_VARIANTS: Array<{
  id: LidarLayoutVariant;
  label: string;
  shortLabel: string;
  pvCount: number;
  totalCount: number;
  description: string;
}> = [
  {
    id: 'pv_8',
    label: '8 PV Foundations (1 Row · 2×4)',
    shortLabel: '8 PV (1 Row)',
    pvCount: 8,
    totalCount: 9,
    description: 'Single array row of 8 PV footings (2×4) with LiDAR plinth centered in front.',
  },
  {
    id: 'pv_12_single_row',
    label: '12 PV Foundations (1 Row · 2×6)',
    shortLabel: '12 PV (1 Row)',
    pvCount: 12,
    totalCount: 13,
    description: 'Single wide row of 12 PV footings (2×6) with LiDAR plinth centered in front.',
  },
  {
    id: 'pv_12_split_two_row',
    label: '12 PV Foundations (2 Rows · 8 + 4)',
    shortLabel: '12 PV (2 Rows)',
    pvCount: 12,
    totalCount: 13,
    description: 'Row 1: 8 PV footings (2×4); Row 2: 4 PV footings (2×2) with LiDAR plinth beside Row 2.',
  },
];

export function resolveLidarLayoutVariant(
  variant?: LidarLayoutVariant | null
): LidarLayoutVariant {
  if (variant === 'pv_12_single_row' || variant === 'pv_12_split_two_row') {
    return variant;
  }
  return 'pv_8';
}

export const LIDAR_DESIGN_SPECS = {
  drawingRefs: [
    'PV LiDAR Layout - 20250226',
    'PV Mounting System & LiDAR Layout Diagram - 20250227',
  ],
  compoundLengthMm: 6000,
  compoundWidthMm: 4000,
  fenceHeightMm: 1800,
  cornerPoleHeightMm: 2800,
  pvArraySpanMm: 4600,
  pvSlopeLengthMm: 1900,
  pvFrontPostHeightMm: 400,
  pvRearPostHeightMm: 1000,
  pvBraceLengthMm: 800,
  pvFootingCount: 8,
  pvFootingCols: 4,
  pvFootingRows: 2,
  pvFootingSpacingXMm: 1300, // 3 spans of 1300 mm = 3900 mm c/c
  pvFootingSpacingZMm: 1150, // front-to-back row spacing
  pvFootingSizeMm: '400 × 400 × 300 mm',
  pvFootingBoltSpec: '2 × Ø12 Anchor Bolts (100 mm flange offset)',
  lidarPlinthSizeMm: '600 × 600 × 200 mm',
  lidarBodyHeightMm: 446,
  lidarFlangeOffsetMm: 100,
  totalFootings: 9, // 8 PV footings + 1 LiDAR plinth
  totalSubsystems: 6,
} as const;

export const LIDAR_SUBSYSTEM_STATUS_META: Record<
  LidarSubsystemStatus,
  {
    label: string;
    shortLabel: string;
    color: string;
    bgClass: string;
    textClass: string;
    pct: number;
  }
> = {
  not_started: {
    label: 'Pending / Not Started',
    shortLabel: 'Pending',
    color: '#94a3b8',
    bgClass: 'bg-slate-100 border-slate-300',
    textClass: 'text-slate-700',
    pct: 0,
  },
  material_staged: {
    label: '1. Material Staged',
    shortLabel: 'Staged',
    color: '#f59e0b',
    bgClass: 'bg-amber-50 border-amber-300',
    textClass: 'text-amber-800',
    pct: 25,
  },
  erected_mounted: {
    label: '2. Erected / Mounted',
    shortLabel: 'Mounted',
    color: '#06b6d4',
    bgClass: 'bg-cyan-50 border-cyan-400',
    textClass: 'text-cyan-800',
    pct: 55,
  },
  wired_torqued: {
    label: '3. Torqued / Wired',
    shortLabel: 'Torqued/Wired',
    color: '#3b82f6',
    bgClass: 'bg-blue-50 border-blue-400',
    textClass: 'text-blue-800',
    pct: 80,
  },
  verified_commissioned: {
    label: '4. Commissioned & Verified',
    shortLabel: 'Verified',
    color: '#10b981',
    bgClass: 'bg-emerald-50 border-emerald-400',
    textClass: 'text-emerald-800',
    pct: 100,
  },
};

export const LIDAR_SUBSYSTEM_STAGE_ORDER: LidarSubsystemStatus[] = [
  'not_started',
  'material_staged',
  'erected_mounted',
  'wired_torqued',
  'verified_commissioned',
];

export const LIDAR_FOOTING_STATUS_ORDER: FoundationStatus[] = [
  'not_started',
  'excavated',
  'excavation_inspected',
  'lean_concrete',
  'rebar_and_anchor',
  'formwork',
  'concreted',
  'curing',
  'completed',
];

export function emptyLidarSubsystemChecklist(): LidarSubsystemChecklist {
  return {
    materialStaged: false,
    frameMounted: false,
    torquedAligned: false,
    wiredCommissioned: false,
  };
}

export function lidarSubsystemChecklistFromStatus(
  status: LidarSubsystemStatus
): LidarSubsystemChecklist {
  switch (status) {
    case 'material_staged':
      return {
        materialStaged: true,
        frameMounted: false,
        torquedAligned: false,
        wiredCommissioned: false,
      };
    case 'erected_mounted':
      return {
        materialStaged: true,
        frameMounted: true,
        torquedAligned: false,
        wiredCommissioned: false,
      };
    case 'wired_torqued':
      return {
        materialStaged: true,
        frameMounted: true,
        torquedAligned: true,
        wiredCommissioned: false,
      };
    case 'verified_commissioned':
      return {
        materialStaged: true,
        frameMounted: true,
        torquedAligned: true,
        wiredCommissioned: true,
      };
    default:
      return emptyLidarSubsystemChecklist();
  }
}

export function deriveLidarSubsystemStatusFromChecklist(
  c: LidarSubsystemChecklist
): LidarSubsystemStatus {
  if (c.wiredCommissioned) return 'verified_commissioned';
  if (c.torquedAligned) return 'wired_torqued';
  if (c.frameMounted) return 'erected_mounted';
  if (c.materialStaged) return 'material_staged';
  return 'not_started';
}

export interface LidarSubsystemStepMeta {
  key: keyof LidarSubsystemChecklist;
  label: string;
  desc: string;
}

export function getLidarSubsystemChecklistSteps(
  id: LidarSubsystemId
): LidarSubsystemStepMeta[] {
  switch (id) {
    case 'COMPOUND-PAD':
      return [
        { key: 'materialStaged', label: 'Clearing & Grubbing', desc: '6000 × 4000 mm compound staked and cleared' },
        { key: 'frameMounted', label: 'Subgrade Compacted', desc: 'Gravel bedding placed and plate-compacted' },
        { key: 'torquedAligned', label: 'Drainage & Trim', desc: 'Perimeter crown and level checked' },
        { key: 'wiredCommissioned', label: 'Compound Pad Approved', desc: 'Final elevation and pad inspection signed off' },
      ];
    case 'FENCE-1800':
      return [
        { key: 'materialStaged', label: 'Posts & Mesh Delivered', desc: '1800 mm fence posts, spiked panels & gate staged' },
        { key: 'frameMounted', label: 'Fence Posts Concrete-Set', desc: '6000 × 4000 mm perimeter posts plumbed and grouted' },
        { key: 'torquedAligned', label: 'Spiked Panels & Gate Fitted', desc: 'Spiked top panels tensioned and gate hinged' },
        { key: 'wiredCommissioned', label: 'Lock & Earthing Bonded', desc: 'Gate padlock hardware and fence grounding verified' },
      ];
    case 'POLE-2800':
      return [
        { key: 'materialStaged', label: '2800 mm Pole & Rod Staged', desc: 'Corner steel mast pole and lightning finial staged' },
        { key: 'frameMounted', label: 'Pole Anchored & Plumbed', desc: 'Mounted rigidly on fence corner pier to 2800 mm peak' },
        { key: 'torquedAligned', label: 'Fasteners & Brackets Tight', desc: 'Telemetry bracket and flange bolts torqued' },
        { key: 'wiredCommissioned', label: 'Lightning Down-Conductor Tested', desc: 'Earth rod bonded and resistance < 5 Ω verified' },
      ];
    case 'PV-RACK':
      return [
        { key: 'materialStaged', label: 'Steel Struts & Rails Staged', desc: '4600 mm rails, 400/1000 mm legs, 800 mm braces ready' },
        { key: 'frameMounted', label: 'Leg Posts Anchored on PV-F1..F8', desc: 'Bolted to Ø12 footing anchors at 1300 × 1150 mm pitch' },
        { key: 'torquedAligned', label: '1900 mm Array Tilt & Braces Torqued', desc: 'Front 400 mm / rear 1000 mm tilt angle & diagonal braces torqued' },
        { key: 'wiredCommissioned', label: 'Frame Bonding & Final QA Passed', desc: 'Galvanized coating touched up and rack equipotential bonded' },
      ];
    case 'PV-PANELS':
      return [
        { key: 'materialStaged', label: '4× PV Modules Inspected', desc: 'Solar modules checked for micro-cracks & Voc on site' },
        { key: 'frameMounted', label: 'Panels Clamped to Rack', desc: '4 PV modules mid/end-clamped across 4600 × 1900 mm plane' },
        { key: 'torquedAligned', label: 'DC String Wiring & Conduit', desc: 'MC4 home-runs dressed in UV conduit with polarity check' },
        { key: 'wiredCommissioned', label: 'Array Output Tested', desc: 'Open-circuit voltage & charge controller input verified' },
      ];
    case 'LDR-UNIT':
    default:
      return [
        { key: 'materialStaged', label: 'LiDAR Unit & Cable Staged', desc: '446 mm LiDAR sensor, power enclosure & data cable verified' },
        { key: 'frameMounted', label: 'Mounted on 600×600 Plinth', desc: 'Secured on LDR-PAD with 100 mm flange bolts & leveled' },
        { key: 'torquedAligned', label: 'Power & Telemetry Terminated', desc: 'PV DC supply, surge arrestor, and modem/antenna connected' },
        { key: 'wiredCommissioned', label: 'LiDAR Laser & Data Live', desc: 'Enclosure sealed, diagnostics green, wind scan streaming' },
      ];
  }
}

export interface LidarInspectionStepDef {
  key: string;
  label: string;
  spec: string;
}

export function getLidarInspectionItemsForTarget(
  kind: 'footing' | 'subsystem',
  id: string
): LidarInspectionStepDef[] {
  if (kind === 'footing') {
    const isPlinth = id === 'LDR-PAD';
    return [
      {
        key: 'excavation',
        label: 'Footing Excavation & Layout Coordinates',
        spec: isPlinth
          ? '600 × 600 × 200 mm plinth centered cleanly in front of PV array'
          : '400 × 400 × 300 mm footing centered on 1300 × 1150 mm grid',
      },
      {
        key: 'bedding_formwork',
        label: 'Bedding Compaction & Formwork Bracing',
        spec: 'Firm subgrade, plumb side forms, oil-coated inner faces',
      },
      {
        key: 'rebar_bolts',
        label: isPlinth
          ? 'Rebar Cage & 4× M12 Corner Anchors'
          : 'Rebar Dowels & 2× Ø12 Anchor Bolts',
        spec: isPlinth
          ? '100 × 100 mm corner flange offset template, vertical threads protected'
          : '100 mm bolt spacing matching rack baseplate template',
      },
      {
        key: 'concrete_pour',
        label: 'Concrete Mix, Pour & Consolidation',
        spec: 'Class A / 3000 PSI structural concrete, rodded & vibrated void-free',
      },
      {
        key: 'curing_finish',
        label: 'Top Elevation Level, Chamfer & 7-Day Curing',
        spec: 'Flat trowel finish ±2 mm level tolerance, moist cured',
      },
    ];
  }

  switch (id as LidarSubsystemId) {
    case 'COMPOUND-PAD':
      return [
        { key: 'staking', label: '6000 × 4000 mm Boundary Staking', spec: 'Squareness & diagonal tolerance ≤ 15 mm' },
        { key: 'compaction', label: 'Subgrade & Gravel Compaction', spec: 'Clean crushed gravel pad free of soft pockets' },
        { key: 'drainage', label: 'Surface Drainage Slope', spec: 'Positive runoff away from LDR-PAD and PV footings' },
      ];
    case 'FENCE-1800':
      return [
        { key: 'alignment', label: 'Fence Post Alignment & Embedment', spec: '1800 mm above finished pad; posts plumbed ≤ 3 mm/m' },
        { key: 'spiked_panels', label: 'Security Mesh & Spiked Top', spec: 'No loose ties, anti-climb spikes secure along all 4 sides' },
        { key: 'gate_lock', label: 'Access Gate Swing & Latch', spec: 'Smooth clearance, heavy-duty latch & padlock fitted' },
      ];
    case 'POLE-2800':
      return [
        { key: 'verticality', label: 'Corner Pole Verticality & Anchor', spec: '2800 mm total height, plumbness ≤ 1/500' },
        { key: 'lightning', label: 'Lightning Finial & Earth Continuity', spec: 'Cu down-conductor bonded to earth pit < 5 Ω' },
      ];
    case 'PV-RACK':
      return [
        { key: 'dimensions', label: 'Rack Geometry & Post Heights', spec: '4600 mm span, 400 mm front / 1000 mm rear posts, 800 mm brace' },
        { key: 'torque', label: 'Baseplate & Purlin Bolt Torque', spec: 'Ø12 anchors and M10/M12 rail hardware torqued & witness-marked' },
        { key: 'coating', label: 'Hot-Dip Galvanizing & Cold-Galv Touchup', spec: 'Zero bare steel exposed on cut ends' },
      ];
    case 'PV-PANELS':
      return [
        { key: 'clamping', label: 'Module Clamping & 1900 mm Plane Alignment', spec: '4× modules flush without frame twist or shadow obstruction' },
        { key: 'wiring', label: 'MC4 Terminations & Polarity Check', spec: 'Measured string Voc matches datasheet polarity' },
        { key: 'bonding', label: 'Equipment Grounding Continuity', spec: 'All 4 PV frames lugged to station earth bar' },
      ];
    case 'LDR-UNIT':
    default:
      return [
        { key: 'plinth_mount', label: 'LiDAR Base Leveling on 600×600 Plinth', spec: '446 mm unit bolted on 4 corner feet; bubble level centered' },
        { key: 'enclosure', label: 'Power Box, Breakers & Surge Protection', spec: 'IP65 cabinet glands sealed; DC SPD & battery fuse labeled' },
        { key: 'commissioning', label: 'Live Telemetry & Clear Cone-of-Sight Check', spec: 'No fence/PV array obstruction inside LiDAR scan cone; data OK' },
      ];
  }
}

function buildPvFootingCoords(variant: LidarLayoutVariant): {
  pvFootings: Array<{
    id: string;
    name: string;
    rowLabel: string;
    colIndex: number;
    xMm: number;
    zMm: number;
  }>;
  lidarPad: { xMm: number; zMm: number };
} {
  if (variant === 'pv_12_single_row') {
    // 1 wide row of 6 columns × 2 post lines inside 6000 × 4000 mm enclosure
    const startX = 650;
    const stepX = 940; // 650 .. 5350 mm
    const rearZ = 900;
    const frontZ = rearZ + LIDAR_DESIGN_SPECS.pvFootingSpacingZMm; // 2050 mm
    const pvFootings = [];
    for (let c = 0; c < 6; c++) {
      pvFootings.push({
        id: `PV-F${c + 1}`,
        name: `PV Footing F${c + 1} (Rear Col ${c + 1})`,
        rowLabel: 'Row 1 · Rear (1000 mm Post)',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: rearZ,
      });
    }
    for (let c = 0; c < 6; c++) {
      pvFootings.push({
        id: `PV-F${c + 7}`,
        name: `PV Footing F${c + 7} (Front Col ${c + 1})`,
        rowLabel: 'Row 1 · Front (400 mm Post)',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: frontZ,
      });
    }
    return { pvFootings, lidarPad: { xMm: 3000, zMm: 3150 } };
  }

  if (variant === 'pv_12_split_two_row') {
    // Row 1: 8 footings (4 cols × 2 post lines), Row 2: 4 footings (2 cols × 2 post lines) on left + LiDAR beside Row 2 on right
    const startX = 1050;
    const stepX = LIDAR_DESIGN_SPECS.pvFootingSpacingXMm; // 1300 mm
    const pvFootings = [];
    for (let c = 0; c < 4; c++) {
      pvFootings.push({
        id: `PV-F${c + 1}`,
        name: `PV Footing F${c + 1} (Row 1 Rear Col ${c + 1})`,
        rowLabel: 'Row 1 · Rear',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: 620,
      });
    }
    for (let c = 0; c < 4; c++) {
      pvFootings.push({
        id: `PV-F${c + 5}`,
        name: `PV Footing F${c + 5} (Row 1 Front Col ${c + 1})`,
        rowLabel: 'Row 1 · Front',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: 1520,
      });
    }
    for (let c = 0; c < 2; c++) {
      pvFootings.push({
        id: `PV-F${c + 9}`,
        name: `PV Footing F${c + 9} (Row 2 Rear Col ${c + 1})`,
        rowLabel: 'Row 2 · Rear (4 Pads)',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: 2480,
      });
    }
    for (let c = 0; c < 2; c++) {
      pvFootings.push({
        id: `PV-F${c + 11}`,
        name: `PV Footing F${c + 11} (Row 2 Front Col ${c + 1})`,
        rowLabel: 'Row 2 · Front (4 Pads)',
        colIndex: c + 1,
        xMm: startX + c * stepX,
        zMm: 3380,
      });
    }
    return { pvFootings, lidarPad: { xMm: 4300, zMm: 2930 } };
  }

  // Default: 'pv_8' (2 post lines × 4 cols)
  const startX =
    (LIDAR_DESIGN_SPECS.compoundLengthMm -
      3 * LIDAR_DESIGN_SPECS.pvFootingSpacingXMm) /
    2; // 1050 mm
  const rearZ = 900;
  const frontZ = rearZ + LIDAR_DESIGN_SPECS.pvFootingSpacingZMm; // 2050 mm
  const pvFootings = [];

  for (let c = 0; c < 4; c++) {
    pvFootings.push({
      id: `PV-F${c + 1}`,
      name: `PV Footing F${c + 1} (Rear Col ${c + 1})`,
      rowLabel: 'Rear Row (1000 mm Post)',
      colIndex: c + 1,
      xMm: startX + c * LIDAR_DESIGN_SPECS.pvFootingSpacingXMm,
      zMm: rearZ,
    });
  }
  for (let c = 0; c < 4; c++) {
    pvFootings.push({
      id: `PV-F${c + 5}`,
      name: `PV Footing F${c + 5} (Front Col ${c + 1})`,
      rowLabel: 'Front Row (400 mm Post)',
      colIndex: c + 1,
      xMm: startX + c * LIDAR_DESIGN_SPECS.pvFootingSpacingXMm,
      zMm: frontZ,
    });
  }
  return { pvFootings, lidarPad: { xMm: 3000, zMm: 3150 } };
}

export function createInitialLidarStationState(
  preset: 'clean' | 'sample' = 'clean',
  variant: LidarLayoutVariant = 'pv_8'
): LidarStationState {
  const layoutVariant = resolveLidarLayoutVariant(variant);
  const sampleMode = preset === 'sample';
  const { pvFootings: pvCoords, lidarPad } = buildPvFootingCoords(layoutVariant);

  const footings: LidarFootingRecord[] = [
    ...pvCoords.map((pos, idx): LidarFootingRecord => {
      const status: FoundationStatus = !sampleMode
        ? 'not_started'
        : idx < 4
          ? 'completed'
          : idx < 6
            ? 'curing'
            : idx === 6
              ? 'rebar_and_anchor'
              : 'excavated';
      return {
        id: pos.id,
        code: pos.id,
        name: pos.name,
        role: 'pv_footing',
        rowLabel: pos.rowLabel,
        colIndex: pos.colIndex,
        xMm: pos.xMm,
        zMm: pos.zMm,
        widthMm: 400,
        lengthMm: 400,
        heightMm: 300,
        anchorSpec: LIDAR_DESIGN_SPECS.pvFootingBoltSpec,
        concreteCuM: 0.048,
        status,
        checklist: checklistFromStatus(status),
        pourDate:
          status === 'completed' || status === 'curing'
            ? '2026-12-10'
            : undefined,
        completedDate: status === 'completed' ? '2026-12-14' : undefined,
        notes:
          status === 'completed'
            ? '400×400×300 mm pad cured; Ø12 anchor bolts verified.'
            : '',
        photos: [],
      };
    }),
    {
      id: 'LDR-PAD',
      code: 'LDR-PAD',
      name: 'LiDAR Concrete Plinth (600×600×200)',
      role: 'lidar_plinth',
      rowLabel:
        layoutVariant === 'pv_12_split_two_row'
          ? 'Row 2 Side · LiDAR Plinth'
          : 'LiDAR Station Pad',
      colIndex: 0,
      xMm: lidarPad.xMm,
      zMm: lidarPad.zMm,
      widthMm: 600,
      lengthMm: 600,
      heightMm: 200,
      anchorSpec: '4 × M12 Corner Anchors (100×100 mm offset)',
      concreteCuM: 0.072,
      status: sampleMode ? 'concreted' : 'not_started',
      checklist: checklistFromStatus(sampleMode ? 'concreted' : 'not_started'),
      pourDate: sampleMode ? '2026-12-16' : undefined,
      notes: sampleMode ? '600×600×200 mm plinth poured and trowel leveled.' : '',
      photos: [],
    },
  ];

  const subsystems: LidarSubsystemRecord[] = [
    {
      id: 'COMPOUND-PAD',
      code: 'COMPOUND-PAD',
      name: 'Site Grading & Compound Pad',
      specSummary: 'Cleared, compacted gravel compound apron with perimeter drainage',
      dimensionsSummary: '6000 × 4000 mm',
      weightPct: 12,
      status: sampleMode ? 'verified_commissioned' : 'not_started',
      checklist: lidarSubsystemChecklistFromStatus(
        sampleMode ? 'verified_commissioned' : 'not_started'
      ),
      installedDate: sampleMode ? '2026-12-06' : undefined,
      verifiedDate: sampleMode ? '2026-12-08' : undefined,
      notes: sampleMode ? 'Compound pad graded and plate compacted.' : '',
      photos: [],
    },
    {
      id: 'FENCE-1800',
      code: 'FENCE-1800',
      name: 'Perimeter Security Fence & Gate',
      specSummary: 'Spiked galvanized security fence enclosure & lockable gate',
      dimensionsSummary: '6000 × 4000 × 1800 mm H',
      weightPct: 18,
      status: sampleMode ? 'erected_mounted' : 'not_started',
      checklist: lidarSubsystemChecklistFromStatus(
        sampleMode ? 'erected_mounted' : 'not_started'
      ),
      installedDate: sampleMode ? '2026-12-15' : undefined,
      notes: sampleMode ? 'Perimeter posts set; installing front access gate.' : '',
      photos: [],
    },
    {
      id: 'POLE-2800',
      code: 'POLE-2800',
      name: 'Corner Telemetry / Lightning Pole',
      specSummary: 'Corner mast extension with lightning finial & earth conductor',
      dimensionsSummary: '2800 mm Peak Height',
      weightPct: 10,
      status: sampleMode ? 'material_staged' : 'not_started',
      checklist: lidarSubsystemChecklistFromStatus(
        sampleMode ? 'material_staged' : 'not_started'
      ),
      notes: '',
      photos: [],
    },
    {
      id: 'PV-RACK',
      code: 'PV-RACK',
      name: 'PV Mounting Rack Structure',
      specSummary: 'Hot-dip galvanized steel racking (400/1000 mm legs + 800 mm brace)',
      dimensionsSummary:
        layoutVariant === 'pv_8'
          ? '4600 mm Span (8 Footings)'
          : layoutVariant === 'pv_12_single_row'
            ? '1 Row · 6-Bay Span (12 Footings)'
            : '2 Rows · Split 8+4 Layout (12 Footings)',
      weightPct: 22,
      status: sampleMode ? 'erected_mounted' : 'not_started',
      checklist: lidarSubsystemChecklistFromStatus(
        sampleMode ? 'erected_mounted' : 'not_started'
      ),
      installedDate: sampleMode ? '2026-12-17' : undefined,
      notes: sampleMode ? 'Rear row posts & rails trial-fitted onto PV-F1..F4.' : '',
      photos: [],
    },
    {
      id: 'PV-PANELS',
      code: 'PV-PANELS',
      name: 'Solar PV Array & Wiring',
      specSummary: 'PV solar modules clamped, MC4 strung & surge-protected',
      dimensionsSummary:
        layoutVariant === 'pv_8'
          ? '8-Footing Array Modules'
          : '12-Footing Expanded Array Modules',
      weightPct: 18,
      status: 'not_started',
      checklist: emptyLidarSubsystemChecklist(),
      notes: '',
      photos: [],
    },
    {
      id: 'LDR-UNIT',
      code: 'LDR-UNIT',
      name: 'LiDAR Sensor Unit & Commissioning',
      specSummary: 'Wind LiDAR unit, level mount, DC power cabinet & live scan test',
      dimensionsSummary: '446 mm Body on 600×600 Plinth',
      weightPct: 20,
      status: 'not_started',
      checklist: emptyLidarSubsystemChecklist(),
      notes: '',
      photos: [],
    },
  ];

  return { layoutVariant, footings, subsystems };
}

export function normalizeLidarStationState(
  raw?: Partial<LidarStationState> | null
): LidarStationState {
  const incomingCount = raw?.footings?.filter((f) => f.id.startsWith('PV-F')).length ?? 0;
  const inferredVariant: LidarLayoutVariant = raw?.layoutVariant
    ? resolveLidarLayoutVariant(raw.layoutVariant)
    : incomingCount > 8
      ? 'pv_12_single_row'
      : 'pv_8';
  const base = createInitialLidarStationState('clean', inferredVariant);
  if (!raw) return base;

  const rawFootings = new Map(
    (raw.footings ?? []).map((f) => [f.id, f])
  );
  const footings = base.footings.map((seed) => {
    const incoming = rawFootings.get(seed.id);
    if (!incoming) return seed;
    const status = incoming.status ?? seed.status;
    return {
      ...seed,
      ...incoming,
      // Always take canonical geometry/coordinates for the active layoutVariant
      name: seed.name,
      rowLabel: seed.rowLabel,
      colIndex: seed.colIndex,
      xMm: seed.xMm,
      zMm: seed.zMm,
      checklist: {
        ...checklistFromStatus(status),
        ...(incoming.checklist ?? {}),
      },
      photos: incoming.photos ?? [],
    };
  });

  const rawSubsystems = new Map(
    (raw.subsystems ?? []).map((s) => [s.id, s])
  );
  const subsystems = base.subsystems.map((seed) => {
    const incoming = rawSubsystems.get(seed.id);
    if (!incoming) return seed;
    const status = incoming.status ?? seed.status;
    return {
      ...seed,
      ...incoming,
      dimensionsSummary: seed.dimensionsSummary,
      checklist: {
        ...lidarSubsystemChecklistFromStatus(status),
        ...(incoming.checklist ?? {}),
      },
      photos: incoming.photos ?? [],
    };
  });

  return { layoutVariant: inferredVariant, footings, subsystems };
}

export function createInitialLidarCentralPool(
  preset: 'clean' | 'sample' = 'clean'
): WeeklyReportCentralMaterialPoolItem[] {
  const s = preset === 'sample';
  return [
    {
      id: 'lidar-mat-cement',
      materialName: 'Portland Cement (40kg)',
      unit: 'bags',
      category: 'lidar',
      haulingMaterialKey: 'cement',
      defaultKgPerUnit: 40,
      estimatedRequiredQty: 14,
      stockyardQty: s ? 14 : 0,
      siteQty: s ? 10 : 0,
      remarks: '8 PV footings + LiDAR plinth + fence post bases',
    },
    {
      id: 'lidar-mat-sand',
      materialName: 'Washed Sand',
      unit: 'bags',
      category: 'lidar',
      haulingMaterialKey: 'sand',
      defaultKgPerUnit: 40,
      purchaseUnit: 'cu.m',
      unitsPerPurchaseUnit: 36,
      estimatedRequiredQty: 24,
      stockyardQty: s ? 24 : 0,
      siteQty: s ? 16 : 0,
    },
    {
      id: 'lidar-mat-gravel',
      materialName: 'Crushed Gravel (G1 / Bedding)',
      unit: 'bags',
      category: 'lidar',
      haulingMaterialKey: 'gravel',
      defaultKgPerUnit: 40,
      purchaseUnit: 'cu.m',
      unitsPerPurchaseUnit: 36,
      estimatedRequiredQty: 36,
      stockyardQty: s ? 36 : 0,
      siteQty: s ? 22 : 0,
    },
    {
      id: 'lidar-mat-rebar',
      materialName: 'Deformed Rebar Ø10/Ø12 mm',
      unit: 'pcs',
      category: 'lidar',
      haulingMaterialKey: 'main_bar_a',
      defaultKgPerUnit: 5.5,
      estimatedRequiredQty: 28,
      stockyardQty: s ? 28 : 0,
      siteQty: s ? 20 : 0,
    },
    {
      id: 'lidar-mat-anchors',
      materialName: 'Ø12 / M12 Anchor Bolts & Plates',
      unit: 'sets',
      category: 'lidar',
      haulingMaterialKey: 'anchor_rod',
      defaultKgPerUnit: 2,
      estimatedRequiredQty: 20,
      stockyardQty: s ? 20 : 0,
      siteQty: s ? 20 : 0,
      remarks: '16× Ø12 PV footing bolts + 4× M12 LiDAR plinth bolts',
    },
    {
      id: 'lidar-mat-fence',
      materialName: 'Security Fence Panel (1800 mm) & Gate',
      unit: 'sets',
      category: 'lidar',
      haulingMaterialKey: 'tower_accessory',
      defaultKgPerUnit: 35,
      estimatedRequiredQty: 12,
      stockyardQty: s ? 12 : 0,
      siteQty: s ? 12 : 0,
      remarks: '6000 × 4000 × 1800 mm spiked enclosure + corner 2800 mm pole',
    },
    {
      id: 'lidar-mat-rack',
      materialName: 'Galvanized PV Mounting Rack Kit (4600 mm)',
      unit: 'sets',
      category: 'lidar',
      haulingMaterialKey: 'tower_section',
      defaultKgPerUnit: 65,
      estimatedRequiredQty: 1,
      stockyardQty: s ? 1 : 0,
      siteQty: s ? 1 : 0,
      remarks: 'Includes 400/1000 mm posts, 800 mm braces & 1900 mm rails',
    },
    {
      id: 'lidar-mat-panels',
      materialName: 'Solar PV Modules',
      unit: 'pcs',
      category: 'lidar',
      haulingMaterialKey: 'tower_accessory',
      defaultKgPerUnit: 26,
      estimatedRequiredQty: 4,
      stockyardQty: s ? 4 : 0,
      siteQty: s ? 0 : 0,
    },
    {
      id: 'lidar-mat-lidar-kit',
      materialName: 'LiDAR Sensor Unit, Cabinet & Grounding Kit',
      unit: 'lot',
      category: 'lidar',
      haulingMaterialKey: 'other',
      defaultKgPerUnit: 55,
      estimatedRequiredQty: 1,
      stockyardQty: s ? 1 : 0,
      siteQty: s ? 0 : 0,
      remarks: '446 mm LiDAR head, DC cabling, conduit & earth rods',
    },
  ];
}

function buildInitialLidarTracking(
  preset: 'clean' | 'sample'
): ProjectMaterialsTracking {
  const centralPool = createInitialLidarCentralPool(preset);
  return {
    centralPool,
    foundationItems: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createCleanLidarProject(
  layoutVariant: LidarLayoutVariant = 'pv_8'
): MastProjectState {
  const resolvedVariant = resolveLidarLayoutVariant(layoutVariant);
  return {
    projectType: 'lidar',
    projectName: 'PV LiDAR Station – Site 1',
    location: 'To Be Specified',
    preparedBy: 'Site Civil / Electrical Engineer',
    contractor: 'Contractor Name',
    towerHeightM: 2.8,
    lastUpdated: todayLocalIso(),
    reportDetails: {
      projectName: 'PV LiDAR Station – Site 1',
      projectLocation: 'To Be Specified',
      clientName: 'Client / Energy Developer',
      contractor: 'Contractor Name',
      referenceNo: 'LDR-2026-001',
      preparedBy: 'Site Civil / Electrical Engineer',
      safetyOfficerBy: DEFAULT_SAFETY_OFFICER_NAME,
      checkedBy: 'QA/QC Project Manager',
      approvedBy: 'Owner Representative',
      logos: createDefaultReportLogos(),
    },
    foundations: [],
    lidar: createInitialLidarStationState('clean', resolvedVariant),
    haulingLogs: [],
    materialsTracking: buildInitialLidarTracking('clean'),
    dailyLogs: [],
    weeklyReports: [],
    inventory: createInitialInventory(),
  };
}

export function createSampleLidarProject(
  layoutVariant: LidarLayoutVariant = 'pv_8'
): MastProjectState {
  const resolvedVariant = resolveLidarLayoutVariant(layoutVariant);
  const base = createCleanLidarProject(resolvedVariant);
  const today = todayLocalIso();
  return {
    ...base,
    projectName: 'Sample PV LiDAR Station – Ridge Alpha',
    location: 'Sample Highland Wind Site',
    lastUpdated: today,
    reportDetails: {
      ...base.reportDetails,
      projectName: 'Sample PV LiDAR Station – Ridge Alpha',
      projectLocation: 'Sample Highland Wind Site',
      referenceNo: 'LDR-SAMPLE-01',
    },
    lidar: createInitialLidarStationState('sample', resolvedVariant),
    materialsTracking: buildInitialLidarTracking('sample'),
    dailyLogs: [
      {
        id: 'lidar-log-sample-1',
        date: today,
        dayNumber: 1,
        weather: 'Sunny',
        weatherNotes: 'Light ridge breeze; dry site access',
        preparedBy: 'Site Civil / Electrical Engineer',
        safetyOfficer: DEFAULT_SAFETY_OFFICER_NAME,
        foundationsWorked: ['LDR-PAD', 'PV-RACK'],
        activitiesSummary:
          'Completed curing check on 600×600×200 mm LiDAR plinth; bolted PV rack legs onto PV-F1..F4 footings.',
        workers: [
          { role: 'Site Engineer', count: 1, names: '', hours: 8 },
          { role: 'Foreman', count: 1, names: '', hours: 8 },
          { role: 'Mason', count: 2, names: '', hours: 8 },
          { role: 'Steelman', count: 2, names: '', hours: 8 },
          { role: 'Laborer', count: 2, names: '', hours: 8 },
        ],
        totalWorkers: 8,
        totalManHours: 64,
        cementUsedBags: 0,
        sandUsedBags: 0,
        gravelUsedBags: 0,
        issuesOrDelays: '',
        activities: [
          {
            id: 'lidar-act-1',
            foundationId: 'LDR-PAD',
            description:
              'Checked 600×600×200 mm LiDAR plinth curing and corner M12 anchor offsets (100 mm).',
            status: 'Completed',
            remarks: 'Concrete sound; ready for instrument mounting.',
          },
          {
            id: 'lidar-act-2',
            foundationId: 'PV-RACK',
            description:
              'Bolted 400 mm front / 1000 mm rear PV rack legs onto completed PV-F1..F4 footings.',
            status: 'Ongoing',
            remarks: 'Tightening 800 mm diagonal braces along 4600 mm span.',
          },
        ],
        materialsOnSite: [],
        equipmentItems: [],
        safetyLogs: [
          {
            id: 'lidar-saf-1',
            timeOrActivity: '07:30 Toolbox Meeting',
            hazardOrFinding: 'Power tool handling & exposed anchor threads',
            actionTaken: 'Fitted rebar/anchor caps & enforced full PPE in compound',
            status: 'Compliant',
          },
        ],
        delayItems: [],
        documentationItems: [],
      },
    ],
  };
}
