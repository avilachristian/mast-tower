import { ensureSafetyData } from './safetyReports';
import { ensureSiteSurveyData } from './siteSurvey';
import {
  getDefaultModulesForConstructionTemplate,
  normalizeEnabledModules,
} from './projectModules';
import type {
  ConstructionStarterTemplate,
  ConstructionWorkPackage,
  DailyLogMaterialItem,
  GeneralConstructionState,
  MastProjectState,
  ProjectModuleKey,
  ScopePackId,
  WorkPackageStatus,
} from './types';

export const WORK_PACKAGE_STATUS_ORDER: readonly WorkPackageStatus[] = [
  'not_started',
  'mobilization_prep',
  'in_progress',
  'inspection_pending',
  'punchlist_rectification',
  'completed',
];

export const WORK_PACKAGE_STATUS_META: Record<
  WorkPackageStatus,
  {
    label: string;
    shortLabel: string;
    pct: number;
    badgeClass: string;
    barColor: string;
  }
> = {
  not_started: {
    label: 'Not Started',
    shortLabel: 'Pending',
    pct: 0,
    badgeClass: 'border-stone-300 bg-stone-100 text-neutral-700',
    barColor: '#a8a29e',
  },
  mobilization_prep: {
    label: 'Mobilization / Prep',
    shortLabel: 'Prep',
    pct: 15,
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
    barColor: '#d97706',
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'Active',
    pct: 50,
    badgeClass: 'border-sky-300 bg-sky-50 text-sky-900',
    barColor: '#0284c7',
  },
  inspection_pending: {
    label: 'For QA/QC Inspection',
    shortLabel: 'QA Check',
    pct: 80,
    badgeClass: 'border-indigo-300 bg-indigo-50 text-indigo-900',
    barColor: '#4f46e5',
  },
  punchlist_rectification: {
    label: 'Punchlist / Rectification',
    shortLabel: 'Punchlist',
    pct: 90,
    badgeClass: 'border-orange-300 bg-orange-50 text-orange-900',
    barColor: '#ea580c',
  },
  completed: {
    label: 'Completed & Verified',
    shortLabel: 'Done',
    pct: 100,
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    barColor: '#059669',
  },
};

export interface ScopePackPackageSeed {
  codePrefix: string;
  name: string;
  zoneOrLocation: string;
  unit: string;
  plannedQty: number;
  weightPct: number;
  progressMode: 'status' | 'quantity';
  checklistLabels: string[];
  durationDays: number;
}

export interface ScopePackDefinition {
  id: ScopePackId;
  label: string;
  tag: string;
  description: string;
  defaultMaterials: Array<{ name: string; unit: string }>;
  packages: ScopePackPackageSeed[];
}

export const SCOPE_PACK_CATALOG: readonly ScopePackDefinition[] = [
  {
    id: 'building_core',
    label: 'Building Construction Core',
    tag: 'Building',
    description:
      'Substructure footings, structural frame, masonry walls, roofing, MEP rough-ins & architectural finishes.',
    defaultMaterials: [
      { name: 'Portland Cement', unit: 'bags' },
      { name: 'Washed Sand', unit: 'm³' },
      { name: 'Crushed Gravel (3/4")', unit: 'm³' },
      { name: 'Deformed Rebar', unit: 'pcs' },
      { name: 'CHB 6" / 4"', unit: 'pcs' },
      { name: 'Phenolic Plywood / Formworks', unit: 'pcs' },
    ],
    packages: [
      {
        codePrefix: 'BLD-01',
        name: 'Site Clearing, Layout & Excavation',
        zoneOrLocation: 'Building Footprint',
        unit: 'm²',
        plannedQty: 450,
        weightPct: 10,
        progressMode: 'status',
        checklistLabels: [
          'Site clearing & grubbing completed',
          'Batter boards & gridlines staked',
          'Footing & tie-beam excavation verified',
        ],
        durationDays: 10,
      },
      {
        codePrefix: 'BLD-02',
        name: 'Substructure, Footings & Slab-on-Grade',
        zoneOrLocation: 'Foundation / Ground Level',
        unit: 'm³',
        plannedQty: 95,
        weightPct: 20,
        progressMode: 'status',
        checklistLabels: [
          'Gravel bedding & soil poisoning applied',
          'Footing rebar cages & column dowels inspected',
          'Concrete pour & cylinder slump test logged',
        ],
        durationDays: 14,
      },
      {
        codePrefix: 'BLD-03',
        name: 'Structural Frame (Columns, Beams & Suspended Slabs)',
        zoneOrLocation: 'Main Structure',
        unit: 'm³',
        plannedQty: 140,
        weightPct: 25,
        progressMode: 'status',
        checklistLabels: [
          'Formworks & shoring braced per floor',
          'Beam & slab rebar spacing checked',
          'Structural concrete pour & curing completed',
        ],
        durationDays: 21,
      },
      {
        codePrefix: 'BLD-04',
        name: 'Masonry Walls & Plastering',
        zoneOrLocation: 'Exterior & Interior Partitions',
        unit: 'm²',
        plannedQty: 820,
        weightPct: 15,
        progressMode: 'quantity',
        checklistLabels: [
          'CHB laying with vertical/horizontal dowels',
          'Lintels & stiffener columns poured',
          'Plastering & surface alignment verified',
        ],
        durationDays: 18,
      },
      {
        codePrefix: 'BLD-05',
        name: 'Roof Framing, Roofing & Waterproofing',
        zoneOrLocation: 'Roof Deck / Trusses',
        unit: 'm²',
        plannedQty: 480,
        weightPct: 10,
        progressMode: 'status',
        checklistLabels: [
          'Steel trusses & purlins welded/primed',
          'Roofing sheets & flashing fastened',
          'Flood test / waterproofing membrane passed',
        ],
        durationDays: 12,
      },
      {
        codePrefix: 'BLD-06',
        name: 'Architectural Finishes, Doors, Windows & Painting',
        zoneOrLocation: 'All Levels',
        unit: 'lot',
        plannedQty: 1,
        weightPct: 20,
        progressMode: 'status',
        checklistLabels: [
          'Floor tiling & ceiling boards installed',
          'Doors, windows & hardware fitted',
          'Primer & topcoat painting punchlist cleared',
        ],
        durationDays: 20,
      },
    ],
  },
  {
    id: 'drainage_stormwater',
    label: 'Drainage & Stormwater Systems',
    tag: 'Drainage',
    description:
      'Storm trenches, RCP/HDPE pipe laying, catch basins, manholes, and outfall works.',
    defaultMaterials: [
      { name: 'RCP / HDPE Drainage Pipe', unit: 'pcs' },
      { name: 'Bedding Gravel (G1)', unit: 'm³' },
      { name: 'Portland Cement', unit: 'bags' },
      { name: 'CHB 6" (Manholes)', unit: 'pcs' },
    ],
    packages: [
      {
        codePrefix: 'DRN-01',
        name: 'Drainage Trenching & Bedding Prep',
        zoneOrLocation: 'Perimeter Drainage Line',
        unit: 'lm',
        plannedQty: 240,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Invert elevations & slope laser-checked',
          'Trench shoring & dewatering verified',
          'Granular bedding compacted',
        ],
        durationDays: 8,
      },
      {
        codePrefix: 'DRN-02',
        name: 'Pipe / Culvert Laying & Joint Sealing',
        zoneOrLocation: 'Main Storm Line',
        unit: 'lm',
        plannedQty: 240,
        weightPct: 15,
        progressMode: 'quantity',
        checklistLabels: [
          'Pipe alignment & grade checked',
          'Rubber gaskets / mortar collars sealed',
          'Flow & leak test passed',
        ],
        durationDays: 10,
      },
      {
        codePrefix: 'DRN-03',
        name: 'Catch Basins, Manholes & Grating Covers',
        zoneOrLocation: 'Junction Nodes',
        unit: 'units',
        plannedQty: 12,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Base slabs & wall reinforcement poured',
          'Pipe penetrations grouted watertight',
          'Steel gratings / manhole covers seated',
        ],
        durationDays: 10,
      },
    ],
  },
  {
    id: 'road_access_paving',
    label: 'Roadway, Driveway & Paving',
    tag: 'Roadwork',
    description:
      'Subgrade compaction, base course, curbs & gutters, concrete/asphalt paving & markings.',
    defaultMaterials: [
      { name: 'Subbase Aggregate (Item 200)', unit: 'm³' },
      { name: 'Base Course (Item 201)', unit: 'm³' },
      { name: 'Ready-Mix Concrete (3500 PSI)', unit: 'm³' },
      { name: 'Dowel & Tie Bars', unit: 'pcs' },
    ],
    packages: [
      {
        codePrefix: 'RD-01',
        name: 'Subgrade Preparation & Compaction',
        zoneOrLocation: 'Access Road / Driveway',
        unit: 'm²',
        plannedQty: 600,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Unusable soft soil undercut & replaced',
          'Proof-rolling & FDT compaction passed',
        ],
        durationDays: 7,
      },
      {
        codePrefix: 'RD-02',
        name: 'Aggregate Subbase & Base Course',
        zoneOrLocation: 'Access Road / Parking',
        unit: 'm³',
        plannedQty: 180,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Layer thickness & crown grade checked',
          'Moisture & density compaction verified',
        ],
        durationDays: 8,
      },
      {
        codePrefix: 'RD-03',
        name: 'PCCP / Asphalt Paving, Curbs & Markings',
        zoneOrLocation: 'Roadway Surface',
        unit: 'm²',
        plannedQty: 600,
        weightPct: 15,
        progressMode: 'quantity',
        checklistLabels: [
          'Side forms, dowel baskets & joints aligned',
          'Paving, texturing & saw-cut joints done',
          'Thermoplastic markings & signage installed',
        ],
        durationDays: 12,
      },
    ],
  },
  {
    id: 'earthworks_site_prep',
    label: 'Site Earthworks & Retaining',
    tag: 'Earthworks',
    description:
      'Cut & fill grading, slope protection, retaining walls, and perimeter fencing.',
    defaultMaterials: [
      { name: 'Selected Fill Material', unit: 'm³' },
      { name: 'Boulders / Riprap', unit: 'm³' },
      { name: 'Portland Cement', unit: 'bags' },
    ],
    packages: [
      {
        codePrefix: 'EW-01',
        name: 'Bulk Cut, Fill & Lot Grading',
        zoneOrLocation: 'Entire Site',
        unit: 'm³',
        plannedQty: 900,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Topographic benchmark & stakeout verified',
          'Fill lifts compacted & finish elevation checked',
        ],
        durationDays: 12,
      },
      {
        codePrefix: 'EW-02',
        name: 'Slope Protection / Retaining Wall & Perimeter Fence',
        zoneOrLocation: 'Site Boundary',
        unit: 'lm',
        plannedQty: 160,
        weightPct: 10,
        progressMode: 'quantity',
        checklistLabels: [
          'Wall footing & weepholes installed',
          'Grouted riprap / CHB wall & fence posts completed',
        ],
        durationDays: 14,
      },
    ],
  },
  {
    id: 'mep_utilities',
    label: 'MEP & Building Utilities',
    tag: 'MEP',
    description:
      'Electrical rough-ins & panels, plumbing/waterline, fire protection, and commissioning.',
    defaultMaterials: [
      { name: 'PVC / uPVC Pipes & Fittings', unit: 'pcs' },
      { name: 'RSC / PVC Electrical Conduit', unit: 'pcs' },
      { name: 'THHN Wire / Power Cable', unit: 'rolls' },
    ],
    packages: [
      {
        codePrefix: 'MEP-01',
        name: 'Electrical Conduits, Wiring & Panelboards',
        zoneOrLocation: 'Building Utility Risers',
        unit: 'lot',
        plannedQty: 1,
        weightPct: 10,
        progressMode: 'status',
        checklistLabels: [
          'Embedded conduits & junction boxes roughed in',
          'Conductor pulling & insulation megger test passed',
          'Main distribution panel & grounding tested',
        ],
        durationDays: 15,
      },
      {
        codePrefix: 'MEP-02',
        name: 'Plumbing, Waterline, Sanitary & Testing',
        zoneOrLocation: 'Restrooms & Risers',
        unit: 'lot',
        plannedQty: 1,
        weightPct: 10,
        progressMode: 'status',
        checklistLabels: [
          'Waterline & sanitary stacks installed',
          'Hydrostatic pressure & gravity leak tests passed',
          'Fixtures & pump commissioning completed',
        ],
        durationDays: 14,
      },
    ],
  },
];

export function getScopePackDefinition(packId: ScopePackId): ScopePackDefinition | undefined {
  return SCOPE_PACK_CATALOG.find((p) => p.id === packId);
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function buildWorkPackagesFromPack(
  pack: ScopePackDefinition,
  existingCodes: Set<string>,
  startOffsetBaseIso?: string
): ConstructionWorkPackage[] {
  let cursorDays = 0;
  return pack.packages.map((seed, idx) => {
    let code = seed.codePrefix;
    let suffix = 2;
    while (existingCodes.has(code.toLowerCase())) {
      code = `${seed.codePrefix}-${suffix}`;
      suffix += 1;
    }
    existingCodes.add(code.toLowerCase());

    const id = `wp-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
    const startDate = startOffsetBaseIso
      ? addDaysIso(startOffsetBaseIso, cursorDays)
      : undefined;
    const targetDate = startOffsetBaseIso
      ? addDaysIso(startOffsetBaseIso, cursorDays + seed.durationDays)
      : undefined;
    cursorDays += Math.max(3, Math.floor(seed.durationDays * 0.6));

    return {
      id,
      code,
      name: seed.name,
      zoneOrLocation: seed.zoneOrLocation,
      scopePackTag: pack.tag,
      unit: seed.unit,
      plannedQty: seed.plannedQty,
      completedQty: 0,
      progressMode: seed.progressMode,
      weightPct: seed.weightPct,
      status: 'not_started',
      checklist: seed.checklistLabels.map((label, cIdx) => ({
        id: `${id}-chk-${cIdx + 1}`,
        label,
        done: false,
      })),
      ...(startDate ? { startDate } : {}),
      ...(targetDate ? { targetDate } : {}),
      notes: '',
    };
  });
}

export function appendScopePackToWorkPackages(
  existing: readonly ConstructionWorkPackage[],
  packId: ScopePackId,
  baseDateIso?: string
): ConstructionWorkPackage[] {
  const pack = getScopePackDefinition(packId);
  if (!pack) return [...existing];
  const existingCodes = new Set(existing.map((w) => w.code.trim().toLowerCase()));
  const appended = buildWorkPackagesFromPack(pack, existingCodes, baseDateIso);
  return [...existing, ...appended];
}

export function createCustomWorkPackage(params: {
  code?: string;
  name: string;
  zoneOrLocation?: string;
  scopePackTag?: string;
  unit?: string;
  plannedQty?: number;
  weightPct?: number;
  progressMode?: 'status' | 'quantity';
  startDate?: string;
  targetDate?: string;
  checklistLabels?: string[];
}): ConstructionWorkPackage {
  const id = `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const checklistLabels =
    params.checklistLabels && params.checklistLabels.length > 0
      ? params.checklistLabels
      : ['Work prep & layout verified', 'Execution completed', 'Final QA/QC checked'];
  return {
    id,
    code: params.code?.trim() || `WP-${Math.floor(100 + Math.random() * 900)}`,
    name: params.name.trim() || 'Custom Work Package',
    zoneOrLocation: params.zoneOrLocation?.trim() || 'Sitewide',
    scopePackTag: params.scopePackTag?.trim() || 'Custom',
    unit: params.unit?.trim() || 'lot',
    plannedQty: Math.max(0, Number(params.plannedQty) || 1),
    completedQty: 0,
    progressMode: params.progressMode ?? 'status',
    weightPct: Math.max(1, Number(params.weightPct) || 10),
    status: 'not_started',
    checklist: checklistLabels.map((label, idx) => ({
      id: `${id}-chk-${idx + 1}`,
      label,
      done: false,
    })),
    ...(params.startDate ? { startDate: params.startDate } : {}),
    ...(params.targetDate ? { targetDate: params.targetDate } : {}),
    notes: '',
  };
}

export function computeWorkPackageProgressPct(
  wp: Pick<
    ConstructionWorkPackage,
    'status' | 'progressMode' | 'plannedQty' | 'completedQty' | 'checklist'
  >
): number {
  if (wp.status === 'completed') return 100;
  if (wp.progressMode === 'quantity' && wp.plannedQty > 0) {
    const raw = (Math.max(0, Number(wp.completedQty) || 0) / wp.plannedQty) * 100;
    return Math.min(100, Math.max(0, Math.round(raw)));
  }
  const statusPct = WORK_PACKAGE_STATUS_META[wp.status]?.pct ?? 0;
  if (wp.status === 'in_progress' && wp.checklist.length > 0) {
    const done = wp.checklist.filter((c) => c.done).length;
    const checklistPct = Math.round((done / wp.checklist.length) * 100);
    return Math.max(statusPct, Math.min(75, Math.round(25 + checklistPct * 0.5)));
  }
  return statusPct;
}

export interface GeneralConstructionMetrics {
  totalPackages: number;
  completedPackages: number;
  inProgressPackages: number;
  pendingInspectionPackages: number;
  notStartedPackages: number;
  overallProgressPct: number;
  scheduledPackages: number;
  overduePackages: number;
  scopePackSummaries: Array<{
    tag: string;
    count: number;
    completedCount: number;
    avgProgressPct: number;
  }>;
}

export function computeGeneralConstructionMetrics(
  state: Pick<MastProjectState, 'generalConstruction'>,
  todayIso: string = new Date().toISOString().slice(0, 10)
): GeneralConstructionMetrics {
  const packages = state.generalConstruction?.workPackages ?? [];
  const totalPackages = packages.length;
  let completedPackages = 0;
  let inProgressPackages = 0;
  let pendingInspectionPackages = 0;
  let notStartedPackages = 0;
  let scheduledPackages = 0;
  let overduePackages = 0;
  let weightSum = 0;
  let weightedPctSum = 0;

  const packBuckets = new Map<
    string,
    { count: number; completedCount: number; pctSum: number }
  >();

  for (const wp of packages) {
    const pct = computeWorkPackageProgressPct(wp);
    const weight = wp.weightPct > 0 ? wp.weightPct : 1;
    weightSum += weight;
    weightedPctSum += pct * weight;

    if (wp.status === 'completed') completedPackages += 1;
    else if (wp.status === 'not_started') notStartedPackages += 1;
    else if (
      wp.status === 'inspection_pending' ||
      wp.status === 'punchlist_rectification'
    ) {
      pendingInspectionPackages += 1;
    } else {
      inProgressPackages += 1;
    }

    if (wp.startDate && wp.targetDate) {
      scheduledPackages += 1;
      if (wp.status !== 'completed' && wp.targetDate < todayIso) {
        overduePackages += 1;
      }
    }

    const tag = wp.scopePackTag?.trim() || 'General';
    const bucket = packBuckets.get(tag) ?? {
      count: 0,
      completedCount: 0,
      pctSum: 0,
    };
    bucket.count += 1;
    if (wp.status === 'completed') bucket.completedCount += 1;
    bucket.pctSum += pct;
    packBuckets.set(tag, bucket);
  }

  return {
    totalPackages,
    completedPackages,
    inProgressPackages,
    pendingInspectionPackages,
    notStartedPackages,
    overallProgressPct:
      weightSum > 0 ? Math.round(weightedPctSum / weightSum) : 0,
    scheduledPackages,
    overduePackages,
    scopePackSummaries: Array.from(packBuckets.entries()).map(([tag, b]) => ({
      tag,
      count: b.count,
      completedCount: b.completedCount,
      avgProgressPct: b.count > 0 ? Math.round(b.pctSum / b.count) : 0,
    })),
  };
}

export function getGeneralConstructionLocationOptions(
  project: Pick<MastProjectState, 'generalConstruction'>
): Array<{ id: string; label: string }> {
  return (project.generalConstruction?.workPackages ?? []).map((wp) => ({
    id: wp.code,
    label: `${wp.code} — ${wp.name}${wp.zoneOrLocation ? ` (${wp.zoneOrLocation})` : ''}`,
  }));
}

export function createDefaultGeneralConstructionDailyMaterials(
  state?: Pick<MastProjectState, 'generalConstruction'>
): DailyLogMaterialItem[] {
  const configured = state?.generalConstruction?.defaultMaterials;
  if (configured && configured.length > 0) {
    return configured.map((item, idx) => ({
      id: `gc-mat-${idx + 1}`,
      name: item.name,
      unit: item.unit,
      onSiteQty: 0,
      deliveredQty: 0,
      usedTodayQty: 0,
      remainingQty: 0,
      remarks: '',
    }));
  }
  return SCOPE_PACK_CATALOG[0].defaultMaterials.map((item, idx) => ({
    id: `gc-mat-${idx + 1}`,
    name: item.name,
    unit: item.unit,
    onSiteQty: 0,
    deliveredQty: 0,
    usedTodayQty: 0,
    remainingQty: 0,
    remarks: '',
  }));
}

export function createCleanGeneralConstructionProject(options?: {
  template?: ConstructionStarterTemplate;
  projectName?: string;
  location?: string;
  contractor?: string;
  preparedBy?: string;
  scopeSummary?: string;
  initialScopePacks?: ScopePackId[];
  enabledModules?: ProjectModuleKey[];
  includeStarterData?: boolean;
}): MastProjectState {
  const today = new Date().toISOString().slice(0, 10);
  const template: ConstructionStarterTemplate = options?.template ?? 'building';
  const defaultPacks: ScopePackId[] =
    options?.initialScopePacks && options.initialScopePacks.length > 0
      ? options.initialScopePacks
      : template === 'building'
        ? ['building_core']
        : [];

  let workPackages: ConstructionWorkPackage[] = [];
  const appliedScopePacks: string[] = [];
  const materialMap = new Map<string, { name: string; unit: string }>();

  const scheduleBase = options?.includeStarterData ? today : undefined;
  for (const packId of defaultPacks) {
    const def = getScopePackDefinition(packId);
    if (!def) continue;
    workPackages = appendScopePackToWorkPackages(workPackages, packId, scheduleBase);
    appliedScopePacks.push(def.tag);
    for (const m of def.defaultMaterials) {
      const key = m.name.toLowerCase();
      if (!materialMap.has(key)) materialMap.set(key, m);
    }
  }

  if (options?.includeStarterData && workPackages.length > 0) {
    workPackages[0] = {
      ...workPackages[0],
      status: 'completed',
      completedQty: workPackages[0].plannedQty,
      completedDate: today,
      checklist: workPackages[0].checklist.map((c) => ({ ...c, done: true })),
      notes: 'Cleared and staked per approved architectural gridlines.',
    };
    if (workPackages[1]) {
      workPackages[1] = {
        ...workPackages[1],
        status: 'in_progress',
        completedQty: Math.round(workPackages[1].plannedQty * 0.45),
        checklist: workPackages[1].checklist.map((c, idx) =>
          idx === 0 ? { ...c, done: true } : c
        ),
        notes: 'Footing excavation and rebar fabrication ongoing.',
      };
    }
  }

  const enabledModules =
    options?.enabledModules && options.enabledModules.length > 0
      ? normalizeEnabledModules(options.enabledModules)
      : getDefaultModulesForConstructionTemplate(template);

  const generalConstruction: GeneralConstructionState = {
    template,
    scopeSummary:
      options?.scopeSummary?.trim() ||
      (template === 'building'
        ? 'Building Construction Project'
        : 'Custom Construction Workspace'),
    appliedScopePacks,
    workPackages,
    defaultMaterials:
      materialMap.size > 0
        ? Array.from(materialMap.values())
        : SCOPE_PACK_CATALOG[0].defaultMaterials,
  };

  return {
    projectType: 'general_construction',
    enabledModules,
    projectName:
      options?.projectName?.trim() ||
      (template === 'building'
        ? 'Building Construction Project'
        : 'Custom Construction Project'),
    location: options?.location?.trim() || '',
    preparedBy: options?.preparedBy?.trim() || 'Site Engineer',
    contractor: options?.contractor?.trim() || 'GSL Utility Builders',
    towerHeightM: 0,
    lastUpdated: today,
    foundations: [],
    haulingLogs: [],
    dailyLogs: [],
    weeklyReports: [],
    inventory: [],
    generalConstruction,
    safetyData: ensureSafetyData(undefined),
    siteSurveyData: ensureSiteSurveyData(undefined),
  };
}
