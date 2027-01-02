import { create } from 'zustand';
import { normalizeCustomActivityLocations } from '@/entities/project/activityLocations';
import {
  collectSharedWeeklyActivitiesForDailyDate,
  hasActivityContent,
  syncDailyLogActivitiesToWeeklyReports,
  syncWeeklyReportActivitiesToDailyLogs,
} from '@/entities/project/activityLink';
import {
  stampFoundationStageDates,
  stampGuyLayerDates,
  stampLidarSubsystemStageDates,
  stampTowerSectionStageDates,
  syncFoundationDetailsWithStageDates,
  syncLidarSubsystemDetailsWithStageDates,
  syncSectionDetailsWithStageDates,
} from '@/entities/project/diagramDateTrace';
import {
  collectSharedWeeklyPhotosForDailyDate,
  syncDailyLogPhotosToWeeklyReports,
  syncWeeklyReportPhotosToDailyLogs,
} from '@/entities/project/documentationPhotoLink';
import {
  computeDailyLogMaterialRemaining,
  recalculateDailyLogCarryOver,
} from '@/entities/project/calculations';
import {
  resolveCentralMaterials,
  resolveHaulingRateConfig,
  syncDailyLogMaterialsWithHauling,
} from '@/entities/project/haulingInventory';
import { resolveManpowerRoster } from '@/entities/project/manpowerPayroll';
import {
  BAGS_PER_CUBIC_METER,
  checklistFromStatus,
  createCleanBaselineProject,
  createSampleMast2Project,
  deriveStatusFromChecklist,
  emptyChecklist,
  resolveFoundationSpec,
} from '@/entities/project/mast2Baseline';
import { ensureClientCloseoutData } from '@/entities/project/clientCloseout';
import {
  appendScopePackToWorkPackages,
  createCleanGeneralConstructionProject,
  getScopePackDefinition,
} from '@/entities/project/generalConstruction';
import { normalizeEnabledModules } from '@/entities/project/projectModules';
import {
  createCleanSafetyOfficerProject,
  ensureSafetyData,
} from '@/entities/project/safetyReports';
import {
  createCleanLidarProject,
  createInitialLidarStationState,
  createSampleLidarProject,
  deriveLidarSubsystemStatusFromChecklist,
  lidarSubsystemChecklistFromStatus,
  normalizeLidarStationState,
  resolveLidarLayoutVariant,
} from '@/entities/project/lidarBaseline';
import {
  createCleanSiteSurveyProject,
  ensureSiteSurveyData,
  extractInheritedMastReportDetails,
} from '@/entities/project/siteSurvey';
import {
  createCleanVerticalMastProject,
  createInitialVerticalMastState,
  createSampleVerticalMastProject,
  deriveGuyLayerStatusFromSectors,
  deriveSectionStatusFromChecklist,
  guySectorsFromStatus,
  normalizeVerticalMastState,
  sectionChecklistFromStatus,
} from '@/entities/project/verticalMastBaseline';
import {
  validateFoundationChecklistToggle,
  type FoundationChecklistViolation,
} from '@/entities/project/foundationValidation';
import {
  validateGuyLayerUpdate,
  validateTowerSectionRangeUpdate,
  validateTowerSectionUpdate,
  type VerticalMastOrderViolation,
} from '@/entities/project/verticalMastValidation';
import { useUiStore } from '@/shared/state/uiStore';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { replaceInlineImageUrlsInState } from '@/shared/lib/inlineImageRefs';
import {
  createCoalescedIdbWriter,
  getProjectStorageKey,
  idbDelete,
  idbGet,
  idbSet,
  isIndexedDbAvailable,
  LEGACY_STORAGE_KEY,
  WORKSPACE_INDEX_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '@/shared/storage/indexedDb';
import {
  resolveClientShowcaseSettings,
} from '@/entities/project/clientProjection';
import type {
  CentralMaterialItem,
  CivilWorksAttendanceRecord,
  CivilWorksPayrollSnapshot,
  ClientCloseoutReportsData,
  ClientShowcaseSettings,
  CompanyEquipmentItem,
  ConstructionStarterTemplate,
  ConstructionWorkPackage,
  CustomFoundationInspectionItem,
  DailyActivityLogEntry,
  FoundationCustomSpecs,
  FoundationInspectionEntry,
  FoundationInspectionItemKey,
  FoundationInspectionMeta,
  FoundationInspectionStatus,
  FoundationManualMaterialEntry,
  FoundationManualMaterialKey,
  FoundationPourCardData,
  FoundationRebarWorkControlData,
  FoundationRecord,
  FoundationStageChecklist,
  FoundationStatus,
  GeneralConstructionState,
  GuyLayerRecord,
  GuyLayerStatus,
  GuySectorProgress,
  HaulerPayoutRecord,
  HaulerPayrollSnapshot,
  HaulingLogEntry,
  HaulingMaterialCategory,
  HaulingRateConfig,
  LidarFootingRecord,
  LidarLayoutVariant,
  LidarStationState,
  LidarSubsystemChecklist,
  LidarSubsystemId,
  LidarSubsystemRecord,
  LidarSubsystemStatus,
  ManpowerIdCardConfig,
  ManpowerMember,
  MastProjectState,
  ProjectFileItem,
  ProjectMaterialsTracking,
  ProjectModuleKey,
  ProjectSyncStatus,
  ProjectType,
  ReportDetailsSpec,
  SafetyOfficerWorkspaceData,
  SavedProjectRecord,
  ScopePackId,
  SectorId,
  SiteEquipmentItem,
  SiteSurveyWorkspaceData,
  TowerSectionChecklist,
  TowerSectionRecord,
  TowerSectionStatus,
  VerticalMastState,
  WeekStartDay,
  WeeklyProgressReportEntry,
  WeeklyReportDocumentationItem,
} from '@/entities/project/types';
import {
  createStandardCompanyEquipmentPresets,
} from '@/entities/project/equipmentTools';
import {
  applyMaterialsTrackingToLatestWeeklyReport,
  resolveProjectMaterialsTracking,
  syncMaterialsTrackingFromSavedWeeklyReport,
} from '@/entities/project/materialsTracking';
import {
  normalizeWeeklyDelayItems,
  normalizeWeeklyLogHaulingItems,
  resolveWeekStartDay,
  sortWeeklyReportsNewestFirst,
  syncFoundationMaterialItemsWithCentralPool,
} from '@/entities/project/weeklyReport';

const LEGACY_BOILERPLATE_NOTES = new Set([
  'Excavation completed by previous contractor.',
  'Excavation completed by previous contractor. Principal base with M27 embedded bolt frame & locating plate.',
]);

function stripLegacyBoilerplateNotes(state: MastProjectState): MastProjectState {
  let changed = false;
  const foundations = state.foundations.map((f) => {
    if (f.notes && LEGACY_BOILERPLATE_NOTES.has(f.notes.trim())) {
      changed = true;
      return { ...f, notes: '' };
    }
    return f;
  });

  const legacyRecord = state as MastProjectState & { schedule?: unknown };
  const hasLegacySchedule = 'schedule' in legacyRecord;
  const hasLegacyDailyLogPhase = (state.dailyLogs ?? []).some(
    (log) => 'schedulePhaseId' in (log as unknown as Record<string, unknown>)
  );

  if (!changed && !hasLegacySchedule && !hasLegacyDailyLogPhase) {
    return state;
  }

  const { schedule: _omittedSchedule, ...restState } = legacyRecord;
  void _omittedSchedule;

  const dailyLogs = hasLegacyDailyLogPhase
    ? state.dailyLogs.map((log) => {
        const { schedulePhaseId: _omittedPhase, ...restLog } = log as DailyActivityLogEntry & {
          schedulePhaseId?: unknown;
        };
        void _omittedPhase;
        return restLog as DailyActivityLogEntry;
      })
    : state.dailyLogs;

  return {
    ...restState,
    foundations,
    dailyLogs,
  };
}

export interface CreateProjectOptions {
  projectType?: ProjectType;
  lidarLayoutVariant?: LidarLayoutVariant;
  generalConstructionTemplate?: ConstructionStarterTemplate;
  scopeSummary?: string;
  initialScopePacks?: ScopePackId[];
  enabledModules?: ProjectModuleKey[];
  projectName?: string;
  location?: string;
  contractor?: string;
  preparedBy?: string;
  referenceNo?: string;
  towerHeightM?: number;
  template?: 'clean' | 'sample';
  copyLogosFromCurrent?: boolean;
}

export interface WorkspacePayload {
  activeProjectId: string;
  projects: SavedProjectRecord[];
}

function cloneProjectState(state: MastProjectState): MastProjectState {
  return JSON.parse(JSON.stringify(state)) as MastProjectState;
}

function createProjectId(): string {
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildSavedRecord(
  state: MastProjectState,
  id = createProjectId()
): SavedProjectRecord {
  const now = new Date().toISOString();
  return {
    id,
    createdAt: now,
    updatedAt: now,
    state,
  };
}

function isValidProjectState(value: unknown): value is MastProjectState {
  const candidate = value as Partial<MastProjectState> | null | undefined;
  if (!candidate || typeof candidate !== 'object') return false;
  if (
    candidate.projectType === 'safety_officer' ||
    candidate.projectType === 'site_survey' ||
    candidate.projectType === 'lidar' ||
    candidate.projectType === 'general_construction'
  ) {
    return (
      typeof candidate.projectName === 'string' &&
      Array.isArray(candidate.foundations)
    );
  }
  return Boolean(
    Array.isArray(candidate.foundations) &&
    candidate.foundations.length > 0
  );
}

function normalizeProjectRecord(record: SavedProjectRecord): SavedProjectRecord {
  const cleaned = stripLegacyBoilerplateNotes(record.state);
  const withVerticalMast = cleaned.verticalMast
    ? {
        ...cleaned,
        verticalMast: normalizeVerticalMastState(cleaned.verticalMast),
      }
    : cleaned;
  const withLidar =
    withVerticalMast.lidar || withVerticalMast.projectType === 'lidar'
      ? {
          ...withVerticalMast,
          lidar: normalizeLidarStationState(withVerticalMast.lidar),
        }
      : withVerticalMast;
  const withMaterials: MastProjectState = {
    ...withLidar,
    materialsTracking: resolveProjectMaterialsTracking(withLidar),
  };
  return { ...record, state: withMaterials };
}

export function parseWorkspacePayload(raw: unknown): WorkspacePayload | null {
  if (!raw) return null;
  const parsed =
    typeof raw === 'string'
      ? (JSON.parse(raw) as Partial<WorkspacePayload>)
      : (raw as Partial<WorkspacePayload>);
  const validProjects = Array.isArray(parsed.projects)
    ? parsed.projects
      .filter((p) => p && p.id && isValidProjectState(p.state))
      .map(normalizeProjectRecord)
    : [];
  if (validProjects.length === 0) return null;
  const active =
    validProjects.find((p) => p.id === parsed.activeProjectId) ?? validProjects[0];
  return { activeProjectId: active.id, projects: validProjects };
}

export function parseLegacyWorkspacePayload(raw: unknown): WorkspacePayload | null {
  if (!raw) return null;
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!isValidProjectState(parsed)) return null;
  const normalized = normalizeProjectRecord(buildSavedRecord(parsed, 'proj-1'));
  return { activeProjectId: normalized.id, projects: [normalized] };
}

function createFallbackWorkspace(): WorkspacePayload {
  const fallback = buildSavedRecord(createSampleMast2Project(), 'proj-default');
  return { activeProjectId: fallback.id, projects: [fallback] };
}

export interface WorkspaceIndexPayload {
  activeProjectId: string;
  projectIds: string[];
}

const projectWriters = new Map<
  string,
  ReturnType<typeof createCoalescedIdbWriter<SavedProjectRecord>>
>();

function getProjectWriter(projectId: string) {
  let writer = projectWriters.get(projectId);
  if (!writer) {
    writer = createCoalescedIdbWriter<SavedProjectRecord>(
      getProjectStorageKey(projectId),
      { debounceMs: 450 }
    );
    projectWriters.set(projectId, writer);
  }
  return writer;
}

const workspaceIndexWriter = createCoalescedIdbWriter<WorkspaceIndexPayload>(
  WORKSPACE_INDEX_STORAGE_KEY,
  { debounceMs: 450 }
);

async function flushAllWorkspaceWriters() {
  await Promise.all([
    workspaceIndexWriter.flush(),
    ...Array.from(projectWriters.values()).map((w) => w.flush()),
  ]);
}

function flushProjectPersistence(projectId?: string) {
  if (!isIndexedDbAvailable()) return;
  void workspaceIndexWriter.flush();
  if (projectId) {
    const writer = projectWriters.get(projectId);
    if (writer) {
      void writer.flush();
    }
  }
}

let workspaceFlushListenersRegistered = false;
if (typeof window !== 'undefined' && !workspaceFlushListenersRegistered) {
  workspaceFlushListenersRegistered = true;
  window.addEventListener('pagehide', () => {
    void flushAllWorkspaceWriters();
  });
  window.addEventListener('beforeunload', () => {
    void flushAllWorkspaceWriters();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushAllWorkspaceWriters();
    }
  });
}
let accessGeneration = 0;
let hydrationPromise: Promise<void> | null = null;

export interface ProjectSyncHooks {
  onProjectMutated?: (projectId: string) => void;
  onProjectCreated?: (record: SavedProjectRecord) => void;
  onProjectDeleted?: (projectId: string) => void;
  onClientSettingsChanged?: (
    projectId: string,
    settings: ClientShowcaseSettings,
    hadUnsavedStateEdits?: boolean
  ) => void;
}

let activeSyncHooks: ProjectSyncHooks = {};

export function registerProjectSyncHooks(hooks: ProjectSyncHooks): void {
  activeSyncHooks = hooks;
}

let scopedWorkspaceMode = false;

export function setProjectStoreScopedMode(scoped: boolean): void {
  scopedWorkspaceMode = scoped;
}

function persistWorkspace(
  activeProjectId: string,
  projects: SavedProjectRecord[],
  modifiedProjectId?: string | 'none'
) {
  if (scopedWorkspaceMode) return;
  if (!isIndexedDbAvailable()) return;
  workspaceIndexWriter.enqueue({
    activeProjectId,
    projectIds: projects.map((p) => p.id),
  });

  if (modifiedProjectId === 'none') {
    return;
  }
  if (modifiedProjectId) {
    const target = projects.find((p) => p.id === modifiedProjectId);
    if (target) {
      getProjectWriter(target.id).enqueue(target);
    }
  } else {
    for (const p of projects) {
      getProjectWriter(p.id).enqueue(p);
    }
  }
}

function commitActiveProject(
  s: { activeProjectId: string; projects: SavedProjectRecord[] },
  nextProject: MastProjectState
): { project: MastProjectState; projects: SavedProjectRecord[] } {
  const now = new Date().toISOString();
  const hasActive = s.projects.some((p) => p.id === s.activeProjectId);
  const projects = hasActive
    ? s.projects.map((p) =>
      p.id === s.activeProjectId
        ? {
          ...p,
          updatedAt: now,
          syncStatus: (p.syncStatus === 'local_only' ? 'local_only' : 'pending') as ProjectSyncStatus,
          state: nextProject,
        }
        : p
    )
    : [
      {
        id: s.activeProjectId,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'pending' as ProjectSyncStatus,
        state: nextProject,
      },
      ...s.projects,
    ];
  persistWorkspace(s.activeProjectId, projects, s.activeProjectId);
  activeSyncHooks.onProjectMutated?.(s.activeProjectId);
  return { project: nextProject, projects };
}

function applyFoundationStatusToRecord(
  f: FoundationRecord,
  status: FoundationStatus,
  today: string
): FoundationRecord {
  const spec = resolveFoundationSpec(f.type, f.customSpecs);
  const checklist = checklistFromStatus(status);
  const isPoured =
    status === 'concreted' || status === 'curing' || status === 'completed';
  const dated = stampFoundationStageDates({
    nextChecklist: checklist,
    prevStageDates: f.stageDates,
    pourDate: f.pourDate,
    completedDate: f.completedDate,
    today,
  });
  return {
    ...f,
    status,
    checklist,
    stageDates: dated.stageDates,
    pourDate: dated.pourDate,
    completedDate: dated.completedDate,
    actualCementBagsUsed:
      isPoured && f.actualCementBagsUsed === 0
        ? spec.cementBags
        : f.actualCementBagsUsed,
    actualSandBagsUsed:
      isPoured && f.actualSandBagsUsed === 0
        ? spec.sandBags
        : f.actualSandBagsUsed,
    actualGravelBagsUsed:
      isPoured && f.actualGravelBagsUsed === 0
        ? spec.gravelBags
        : f.actualGravelBagsUsed,
  };
}

function applyFoundationCustomSpecsPatch(
  f: FoundationRecord,
  patch: Partial<FoundationCustomSpecs>
): FoundationRecord {
  const merged: FoundationCustomSpecs = {
    ...(f.customSpecs ?? {}),
    ...patch,
  };
  const cleaned = Object.fromEntries(
    Object.entries(merged).filter(([, value]) => value !== undefined)
  ) as FoundationCustomSpecs;
  return {
    ...f,
    customSpecs: Object.keys(cleaned).length > 0 ? cleaned : undefined,
  };
}

type InspectionHolder = {
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
};

function patchInspectionItemInHolder<T extends InspectionHolder>(
  holder: T,
  key: FoundationInspectionItemKey,
  patch: Partial<FoundationInspectionEntry>
): T {
  const currentMap = holder.inspectionChecklist ?? {};
  const prevEntry: FoundationInspectionEntry = currentMap[key] ?? {
    status: 'Pending',
    remarks: '',
  };
  const customInspectionItems = holder.customInspectionItems?.map((ci) =>
    ci.key === key
      ? {
        ...ci,
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.planMeasurement !== undefined
          ? { planMeasurement: patch.planMeasurement }
          : {}),
      }
      : ci
  );
  return {
    ...holder,
    ...(customInspectionItems ? { customInspectionItems } : {}),
    inspectionChecklist: {
      ...currentMap,
      [key]: {
        ...prevEntry,
        ...patch,
      },
    },
  };
}

function addInspectionItemInHolder<T extends InspectionHolder>(
  holder: T,
  item: {
    description: string;
    planMeasurement: string;
    status?: FoundationInspectionStatus;
    actualMeasurement?: string;
    remarks?: string;
  }
): T {
  const description = item.description.trim();
  if (!description) return holder;
  const newKey = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const customInspectionItems = [
    ...(holder.customInspectionItems ?? []),
    { key: newKey, description, planMeasurement: item.planMeasurement },
  ];
  return {
    ...holder,
    customInspectionItems,
    inspectionChecklist: {
      ...(holder.inspectionChecklist ?? {}),
      [newKey]: {
        status: item.status ?? 'Pending',
        description,
        planMeasurement: item.planMeasurement,
        actualMeasurement: item.actualMeasurement ?? '',
        remarks: item.remarks ?? '',
      },
    },
  };
}

function removeInspectionItemInHolder<T extends InspectionHolder>(
  holder: T,
  key: FoundationInspectionItemKey
): T {
  const isCustom = (holder.customInspectionItems ?? []).some((ci) => ci.key === key);
  const nextMap = { ...(holder.inspectionChecklist ?? {}) };
  delete nextMap[key];
  const hasEntries = Object.keys(nextMap).length > 0;
  if (isCustom) {
    const remainingCustom = (holder.customInspectionItems ?? []).filter(
      (ci) => ci.key !== key
    );
    return {
      ...holder,
      customInspectionItems: remainingCustom.length > 0 ? remainingCustom : undefined,
      inspectionChecklist: hasEntries ? nextMap : undefined,
    };
  }
  const removedSet = new Set(holder.removedInspectionKeys ?? []);
  removedSet.add(key);
  return {
    ...holder,
    removedInspectionKeys: Array.from(removedSet),
    inspectionChecklist: hasEntries ? nextMap : undefined,
  };
}

function resetInspectionChecklistInHolder<T extends InspectionHolder>(holder: T): T {
  return {
    ...holder,
    inspectionChecklist: undefined,
    customInspectionItems: undefined,
    removedInspectionKeys: undefined,
  };
}

function syncVerticalMastFlags(vm: VerticalMastState): VerticalMastState {
  const normalized = normalizeVerticalMastState(vm);
  const s03 = normalized.sections.find((s) => s.hasPlatform);
  const topSec = normalized.sections.find((s) => s.hasLightningRod);
  return {
    ...normalized,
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

export interface HaulingTripInputItem {
  materialId?: string;
  itemLabel: string;
  material: HaulingMaterialCategory;
  unitLabel: string;
  quantity: number;
  totalKg: number;
}

export interface HaulingTripInput {
  date: string;
  haulerName: string;
  tripNumber: 1 | 2;
  items: HaulingTripInputItem[];
  weather?: string;
  remarks?: string;
}

function buildHaulingTripEntries(
  trip: HaulingTripInput,
  tripGroupId = `trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  rateConfig?: { creditBlockKg: number; ratePerBlockPhp: number }
): HaulingLogEntry[] {
  const haulerName = trip.haulerName.trim() || 'Unnamed Hauler';
  const weather = trip.weather?.trim() || 'Field Log';
  const remarks = trip.remarks?.trim() || '';

  return trip.items
    .filter((item) => item.quantity > 0 || item.totalKg > 0)
    .map((item, idx) => {
      const quantity = Math.max(0, Number(item.quantity) || 0);
      const totalKg = Number(Math.max(0, Number(item.totalKg) || 0).toFixed(2));
      const kgPerUnit = quantity > 0 ? Number((totalKg / quantity).toFixed(2)) : totalKg;
      const equivalentCuM =
        item.material === 'sand' || item.material === 'gravel'
          ? Number((quantity / BAGS_PER_CUBIC_METER).toFixed(2))
          : 0;
      return {
        id: `hl-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: trip.date,
        haulerName,
        tripNumber: trip.tripNumber,
        tripGroupId,
        materialId: item.materialId,
        itemLabel: item.itemLabel.trim() || 'Material',
        horsesUsed: 1,
        tripsCount: idx === 0 ? 1 : 0,
        material: item.material,
        unitLabel: item.unitLabel.trim() || 'pcs',
        quantity,
        kgPerUnit,
        totalKg,
        equivalentCuM,
        ...(rateConfig
          ? {
              effectiveCreditBlockKg: rateConfig.creditBlockKg,
              effectiveRatePerBlockPhp: rateConfig.ratePerBlockPhp,
            }
          : {}),
        destinationFoundationId: 'STOCKPILE',
        weather,
        remarks,
      };
    });
}

function appendHaulerToRoster(
  roster: string[] | undefined,
  haulerName: string
): string[] {
  const trimmed = haulerName.trim();
  const existing = roster ?? [];
  if (!trimmed) return existing;
  if (existing.some((n) => n.trim().toLowerCase() === trimmed.toLowerCase())) {
    return existing;
  }
  return [...existing, trimmed];
}

function appendHaulerToManpowerRoster(
  project: MastProjectState,
  haulerName: string
): ManpowerMember[] {
  const trimmed = haulerName.trim();
  const base = resolveManpowerRoster(project);
  if (!trimmed) return base;
  const key = trimmed.toLowerCase();
  const existingIdx = base.findIndex(
    (m) => m.category === 'hauler' && m.name.trim().toLowerCase() === key
  );
  if (existingIdx >= 0) {
    if (!base[existingIdx].active) {
      return base.map((m, idx) =>
        idx === existingIdx ? { ...m, active: true } : m
      );
    }
    return base;
  }
  return [
    ...base,
    {
      id: `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      category: 'hauler',
      position: 'Horse Hauler',
      dailyRatePhp: 0,
      active: true,
    },
  ];
}

function buildLinkedHaulerRecordsForSnapshot(
  snapshot: Pick<HaulerPayrollSnapshot, 'title' | 'items'>,
  snapshotId: string,
  date: string
): HaulerPayoutRecord[] {
  const stamp = Date.now().toString(36);
  const records: HaulerPayoutRecord[] = [];
  snapshot.items.forEach((item, idx) => {
    if (item.payoutReleasedPhp > 0) {
      records.push({
        id: `pay-${stamp}-${idx}-p-${Math.random().toString(36).slice(2, 6)}`,
        date,
        haulerName: item.haulerName,
        amountPhp: item.payoutReleasedPhp,
        kind: 'payout',
        notes: `Hauler Payroll: ${snapshot.title}`,
        payrollSnapshotId: snapshotId,
      });
    }
    const ded = item.deductionPhp ?? 0;
    if (ded > 0) {
      records.push({
        id: `pay-${stamp}-${idx}-d-${Math.random().toString(36).slice(2, 6)}`,
        date,
        haulerName: item.haulerName,
        amountPhp: ded,
        kind: 'deduction',
        notes: item.deductionNote?.trim()
          ? `Deduction (${item.deductionNote.trim()}): ${snapshot.title}`
          : `Hauler Deduction: ${snapshot.title}`,
        payrollSnapshotId: snapshotId,
      });
    }
  });
  return records;
}

function deriveLegacyHaulerNames(roster: ManpowerMember[]): string[] {
  return roster
    .filter((m) => m.category === 'hauler' && m.active)
    .map((m) => m.name.trim())
    .filter(Boolean);
}

function buildHaulingRecord(
  entry: Omit<HaulingLogEntry, 'id' | 'totalKg' | 'equivalentCuM'>
): HaulingLogEntry {
  const totalKg = Number((entry.quantity * entry.kgPerUnit).toFixed(2));
  const equivalentCuM =
    entry.material === 'sand' || entry.material === 'gravel'
      ? Number((entry.quantity / BAGS_PER_CUBIC_METER).toFixed(2))
      : 0;
  return {
    ...entry,
    id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    totalKg,
    equivalentCuM,
  };
}

interface ProjectStore {
  projects: SavedProjectRecord[];
  activeProjectId: string;
  project: MastProjectState;
  selectedFoundationId: string;
  storageHydrated: boolean;
  hydrateFromStorage: () => Promise<void>;
  createProject: (options?: CreateProjectOptions) => string;
  switchProject: (projectId: string) => void;
  duplicateProject: (projectId: string, newName?: string) => string | null;
  deleteProject: (projectId: string) => void;
  importProjectAsNew: (jsonText: string) => string;
  selectFoundation: (id: string) => void;
  updateFoundationStatus: (id: string, status: FoundationStatus) => void;
  toggleFoundationChecklistItem: (
    id: string,
    key: keyof FoundationStageChecklist
  ) => FoundationChecklistViolation | null;
  updateFoundationDetails: (
    id: string,
    patch: Partial<
      Pick<
        FoundationRecord,
        | 'pourDate'
        | 'completedDate'
        | 'stageDates'
        | 'actualCementBagsUsed'
        | 'actualSandBagsUsed'
        | 'actualGravelBagsUsed'
        | 'notes'
      >
    >
  ) => void;
  updateFoundationBatch: (
    id: string,
    batch: {
      status?: FoundationStatus;
      detailsPatch?: Partial<
        Pick<
          FoundationRecord,
          | 'pourDate'
          | 'completedDate'
          | 'stageDates'
          | 'actualCementBagsUsed'
          | 'actualSandBagsUsed'
          | 'actualGravelBagsUsed'
          | 'notes'
        >
      >;
      customSpecsPatch?: Partial<FoundationCustomSpecs>;
    }
  ) => void;
  updateFoundationInspectionItem: (
    id: string,
    key: FoundationInspectionItemKey,
    patch: Partial<FoundationInspectionEntry>
  ) => void;
  addFoundationInspectionItem: (
    id: string,
    item: {
      description: string;
      planMeasurement: string;
      status?: FoundationInspectionStatus;
      actualMeasurement?: string;
      remarks?: string;
    }
  ) => void;
  removeFoundationInspectionItem: (
    id: string,
    key: FoundationInspectionItemKey
  ) => void;
  resetFoundationInspectionChecklist: (id: string) => void;
  updateFoundationInspectionMeta: (
    id: string,
    patch: Partial<FoundationInspectionMeta>
  ) => void;
  updateFoundationPourCard: (
    id: string,
    patch: Partial<FoundationPourCardData>
  ) => void;
  updateFoundationRebarWorkControl: (
    id: string,
    patch: Partial<FoundationRebarWorkControlData>
  ) => void;
  updateFoundationMaterial: (
    id: string,
    key: FoundationManualMaterialKey,
    patch: Partial<FoundationManualMaterialEntry>
  ) => void;
  resetFoundationMaterials: (id: string) => void;
  updateFoundationCustomSpecs: (
    id: string,
    patch: Partial<FoundationCustomSpecs>
  ) => void;
  resetFoundationCustomSpecs: (id: string) => void;
  addHaulingLog: (entry: Omit<HaulingLogEntry, 'id' | 'totalKg' | 'equivalentCuM'>) => void;
  addHaulingBatch: (
    entries: Omit<HaulingLogEntry, 'id' | 'totalKg' | 'equivalentCuM'>[]
  ) => void;
  deleteHaulingLog: (id: string) => void;
  deleteHaulingLogs: (ids: string[]) => void;
  addHaulingTrip: (trip: HaulingTripInput) => void;
  replaceHaulingTrip: (oldItemIds: string[], trip: HaulingTripInput) => void;
  updateCentralMaterial: (
    id: string,
    patch: Partial<Omit<CentralMaterialItem, 'id'>>
  ) => void;
  addCentralMaterial: (item: Omit<CentralMaterialItem, 'id'>) => string;
  deleteCentralMaterial: (id: string) => void;
  setProjectMaterialsTracking: (next: ProjectMaterialsTracking) => void;
  addHaulerRosterMember: (name: string) => void;
  addHaulerPayout: (payout: Omit<HaulerPayoutRecord, 'id'>) => void;
  deleteHaulerPayout: (id: string) => void;
  addManpowerMember: (member: Omit<ManpowerMember, 'id'>) => string;
  updateManpowerMember: (
    id: string,
    patch: Partial<Omit<ManpowerMember, 'id'>>
  ) => void;
  deleteManpowerMember: (id: string) => void;
  updateManpowerIdConfig: (patch: Partial<ManpowerIdCardConfig>) => void;
  setCivilAttendanceForDate: (
    date: string,
    presentMemberIds: string[],
    notes?: string
  ) => void;
  toggleCivilAttendanceMember: (date: string, memberId: string) => void;
  createCivilPayrollSnapshot: (
    snapshot: Omit<CivilWorksPayrollSnapshot, 'id' | 'createdAt'>
  ) => string;
  updateCivilPayrollStatus: (
    id: string,
    status: 'generated' | 'paid',
    paidDate?: string
  ) => void;
  deleteCivilPayrollSnapshot: (id: string) => void;
  createHaulerPayrollSnapshot: (
    snapshot: Omit<HaulerPayrollSnapshot, 'id' | 'createdAt'>
  ) => string;
  updateHaulerPayrollStatus: (
    id: string,
    status: 'generated' | 'paid',
    paidDate?: string
  ) => void;
  deleteHaulerPayrollSnapshot: (id: string) => void;
  updateHaulingRateConfig: (patch: Partial<HaulingRateConfig>) => void;
  syncDailyLogDeliveriesFromHauling: (logId: string) => void;
  addDailyLog: (
    entry: Omit<DailyActivityLogEntry, 'id' | 'totalWorkers' | 'totalManHours'>,
    options?: {
      removedSharedPhotoIds?: string[];
      removedSharedActivityIds?: string[];
    }
  ) => void;
  updateDailyLog: (
    id: string,
    patch: Partial<Omit<DailyActivityLogEntry, 'id'>>,
    options?: {
      removedSharedPhotoIds?: string[];
      removedSharedActivityIds?: string[];
    }
  ) => void;
  deleteDailyLog: (id: string) => void;
  addWeeklyReport: (
    entry: Omit<WeeklyProgressReportEntry, 'id' | 'createdAt' | 'updatedAt'>,
    options?: {
      removedSharedPhotoIds?: string[];
      removedSharedActivityIds?: string[];
    }
  ) => string;
  updateWeeklyReport: (
    id: string,
    patch: Partial<Omit<WeeklyProgressReportEntry, 'id' | 'createdAt'>>,
    options?: {
      removedSharedPhotoIds?: string[];
      removedSharedActivityIds?: string[];
    }
  ) => void;
  deleteWeeklyReport: (id: string) => void;
  setWeeklyReportStartDay: (day: WeekStartDay) => void;
  updateProjectMeta: (
    patch: Partial<Pick<MastProjectState, 'projectName' | 'location' | 'preparedBy' | 'contractor'>>
  ) => void;
  updateReportDetails: (patch: Partial<ReportDetailsSpec>) => void;
  updateSafetyData: (
    updater: (current: SafetyOfficerWorkspaceData) => SafetyOfficerWorkspaceData
  ) => void;
  updateSiteSurveyData: (
    updater: (current: SiteSurveyWorkspaceData) => SiteSurveyWorkspaceData
  ) => void;
  updateClientCloseout: (
    updater: (current: ClientCloseoutReportsData) => ClientCloseoutReportsData
  ) => void;
  updateInventoryItem: (
    id: string,
    patch: Partial<Pick<SiteEquipmentItem, 'onHandQty' | 'deliveredQty' | 'remarks'>>
  ) => void;
  addEquipmentTool: (item: Omit<CompanyEquipmentItem, 'id' | 'updatedAt'>) => string;
  updateEquipmentTool: (
    id: string,
    patch: Partial<Omit<CompanyEquipmentItem, 'id'>>
  ) => void;
  deleteEquipmentTool: (id: string) => void;
  addStandardEquipmentTools: () => number;
  addProjectFile: (
    item: Omit<ProjectFileItem, 'id' | 'uploadedAt'> & { id?: string; uploadedAt?: string },
    projectFolderId?: string
  ) => string;
  updateProjectFile: (
    id: string,
    patch: Partial<Omit<ProjectFileItem, 'id'>>
  ) => void;
  bulkUpdateProjectFiles: (
    updates: Array<{ id: string; patch: Partial<Omit<ProjectFileItem, 'id'>> }>
  ) => void;
  deleteProjectFile: (id: string) => void;
  bulkDeleteProjectFiles: (ids: string[]) => void;
  setGoogleDriveFolderId: (folderId: string | undefined) => void;
  setProjectEnabledModules: (modules: ProjectModuleKey[]) => void;
  updateGeneralConstructionMeta: (
    patch: Partial<
      Pick<
        GeneralConstructionState,
        'template' | 'scopeSummary' | 'defaultMaterials'
      >
    >
  ) => void;
  addConstructionWorkPackage: (pkg: ConstructionWorkPackage) => string;
  updateConstructionWorkPackage: (
    id: string,
    patch: Partial<Omit<ConstructionWorkPackage, 'id'>>
  ) => void;
  deleteConstructionWorkPackage: (id: string) => void;
  reorderConstructionWorkPackages: (orderedIds: string[]) => void;
  addGeneralConstructionScopePack: (packId: ScopePackId) => number;
  updateWorkPackageInspectionItem: (
    id: string,
    key: FoundationInspectionItemKey,
    patch: Partial<FoundationInspectionEntry>
  ) => void;
  addWorkPackageInspectionItem: (
    id: string,
    item: {
      description: string;
      planMeasurement: string;
      status?: FoundationInspectionStatus;
      actualMeasurement?: string;
      remarks?: string;
    }
  ) => void;
  removeWorkPackageInspectionItem: (
    id: string,
    key: FoundationInspectionItemKey
  ) => void;
  updateWorkPackageInspectionMeta: (
    id: string,
    patch: Partial<FoundationInspectionMeta>
  ) => void;
  addCustomActivityLocation: (label: string) => void;
  removeCustomActivityLocation: (label: string) => void;
  setProjectPhase: (phase: ProjectType) => void;
  loadSampleData: () => void;
  resetCleanBaseline: () => void;
  importProjectJson: (jsonText: string) => void;
  exportProjectJson: () => string;
  importWorkspaceJson: (jsonText: string) => { importedCount: number; totalCount: number };
  exportWorkspaceJson: () => string;

  // Vertical Mast Tower phase actions
  updateTowerSectionStatus: (
    id: string,
    status: TowerSectionStatus
  ) => VerticalMastOrderViolation | null;
  toggleTowerSectionChecklistItem: (
    id: string,
    key: keyof TowerSectionChecklist
  ) => VerticalMastOrderViolation | null;
  updateTowerSectionDetails: (
    id: string,
    patch: Partial<
      Pick<
        TowerSectionRecord,
        | 'installedDate'
        | 'verifiedDate'
        | 'stageDates'
        | 'verticalityMm'
        | 'notes'
        | 'legSpec'
        | 'boltSpec'
      >
    >
  ) => void;
  batchUpdateTowerSectionRange: (
    fromSectionNo: number,
    toSectionNo: number,
    status: TowerSectionStatus
  ) => VerticalMastOrderViolation | null;
  updateGuyLayerStatus: (
    id: string,
    status: GuyLayerStatus
  ) => VerticalMastOrderViolation | null;
  updateGuyLayerSector: (
    id: string,
    sector: Exclude<SectorId, 'CENTER'>,
    patch: Partial<GuySectorProgress>
  ) => VerticalMastOrderViolation | null;
  toggleGuyLayerSectorInstalled: (
    id: string,
    sector: Exclude<SectorId, 'CENTER'>
  ) => VerticalMastOrderViolation | null;
  toggleGuyLayerAllTensioned: (id: string) => VerticalMastOrderViolation | null;
  updateGuyLayerDetails: (
    id: string,
    patch: Partial<
      Pick<GuyLayerRecord, 'installedDate' | 'verifiedDate' | 'notes' | 'cableSpec' | 'sectors'>
    >
  ) => void;
  updateMastInspectionItem: (
    targetKind: 'section' | 'guy_layer',
    id: string,
    key: FoundationInspectionItemKey,
    patch: Partial<FoundationInspectionEntry>
  ) => void;
  addMastInspectionItem: (
    targetKind: 'section' | 'guy_layer',
    id: string,
    item: {
      description: string;
      planMeasurement: string;
      status?: FoundationInspectionStatus;
      actualMeasurement?: string;
      remarks?: string;
    }
  ) => void;
  removeMastInspectionItem: (
    targetKind: 'section' | 'guy_layer',
    id: string,
    key: FoundationInspectionItemKey
  ) => void;
  resetMastInspectionChecklist: (
    targetKind: 'section' | 'guy_layer',
    id: string
  ) => void;
  updateMastInspectionMeta: (
    targetKind: 'section' | 'guy_layer',
    id: string,
    patch: Partial<FoundationInspectionMeta>
  ) => void;

  // PV LiDAR Station actions
  setLidarLayoutVariant: (variant: LidarLayoutVariant) => void;
  updateLidarFootingStatus: (id: string, status: FoundationStatus) => void;
  toggleLidarFootingChecklistItem: (
    id: string,
    key: keyof FoundationStageChecklist
  ) => void;
  updateLidarFootingDetails: (
    id: string,
    patch: Partial<
      Pick<LidarFootingRecord, 'pourDate' | 'completedDate' | 'stageDates' | 'notes'>
    >
  ) => void;
  batchUpdateLidarFootings: (ids: string[], status: FoundationStatus) => void;
  updateLidarSubsystemStatus: (
    id: LidarSubsystemId,
    status: LidarSubsystemStatus
  ) => void;
  toggleLidarSubsystemChecklistItem: (
    id: LidarSubsystemId,
    key: keyof LidarSubsystemChecklist
  ) => void;
  updateLidarSubsystemDetails: (
    id: LidarSubsystemId,
    patch: Partial<
      Pick<LidarSubsystemRecord, 'installedDate' | 'verifiedDate' | 'stageDates' | 'notes'>
    >
  ) => void;
  addLidarPhoto: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    photo: WeeklyReportDocumentationItem
  ) => void;
  deleteLidarPhoto: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    photoId: string
  ) => void;
  updateLidarInspectionItem: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    key: FoundationInspectionItemKey,
    patch: Partial<FoundationInspectionEntry>
  ) => void;
  addLidarInspectionItem: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    item: {
      description: string;
      planMeasurement: string;
      status?: FoundationInspectionStatus;
      actualMeasurement?: string;
      remarks?: string;
    }
  ) => void;
  removeLidarInspectionItem: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    key: FoundationInspectionItemKey
  ) => void;
  resetLidarInspectionChecklist: (
    targetKind: 'footing' | 'subsystem',
    id: string
  ) => void;
  updateLidarInspectionMeta: (
    targetKind: 'footing' | 'subsystem',
    id: string,
    patch: Partial<FoundationInspectionMeta>
  ) => void;

  // Online Cloud Sync & Client Showcase Visibility Actions
  updateProjectClientSettings: (
    projectId: string,
    patch: Partial<ClientShowcaseSettings>,
    options?: { skipAutoSync?: boolean }
  ) => void;
  applyUploadedImageUrls: (
    projectId: string,
    urlMap: ReadonlyMap<string, string>
  ) => void;
  applyCloudWorkspace: (cloudProjects: SavedProjectRecord[]) => void;
  applyScopedWorkspace: (scopedProjects: SavedProjectRecord[]) => void;
  applyCloudSyncResult: (
    projectId: string,
    serverRecord: SavedProjectRecord,
    expectedSnapshotUpdatedAt?: string
  ) => void;
  markProjectSyncStatus: (
    projectId: string,
    syncStatus: ProjectSyncStatus
  ) => void;
}

export const useProjectStore = create<ProjectStore>((set, get) => {
  const initialWorkspace = createFallbackWorkspace();
  const initialActive = initialWorkspace.projects[0];

  return {
    projects: initialWorkspace.projects,
    activeProjectId: initialActive.id,
    project: initialActive.state,
    selectedFoundationId: initialActive.state.foundations[0]?.id ?? 'PF-0',
    storageHydrated: !isIndexedDbAvailable(),

    hydrateFromStorage: () => {
      if (hydrationPromise) return hydrationPromise;
      const generation = accessGeneration;
      hydrationPromise = (async () => {
        if (typeof window === 'undefined') {
          set({ storageHydrated: true });
          return;
        }
        try {
          await flushAllWorkspaceWriters();
          if (navigator.storage?.persist) {
            void navigator.storage.persist().catch(() => { });
          }

          let loaded: WorkspacePayload | null = null;
          if (isIndexedDbAvailable()) {
            // 1. Try granular workspace index first
            const index = await idbGet<WorkspaceIndexPayload>(WORKSPACE_INDEX_STORAGE_KEY);
            if (index && Array.isArray(index.projectIds) && index.projectIds.length > 0) {
              const records = await Promise.all(
                index.projectIds.map((pid) => idbGet<SavedProjectRecord>(getProjectStorageKey(pid)))
              );
              const validProjects = records
                .filter((p): p is SavedProjectRecord =>
                  Boolean(p && p.id && isValidProjectState(p.state))
                )
                .map(normalizeProjectRecord);

              if (validProjects.length > 0) {
                loaded = {
                  activeProjectId: index.activeProjectId || validProjects[0].id,
                  projects: validProjects,
                };
              }
            }

            // 2. If no granular index, check old monolithic IDB key
            if (!loaded) {
              const idbRaw = await idbGet<WorkspacePayload>(WORKSPACE_STORAGE_KEY);
              loaded = parseWorkspacePayload(idbRaw);
              if (loaded && loaded.projects.length > 0) {
                // Automatically migrate monolithic IDB record to granular keys
                for (const p of loaded.projects) {
                  await idbSet(getProjectStorageKey(p.id), p);
                }
                await idbSet(WORKSPACE_INDEX_STORAGE_KEY, {
                  activeProjectId: loaded.activeProjectId,
                  projectIds: loaded.projects.map((p) => p.id),
                });
                void idbDelete(WORKSPACE_STORAGE_KEY);
              }
            }
          }

          if (!loaded) {
            const workspaceRaw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
            const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
            try {
              loaded =
                parseWorkspacePayload(workspaceRaw) ??
                parseLegacyWorkspacePayload(legacyRaw);
            } catch {
              loaded = null;
            }

            if (loaded && loaded.projects.length > 0 && isIndexedDbAvailable()) {
              // Automatically migrate localStorage to granular IDB
              for (const p of loaded.projects) {
                await idbSet(getProjectStorageKey(p.id), p);
              }
              await idbSet(WORKSPACE_INDEX_STORAGE_KEY, {
                activeProjectId: loaded.activeProjectId,
                projectIds: loaded.projects.map((p) => p.id),
              });
              try {
                window.localStorage.removeItem(WORKSPACE_STORAGE_KEY);
                window.localStorage.removeItem(LEGACY_STORAGE_KEY);
              } catch {
                // Ignore localStorage cleanup errors
              }
            }
          }

          if (generation !== accessGeneration) return;
          if (loaded && loaded.projects.length > 0) {
            const active =
              loaded.projects.find((p) => p.id === loaded.activeProjectId) ??
              loaded.projects[0];
            set({
              projects: loaded.projects,
              activeProjectId: active.id,
              project: active.state,
              selectedFoundationId: active.state.foundations[0]?.id ?? 'PF-0',
            });
          } else if (get().projects.length === 0 || !get().activeProjectId) {
            const fallback = createFallbackWorkspace();
            const active = fallback.projects[0];
            set({
              projects: fallback.projects,
              activeProjectId: active.id,
              project: active.state,
              selectedFoundationId: active.state.foundations[0]?.id ?? 'PF-0',
            });
          }
        } catch {
          // Ignore storage read/migration errors and continue with fallback workspace
        } finally {
          if (generation === accessGeneration) set({ storageHydrated: true });
        }
      })();
      return hydrationPromise;
    },

    createProject: (options = {}) => {
      const s = get();
      const projectType: ProjectType = options.projectType ?? 'foundation';
      if (projectType === 'site_survey') {
        const inherited = extractInheritedMastReportDetails(
          s.projects,
          s.activeProjectId
        );
        const nextState = createCleanSiteSurveyProject({
          projectName:
            options.projectName?.trim() || `Site Survey ${s.projects.length + 1}`,
          location: options.location?.trim() || '',
          contractor:
            options.contractor !== undefined
              ? options.contractor.trim()
              : inherited.contractor,
          preparedBy:
            options.preparedBy !== undefined
              ? options.preparedBy.trim()
              : inherited.preparedBy,
          referenceNo: options.referenceNo?.trim() || '',
          inherited,
          copyLogos: options.copyLogosFromCurrent !== false,
          includeStarterReport: options.template === 'sample',
        });
        const record: SavedProjectRecord = {
          ...buildSavedRecord(nextState),
          syncStatus: 'pending',
        };
        const projects = [record, ...s.projects];
        persistWorkspace(record.id, projects);
        set({
          projects,
          activeProjectId: record.id,
          project: record.state,
          selectedFoundationId: 'PF-0',
        });
        activeSyncHooks.onProjectCreated?.(record);
        return record.id;
      }

      const base =
        projectType === 'safety_officer'
          ? createCleanSafetyOfficerProject({
              projectName: options.projectName,
              location: options.location,
              contractor: options.contractor,
              preparedBy: options.preparedBy,
              includeStarterReports: options.template === 'sample',
            })
          : projectType === 'general_construction'
            ? createCleanGeneralConstructionProject({
                template: options.generalConstructionTemplate ?? 'building',
                projectName: options.projectName,
                location: options.location,
                contractor: options.contractor,
                preparedBy: options.preparedBy,
                scopeSummary: options.scopeSummary,
                initialScopePacks: options.initialScopePacks,
                enabledModules: options.enabledModules,
                includeStarterData: options.template === 'sample',
              })
            : projectType === 'lidar'
              ? options.template === 'sample'
                ? createSampleLidarProject(options.lidarLayoutVariant)
                : createCleanLidarProject(options.lidarLayoutVariant)
              : projectType === 'vertical_mast'
                ? options.template === 'sample'
                  ? createSampleVerticalMastProject()
                  : createCleanVerticalMastProject()
                : options.template === 'sample'
                  ? createSampleMast2Project()
                  : (() => {
                    const clean = createCleanBaselineProject();
                    return {
                      ...clean,
                      foundations: clean.foundations.map((f) => ({
                        ...f,
                        status: 'not_started' as const,
                        checklist: emptyChecklist(),
                        notes: '',
                      })),
                    };
                  })();
      const projectName = options.projectName?.trim() || `Project ${s.projects.length + 1}`;
      const location = options.location?.trim() || base.location;
      const contractor = options.contractor?.trim() || base.contractor;
      const preparedBy = options.preparedBy?.trim() || base.preparedBy;
      const towerHeightM =
        projectType === 'safety_officer' || projectType === 'general_construction'
          ? 0
          : projectType === 'lidar'
            ? 2.8
            : typeof options.towerHeightM === 'number' && options.towerHeightM > 0
              ? options.towerHeightM
              : base.towerHeightM;
      const inheritedLogos =
        options.copyLogosFromCurrent && s.project.reportDetails?.logos
          ? cloneProjectState(s.project).reportDetails?.logos
          : undefined;
      const resolvedModules =
        options.enabledModules && options.enabledModules.length > 0
          ? normalizeEnabledModules(options.enabledModules)
          : base.enabledModules;
      const nextState: MastProjectState = {
        ...base,
        projectType,
        ...(resolvedModules ? { enabledModules: resolvedModules } : {}),
        ...(projectType === 'safety_officer' ||
        projectType === 'lidar' ||
        projectType === 'general_construction'
          ? {}
          : {
              verticalMast:
                base.verticalMast ?? createInitialVerticalMastState(),
            }),
        ...(projectType === 'lidar'
          ? {
              lidar:
                base.lidar ??
                createInitialLidarStationState(
                  options.template === 'sample' ? 'sample' : 'clean',
                  options.lidarLayoutVariant
                ),
            }
          : {}),
        projectName,
        location,
        contractor,
        preparedBy,
        towerHeightM,
        lastUpdated: todayLocalIso(),
        reportDetails: {
          ...(base.reportDetails ?? {}),
          projectName,
          projectLocation: location,
          contractor,
          preparedBy,
          ...(projectType === 'safety_officer'
            ? { safetyOfficerBy: preparedBy }
            : {}),
          ...(options.referenceNo?.trim()
            ? { referenceNo: options.referenceNo.trim() }
            : {}),
          ...(options.copyLogosFromCurrent && s.project.reportDetails?.logoHeightPx
            ? { logoHeightPx: s.project.reportDetails.logoHeightPx }
            : {}),
          ...(inheritedLogos ? { logos: inheritedLogos } : {}),
        },
      };
      const record: SavedProjectRecord = {
        ...buildSavedRecord(nextState),
        syncStatus: 'pending',
      };
      const projects = [record, ...s.projects];
      persistWorkspace(record.id, projects);
      set({
        projects,
        activeProjectId: record.id,
        project: record.state,
        selectedFoundationId: record.state.foundations[0]?.id ?? 'PF-0',
      });
      activeSyncHooks.onProjectCreated?.(record);
      return record.id;
    },

    switchProject: (projectId) =>
      set((s) => {
        const target = s.projects.find((p) => p.id === projectId);
        if (!target) return s;
        persistWorkspace(target.id, s.projects, 'none');
        return {
          activeProjectId: target.id,
          project: target.state,
          selectedFoundationId: target.state.foundations[0]?.id ?? 'PF-0',
        };
      }),

    duplicateProject: (projectId, newName) => {
      const s = get();
      const source = s.projects.find((p) => p.id === projectId);
      if (!source) return null;
      const cloned = cloneProjectState(source.state);
      const sourceName =
        cloned.reportDetails?.projectName?.trim() || cloned.projectName;
      const copyName = newName?.trim() || `${sourceName} (Copy)`;
      const today = todayLocalIso();
      const nextState: MastProjectState = {
        ...cloned,
        projectName: copyName,
        lastUpdated: today,
        reportDetails: {
          ...(cloned.reportDetails ?? {}),
          projectName: copyName,
        },
      };
      const record: SavedProjectRecord = {
        ...buildSavedRecord(nextState),
        syncStatus: 'pending',
      };
      const projects = [record, ...s.projects];
      persistWorkspace(record.id, projects);
      set({
        projects,
        activeProjectId: record.id,
        project: record.state,
        selectedFoundationId: record.state.foundations[0]?.id ?? 'PF-0',
      });
      activeSyncHooks.onProjectCreated?.(record);
      return record.id;
    },

    deleteProject: (projectId) => {
      const writer = projectWriters.get(projectId);
      projectWriters.delete(projectId);
      void (writer ? writer.cancel() : Promise.resolve()).then(() =>
        idbDelete(getProjectStorageKey(projectId))
      );
      set((s) => {
        const remaining = s.projects.filter((p) => p.id !== projectId);
        if (remaining.length === 0) {
          const fresh: SavedProjectRecord = {
            ...buildSavedRecord(createCleanBaselineProject()),
            syncStatus: 'local_only',
          };
          persistWorkspace(fresh.id, [fresh], fresh.id);
          return {
            projects: [fresh],
            activeProjectId: fresh.id,
            project: fresh.state,
            selectedFoundationId: fresh.state.foundations[0]?.id ?? 'PF-0',
          };
        }
        const nextActive =
          s.activeProjectId === projectId
            ? remaining[0]
            : remaining.find((p) => p.id === s.activeProjectId) ?? remaining[0];
        persistWorkspace(nextActive.id, remaining, 'none');
        return {
          projects: remaining,
          activeProjectId: nextActive.id,
          project: nextActive.state,
          selectedFoundationId:
            s.activeProjectId === projectId
              ? nextActive.state.foundations[0]?.id ?? 'PF-0'
              : s.selectedFoundationId,
        };
      });
      activeSyncHooks.onProjectDeleted?.(projectId);
    },

    importProjectAsNew: (jsonText) => {
      const parsed = JSON.parse(jsonText) as MastProjectState;
      if (!isValidProjectState(parsed)) {
        throw new Error('Invalid project JSON file.');
      }
      const s = get();
      const rawRecord = buildSavedRecord(parsed);
      const normalizedRecord = normalizeProjectRecord(rawRecord);
      const record: SavedProjectRecord = {
        ...normalizedRecord,
        syncStatus: 'pending',
      };
      const projects = [record, ...s.projects];
      persistWorkspace(record.id, projects);
      set({
        projects,
        activeProjectId: record.id,
        project: record.state,
        selectedFoundationId: record.state.foundations[0]?.id ?? 'PF-0',
      });
      activeSyncHooks.onProjectCreated?.(record);
      return record.id;
    },

    selectFoundation: (id) => set({ selectedFoundationId: id }),

    updateFoundationStatus: (id, status) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id ? applyFoundationStatusToRecord(f, status, today) : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    toggleFoundationChecklistItem: (id, key) => {
      const curr = get();
      const targetFoundation = curr.project.foundations.find((f) => f.id === id);
      if (!targetFoundation) return null;

      const violation = validateFoundationChecklistToggle(targetFoundation, key);
      if (violation) {
        useUiStore.getState().setFoundationOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const nextVal = !Boolean(f.checklist[key]);
          const checklist = {
            ...f.checklist,
            [key]: nextVal,
            ...(key === 'formworkBraced' ? { anchorHardwareAligned: nextVal } : {}),
          };
          const status = deriveStatusFromChecklist(checklist);
          const spec = resolveFoundationSpec(f.type, f.customSpecs);
          const isPoured = checklist.concretePoured;
          const dated = stampFoundationStageDates({
            nextChecklist: checklist,
            prevStageDates: f.stageDates,
            pourDate: f.pourDate,
            completedDate: f.completedDate,
            today,
          });
          return {
            ...f,
            checklist,
            status,
            stageDates: dated.stageDates,
            pourDate: dated.pourDate,
            completedDate: dated.completedDate,
            actualCementBagsUsed:
              isPoured && f.actualCementBagsUsed === 0 ? spec.cementBags : f.actualCementBagsUsed,
            actualSandBagsUsed:
              isPoured && f.actualSandBagsUsed === 0 ? spec.sandBags : f.actualSandBagsUsed,
            actualGravelBagsUsed:
              isPoured && f.actualGravelBagsUsed === 0 ? spec.gravelBags : f.actualGravelBagsUsed,
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      });
      return null;
    },

    updateFoundationDetails: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id ? syncFoundationDetailsWithStageDates(f, patch) : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationBatch: (id, batch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          let updated: FoundationRecord = f;
          if (batch.customSpecsPatch) {
            updated = applyFoundationCustomSpecsPatch(updated, batch.customSpecsPatch);
          }
          if (batch.status !== undefined) {
            updated = applyFoundationStatusToRecord(updated, batch.status, today);
          }
          if (batch.detailsPatch) {
            updated = syncFoundationDetailsWithStageDates(updated, batch.detailsPatch);
          }
          return updated;
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationInspectionItem: (id, key, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const currentMap = f.inspectionChecklist ?? {};
          const prevEntry: FoundationInspectionEntry = currentMap[key] ?? {
            status: 'Pending',
            remarks: '',
          };
          const customInspectionItems = f.customInspectionItems?.map((ci) =>
            ci.key === key
              ? {
                ...ci,
                ...(patch.description !== undefined ? { description: patch.description } : {}),
                ...(patch.planMeasurement !== undefined
                  ? { planMeasurement: patch.planMeasurement }
                  : {}),
              }
              : ci
          );
          return {
            ...f,
            ...(customInspectionItems ? { customInspectionItems } : {}),
            inspectionChecklist: {
              ...currentMap,
              [key]: {
                ...prevEntry,
                ...patch,
              },
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    addFoundationInspectionItem: (id, item) =>
      set((s) => {
        const today = todayLocalIso();
        const description = item.description.trim();
        if (!description) return s;
        const newKey = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const planMeasurement = item.planMeasurement;
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const customInspectionItems = [
            ...(f.customInspectionItems ?? []),
            { key: newKey, description, planMeasurement },
          ];
          const currentMap = f.inspectionChecklist ?? {};
          return {
            ...f,
            customInspectionItems,
            inspectionChecklist: {
              ...currentMap,
              [newKey]: {
                status: item.status ?? 'Pending',
                description,
                planMeasurement,
                actualMeasurement: item.actualMeasurement ?? '',
                remarks: item.remarks ?? '',
              },
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    removeFoundationInspectionItem: (id, key) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const isCustom = (f.customInspectionItems ?? []).some((ci) => ci.key === key);
          const nextMap = { ...(f.inspectionChecklist ?? {}) };
          delete nextMap[key];
          const hasEntries = Object.keys(nextMap).length > 0;
          if (isCustom) {
            const remainingCustom = (f.customInspectionItems ?? []).filter((ci) => ci.key !== key);
            return {
              ...f,
              customInspectionItems: remainingCustom.length > 0 ? remainingCustom : undefined,
              inspectionChecklist: hasEntries ? nextMap : undefined,
            };
          }
          const removedSet = new Set(f.removedInspectionKeys ?? []);
          removedSet.add(key);
          return {
            ...f,
            removedInspectionKeys: Array.from(removedSet),
            inspectionChecklist: hasEntries ? nextMap : undefined,
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    resetFoundationInspectionChecklist: (id) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id
            ? {
              ...f,
              inspectionChecklist: undefined,
              customInspectionItems: undefined,
              removedInspectionKeys: undefined,
            }
            : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationInspectionMeta: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          return {
            ...f,
            inspectionMeta: {
              ...(f.inspectionMeta ?? {}),
              ...patch,
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationPourCard: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const prev = f.pourCard ?? {};
          return {
            ...f,
            pourCard: {
              ...prev,
              ...patch,
              ...(patch.items
                ? { items: { ...(prev.items ?? {}), ...patch.items } }
                : {}),
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationRebarWorkControl: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const prev = f.rebarWorkControl ?? {};
          return {
            ...f,
            rebarWorkControl: {
              ...prev,
              ...patch,
              ...(patch.photos
                ? { photos: { ...(prev.photos ?? {}), ...patch.photos } }
                : {}),
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationMaterial: (id, key, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) => {
          if (f.id !== id) return f;
          const currentMap = f.manualMaterials ?? {};
          const defaultRemarks =
            key === 'main_rebar' || key === 'chair_bar' ? `For ${f.id}` : '';
          const prevEntry: FoundationManualMaterialEntry = currentMap[key] ?? {
            onSite: 0,
            remarks: defaultRemarks,
          };
          return {
            ...f,
            manualMaterials: {
              ...currentMap,
              [key]: {
                ...prevEntry,
                ...patch,
              },
            },
          };
        });
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    resetFoundationMaterials: (id) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id ? { ...f, manualMaterials: undefined } : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    updateFoundationCustomSpecs: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id ? applyFoundationCustomSpecsPatch(f, patch) : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    resetFoundationCustomSpecs: (id) =>
      set((s) => {
        const today = todayLocalIso();
        const foundations = s.project.foundations.map((f) =>
          f.id === id ? { ...f, customSpecs: undefined } : f
        );
        const next: MastProjectState = { ...s.project, lastUpdated: today, foundations };
        return commitActiveProject(s, next);
      }),

    addHaulingLog: (entry) =>
      set((s) => {
        const today = todayLocalIso();
        const newLog = buildHaulingRecord(entry);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          haulingLogs: [newLog, ...s.project.haulingLogs],
        };
        return commitActiveProject(s, next);
      }),

    addHaulingBatch: (entries) =>
      set((s) => {
        if (entries.length === 0) return s;
        const today = todayLocalIso();
        const created = entries.map(buildHaulingRecord);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          haulingLogs: [...created, ...s.project.haulingLogs],
        };
        return commitActiveProject(s, next);
      }),

    deleteHaulingLog: (id) =>
      set((s) => {
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulingLogs: s.project.haulingLogs.filter((l) => l.id !== id),
        };
        return commitActiveProject(s, next);
      }),

    deleteHaulingLogs: (ids) =>
      set((s) => {
        const idSet = new Set(ids);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulingLogs: s.project.haulingLogs.filter((l) => !idSet.has(l.id)),
        };
        return commitActiveProject(s, next);
      }),

    addHaulingTrip: (trip) =>
      set((s) => {
        const rateConfig = resolveHaulingRateConfig(s.project);
        const created = buildHaulingTripEntries(trip, undefined, rateConfig);
        if (created.length === 0) return s;
        const manpowerRoster = appendHaulerToManpowerRoster(
          s.project,
          trip.haulerName
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerRoster: appendHaulerToRoster(s.project.haulerRoster, trip.haulerName),
          manpowerRoster,
          haulingLogs: [...created, ...s.project.haulingLogs],
        };
        return commitActiveProject(s, next);
      }),

    replaceHaulingTrip: (oldItemIds, trip) =>
      set((s) => {
        const removeSet = new Set(oldItemIds);
        const removedItems = s.project.haulingLogs.filter((l) =>
          removeSet.has(l.id)
        );
        const remaining = s.project.haulingLogs.filter((l) => !removeSet.has(l.id));
        const existingGroupId = removedItems.find((l) => l.tripGroupId)?.tripGroupId;
        const existingRateItem = removedItems.find(
          (l) =>
            typeof l.effectiveCreditBlockKg === 'number' &&
            typeof l.effectiveRatePerBlockPhp === 'number'
        );
        const rateConfig = existingRateItem
          ? {
              creditBlockKg: existingRateItem.effectiveCreditBlockKg!,
              ratePerBlockPhp: existingRateItem.effectiveRatePerBlockPhp!,
            }
          : resolveHaulingRateConfig(s.project);
        const created = buildHaulingTripEntries(trip, existingGroupId, rateConfig);
        const manpowerRoster = appendHaulerToManpowerRoster(
          s.project,
          trip.haulerName
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerRoster: appendHaulerToRoster(s.project.haulerRoster, trip.haulerName),
          manpowerRoster,
          haulingLogs: [...created, ...remaining],
        };
        return commitActiveProject(s, next);
      }),

    updateCentralMaterial: (id, patch) =>
      set((s) => {
        const base = resolveCentralMaterials(s.project);
        const centralMaterials = base.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          centralMaterials,
        };
        return commitActiveProject(s, next);
      }),

    addCentralMaterial: (item) => {
      const id = `cmat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      set((s) => {
        const base = resolveCentralMaterials(s.project);
        const centralMaterials: CentralMaterialItem[] = [...base, { ...item, id }];
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          centralMaterials,
        };
        return commitActiveProject(s, next);
      });
      return id;
    },

    deleteCentralMaterial: (id) =>
      set((s) => {
        const base = resolveCentralMaterials(s.project);
        const centralMaterials = base.filter((item) => item.id !== id);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          centralMaterials,
        };
        return commitActiveProject(s, next);
      }),

    setProjectMaterialsTracking: (tracking) =>
      set((s) => {
        const next = applyMaterialsTrackingToLatestWeeklyReport(
          {
            ...s.project,
            lastUpdated: todayLocalIso(),
          },
          tracking
        );
        return commitActiveProject(s, next);
      }),

    addHaulerRosterMember: (name) =>
      set((s) => {
        const nextRoster = appendHaulerToRoster(s.project.haulerRoster, name);
        const manpowerRoster = appendHaulerToManpowerRoster(s.project, name);
        if (
          nextRoster === (s.project.haulerRoster ?? []) &&
          manpowerRoster === s.project.manpowerRoster
        ) {
          return s;
        }
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerRoster: nextRoster,
          manpowerRoster,
        });
      }),

    addHaulerPayout: (payout) =>
      set((s) => {
        const amountPhp = Math.max(0, Number(payout.amountPhp) || 0);
        const haulerName = payout.haulerName.trim();
        if (!haulerName || amountPhp <= 0) return s;
        const record: HaulerPayoutRecord = {
          id: `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          date: payout.date,
          haulerName,
          amountPhp,
          kind: payout.kind === 'deduction' ? 'deduction' : 'payout',
          notes: payout.notes?.trim() || undefined,
          payrollSnapshotId: payout.payrollSnapshotId,
        };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerRoster: appendHaulerToRoster(s.project.haulerRoster, haulerName),
          manpowerRoster: appendHaulerToManpowerRoster(s.project, haulerName),
          haulerPayouts: [record, ...(s.project.haulerPayouts ?? [])],
        });
      }),

    deleteHaulerPayout: (id) =>
      set((s) => ({
        ...commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerPayouts: (s.project.haulerPayouts ?? []).filter((p) => p.id !== id),
        }),
      })),

    addManpowerMember: (member) => {
      const id = `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      let added = false;
      set((s) => {
        const name = member.name.trim();
        if (!name) return s;
        const category = member.position === 'Horse Hauler' ? 'hauler' : member.category;
        const current = resolveManpowerRoster(s.project);
        const nameKey = name.toLowerCase();
        if (
          category === 'hauler' &&
          current.some(
            (m) => m.category === 'hauler' && m.name.trim().toLowerCase() === nameKey
          )
        ) {
          return s;
        }
        added = true;
        const dailyRatePhp =
          category === 'hauler' ? 0 : Math.max(0, Number(member.dailyRatePhp) || 0);
        const newMember: ManpowerMember = {
          id,
          name,
          category,
          position: category === 'hauler' ? 'Horse Hauler' : member.position,
          dailyRatePhp,
          active: member.active ?? true,
          notes: member.notes?.trim() || undefined,
          employeeIdNo: member.employeeIdNo?.trim() || undefined,
          photoDataUrl: member.photoDataUrl?.trim() || undefined,
          idIssuedDate: member.idIssuedDate?.trim() || undefined,
          idExpirationDate: member.idExpirationDate?.trim() || undefined,
          bloodType: member.bloodType?.trim() || undefined,
          emergencyContactName: member.emergencyContactName?.trim() || undefined,
          emergencyContactPhone: member.emergencyContactPhone?.trim() || undefined,
          address: member.address?.trim() || undefined,
          customBackNotes: member.customBackNotes?.trim() || undefined,
        };
        const manpowerRoster = [...current, newMember];
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          manpowerRoster,
          haulerRoster: deriveLegacyHaulerNames(manpowerRoster),
        });
      });
      return added ? id : '';
    },

    updateManpowerMember: (id, patch) =>
      set((s) => {
        const current = resolveManpowerRoster(s.project);
        const target = current.find((m) => m.id === id);
        if (!target) return s;

        const nextCategory =
          patch.position === 'Horse Hauler'
            ? 'hauler'
            : patch.category ?? target.category;
        const nextPosition: ManpowerMember['position'] =
          nextCategory === 'hauler'
            ? 'Horse Hauler'
            : patch.position && patch.position !== 'Horse Hauler'
              ? patch.position
              : target.position === 'Horse Hauler'
                ? 'Laborer'
                : target.position;
        const nextName = patch.name !== undefined ? patch.name.trim() || target.name : target.name;
        const nextNameKey = nextName.toLowerCase();
        if (
          nextCategory === 'hauler' &&
          current.some(
            (m) =>
              m.id !== id &&
              m.category === 'hauler' &&
              m.name.trim().toLowerCase() === nextNameKey
          )
        ) {
          return s;
        }
        const nextRate =
          nextCategory === 'hauler'
            ? 0
            : patch.dailyRatePhp !== undefined
              ? Math.max(0, Number(patch.dailyRatePhp) || 0)
              : target.dailyRatePhp;

        const manpowerRoster = current.map((m) =>
          m.id === id
            ? {
                ...m,
                ...patch,
                id,
                name: nextName,
                category: nextCategory,
                position: nextPosition,
                dailyRatePhp: nextRate,
                notes:
                  patch.notes !== undefined
                    ? patch.notes.trim() || undefined
                    : m.notes,
              }
            : m
        );

        const renamedHauler =
          target.category === 'hauler' &&
          nextCategory === 'hauler' &&
          nextName !== target.name;
        const oldNameKey = target.name.trim().toLowerCase();

        // Clean orphaned civil attendance when converting civil_works -> hauler
        const convertedCivilToHauler =
          target.category === 'civil_works' && nextCategory === 'hauler';
        // Freeze historical attendance rates before applying a civil dailyRatePhp change
        const civilRateChanged =
          target.category === 'civil_works' &&
          nextCategory === 'civil_works' &&
          nextRate !== target.dailyRatePhp;

        let nextCivilAttendance = s.project.civilAttendance;
        if (convertedCivilToHauler && nextCivilAttendance) {
          nextCivilAttendance = nextCivilAttendance
            .map((rec) => ({
              ...rec,
              presentMemberIds: rec.presentMemberIds.filter((mid) => mid !== id),
            }))
            .filter(
              (rec) =>
                rec.presentMemberIds.length > 0 || Boolean(rec.notes?.trim())
            );
        } else if (civilRateChanged && nextCivilAttendance) {
          nextCivilAttendance = nextCivilAttendance.map((rec) => {
            if (!rec.presentMemberIds.includes(id)) return rec;
            if (rec.dailyRatesPhp?.[id] !== undefined) return rec;
            return {
              ...rec,
              dailyRatesPhp: {
                ...(rec.dailyRatesPhp ?? {}),
                [id]: target.dailyRatePhp,
              },
            };
          });
        }

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          manpowerRoster,
          haulerRoster: deriveLegacyHaulerNames(manpowerRoster),
          ...(nextCivilAttendance !== s.project.civilAttendance
            ? { civilAttendance: nextCivilAttendance }
            : {}),
          ...(renamedHauler
            ? {
                haulingLogs: s.project.haulingLogs.map((log) =>
                  log.haulerName.trim().toLowerCase() === oldNameKey
                    ? { ...log, haulerName: nextName }
                    : log
                ),
                haulerPayouts: (s.project.haulerPayouts ?? []).map((p) =>
                  p.haulerName.trim().toLowerCase() === oldNameKey
                    ? { ...p, haulerName: nextName }
                    : p
                ),
                haulerPayrollHistory: (s.project.haulerPayrollHistory ?? []).map(
                  (snap) => ({
                    ...snap,
                    items: snap.items.map((item) =>
                      item.haulerName.trim().toLowerCase() === oldNameKey
                        ? { ...item, haulerName: nextName }
                        : item
                    ),
                  })
                ),
              }
            : {}),
        });
      }),

    deleteManpowerMember: (id) =>
      set((s) => {
        const current = resolveManpowerRoster(s.project);
        const manpowerRoster = current.filter((m) => m.id !== id);
        const civilAttendance = (s.project.civilAttendance ?? [])
          .map((rec) => ({
            ...rec,
            presentMemberIds: rec.presentMemberIds.filter((mid) => mid !== id),
          }))
          .filter((rec) => rec.presentMemberIds.length > 0 || Boolean(rec.notes?.trim()));

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          manpowerRoster,
          haulerRoster: deriveLegacyHaulerNames(manpowerRoster),
          civilAttendance,
        });
      }),

    updateManpowerIdConfig: (patch) =>
      set((s) =>
        commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          manpowerIdConfig: {
            ...(s.project.manpowerIdConfig ?? {}),
            ...patch,
          },
        })
      ),

    setCivilAttendanceForDate: (date, presentMemberIds, notes) =>
      set((s) => {
        if (!date) return s;
        const uniqueIds = Array.from(new Set(presentMemberIds));
        const existing = s.project.civilAttendance ?? [];
        const hasEntry = existing.some((r) => r.date === date);
        let civilAttendance: CivilWorksAttendanceRecord[];
        if (uniqueIds.length === 0 && !notes?.trim()) {
          civilAttendance = existing.filter((r) => r.date !== date);
        } else if (hasEntry) {
          civilAttendance = existing.map((r) =>
            r.date === date
              ? {
                  date,
                  presentMemberIds: uniqueIds,
                  notes: notes !== undefined ? notes.trim() || undefined : r.notes,
                }
              : r
          );
        } else {
          civilAttendance = [
            ...existing,
            {
              date,
              presentMemberIds: uniqueIds,
              notes: notes?.trim() || undefined,
            },
          ].sort((a, b) => b.date.localeCompare(a.date));
        }

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          civilAttendance,
        });
      }),

    toggleCivilAttendanceMember: (date, memberId) =>
      set((s) => {
        if (!date || !memberId) return s;
        const existing = s.project.civilAttendance ?? [];
        const currentRec = existing.find((r) => r.date === date);
        const prevIds = currentRec?.presentMemberIds ?? [];
        const isPresent = prevIds.includes(memberId);
        const nextIds = isPresent
          ? prevIds.filter((id) => id !== memberId)
          : [...prevIds, memberId];

        let civilAttendance: CivilWorksAttendanceRecord[];
        if (nextIds.length === 0 && !currentRec?.notes?.trim()) {
          civilAttendance = existing.filter((r) => r.date !== date);
        } else if (currentRec) {
          civilAttendance = existing.map((r) =>
            r.date === date ? { ...r, presentMemberIds: nextIds } : r
          );
        } else {
          civilAttendance = [
            ...existing,
            { date, presentMemberIds: nextIds },
          ].sort((a, b) => b.date.localeCompare(a.date));
        }

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          civilAttendance,
        });
      }),

    createCivilPayrollSnapshot: (snapshot) => {
      const id = `cpay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      set((s) => {
        const record: CivilWorksPayrollSnapshot = {
          ...snapshot,
          id,
          createdAt: new Date().toISOString(),
        };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          civilPayrollHistory: [record, ...(s.project.civilPayrollHistory ?? [])],
        });
      });
      return id;
    },

    updateCivilPayrollStatus: (id, status, paidDate) =>
      set((s) => {
        const today = paidDate ?? todayLocalIso();
        const civilPayrollHistory = (s.project.civilPayrollHistory ?? []).map((rec) =>
          rec.id === id
            ? {
                ...rec,
                status,
                paidDate: status === 'paid' ? today : undefined,
              }
            : rec
        );
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          civilPayrollHistory,
        });
      }),

    deleteCivilPayrollSnapshot: (id) =>
      set((s) => ({
        ...commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          civilPayrollHistory: (s.project.civilPayrollHistory ?? []).filter(
            (r) => r.id !== id
          ),
        }),
      })),

    createHaulerPayrollSnapshot: (snapshot) => {
      const id = `hpay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      set((s) => {
        const today = snapshot.paidDate ?? todayLocalIso();
        const record: HaulerPayrollSnapshot = {
          ...snapshot,
          id,
          createdAt: new Date().toISOString(),
          paidDate: snapshot.status === 'paid' ? today : undefined,
        };
        const linkedPayouts =
          snapshot.status === 'paid'
            ? buildLinkedHaulerRecordsForSnapshot(snapshot, id, today)
            : [];
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerPayrollHistory: [record, ...(s.project.haulerPayrollHistory ?? [])],
          haulerPayouts: [...linkedPayouts, ...(s.project.haulerPayouts ?? [])],
        });
      });
      return id;
    },

    updateHaulerPayrollStatus: (id, status, paidDate) =>
      set((s) => {
        const target = (s.project.haulerPayrollHistory ?? []).find((r) => r.id === id);
        if (!target) return s;
        const today = paidDate ?? todayLocalIso();
        const haulerPayrollHistory = (s.project.haulerPayrollHistory ?? []).map((rec) =>
          rec.id === id
            ? {
                ...rec,
                status,
                paidDate: status === 'paid' ? today : undefined,
              }
            : rec
        );
        // Remove previous linked payouts for this snapshot, then re-create if marked paid
        const basePayouts = (s.project.haulerPayouts ?? []).filter(
          (p) => p.payrollSnapshotId !== id
        );
        const linkedPayouts =
          status === 'paid'
            ? buildLinkedHaulerRecordsForSnapshot(target, id, today)
            : [];

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerPayrollHistory,
          haulerPayouts: [...linkedPayouts, ...basePayouts],
        });
      }),

    deleteHaulerPayrollSnapshot: (id) =>
      set((s) => ({
        ...commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulerPayrollHistory: (s.project.haulerPayrollHistory ?? []).filter(
            (r) => r.id !== id
          ),
          haulerPayouts: (s.project.haulerPayouts ?? []).filter(
            (p) => p.payrollSnapshotId !== id
          ),
        }),
      })),

    updateHaulingRateConfig: (patch) =>
      set((s) => {
        const current = resolveHaulingRateConfig(s.project);
        const next = resolveHaulingRateConfig({
          creditBlockKg: patch.creditBlockKg ?? current.creditBlockKg,
          ratePerBlockPhp: patch.ratePerBlockPhp ?? current.ratePerBlockPhp,
        });
        const haulingLogs = s.project.haulingLogs.map((l) =>
          l.effectiveCreditBlockKg === undefined ||
          l.effectiveRatePerBlockPhp === undefined
            ? {
                ...l,
                effectiveCreditBlockKg:
                  l.effectiveCreditBlockKg ?? current.creditBlockKg,
                effectiveRatePerBlockPhp:
                  l.effectiveRatePerBlockPhp ?? current.ratePerBlockPhp,
              }
            : l
        );
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          haulingLogs,
          haulingRateConfig: next,
        });
      }),

    syncDailyLogDeliveriesFromHauling: (logId) =>
      set((s) => {
        const target = s.project.dailyLogs.find((l) => l.id === logId);
        if (!target) return s;
        const currentRows = target.materialsOnSite ?? [];
        const syncedRows = syncDailyLogMaterialsWithHauling(
          s.project,
          target.date,
          currentRows,
          computeDailyLogMaterialRemaining
        );
        const updatedLogs = s.project.dailyLogs.map((l) =>
          l.id === logId ? { ...l, materialsOnSite: syncedRows } : l
        );
        const dailyLogs = recalculateDailyLogCarryOver(updatedLogs, logId);
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          dailyLogs,
        });
      }),

    addDailyLog: (entry, options) =>
      set((s) => {
        const today = todayLocalIso();
        const totalWorkers = entry.workers.reduce((sum, w) => sum + Math.max(0, w.count), 0);
        const totalManHours = entry.workers.reduce(
          (sum, w) => sum + Math.max(0, w.count) * Math.max(0, w.hours),
          0
        );
        const findUsed = (keyword: string, fallback: number) => {
          const match = entry.materialsOnSite?.find((m) =>
            m.name.toLowerCase().includes(keyword)
          );
          return match ? Math.max(0, match.usedTodayQty) : fallback;
        };
        const newLogId = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const removedSet = new Set(options?.removedSharedPhotoIds ?? []);
        const removedActSet = new Set(options?.removedSharedActivityIds ?? []);
        const initialDocs = entry.documentationItems ?? [];
        const autoLinkedFromWeekly = collectSharedWeeklyPhotosForDailyDate(
          s.project.weeklyReports,
          entry.date,
          initialDocs
        ).filter((d) => !d.sharedPhotoId || !removedSet.has(d.sharedPhotoId));
        const existingActSharedIds = new Set(
          (entry.activities ?? [])
            .map((a) => a.sharedActivityId?.trim())
            .filter((sid): sid is string => Boolean(sid))
        );
        const autoLinkedActivitiesFromWeekly = collectSharedWeeklyActivitiesForDailyDate(
          s.project.weeklyReports,
          entry.date,
          removedActSet
        ).filter((a) => !a.sharedActivityId || !existingActSharedIds.has(a.sharedActivityId));
        const nonEmptyInitialActivities = (entry.activities ?? []).filter((a) =>
          hasActivityContent(a)
        );
        const mergedActivities =
          autoLinkedActivitiesFromWeekly.length > 0
            ? [...nonEmptyInitialActivities, ...autoLinkedActivitiesFromWeekly]
            : entry.activities;
        const newLog: DailyActivityLogEntry = {
          ...entry,
          id: newLogId,
          ...(mergedActivities !== undefined ? { activities: mergedActivities } : {}),
          documentationItems: [...initialDocs, ...autoLinkedFromWeekly],
          totalWorkers,
          totalManHours,
          cementUsedBags: entry.materialsOnSite ? findUsed('cement', entry.cementUsedBags) : entry.cementUsedBags,
          sandUsedBags: entry.materialsOnSite ? findUsed('sand', entry.sandUsedBags) : entry.sandUsedBags,
          gravelUsedBags: entry.materialsOnSite ? findUsed('gravel', entry.gravelUsedBags) : entry.gravelUsedBags,
        };
        const combinedLogs = [newLog, ...s.project.dailyLogs];
        const carriedLogs =
          newLog.materialsOnSite && newLog.materialsOnSite.length > 0
            ? recalculateDailyLogCarryOver(combinedLogs, newLog.id)
            : combinedLogs;
        const photoSynced = syncDailyLogPhotosToWeeklyReports(
          carriedLogs,
          s.project.weeklyReports,
          {
            targetLogId: newLog.id,
            removedSharedPhotoIds: options?.removedSharedPhotoIds,
          }
        );
        const synced = syncDailyLogActivitiesToWeeklyReports(
          photoSynced.dailyLogs,
          photoSynced.weeklyReports,
          {
            targetLogId: newLog.id,
            removedSharedActivityIds: options?.removedSharedActivityIds,
          }
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          dailyLogs: synced.dailyLogs,
          weeklyReports:
            s.project.weeklyReports !== undefined || synced.weeklyReports.length > 0
              ? synced.weeklyReports
              : undefined,
        };
        return commitActiveProject(s, next);
      }),

    updateDailyLog: (id, patch, options) =>
      set((s) => {
        const today = todayLocalIso();
        const updatedLogs = s.project.dailyLogs.map((log) => {
          if (log.id !== id) return log;
          const mergedWorkers = patch.workers ?? log.workers;
          const totalWorkers = mergedWorkers.reduce((sum, w) => sum + Math.max(0, w.count), 0);
          const totalManHours = mergedWorkers.reduce(
            (sum, w) => sum + Math.max(0, w.count) * Math.max(0, w.hours),
            0
          );
          const mats = patch.materialsOnSite ?? log.materialsOnSite;
          const findUsed = (keyword: string, fallback: number) => {
            const match = mats?.find((m) => m.name.toLowerCase().includes(keyword));
            return match ? Math.max(0, match.usedTodayQty) : fallback;
          };
          return {
            ...log,
            ...patch,
            workers: mergedWorkers,
            totalWorkers,
            totalManHours,
            cementUsedBags: mats ? findUsed('cement', patch.cementUsedBags ?? log.cementUsedBags) : (patch.cementUsedBags ?? log.cementUsedBags),
            sandUsedBags: mats ? findUsed('sand', patch.sandUsedBags ?? log.sandUsedBags) : (patch.sandUsedBags ?? log.sandUsedBags),
            gravelUsedBags: mats ? findUsed('gravel', patch.gravelUsedBags ?? log.gravelUsedBags) : (patch.gravelUsedBags ?? log.gravelUsedBags),
          };
        });
        const carriedLogs = patch.materialsOnSite
          ? recalculateDailyLogCarryOver(updatedLogs, id)
          : updatedLogs;
        const shouldSyncDocs =
          patch.documentationItems !== undefined ||
          patch.date !== undefined ||
          (options?.removedSharedPhotoIds?.length ?? 0) > 0;
        const photoSynced = shouldSyncDocs
          ? syncDailyLogPhotosToWeeklyReports(
              carriedLogs,
              s.project.weeklyReports,
              {
                targetLogId: id,
                removedSharedPhotoIds: options?.removedSharedPhotoIds,
              }
            )
          : {
              dailyLogs: carriedLogs,
              weeklyReports: s.project.weeklyReports ?? [],
            };
        const shouldSyncActivities =
          patch.activities !== undefined ||
          patch.date !== undefined ||
          (options?.removedSharedActivityIds?.length ?? 0) > 0;
        const synced = shouldSyncActivities
          ? syncDailyLogActivitiesToWeeklyReports(
              photoSynced.dailyLogs,
              photoSynced.weeklyReports,
              {
                targetLogId: id,
                removedSharedActivityIds: options?.removedSharedActivityIds,
              }
            )
          : photoSynced;
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          dailyLogs: synced.dailyLogs,
          ...((shouldSyncDocs || shouldSyncActivities) &&
          (s.project.weeklyReports !== undefined ||
            synced.weeklyReports.length > 0)
            ? { weeklyReports: synced.weeklyReports }
            : {}),
        };
        return commitActiveProject(s, next);
      }),

    deleteDailyLog: (id) =>
      set((s) => {
        const remainingLogs = s.project.dailyLogs.filter((l) => l.id !== id);
        const dailyLogs = recalculateDailyLogCarryOver(remainingLogs);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          dailyLogs,
        };
        return commitActiveProject(s, next);
      }),

    addWeeklyReport: (entry, options) => {
      const id = `wk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const normalizedPool = (entry.centralMaterialPool ?? []).map((p) => ({
        ...p,
        materialName: p.materialName.trim(),
        unit: p.unit?.trim() || undefined,
        estimatedRequiredQty: Math.max(0, Number(p.estimatedRequiredQty) || 0),
        stockyardQty: Math.max(0, Number(p.stockyardQty) || 0),
        siteQty: Math.max(0, Number(p.siteQty) || 0),
        remarks: p.remarks?.trim() || undefined,
      }));
      const normalizedMaterials = syncFoundationMaterialItemsWithCentralPool(
        (entry.materialDeliveryItems ?? []).map((m) => ({
          ...m,
          foundationId: m.foundationId?.trim() || undefined,
          sourceMaterialId: m.sourceMaterialId?.trim() || undefined,
          materialName: m.materialName.trim(),
          unit: m.unit?.trim() || undefined,
          estimatedRequiredQty: Math.max(0, Number(m.estimatedRequiredQty) || 0),
          stockyardQty: Math.max(0, Number(m.stockyardQty) || 0),
          siteQty: Math.max(0, Number(m.siteQty) || 0),
          remarks: m.remarks?.trim() || undefined,
        })),
        normalizedPool
      );
      const record: WeeklyProgressReportEntry = {
        ...entry,
        id,
        weekStartDay: resolveWeekStartDay(entry.weekStartDay),
        extendToSunday: Boolean(entry.extendToSunday),
        materialDeliveryNotes: entry.materialDeliveryNotes?.trim() || undefined,
        showMaterialDeliveryOnPrint: entry.showMaterialDeliveryOnPrint !== false,
        logHaulingItems: normalizeWeeklyLogHaulingItems(entry.logHaulingItems),
        logHaulingNotes: entry.logHaulingNotes?.trim() || undefined,
        showLogHaulingOnPrint: entry.showLogHaulingOnPrint !== false,
        showIndividualFoundationStatusOnPrint:
          entry.showIndividualFoundationStatusOnPrint !== false,
        nextWeekPlanDays: (entry.nextWeekPlanDays ?? [])
          .map((d) => ({
            ...d,
            date: (d.date ?? '').trim(),
            activities: (d.activities ?? [])
              .map((a) => a.trim())
              .filter((a) => a.length > 0),
          }))
          .filter((d) => d.activities.length > 0),
        activities: (entry.activities ?? []).map((a) => ({
          ...a,
          date: a.date?.trim() || undefined,
          location: a.location?.trim() || undefined,
          description: a.description.trim(),
          remarks: a.remarks?.trim() || undefined,
        })),
        delayItems: normalizeWeeklyDelayItems(entry.delayItems),
        centralMaterialPool: normalizedPool,
        materialDeliveryItems: normalizedMaterials,
        documentationItems: (entry.documentationItems ?? []).map((d) => ({
          ...d,
          date: d.date?.trim() || undefined,
          location: d.location?.trim() || undefined,
          description: d.description.trim(),
          remarks: d.remarks?.trim() || undefined,
        })),
        createdAt: now,
        updatedAt: now,
      };
      set((s) => {
        const weeklyReportsRaw = sortWeeklyReportsNewestFirst([
          ...(s.project.weeklyReports ?? []),
          record,
        ]);
        const photoSynced = syncWeeklyReportPhotosToDailyLogs(
          weeklyReportsRaw,
          s.project.dailyLogs,
          {
            targetReportId: id,
            removedSharedPhotoIds: options?.removedSharedPhotoIds,
          }
        );
        const synced = syncWeeklyReportActivitiesToDailyLogs(
          photoSynced.weeklyReports,
          photoSynced.dailyLogs,
          {
            targetReportId: id,
            removedSharedActivityIds: options?.removedSharedActivityIds,
          }
        );
        const next = syncMaterialsTrackingFromSavedWeeklyReport(
          {
            ...s.project,
            lastUpdated: todayLocalIso(),
            weeklyReports: synced.weeklyReports,
            dailyLogs: synced.dailyLogs,
          },
          id
        );
        return commitActiveProject(s, next);
      });
      flushProjectPersistence(get().activeProjectId);
      return id;
    },

    updateWeeklyReport: (id, patch, options) => {
      set((s) => {
        const now = new Date().toISOString();
        const existing = s.project.weeklyReports ?? [];
        const weeklyReportsRaw = sortWeeklyReportsNewestFirst(
          existing.map((report) => {
            if (report.id !== id) return report;
            const nextCentralPool =
              patch.centralMaterialPool !== undefined
                ? patch.centralMaterialPool.map((p) => ({
                    ...p,
                    materialName: p.materialName.trim(),
                    unit: p.unit?.trim() || undefined,
                    estimatedRequiredQty: Math.max(
                      0,
                      Number(p.estimatedRequiredQty) || 0
                    ),
                    stockyardQty: Math.max(0, Number(p.stockyardQty) || 0),
                    siteQty: Math.max(0, Number(p.siteQty) || 0),
                    remarks: p.remarks?.trim() || undefined,
                  }))
                : report.centralMaterialPool;
            const rawMaterials =
              patch.materialDeliveryItems !== undefined
                ? patch.materialDeliveryItems.map((m) => ({
                    ...m,
                    foundationId: m.foundationId?.trim() || undefined,
                    sourceMaterialId: m.sourceMaterialId?.trim() || undefined,
                    materialName: m.materialName.trim(),
                    unit: m.unit?.trim() || undefined,
                    estimatedRequiredQty: Math.max(
                      0,
                      Number(m.estimatedRequiredQty) || 0
                    ),
                    stockyardQty: Math.max(0, Number(m.stockyardQty) || 0),
                    siteQty: Math.max(0, Number(m.siteQty) || 0),
                    remarks: m.remarks?.trim() || undefined,
                  }))
                : report.materialDeliveryItems;
            const syncedMaterials =
              patch.materialDeliveryItems !== undefined ||
              patch.centralMaterialPool !== undefined
                ? syncFoundationMaterialItemsWithCentralPool(
                    rawMaterials,
                    nextCentralPool
                  )
                : undefined;

            return {
              ...report,
              ...patch,
              ...(patch.weekStartDay !== undefined
                ? { weekStartDay: resolveWeekStartDay(patch.weekStartDay) }
                : {}),
              ...(patch.materialDeliveryNotes !== undefined
                ? {
                    materialDeliveryNotes:
                      patch.materialDeliveryNotes?.trim() || undefined,
                  }
                : {}),
              ...(patch.logHaulingNotes !== undefined
                ? {
                    logHaulingNotes:
                      patch.logHaulingNotes?.trim() || undefined,
                  }
                : {}),
              ...(patch.logHaulingItems !== undefined
                ? {
                    logHaulingItems: normalizeWeeklyLogHaulingItems(
                      patch.logHaulingItems
                    ),
                  }
                : {}),
              ...(patch.nextWeekPlanDays !== undefined
                ? {
                    nextWeekPlanDays: patch.nextWeekPlanDays
                      .map((d) => ({
                        ...d,
                        date: (d.date ?? '').trim(),
                        activities: (d.activities ?? [])
                          .map((a) => a.trim())
                          .filter((a) => a.length > 0),
                      }))
                      .filter((d) => d.activities.length > 0),
                  }
                : {}),
              ...(patch.activities !== undefined
                ? {
                    activities: patch.activities.map((a) => ({
                      ...a,
                      date: a.date?.trim() || undefined,
                      location: a.location?.trim() || undefined,
                      description: a.description.trim(),
                      remarks: a.remarks?.trim() || undefined,
                    })),
                  }
                : {}),
              ...(patch.delayItems !== undefined
                ? {
                    delayItems: normalizeWeeklyDelayItems(patch.delayItems),
                  }
                : {}),
              ...(patch.centralMaterialPool !== undefined
                ? {
                    centralMaterialPool: nextCentralPool,
                  }
                : {}),
              ...(syncedMaterials !== undefined
                ? {
                    materialDeliveryItems: syncedMaterials,
                  }
                : {}),
              ...(patch.documentationItems !== undefined
                ? {
                    documentationItems: patch.documentationItems.map((d) => ({
                      ...d,
                      date: d.date?.trim() || undefined,
                      location: d.location?.trim() || undefined,
                      description: d.description.trim(),
                      remarks: d.remarks?.trim() || undefined,
                    })),
                  }
                : {}),
              updatedAt: now,
            };
          })
        );
        const shouldSyncDocs =
          patch.documentationItems !== undefined ||
          patch.weekStartDate !== undefined ||
          patch.weekEndDate !== undefined ||
          (options?.removedSharedPhotoIds?.length ?? 0) > 0;
        const photoSynced = shouldSyncDocs
          ? syncWeeklyReportPhotosToDailyLogs(
              weeklyReportsRaw,
              s.project.dailyLogs,
              {
                targetReportId: id,
                removedSharedPhotoIds: options?.removedSharedPhotoIds,
              }
            )
          : {
              weeklyReports: weeklyReportsRaw,
              dailyLogs: s.project.dailyLogs,
            };
        const shouldSyncActivities =
          patch.activities !== undefined ||
          patch.weekStartDate !== undefined ||
          patch.weekEndDate !== undefined ||
          (options?.removedSharedActivityIds?.length ?? 0) > 0;
        const synced = shouldSyncActivities
          ? syncWeeklyReportActivitiesToDailyLogs(
              photoSynced.weeklyReports,
              photoSynced.dailyLogs,
              {
                targetReportId: id,
                removedSharedActivityIds: options?.removedSharedActivityIds,
              }
            )
          : photoSynced;
        const next = syncMaterialsTrackingFromSavedWeeklyReport(
          {
            ...s.project,
            lastUpdated: todayLocalIso(),
            weeklyReports: synced.weeklyReports,
            dailyLogs: synced.dailyLogs,
          },
          id
        );
        return commitActiveProject(s, next);
      });
      flushProjectPersistence(get().activeProjectId);
    },

    deleteWeeklyReport: (id) => {
      set((s) => {
        const weeklyReports = (s.project.weeklyReports ?? []).filter((r) => r.id !== id);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          weeklyReports,
        };
        return commitActiveProject(s, next);
      });
      flushProjectPersistence(get().activeProjectId);
    },

    setWeeklyReportStartDay: (day) => {
      const resolved = resolveWeekStartDay(day);
      set((s) => {
        if (resolveWeekStartDay(s.project.weeklyReportStartDay) === resolved && s.project.weeklyReportStartDay === resolved) {
          return s;
        }
        const next: MastProjectState = {
          ...s.project,
          weeklyReportStartDay: resolved,
        };
        return commitActiveProject(s, next);
      });
      flushProjectPersistence(get().activeProjectId);
    },

    updateProjectMeta: (patch) =>
      set((s) => {
        const nextDetails: ReportDetailsSpec = {
          ...s.project.reportDetails,
          ...(patch.projectName !== undefined ? { projectName: patch.projectName } : {}),
          ...(patch.location !== undefined ? { projectLocation: patch.location } : {}),
          ...(patch.preparedBy !== undefined ? { preparedBy: patch.preparedBy } : {}),
          ...(patch.contractor !== undefined ? { contractor: patch.contractor } : {}),
        };
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          ...patch,
          reportDetails: nextDetails,
        };
        return commitActiveProject(s, next);
      }),

    updateReportDetails: (patch) =>
      set((s) => {
        const merged: ReportDetailsSpec = {
          ...s.project.reportDetails,
          ...patch,
        };
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          ...(patch.projectName?.trim()
            ? { projectName: patch.projectName.trim() }
            : {}),
          ...(patch.projectLocation !== undefined
            ? { location: patch.projectLocation.trim() }
            : {}),
          ...(patch.preparedBy !== undefined
            ? { preparedBy: patch.preparedBy.trim() }
            : {}),
          ...(patch.contractor !== undefined
            ? { contractor: patch.contractor.trim() }
            : {}),
          reportDetails: merged,
        };
        return commitActiveProject(s, next);
      }),

    updateSafetyData: (updater) =>
      set((s) => {
        const current = ensureSafetyData(s.project.safetyData);
        const nextSafetyData = updater(current);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          safetyData: nextSafetyData,
        };
        return commitActiveProject(s, next);
      }),

    updateSiteSurveyData: (updater) =>
      set((s) => {
        const current = ensureSiteSurveyData(s.project.siteSurveyData);
        const nextSiteSurveyData = updater(current);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          siteSurveyData: nextSiteSurveyData,
        };
        return commitActiveProject(s, next);
      }),

    updateClientCloseout: (updater) =>
      set((s) => {
        const current = ensureClientCloseoutData(s.project.clientCloseout);
        const nextCloseout = updater(current);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          clientCloseout: nextCloseout,
        };
        return commitActiveProject(s, next);
      }),

    updateInventoryItem: (id, patch) =>
      set((s) => {
        const inventory = s.project.inventory.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          inventory,
        };
        return commitActiveProject(s, next);
      }),

    addEquipmentTool: (item) => {
      const id = `eq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const today = todayLocalIso();
      set((s) => {
        const existing = s.project.equipmentTools ?? [];
        const created: CompanyEquipmentItem = {
          ...item,
          id,
          updatedAt: today,
        };
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          equipmentTools: [created, ...existing],
        };
        return commitActiveProject(s, next);
      });
      return id;
    },

    updateEquipmentTool: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const existing = s.project.equipmentTools ?? [];
        const equipmentTools = existing.map((item) =>
          item.id === id
            ? { ...item, ...patch, updatedAt: patch.updatedAt ?? today }
            : item
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          equipmentTools,
        };
        return commitActiveProject(s, next);
      }),

    deleteEquipmentTool: (id) =>
      set((s) => {
        const existing = s.project.equipmentTools ?? [];
        const equipmentTools = existing.filter((item) => item.id !== id);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          equipmentTools,
        };
        return commitActiveProject(s, next);
      }),

    addStandardEquipmentTools: () => {
      let addedCount = 0;
      const today = todayLocalIso();
      set((s) => {
        const existing = s.project.equipmentTools ?? [];
        const existingNames = new Set(
          existing.map((e) => e.name.trim().toLowerCase())
        );
        const presets = createStandardCompanyEquipmentPresets(today).filter(
          (p) => !existingNames.has(p.name.trim().toLowerCase())
        );
        addedCount = presets.length;
        if (presets.length === 0) return s;
        const created: CompanyEquipmentItem[] = presets.map((p, idx) => ({
          ...p,
          id: `eq-std-${Date.now().toString(36)}-${idx}`,
        }));
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          equipmentTools: [...existing, ...created],
        };
        return commitActiveProject(s, next);
      });
      return addedCount;
    },

    addProjectFile: (item, projectFolderId) => {
      const id =
        item.id ||
        `pfile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const today = todayLocalIso();
      set((s) => {
        const existing = s.project.projectFiles ?? [];
        const created: ProjectFileItem = {
          ...item,
          id,
          uploadedAt: item.uploadedAt || today,
        };
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          projectFiles: [created, ...existing],
          ...(projectFolderId ? { googleDriveFolderId: projectFolderId } : {}),
        };
        return commitActiveProject(s, next);
      });
      return id;
    },

    updateProjectFile: (id, patch) =>
      set((s) => {
        const existing = s.project.projectFiles ?? [];
        const projectFiles = existing.map((f) =>
          f.id === id ? { ...f, ...patch } : f
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          projectFiles,
        };
        return commitActiveProject(s, next);
      }),

    bulkUpdateProjectFiles: (updates) =>
      set((s) => {
        if (updates.length === 0) return s;
        const patchById = new Map(updates.map((u) => [u.id, u.patch]));
        const existing = s.project.projectFiles ?? [];
        const projectFiles = existing.map((f) => {
          const patch = patchById.get(f.id);
          return patch ? { ...f, ...patch } : f;
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          projectFiles,
        };
        return commitActiveProject(s, next);
      }),

    deleteProjectFile: (id) =>
      set((s) => {
        const existing = s.project.projectFiles ?? [];
        const projectFiles = existing.filter((f) => f.id !== id);
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          projectFiles,
        };
        return commitActiveProject(s, next);
      }),

    bulkDeleteProjectFiles: (ids) =>
      set((s) => {
        if (ids.length === 0) return s;
        const idSet = new Set(ids);
        const existing = s.project.projectFiles ?? [];
        const projectFiles = existing.filter((f) => !idSet.has(f.id));
        if (projectFiles.length === existing.length) return s;
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: todayLocalIso(),
          projectFiles,
        };
        return commitActiveProject(s, next);
      }),

    setGoogleDriveFolderId: (folderId) =>
      set((s) =>
        commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          googleDriveFolderId: folderId?.trim() || undefined,
        })
      ),

    setProjectEnabledModules: (modules) =>
      set((s) =>
        commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          enabledModules: normalizeEnabledModules(modules),
        })
      ),

    updateGeneralConstructionMeta: (patch) =>
      set((s) => {
        const current = s.project.generalConstruction ?? {
          template: 'custom',
          appliedScopePacks: [],
          workPackages: [],
        };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            ...patch,
          },
        });
      }),

    addConstructionWorkPackage: (pkg) => {
      const id =
        pkg.id ||
        `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      set((s) => {
        const current = s.project.generalConstruction ?? {
          template: 'custom',
          appliedScopePacks: [],
          workPackages: [],
        };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: [...current.workPackages, { ...pkg, id }],
          },
        });
      });
      return id;
    },

    updateConstructionWorkPackage: (id, patch) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages.map((wp) =>
              wp.id === id ? { ...wp, ...patch } : wp
            ),
          },
        });
      }),

    deleteConstructionWorkPackage: (id) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages
              .filter((wp) => wp.id !== id)
              .map((wp) =>
                wp.dependsOn?.includes(id)
                  ? { ...wp, dependsOn: wp.dependsOn.filter((dep) => dep !== id) }
                  : wp
              ),
          },
        });
      }),

    reorderConstructionWorkPackages: (orderedIds) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        const byId = new Map(current.workPackages.map((w) => [w.id, w]));
        const reordered: ConstructionWorkPackage[] = [];
        const seen = new Set<string>();
        for (const id of orderedIds) {
          const item = byId.get(id);
          if (item && !seen.has(id)) {
            seen.add(id);
            reordered.push(item);
          }
        }
        for (const wp of current.workPackages) {
          if (!seen.has(wp.id)) reordered.push(wp);
        }
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: reordered,
          },
        });
      }),

    addGeneralConstructionScopePack: (packId) => {
      let addedCount = 0;
      set((s) => {
        const current = s.project.generalConstruction ?? {
          template: 'custom',
          appliedScopePacks: [],
          workPackages: [],
        };
        const def = getScopePackDefinition(packId);
        if (!def) return s;
        const nextPackages = appendScopePackToWorkPackages(
          current.workPackages,
          packId,
          todayLocalIso()
        );
        addedCount = nextPackages.length - current.workPackages.length;
        const appliedScopePacks = current.appliedScopePacks.includes(def.tag)
          ? current.appliedScopePacks
          : [...current.appliedScopePacks, def.tag];

        const existingMats = current.defaultMaterials ?? [];
        const seenMat = new Set(existingMats.map((m) => m.name.toLowerCase()));
        const mergedMats = [...existingMats];
        for (const m of def.defaultMaterials) {
          if (!seenMat.has(m.name.toLowerCase())) {
            seenMat.add(m.name.toLowerCase());
            mergedMats.push(m);
          }
        }

        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            appliedScopePacks,
            workPackages: nextPackages,
            defaultMaterials: mergedMats,
          },
        });
      });
      return addedCount;
    },

    updateWorkPackageInspectionItem: (id, key, patch) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages.map((wp) => {
              if (wp.id !== id) return wp;
              const prevEntry = wp.inspectionChecklist?.[key] ?? {
                status: 'Pending' as const,
                remarks: '',
              };
              return {
                ...wp,
                inspectionChecklist: {
                  ...(wp.inspectionChecklist ?? {}),
                  [key]: { ...prevEntry, ...patch },
                },
              };
            }),
          },
        });
      }),

    addWorkPackageInspectionItem: (id, item) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        const desc = item.description.trim();
        if (!desc) return s;
        const customKey = `custom_wp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages.map((wp) => {
              if (wp.id !== id) return wp;
              return {
                ...wp,
                customInspectionItems: [
                  ...(wp.customInspectionItems ?? []),
                  {
                    key: customKey,
                    description: desc,
                    planMeasurement: item.planMeasurement.trim() || 'Per Approved Plan / Specs',
                  },
                ],
                inspectionChecklist: {
                  ...(wp.inspectionChecklist ?? {}),
                  [customKey]: {
                    status: item.status ?? 'Pending',
                    description: desc,
                    planMeasurement: item.planMeasurement.trim() || 'Per Approved Plan / Specs',
                    actualMeasurement: item.actualMeasurement?.trim() || '',
                    remarks: item.remarks?.trim() || '',
                  },
                },
              };
            }),
          },
        });
      }),

    removeWorkPackageInspectionItem: (id, key) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages.map((wp) => {
              if (wp.id !== id) return wp;
              const nextChecklist = { ...(wp.inspectionChecklist ?? {}) };
              delete nextChecklist[key];
              const nextCustom = (wp.customInspectionItems ?? []).filter(
                (c) => c.key !== key
              );
              const removed = new Set(wp.removedInspectionKeys ?? []);
              removed.add(key);
              return {
                ...wp,
                inspectionChecklist: nextChecklist,
                customInspectionItems: nextCustom,
                removedInspectionKeys: Array.from(removed),
              };
            }),
          },
        });
      }),

    updateWorkPackageInspectionMeta: (id, patch) =>
      set((s) => {
        const current = s.project.generalConstruction;
        if (!current) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          generalConstruction: {
            ...current,
            workPackages: current.workPackages.map((wp) =>
              wp.id === id
                ? {
                    ...wp,
                    inspectionMeta: {
                      ...(wp.inspectionMeta ?? {}),
                      ...patch,
                    },
                  }
                : wp
            ),
          },
        });
      }),

    addCustomActivityLocation: (label) =>
      set((s) => {
        const trimmed = label.trim();
        if (!trimmed) return s;
        const foundationIds = s.project.foundations.map((f) => f.id);
        const existing = normalizeCustomActivityLocations(
          s.project.customActivityLocations,
          foundationIds
        );
        const nextList = normalizeCustomActivityLocations(
          [...existing, trimmed],
          foundationIds
        );
        if (nextList.length === existing.length) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          customActivityLocations: nextList,
        });
      }),

    removeCustomActivityLocation: (label) =>
      set((s) => {
        const key = label.trim().toLowerCase();
        if (!key) return s;
        const existing = s.project.customActivityLocations ?? [];
        const filtered = existing.filter((l) => l.trim().toLowerCase() !== key);
        if (filtered.length === existing.length) return s;
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: todayLocalIso(),
          customActivityLocations: filtered.length > 0 ? filtered : undefined,
        });
      }),

    setProjectPhase: (phase) =>
      set((s) =>
        commitActiveProject(s, {
          ...s.project,
          projectType: phase,
          verticalMast: s.project.verticalMast
            ? normalizeVerticalMastState(s.project.verticalMast)
            : createInitialVerticalMastState(),
        })
      ),

    loadSampleData: () =>
      set((s) =>
        commitActiveProject(
          s,
          s.project.projectType === 'lidar'
            ? createSampleLidarProject()
            : s.project.projectType === 'vertical_mast'
              ? createSampleVerticalMastProject()
              : createSampleMast2Project()
        )
      ),

    resetCleanBaseline: () =>
      set((s) => {
        if (s.project.projectType === 'lidar') {
          return commitActiveProject(s, {
            ...createCleanLidarProject(),
            projectName: s.project.projectName,
            location: s.project.location,
            contractor: s.project.contractor,
            preparedBy: s.project.preparedBy,
          });
        }
        if (s.project.projectType === 'site_survey') {
          const inherited = extractInheritedMastReportDetails(
            [{ id: s.activeProjectId, updatedAt: s.project.lastUpdated, state: s.project }],
            s.activeProjectId
          );
          return commitActiveProject(
            s,
            createCleanSiteSurveyProject({
              projectName: s.project.projectName,
              location: s.project.location,
              contractor: s.project.contractor,
              preparedBy: s.project.preparedBy,
              referenceNo: s.project.reportDetails?.referenceNo,
              inherited,
              copyLogos: true,
              includeStarterReport: false,
            })
          );
        }
        if (s.project.projectType === 'safety_officer') {
          return commitActiveProject(
            s,
            createCleanSafetyOfficerProject({
              projectName: s.project.projectName,
              location: s.project.location,
              contractor: s.project.contractor,
              preparedBy: s.project.preparedBy,
              includeStarterReports: false,
            })
          );
        }
        return commitActiveProject(
          s,
          s.project.projectType === 'vertical_mast'
            ? createCleanVerticalMastProject()
            : createCleanBaselineProject()
        );
      }),

    importProjectJson: (jsonText) => {
      const parsed = JSON.parse(jsonText) as MastProjectState;
      if (!isValidProjectState(parsed)) {
        throw new Error('Invalid project JSON file.');
      }
      const cleaned = stripLegacyBoilerplateNotes(parsed);
      const withVm: MastProjectState = cleaned.verticalMast
        ? {
            ...cleaned,
            verticalMast: normalizeVerticalMastState(cleaned.verticalMast),
          }
        : cleaned;
      const normalized: MastProjectState =
        withVm.lidar || withVm.projectType === 'lidar'
          ? {
              ...withVm,
              lidar: normalizeLidarStationState(withVm.lidar),
            }
          : withVm;
      set((s) => ({
        ...commitActiveProject(s, normalized),
        selectedFoundationId: normalized.foundations[0]?.id ?? 'PF-0',
      }));
    },

    exportProjectJson: () => JSON.stringify(get().project, null, 2),

    exportWorkspaceJson: () => {
      const s = get();
      const payload = {
        app: 'mast-tower-report-generator',
        version: 1,
        exportedAt: new Date().toISOString(),
        activeProjectId: s.activeProjectId,
        projects: s.projects,
      };
      return JSON.stringify(payload, null, 2);
    },

    importWorkspaceJson: (jsonText: string) => {
      const parsed = JSON.parse(jsonText);
      const rawProjects = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.projects)
          ? parsed.projects
          : null;
      if (!rawProjects || rawProjects.length === 0) {
        throw new Error('Invalid workspace archive: No projects found in JSON file.');
      }
      const s = get();
      const validated: SavedProjectRecord[] = [];

      for (const p of rawProjects) {
        if (!p || typeof p !== 'object' || !p.state) continue;
        if (!isValidProjectState(p.state)) continue;
        const rawRec = p as SavedProjectRecord;
        const safeId =
          typeof rawRec.id === 'string' && rawRec.id.trim()
            ? rawRec.id
            : `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const normalized = normalizeProjectRecord({ ...rawRec, id: safeId });
        validated.push(normalized);
      }

      if (validated.length === 0) {
        throw new Error('No valid projects found in archive.');
      }

      const mergedMap = new Map<string, SavedProjectRecord>();
      for (const p of s.projects) mergedMap.set(p.id, p);
      for (const p of validated) mergedMap.set(p.id, { ...p, syncStatus: 'pending' });

      const newProjects = Array.from(mergedMap.values());
      const nextActiveId = validated[0].id;
      const nextActiveProject = validated[0].state;

      persistWorkspace(nextActiveId, newProjects);
      set({
        projects: newProjects,
        activeProjectId: nextActiveId,
        project: nextActiveProject,
        selectedFoundationId: nextActiveProject.foundations[0]?.id ?? 'PF-0',
      });

      return { importedCount: validated.length, totalCount: newProjects.length };
    },

    updateTowerSectionStatus: (id, status) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const violation = validateTowerSectionUpdate(vm, id, status);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const sections = activeVm.sections.map((sec) => {
          if (sec.id !== id) return sec;
          const nextChecklist = sectionChecklistFromStatus(status);
          const dated = stampTowerSectionStageDates({
            nextChecklist,
            prevStageDates: sec.stageDates,
            installedDate: sec.installedDate,
            verifiedDate: sec.verifiedDate,
            today,
          });
          return {
            ...sec,
            status,
            checklist: nextChecklist,
            stageDates: dated.stageDates,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: syncVerticalMastFlags({ ...activeVm, sections }),
        };
        return commitActiveProject(s, next);
      });
      return null;
    },

    toggleTowerSectionChecklistItem: (id, key) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const targetSec = vm.sections.find((sec) => sec.id === id);
      if (!targetSec) return null;

      const nextVal = !targetSec.checklist[key];
      const nextChecklist =
        key === 'plumbedAndInspected'
          ? sectionChecklistFromStatus(nextVal ? 'plumbed_verified' : 'not_started')
          : {
            ...targetSec.checklist,
            [key]: nextVal,
          };
      const nextStatus = deriveSectionStatusFromChecklist(nextChecklist);
      const violation = validateTowerSectionUpdate(vm, id, nextStatus);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const sections = activeVm.sections.map((sec) => {
          if (sec.id !== id) return sec;
          const dated = stampTowerSectionStageDates({
            nextChecklist,
            prevStageDates: sec.stageDates,
            installedDate: sec.installedDate,
            verifiedDate: sec.verifiedDate,
            today,
          });
          return {
            ...sec,
            checklist: nextChecklist,
            status: nextStatus,
            stageDates: dated.stageDates,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: syncVerticalMastFlags({ ...activeVm, sections }),
        };
        return commitActiveProject(s, next);
      });
      return null;
    },

    updateTowerSectionDetails: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const sections = vm.sections.map((sec) =>
          sec.id === id ? syncSectionDetailsWithStageDates(sec, patch) : sec
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...vm, sections },
        };
        return commitActiveProject(s, next);
      }),

    batchUpdateTowerSectionRange: (fromSectionNo, toSectionNo, status) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const violation = validateTowerSectionRangeUpdate(
        vm,
        fromSectionNo,
        toSectionNo,
        status
      );
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      const lo = Math.min(fromSectionNo, toSectionNo);
      const hi = Math.max(fromSectionNo, toSectionNo);
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const sections = activeVm.sections.map((sec) => {
          if (sec.sectionNo < lo || sec.sectionNo > hi) return sec;
          const nextChecklist = sectionChecklistFromStatus(status);
          const dated = stampTowerSectionStageDates({
            nextChecklist,
            prevStageDates: sec.stageDates,
            installedDate: sec.installedDate,
            verifiedDate: sec.verifiedDate,
            today,
          });
          return {
            ...sec,
            status,
            checklist: nextChecklist,
            stageDates: dated.stageDates,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: syncVerticalMastFlags({ ...activeVm, sections }),
        };
        return commitActiveProject(s, next);
      });
      return null;
    },

    updateGuyLayerStatus: (id, status) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const violation = validateGuyLayerUpdate(vm, id, status);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      const template = guySectorsFromStatus(status);
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const guyLayers = activeVm.guyLayers.map((g) => {
          if (g.id !== id) return g;
          const rawSectors = {
            I: { ...g.sectors.I, ...template.I },
            II: { ...g.sectors.II, ...template.II },
            III: { ...g.sectors.III, ...template.III },
          };
          const dated = stampGuyLayerDates({
            nextSectors: rawSectors,
            prevSectors: g.sectors,
            installedDate: g.installedDate,
            verifiedDate: g.verifiedDate,
            today,
          });
          return {
            ...g,
            status,
            sectors: dated.sectors,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...activeVm, guyLayers },
        };
        return commitActiveProject(s, next);
      });
      return null;
    },

    updateGuyLayerSector: (id, sector, patch) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const targetGuy = vm.guyLayers.find((g) => g.id === id);
      if (!targetGuy) return null;

      const prevSector = targetGuy.sectors[sector];
      const nextSector: GuySectorProgress = {
        ...prevSector,
        ...patch,
      };
      if (patch.tensioned) {
        nextSector.pulled = true;
        nextSector.terminated = true;
      } else if (patch.terminated) {
        nextSector.pulled = true;
      }
      const nextSectors = {
        ...targetGuy.sectors,
        [sector]: nextSector,
      };
      const nextStatus = deriveGuyLayerStatusFromSectors(nextSectors);
      const violation = validateGuyLayerUpdate(vm, id, nextStatus);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const guyLayers = activeVm.guyLayers.map((g) => {
          if (g.id !== id) return g;
          const dated = stampGuyLayerDates({
            nextSectors,
            prevSectors: g.sectors,
            installedDate: g.installedDate,
            verifiedDate: g.verifiedDate,
            today,
          });
          // Honor explicit empty clears on date edits passed directly in patch
          const editedSector = dated.sectors[sector];
          if (patch.pulledDate !== undefined) {
            editedSector.pulledDate = patch.pulledDate.trim() || undefined;
          }
          if (patch.terminatedDate !== undefined) {
            editedSector.terminatedDate = patch.terminatedDate.trim() || undefined;
          }
          if (patch.tensionedDate !== undefined) {
            editedSector.tensionedDate = patch.tensionedDate.trim() || undefined;
          }
          return {
            ...g,
            sectors: dated.sectors,
            status: nextStatus,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...activeVm, guyLayers },
        };
        return commitActiveProject(s, next);
      });
      return null;
    },

    toggleGuyLayerSectorInstalled: (id, sector) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const targetGuy = vm.guyLayers.find((g) => g.id === id);
      if (!targetGuy) return null;

      const prev = targetGuy.sectors[sector];
      const currentlyInstalled = Boolean(prev.terminated || prev.tensioned);
      const nextSector: GuySectorProgress = currentlyInstalled
        ? { ...prev, pulled: false, terminated: false, tensioned: false, pulledDate: undefined, terminatedDate: undefined, tensionedDate: undefined }
        : { ...prev, pulled: true, terminated: true };
      const nextSectors = { ...targetGuy.sectors, [sector]: nextSector };
      const nextStatus = deriveGuyLayerStatusFromSectors(nextSectors);
      const violation = validateGuyLayerUpdate(vm, id, nextStatus);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const guyLayers = activeVm.guyLayers.map((g) => {
          if (g.id !== id) return g;
          const dated = stampGuyLayerDates({
            nextSectors,
            prevSectors: g.sectors,
            installedDate: g.installedDate,
            verifiedDate: g.verifiedDate,
            today,
          });
          return {
            ...g,
            sectors: dated.sectors,
            status: nextStatus,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...activeVm, guyLayers },
        });
      });
      return null;
    },

    toggleGuyLayerAllTensioned: (id) => {
      const curr = get();
      const vm = curr.project.verticalMast ?? createInitialVerticalMastState();
      const targetGuy = vm.guyLayers.find((g) => g.id === id);
      if (!targetGuy) return null;

      const allTensioned = (['I', 'II', 'III'] as const).every(
        (k) => targetGuy.sectors[k].tensioned
      );
      const nextSectors = allTensioned
        ? {
          I: { ...targetGuy.sectors.I, pulled: true, terminated: true, tensioned: false, tensionedDate: undefined },
          II: { ...targetGuy.sectors.II, pulled: true, terminated: true, tensioned: false, tensionedDate: undefined },
          III: { ...targetGuy.sectors.III, pulled: true, terminated: true, tensioned: false, tensionedDate: undefined },
        }
        : {
          I: { ...targetGuy.sectors.I, pulled: true, terminated: true, tensioned: true },
          II: { ...targetGuy.sectors.II, pulled: true, terminated: true, tensioned: true },
          III: { ...targetGuy.sectors.III, pulled: true, terminated: true, tensioned: true },
        };
      const nextStatus = deriveGuyLayerStatusFromSectors(nextSectors);
      const violation = validateGuyLayerUpdate(vm, id, nextStatus);
      if (violation) {
        useUiStore.getState().setMastOrderViolation(violation);
        return violation;
      }

      const today = todayLocalIso();
      set((s) => {
        const activeVm = s.project.verticalMast ?? createInitialVerticalMastState();
        const guyLayers = activeVm.guyLayers.map((g) => {
          if (g.id !== id) return g;
          const dated = stampGuyLayerDates({
            nextSectors,
            prevSectors: g.sectors,
            installedDate: g.installedDate,
            verifiedDate: g.verifiedDate,
            today,
          });
          return {
            ...g,
            sectors: dated.sectors,
            status: nextStatus,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...activeVm, guyLayers },
        });
      });
      return null;
    },

    updateGuyLayerDetails: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const guyLayers = vm.guyLayers.map((g) =>
          g.id === id ? { ...g, ...patch } : g
        );
        const next: MastProjectState = {
          ...s.project,
          lastUpdated: today,
          verticalMast: { ...vm, guyLayers },
        };
        return commitActiveProject(s, next);
      }),

    updateMastInspectionItem: (targetKind, id, key, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const nextVm: VerticalMastState =
          targetKind === 'section'
            ? {
              ...vm,
              sections: vm.sections.map((sec) =>
                sec.id === id ? patchInspectionItemInHolder(sec, key, patch) : sec
              ),
            }
            : {
              ...vm,
              guyLayers: vm.guyLayers.map((g) =>
                g.id === id ? patchInspectionItemInHolder(g, key, patch) : g
              ),
            };
        return commitActiveProject(s, { ...s.project, lastUpdated: today, verticalMast: nextVm });
      }),

    addMastInspectionItem: (targetKind, id, item) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const nextVm: VerticalMastState =
          targetKind === 'section'
            ? {
              ...vm,
              sections: vm.sections.map((sec) =>
                sec.id === id ? addInspectionItemInHolder(sec, item) : sec
              ),
            }
            : {
              ...vm,
              guyLayers: vm.guyLayers.map((g) =>
                g.id === id ? addInspectionItemInHolder(g, item) : g
              ),
            };
        return commitActiveProject(s, { ...s.project, lastUpdated: today, verticalMast: nextVm });
      }),

    removeMastInspectionItem: (targetKind, id, key) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const nextVm: VerticalMastState =
          targetKind === 'section'
            ? {
              ...vm,
              sections: vm.sections.map((sec) =>
                sec.id === id ? removeInspectionItemInHolder(sec, key) : sec
              ),
            }
            : {
              ...vm,
              guyLayers: vm.guyLayers.map((g) =>
                g.id === id ? removeInspectionItemInHolder(g, key) : g
              ),
            };
        return commitActiveProject(s, { ...s.project, lastUpdated: today, verticalMast: nextVm });
      }),

    resetMastInspectionChecklist: (targetKind, id) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const nextVm: VerticalMastState =
          targetKind === 'section'
            ? {
              ...vm,
              sections: vm.sections.map((sec) =>
                sec.id === id ? resetInspectionChecklistInHolder(sec) : sec
              ),
            }
            : {
              ...vm,
              guyLayers: vm.guyLayers.map((g) =>
                g.id === id ? resetInspectionChecklistInHolder(g) : g
              ),
            };
        return commitActiveProject(s, { ...s.project, lastUpdated: today, verticalMast: nextVm });
      }),

    updateMastInspectionMeta: (targetKind, id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const vm = s.project.verticalMast ?? createInitialVerticalMastState();
        const nextVm: VerticalMastState =
          targetKind === 'section'
            ? {
              ...vm,
              sections: vm.sections.map((sec) =>
                sec.id === id
                  ? { ...sec, inspectionMeta: { ...(sec.inspectionMeta ?? {}), ...patch } }
                  : sec
              ),
            }
            : {
              ...vm,
              guyLayers: vm.guyLayers.map((g) =>
                g.id === id
                  ? { ...g, inspectionMeta: { ...(g.inspectionMeta ?? {}), ...patch } }
                  : g
              ),
            };
        return commitActiveProject(s, { ...s.project, lastUpdated: today, verticalMast: nextVm });
      }),

    setLidarLayoutVariant: (variant) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState({
          ...(s.project.lidar ?? createInitialLidarStationState('clean')),
          layoutVariant: resolveLidarLayoutVariant(variant),
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar,
        });
      }),

    updateLidarFootingStatus: (id, status) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const footings = lidar.footings.map((f) => {
          if (f.id !== id) return f;
          const nextChecklist = checklistFromStatus(status);
          const dated = stampFoundationStageDates({
            nextChecklist,
            prevStageDates: f.stageDates,
            pourDate: f.pourDate,
            completedDate: f.completedDate,
            today,
          });
          return {
            ...f,
            status,
            checklist: nextChecklist,
            stageDates: dated.stageDates,
            pourDate: dated.pourDate,
            completedDate: dated.completedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, footings },
        });
      }),

    toggleLidarFootingChecklistItem: (id, key) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const footings = lidar.footings.map((f) => {
          if (f.id !== id) return f;
          const nextChecklist = { ...f.checklist, [key]: !f.checklist[key] };
          const status = deriveStatusFromChecklist(nextChecklist);
          const dated = stampFoundationStageDates({
            nextChecklist,
            prevStageDates: f.stageDates,
            pourDate: f.pourDate,
            completedDate: f.completedDate,
            today,
          });
          return {
            ...f,
            checklist: nextChecklist,
            status,
            stageDates: dated.stageDates,
            pourDate: dated.pourDate,
            completedDate: dated.completedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, footings },
        });
      }),

    updateLidarFootingDetails: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const footings = lidar.footings.map((f) =>
          f.id === id ? syncFoundationDetailsWithStageDates(f, patch) : f
        );
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, footings },
        });
      }),

    batchUpdateLidarFootings: (ids, status) =>
      set((s) => {
        const idSet = new Set(ids);
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const footings = lidar.footings.map((f) => {
          if (!idSet.has(f.id)) return f;
          const nextChecklist = checklistFromStatus(status);
          const dated = stampFoundationStageDates({
            nextChecklist,
            prevStageDates: f.stageDates,
            pourDate: f.pourDate,
            completedDate: f.completedDate,
            today,
          });
          return {
            ...f,
            status,
            checklist: nextChecklist,
            stageDates: dated.stageDates,
            pourDate: dated.pourDate,
            completedDate: dated.completedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, footings },
        });
      }),

    updateLidarSubsystemStatus: (id, status) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const subsystems = lidar.subsystems.map((sub) => {
          if (sub.id !== id) return sub;
          const nextChecklist = lidarSubsystemChecklistFromStatus(status);
          const dated = stampLidarSubsystemStageDates({
            nextChecklist,
            prevStageDates: sub.stageDates,
            installedDate: sub.installedDate,
            verifiedDate: sub.verifiedDate,
            today,
          });
          return {
            ...sub,
            status,
            checklist: nextChecklist,
            stageDates: dated.stageDates,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, subsystems },
        });
      }),

    toggleLidarSubsystemChecklistItem: (id, key) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const subsystems = lidar.subsystems.map((sub) => {
          if (sub.id !== id) return sub;
          const checklist = { ...sub.checklist, [key]: !sub.checklist[key] };
          const status = deriveLidarSubsystemStatusFromChecklist(checklist);
          const dated = stampLidarSubsystemStageDates({
            nextChecklist: checklist,
            prevStageDates: sub.stageDates,
            installedDate: sub.installedDate,
            verifiedDate: sub.verifiedDate,
            today,
          });
          return {
            ...sub,
            checklist,
            status,
            stageDates: dated.stageDates,
            installedDate: dated.installedDate,
            verifiedDate: dated.verifiedDate,
          };
        });
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, subsystems },
        });
      }),

    updateLidarSubsystemDetails: (id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const subsystems = lidar.subsystems.map((sub) =>
          sub.id === id ? syncLidarSubsystemDetailsWithStageDates(sub, patch) : sub
        );
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: { ...lidar, subsystems },
        });
      }),

    addLidarPhoto: (targetKind, id, photo) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id ? { ...f, photos: [...(f.photos ?? []), photo] } : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id
                    ? { ...sub, photos: [...(sub.photos ?? []), photo] }
                    : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    deleteLidarPhoto: (targetKind, id, photoId) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id
                    ? {
                        ...f,
                        photos: (f.photos ?? []).filter((p) => p.id !== photoId),
                      }
                    : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id
                    ? {
                        ...sub,
                        photos: (sub.photos ?? []).filter((p) => p.id !== photoId),
                      }
                    : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    updateLidarInspectionItem: (targetKind, id, key, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id ? patchInspectionItemInHolder(f, key, patch) : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id ? patchInspectionItemInHolder(sub, key, patch) : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    addLidarInspectionItem: (targetKind, id, item) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id ? addInspectionItemInHolder(f, item) : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id ? addInspectionItemInHolder(sub, item) : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    removeLidarInspectionItem: (targetKind, id, key) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id ? removeInspectionItemInHolder(f, key) : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id ? removeInspectionItemInHolder(sub, key) : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    resetLidarInspectionChecklist: (targetKind, id) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id ? resetInspectionChecklistInHolder(f) : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id ? resetInspectionChecklistInHolder(sub) : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    updateLidarInspectionMeta: (targetKind, id, patch) =>
      set((s) => {
        const today = todayLocalIso();
        const lidar = normalizeLidarStationState(s.project.lidar);
        const nextLidar: LidarStationState =
          targetKind === 'footing'
            ? {
                ...lidar,
                footings: lidar.footings.map((f) =>
                  f.id === id
                    ? { ...f, inspectionMeta: { ...(f.inspectionMeta ?? {}), ...patch } }
                    : f
                ),
              }
            : {
                ...lidar,
                subsystems: lidar.subsystems.map((sub) =>
                  sub.id === id
                    ? {
                        ...sub,
                        inspectionMeta: { ...(sub.inspectionMeta ?? {}), ...patch },
                      }
                    : sub
                ),
              };
        return commitActiveProject(s, {
          ...s.project,
          lastUpdated: today,
          lidar: nextLidar,
        });
      }),

    updateProjectClientSettings: (projectId, patch, options) => {
      let resolvedNext: ClientShowcaseSettings | null = null;
      let hadUnsavedStateEdits = false;
      set((s) => {
        const now = new Date().toISOString();
        const settingFeatured = patch.featured === true;
        let clearedAnyOtherFeatured = false;
        const projects = s.projects.map((p) => {
          if (p.id === projectId) {
            hadUnsavedStateEdits =
              p.syncStatus === 'pending' || p.syncStatus === 'local_only';
            const current = resolveClientShowcaseSettings(p);
            const merged = resolveClientShowcaseSettings({
              id: p.id,
              state: p.state,
              clientSettings: { ...current, ...patch },
            });
            resolvedNext = merged;
            return {
              ...p,
              updatedAt: now,
              syncStatus: 'pending' as ProjectSyncStatus,
              clientSettings: merged,
            };
          }
          if (settingFeatured && p.clientSettings?.featured) {
            clearedAnyOtherFeatured = true;
            return {
              ...p,
              clientSettings: { ...p.clientSettings, featured: false },
            };
          }
          return p;
        });
        persistWorkspace(
          s.activeProjectId,
          projects,
          clearedAnyOtherFeatured ? undefined : projectId
        );
        return { projects };
      });
      if (resolvedNext && !options?.skipAutoSync) {
        activeSyncHooks.onClientSettingsChanged?.(
          projectId,
          resolvedNext,
          hadUnsavedStateEdits
        );
      }
    },

    applyUploadedImageUrls: (projectId, urlMap) =>
      set((s) => {
        if (urlMap.size === 0) return s;
        let nextActiveState: MastProjectState | undefined;
        let anyChanged = false;
        const projects = s.projects.map((p) => {
          if (p.id !== projectId) return p;
          const { nextState, replacedCount } = replaceInlineImageUrlsInState(
            p.state,
            urlMap
          );
          if (replacedCount === 0) return p;
          anyChanged = true;
          if (s.activeProjectId === projectId) {
            nextActiveState = nextState;
          }
          return {
            ...p,
            state: nextState,
          };
        });
        if (!anyChanged) return s;
        persistWorkspace(s.activeProjectId, projects, projectId);
        return {
          projects,
          ...(nextActiveState ? { project: nextActiveState } : {}),
        };
      }),

    applyCloudWorkspace: (cloudProjects) =>
      set((s) => {
        const cloudById = new Map(cloudProjects.map((cp) => [cp.id, cp]));
        const localById = new Map(s.projects.map((lp) => [lp.id, lp]));

        const merged: SavedProjectRecord[] = [];
        for (const cp of cloudProjects) {
          const local = localById.get(cp.id);
          if (
            local &&
            (local.syncStatus === 'pending' || local.syncStatus === 'conflict')
          ) {
            merged.push({ ...local });
          } else {
            merged.push({ ...normalizeProjectRecord(cp), syncStatus: 'synced' });
          }
        }

        // Preserve local-only, pending, or conflicted projects not yet in cloud;
        // prune previously synced projects that were deleted remotely.
        for (const lp of s.projects) {
          if (!cloudById.has(lp.id)) {
            if (lp.syncStatus === 'synced') {
              const writer = projectWriters.get(lp.id);
              projectWriters.delete(lp.id);
              void (writer ? writer.cancel() : Promise.resolve()).then(() =>
                idbDelete(getProjectStorageKey(lp.id))
              );
              continue;
            }
            if (
              lp.id === 'proj-default' &&
              cloudProjects.length > 0 &&
              lp.syncStatus !== 'pending' &&
              lp.syncStatus !== 'conflict'
            ) {
              continue;
            }
            merged.push({
              ...lp,
              syncStatus:
                lp.syncStatus === 'pending'
                  ? 'pending'
                  : lp.syncStatus === 'conflict'
                    ? 'conflict'
                    : 'local_only',
            });
          }
        }

        const nextList = merged.length > 0 ? merged : s.projects;
        if (nextList.length === 0) {
          const fallback = createFallbackWorkspace();
          const fallbackActive = fallback.projects[0];
          persistWorkspace(fallbackActive.id, fallback.projects);
          return {
            projects: fallback.projects,
            activeProjectId: fallbackActive.id,
            project: fallbackActive.state,
            selectedFoundationId: fallbackActive.state.foundations[0]?.id ?? 'PF-0',
          };
        }

        const nextActive =
          nextList.find((p) => p.id === s.activeProjectId) ?? nextList[0];

        persistWorkspace(nextActive.id, nextList);
        return {
          projects: nextList,
          activeProjectId: nextActive.id,
          project: nextActive.state,
          selectedFoundationId: nextActive.state.foundations[0]?.id ?? 'PF-0',
        };
      }),

    applyScopedWorkspace: (scopedProjects) =>
      set((s) => {
        const normalized = scopedProjects.map((p) => ({
          ...normalizeProjectRecord(p),
          syncStatus: 'synced' as const,
        }));
        if (normalized.length === 0) {
          const empty = createCleanBaselineProject();
          return {
            projects: [],
            activeProjectId: '',
            project: empty,
            selectedFoundationId: empty.foundations[0]?.id ?? 'PF-0',
            storageHydrated: true,
          };
        }
        const nextActive =
          normalized.find((p) => p.id === s.activeProjectId) ?? normalized[0];
        return {
          projects: normalized,
          activeProjectId: nextActive.id,
          project: nextActive.state,
          selectedFoundationId: nextActive.state.foundations[0]?.id ?? 'PF-0',
          storageHydrated: true,
        };
      }),

    applyCloudSyncResult: (projectId, serverRecord, expectedSnapshotUpdatedAt) =>
      set((s) => {
        const current = s.projects.find((p) => p.id === projectId);
        const normalized = normalizeProjectRecord(serverRecord);
        const editedMidSync = Boolean(
          expectedSnapshotUpdatedAt &&
            current &&
            current.updatedAt !== expectedSnapshotUpdatedAt
        );

        const nextRecord: SavedProjectRecord = editedMidSync && current
          ? {
              ...current,
              version: normalized.version,
              syncStatus: 'pending',
            }
          : {
              ...normalized,
              syncStatus: 'synced',
            };

        const projects = s.projects.map((p) => (p.id === projectId ? nextRecord : p));
        persistWorkspace(s.activeProjectId, projects, projectId);
        const isActive = s.activeProjectId === projectId;
        return {
          projects,
          ...(isActive && !editedMidSync ? { project: nextRecord.state } : {}),
        };
      }),

    markProjectSyncStatus: (projectId, syncStatus) =>
      set((s) => {
        const projects = s.projects.map((p) =>
          p.id === projectId ? { ...p, syncStatus } : p
        );
        persistWorkspace(s.activeProjectId, projects, projectId);
        return { projects };
      }),
  };
});


/** Drop owner records from memory without deleting the owner's offline drafts. */
export function clearOwnerWorkspaceMemory() {
  accessGeneration += 1;
  hydrationPromise = null;
  scopedWorkspaceMode = false;
  void flushAllWorkspaceWriters();
  useProjectStore.setState({projects:[],activeProjectId:'',project:createCleanBaselineProject(),storageHydrated:false});
}
