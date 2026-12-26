import {
  computeCentralMaterialStatuses,
  createDefaultCentralMaterials,
  poolItemsToCentralMaterialAdapters,
  suggestHaulingMaterialCategory,
} from './haulingInventory';
import type {
  CentralMaterialItem,
  MastProjectState,
  ProjectMaterialsTracking,
  WeeklyProgressReportEntry,
  WeeklyReportCentralMaterialPoolItem,
  WeeklyReportMaterialDeliveryItem,
} from './types';
import {
  computeCentralMaterialPoolBalances,
  computeWeeklyMaterialDeliverySummary,
  findPrecedingWeeklyReportWithMaterials,
  groupWeeklyMaterialsByFoundation,
  sortWeeklyReportsNewestFirst,
  syncFoundationMaterialItemsWithCentralPool,
  type CentralMaterialPoolBalance,
  type WeeklyFoundationMaterialGroup,
  type WeeklyMaterialDeliverySummary,
} from './weeklyReport';

function normalizeKey(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getCanonicalFamily(name: string | undefined): string | null {
  const n = normalizeKey(name);
  if (!n) return null;
  if (n === 'cement' || n === 'portland cement' || n.includes('portland cement')) {
    return 'cement';
  }
  if (n === 'sand' || n === 'washed sand' || n === 'vibro sand') {
    return 'sand';
  }
  if (n === 'gravel' || n === 'crushed gravel' || n === 'g1 gravel') {
    return 'gravel';
  }
  if (
    n === 'rebar' ||
    n === 'rebars' ||
    n === 'deformed bar' ||
    n === 'deformed bars' ||
    n === 'reinforcing bar' ||
    n === 'reinforcing bars'
  ) {
    return 'rebar';
  }
  return null;
}

const DEFAULT_CATALOG = createDefaultCentralMaterials();
const DEFAULT_BY_NAME = new Map(
  DEFAULT_CATALOG.map((item) => [normalizeKey(item.name), item])
);
const DEFAULT_BY_FAMILY = new Map<string, CentralMaterialItem>();
for (const item of DEFAULT_CATALOG) {
  const fam = getCanonicalFamily(item.name);
  if (fam && !DEFAULT_BY_FAMILY.has(fam)) {
    DEFAULT_BY_FAMILY.set(fam, item);
  }
}

function findCatalogHint(
  name: string,
  existingMeta?: Partial<WeeklyReportCentralMaterialPoolItem>
): CentralMaterialItem | undefined {
  const key = normalizeKey(name);
  if (!key) return undefined;
  const exact = DEFAULT_BY_NAME.get(key);
  if (exact) return exact;
  const fam = getCanonicalFamily(key);
  if (fam) return DEFAULT_BY_FAMILY.get(fam);
  if (existingMeta?.haulingMaterialKey) {
    return DEFAULT_CATALOG.find(
      (c) => c.haulingMaterialKey === existingMeta.haulingMaterialKey
    );
  }
  return undefined;
}

function roundQty2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function normalizeCentralPoolItem(
  item: WeeklyReportCentralMaterialPoolItem,
  existingMeta?: Partial<WeeklyReportCentralMaterialPoolItem>
): WeeklyReportCentralMaterialPoolItem {
  const materialName = item.materialName.trim();
  const unit = item.unit?.trim() || undefined;
  const hint = findCatalogHint(materialName, item);

  const category = item.category ?? existingMeta?.category ?? hint?.category;
  const haulingMaterialKey =
    item.haulingMaterialKey ??
    existingMeta?.haulingMaterialKey ??
    hint?.haulingMaterialKey ??
    (materialName ? suggestHaulingMaterialCategory(materialName) : undefined);
  const defaultKgPerUnit =
    item.defaultKgPerUnit ??
    existingMeta?.defaultKgPerUnit ??
    hint?.defaultKgPerUnit;
  const purchaseUnit =
    item.purchaseUnit?.trim() ||
    existingMeta?.purchaseUnit?.trim() ||
    hint?.purchaseUnit;
  const unitsPerPurchaseUnit =
    item.unitsPerPurchaseUnit ??
    existingMeta?.unitsPerPurchaseUnit ??
    hint?.unitsPerPurchaseUnit;

  return {
    id: item.id,
    materialName,
    unit,
    estimatedRequiredQty: Math.max(0, Number(item.estimatedRequiredQty) || 0),
    stockyardQty: Math.max(0, Number(item.stockyardQty) || 0),
    siteQty: Math.max(0, Number(item.siteQty) || 0),
    remarks: item.remarks?.trim() || undefined,
    ...(category ? { category } : {}),
    ...(haulingMaterialKey ? { haulingMaterialKey } : {}),
    ...(typeof defaultKgPerUnit === 'number' &&
    Number.isFinite(defaultKgPerUnit) &&
    defaultKgPerUnit > 0
      ? { defaultKgPerUnit }
      : {}),
    ...(purchaseUnit ? { purchaseUnit } : {}),
    ...(typeof unitsPerPurchaseUnit === 'number' &&
    Number.isFinite(unitsPerPurchaseUnit) &&
    unitsPerPurchaseUnit > 0
      ? { unitsPerPurchaseUnit }
      : {}),
  };
}

export function normalizeFoundationMaterialItem(
  item: WeeklyReportMaterialDeliveryItem
): WeeklyReportMaterialDeliveryItem {
  return {
    ...item,
    foundationId: item.foundationId?.trim() || undefined,
    sourceMaterialId: item.sourceMaterialId?.trim() || undefined,
    materialName: item.materialName.trim(),
    unit: item.unit?.trim() || undefined,
    estimatedRequiredQty: Math.max(0, Number(item.estimatedRequiredQty) || 0),
    stockyardQty: Math.max(0, Number(item.stockyardQty) || 0),
    siteQty: Math.max(0, Number(item.siteQty) || 0),
    remarks: item.remarks?.trim() || undefined,
  };
}

export function normalizeProjectMaterialsTracking(
  tracking: ProjectMaterialsTracking
): ProjectMaterialsTracking {
  const centralPool = (tracking.centralPool ?? []).map((item) =>
    normalizeCentralPoolItem(item)
  );
  const rawFoundation = (tracking.foundationItems ?? []).map(
    normalizeFoundationMaterialItem
  );
  const foundationItems = syncFoundationMaterialItemsWithCentralPool(
    rawFoundation,
    centralPool
  );

  return {
    centralPool,
    foundationItems,
    ...(tracking.notes?.trim() ? { notes: tracking.notes.trim() } : {}),
    ...(tracking.seededFromWeeklyReportId
      ? { seededFromWeeklyReportId: tracking.seededFromWeeklyReportId }
      : {}),
    ...(tracking.updatedAt ? { updatedAt: tracking.updatedAt } : {}),
  };
}

export function getLatestWeeklyReport(
  weeklyReports: readonly WeeklyProgressReportEntry[] | undefined
): WeeklyProgressReportEntry | null {
  if (!weeklyReports || weeklyReports.length === 0) return null;
  return sortWeeklyReportsNewestFirst(weeklyReports)[0] ?? null;
}

/**
 * Resolves the authoritative project-level Materials Tracking state.
 * Migration precedence for legacy projects without `materialsTracking`:
 *  1) Latest Weekly Report with materials configured (authoritative quantities win)
 *  2) Explicitly customized/stocked legacy `centralMaterials` items (if any)
 *  3) Clean empty state
 */
export function resolveProjectMaterialsTracking(
  project: Pick<
    MastProjectState,
    'materialsTracking' | 'weeklyReports' | 'centralMaterials' | 'haulingLogs' | 'dailyLogs'
  >
): ProjectMaterialsTracking {
  if (project.materialsTracking) {
    return normalizeProjectMaterialsTracking(project.materialsTracking);
  }

  const latestWithMaterials = findPrecedingWeeklyReportWithMaterials(
    project.weeklyReports
  );
  if (latestWithMaterials) {
    return normalizeProjectMaterialsTracking({
      centralPool: (latestWithMaterials.centralMaterialPool ?? []).map((p) => ({
        ...p,
      })),
      foundationItems: (latestWithMaterials.materialDeliveryItems ?? []).map(
        (m) => ({ ...m })
      ),
      notes: latestWithMaterials.materialDeliveryNotes,
      seededFromWeeklyReportId: latestWithMaterials.id,
    });
  }

  const legacyList = Array.isArray(project.centralMaterials)
    ? project.centralMaterials
    : [];
  const defaultIds = new Set(DEFAULT_CATALOG.map((d) => d.id));
  const meaningfulLegacyRows = legacyList.filter(
    (m) =>
      !defaultIds.has(m.id) ||
      (Number(m.targetQty) || 0) > 0 ||
      (Number(m.stockYardTotalQty) || 0) > 0 ||
      (Number(m.onSiteOpeningQty) || 0) > 0 ||
      Boolean(m.remarks?.trim())
  );

  if (meaningfulLegacyRows.length > 0) {
    const statuses = computeCentralMaterialStatuses({
      centralMaterials: meaningfulLegacyRows,
      haulingLogs: project.haulingLogs ?? [],
      dailyLogs: project.dailyLogs ?? [],
    });
    const centralPool: WeeklyReportCentralMaterialPoolItem[] = statuses.map(
      (row) => ({
        id: row.item.id,
        materialName: row.item.name,
        unit: row.item.unit,
        estimatedRequiredQty: Math.max(0, Number(row.item.targetQty) || 0),
        stockyardQty: Math.max(0, roundQty2(row.stockYardRemainingQty)),
        siteQty: Math.max(0, roundQty2(row.totalDeliveredToSiteQty)),
        remarks: row.item.remarks ?? '',
        category: row.item.category,
        haulingMaterialKey: row.item.haulingMaterialKey,
        defaultKgPerUnit: row.item.defaultKgPerUnit,
        purchaseUnit: row.item.purchaseUnit,
        unitsPerPurchaseUnit: row.item.unitsPerPurchaseUnit,
      })
    );
    return normalizeProjectMaterialsTracking({
      centralPool,
      foundationItems: [],
    });
  }

  return {
    centralPool: [],
    foundationItems: [],
  };
}

/**
 * Updates `project.materialsTracking` and mirrors the consolidated centralPool +
 * foundationItems onto the latest saved Weekly Report (if one exists), while
 * preserving older Weekly Reports as historical snapshots.
 */
export function applyMaterialsTrackingToLatestWeeklyReport(
  project: MastProjectState,
  trackingInput: ProjectMaterialsTracking
): MastProjectState {
  const nextTracking = normalizeProjectMaterialsTracking({
    ...trackingInput,
    updatedAt: new Date().toISOString(),
  });

  const latest = getLatestWeeklyReport(project.weeklyReports);
  if (!latest || !project.weeklyReports) {
    return {
      ...project,
      materialsTracking: nextTracking,
    };
  }

  const nowIso = new Date().toISOString();
  const weeklyReports = project.weeklyReports.map((report) => {
    if (report.id !== latest.id) return report;
    return {
      ...report,
      centralMaterialPool: nextTracking.centralPool.map((p) => ({ ...p })),
      materialDeliveryItems: nextTracking.foundationItems.map((m) => ({ ...m })),
      ...(nextTracking.notes !== undefined
        ? { materialDeliveryNotes: nextTracking.notes }
        : {}),
      updatedAt: nowIso,
    };
  });

  return {
    ...project,
    materialsTracking: nextTracking,
    weeklyReports,
  };
}

/**
 * Mirrors materials saved on `savedReport` back into `project.materialsTracking`
 * ONLY when `savedReport` is the latest Weekly Report in the project. Edits to
 * historical/older Weekly Reports leave `project.materialsTracking` untouched.
 */
export function syncMaterialsTrackingFromSavedWeeklyReport(
  project: MastProjectState,
  savedReportId: string
): MastProjectState {
  const latest = getLatestWeeklyReport(project.weeklyReports);
  if (!latest || latest.id !== savedReportId) {
    return project;
  }

  const existingPool = project.materialsTracking?.centralPool ?? [];
  const existingById = new Map(existingPool.map((p) => [p.id, p]));
  const existingByName = new Map(
    existingPool.map((p) => [normalizeKey(p.materialName), p])
  );

  const syncedPool = (latest.centralMaterialPool ?? []).map((p) => {
    const prevMeta =
      existingById.get(p.id) ?? existingByName.get(normalizeKey(p.materialName));
    return normalizeCentralPoolItem(p, prevMeta);
  });

  const nextTracking = normalizeProjectMaterialsTracking({
    centralPool: syncedPool,
    foundationItems: (latest.materialDeliveryItems ?? []).map((m) => ({ ...m })),
    notes: latest.materialDeliveryNotes ?? project.materialsTracking?.notes,
    seededFromWeeklyReportId:
      project.materialsTracking?.seededFromWeeklyReportId ?? latest.id,
    updatedAt: latest.updatedAt || new Date().toISOString(),
  });

  return {
    ...project,
    materialsTracking: nextTracking,
  };
}

/**
 * Builds the combined list of selectable materials for Horse Hauling trips:
 * 1) Active Central Sitewide Source materials from `materialsTracking` (with weight hints)
 * 2) Unlisted legacy custom materials / historical hauled items / built-in weight presets
 */
export function buildUnifiedHaulingMaterialOptions(
  project: Pick<
    MastProjectState,
    'materialsTracking' | 'weeklyReports' | 'centralMaterials' | 'haulingLogs' | 'dailyLogs'
  >
): CentralMaterialItem[] {
  const tracking = resolveProjectMaterialsTracking(project);
  const fromPool = poolItemsToCentralMaterialAdapters(tracking.centralPool);

  const seenIds = new Set(fromPool.map((m) => m.id));
  const seenNames = new Set(fromPool.map((m) => normalizeKey(m.name)));
  const seenFamilies = new Set(
    fromPool
      .map((m) => getCanonicalFamily(m.name))
      .filter((f): f is string => Boolean(f))
  );

  const extras: CentralMaterialItem[] = [];

  const legacyCustom = Array.isArray(project.centralMaterials)
    ? project.centralMaterials
    : [];
  for (const item of [...legacyCustom, ...DEFAULT_CATALOG]) {
    const k = normalizeKey(item.name);
    const fam = getCanonicalFamily(item.name);
    if (seenIds.has(item.id) || seenNames.has(k)) continue;
    if (fam && seenFamilies.has(fam)) continue;
    seenIds.add(item.id);
    seenNames.add(k);
    if (fam) seenFamilies.add(fam);
    extras.push(item);
  }

  for (const log of project.haulingLogs ?? []) {
    const label = log.itemLabel?.trim();
    if (!label) continue;
    const k = normalizeKey(label);
    if (seenNames.has(k)) continue;
    seenNames.add(k);
    extras.push({
      id: log.materialId?.trim() || `hauled-${k.replace(/[^a-z0-9]+/g, '-')}`,
      name: label,
      category: 'shared',
      unit: log.unitLabel?.trim() || 'pcs',
      haulingMaterialKey: log.material || suggestHaulingMaterialCategory(label),
      defaultKgPerUnit:
        Number(log.kgPerUnit) > 0 ? Number(log.kgPerUnit) : undefined,
      targetQty: 0,
      stockYardTotalQty: 0,
    });
  }

  return [...fromPool, ...extras];
}

export type MaterialsReportPhaseScope = 'active' | 'all';

export interface UnifiedMaterialsReportProjection {
  tracking: ProjectMaterialsTracking;
  centralBalances: CentralMaterialPoolBalance[];
  foundationGroups: WeeklyFoundationMaterialGroup[];
  overallSummary: WeeklyMaterialDeliverySummary;
  totalEstimatedRequired: number;
  totalStockyardPool: number;
  totalSitePool: number;
  totalAllocatedToPads: number;
  totalFreePool: number;
  totalHauledKg: number;
  haulingTripsCount: number;
}

export function buildUnifiedMaterialsReportProjection(
  project: Pick<
    MastProjectState,
    | 'projectType'
    | 'foundations'
    | 'materialsTracking'
    | 'weeklyReports'
    | 'centralMaterials'
    | 'haulingLogs'
    | 'dailyLogs'
  >,
  phaseScope: MaterialsReportPhaseScope = 'active'
): UnifiedMaterialsReportProjection {
  const tracking = resolveProjectMaterialsTracking(project);
  const activePhase = project.projectType ?? 'foundation';

  const scopedFoundationItems = tracking.foundationItems.filter((item) => {
    const hasContent =
      item.materialName.trim().length > 0 ||
      (Number(item.estimatedRequiredQty) || 0) > 0 ||
      (Number(item.stockyardQty) || 0) > 0 ||
      (Number(item.siteQty) || 0) > 0;
    if (!hasContent) return false;
    if (phaseScope === 'all') return true;
    if (activePhase === 'vertical_mast' && item.foundationId?.trim()) {
      return false;
    }
    return true;
  });

  const referencedPoolIds = new Set(
    scopedFoundationItems
      .map((m) => m.sourceMaterialId)
      .filter((id): id is string => Boolean(id))
  );

  const scopedPool = tracking.centralPool.filter((poolItem) => {
    if (
      poolItem.materialName.trim().length === 0 &&
      (Number(poolItem.stockyardQty) || 0) <= 0 &&
      (Number(poolItem.siteQty) || 0) <= 0 &&
      (Number(poolItem.estimatedRequiredQty) || 0) <= 0
    ) {
      return false;
    }
    if (phaseScope === 'all') return true;
    if (referencedPoolIds.has(poolItem.id)) return true;
    return (
      poolItem.category === undefined ||
      poolItem.category === 'shared' ||
      poolItem.category === activePhase
    );
  });

  const centralBalances = computeCentralMaterialPoolBalances(
    scopedPool,
    scopedFoundationItems
  );
  const foundationGroups = groupWeeklyMaterialsByFoundation(
    scopedFoundationItems,
    project.foundations
  );
  const overallSummary = computeWeeklyMaterialDeliverySummary(
    scopedFoundationItems
  );

  const totalEstimatedRequired = roundQty2(
    centralBalances.reduce(
      (sum, b) =>
        sum +
        Math.max(
          Number(b.poolItem.estimatedRequiredQty) || 0,
          b.totalRequiredByFoundations
        ),
      0
    )
  );
  const totalStockyardPool = roundQty2(
    centralBalances.reduce(
      (sum, b) => sum + Math.max(0, Number(b.poolItem.stockyardQty) || 0),
      0
    )
  );
  const totalSitePool = roundQty2(
    centralBalances.reduce((sum, b) => sum + b.totalSiteQty, 0)
  );
  const totalAllocatedToPads = roundQty2(
    centralBalances.reduce((sum, b) => sum + b.allocatedSiteQty, 0)
  );
  const totalFreePool = roundQty2(
    centralBalances.reduce((sum, b) => sum + b.freeSiteQty, 0)
  );

  const haulingLogs = project.haulingLogs ?? [];
  const totalHauledKg = roundQty2(
    haulingLogs.reduce((sum, h) => sum + Math.max(0, Number(h.totalKg) || 0), 0)
  );

  return {
    tracking: {
      ...tracking,
      centralPool: scopedPool,
      foundationItems: scopedFoundationItems,
    },
    centralBalances,
    foundationGroups,
    overallSummary,
    totalEstimatedRequired,
    totalStockyardPool,
    totalSitePool,
    totalAllocatedToPads,
    totalFreePool,
    totalHauledKg,
    haulingTripsCount: haulingLogs.length,
  };
}
