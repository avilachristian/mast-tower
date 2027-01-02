import {
  syncDailyLogActivitiesToWeeklyReports,
  syncWeeklyReportActivitiesToDailyLogs,
} from '../src/entities/project/activityLink';
import {
  syncDailyLogPhotosToWeeklyReports,
  syncWeeklyReportPhotosToDailyLogs,
} from '../src/entities/project/documentationPhotoLink';
import { resolveManpowerRoster } from '../src/entities/project/manpowerPayroll';
import { resolveProjectMaterialsTracking } from '../src/entities/project/materialsTracking';
import type {
  FoundationRecord,
  GeneralConstructionState,
  LidarStationState,
  ManpowerMember,
  MastProjectState,
  ProjectModuleKey,
  VerticalMastState,
} from '../src/entities/project/types';
import {
  ALL_MODULE_PERMISSIONS,
  expandEffectivePermissions,
  type ModulePermission,
  type StaffPermission,
} from '../src/shared/api/access';
import type { AdminSessionUser } from './types';
import { CommandError } from './staffDomain';

const TOP_LEVEL_PERMISSION_MAP: Readonly<
  Record<string, readonly ModulePermission[]>
> = {
  projectType: ['project_status', 'activity', 'inspection'],
  enabledModules: ['project_status', 'activity', 'inspection'],
  activePhase: ['project_status', 'activity', 'inspection'],
  lastUpdated: ALL_MODULE_PERMISSIONS,
  foundations: ['project_status', 'activity', 'inspection'],
  verticalMast: ['project_status', 'activity', 'inspection'],
  lidar: ['project_status', 'activity', 'inspection'],
  generalConstruction: ['project_status', 'activity', 'inspection'],
  weeklyReports: ['project_status'],
  weeklyReportStartDay: ['project_status'],
  dailyLogs: ['daily_logs'],
  haulingLogs: ['hauling'],
  haulingRateConfig: ['payroll'],
  haulerRoster: ['payroll', 'manpower_roster'],
  haulerPayouts: ['payroll'],
  materialsTracking: ['materials_inventory'],
  centralMaterials: ['materials_inventory'],
  equipmentTools: ['equipment_inventory'],
  manpowerRoster: ['manpower_roster', 'payroll'],
  manpowerIdConfig: ['manpower_roster'],
  civilAttendance: ['payroll'],
  civilPayrollHistory: ['payroll'],
  haulerPayrollHistory: ['payroll'],
  clientCloseout: ['client_closeout'],
  projectFiles: ['files'],
};

function canAny(
  effective: Set<ModulePermission>,
  required: readonly ModulePermission[]
): boolean {
  return required.some((perm) => effective.has(perm));
}

function redactFoundation(
  f: FoundationRecord,
  perms: Set<ModulePermission>
): FoundationRecord {
  const allowActivity = perms.has('activity') || perms.has('project_status');
  const allowInspection = perms.has('inspection') || perms.has('project_status');
  if (allowActivity && allowInspection) {
    return f;
  }
  return {
    id: f.id,
    code: f.code,
    name: f.name,
    type: f.type,
    sector: f.sector,
    radiusM: f.radiusM,
    angleDeg: f.angleDeg,
    xM: f.xM,
    zM: f.zM,
    status: f.status,
    checklist: allowActivity
      ? f.checklist
      : {
          excavationVerified: false,
          leanConcretePoured: false,
          rebarCageInstalled: false,
          anchorHardwareAligned: false,
          formworkBraced: false,
          concretePoured: false,
          curingAndBackfillDone: false,
        },
    actualCementBagsUsed: allowActivity ? f.actualCementBagsUsed : 0,
    actualSandBagsUsed: allowActivity ? f.actualSandBagsUsed : 0,
    actualGravelBagsUsed: allowActivity ? f.actualGravelBagsUsed : 0,
    notes: allowActivity ? f.notes : '',
    ...(allowActivity
      ? {
          manualMaterials: f.manualMaterials,
          customSpecs: f.customSpecs,
          pourDate: f.pourDate,
          completedDate: f.completedDate,
          stageDates: f.stageDates,
        }
      : {}),
    ...(allowInspection
      ? {
          inspectionChecklist: f.inspectionChecklist,
          customInspectionItems: f.customInspectionItems,
          removedInspectionKeys: f.removedInspectionKeys,
          inspectionMeta: f.inspectionMeta,
          pourCard: f.pourCard,
          rebarWorkControl: f.rebarWorkControl,
        }
      : {}),
  };
}

function redactVerticalMast(
  vm: VerticalMastState | undefined,
  perms: Set<ModulePermission>
): VerticalMastState | undefined {
  if (!vm) return undefined;
  const allowActivity = perms.has('activity') || perms.has('project_status');
  const allowInspection = perms.has('inspection') || perms.has('project_status');
  if (!allowActivity && !allowInspection) return undefined;
  if (allowActivity && allowInspection) return vm;

  return {
    ...vm,
    sections: vm.sections.map((sec) => ({
      ...sec,
      ...(allowInspection
        ? {}
        : {
            inspectionChecklist: undefined,
            customInspectionItems: undefined,
            removedInspectionKeys: undefined,
            inspectionMeta: undefined,
          }),
    })),
    guyLayers: vm.guyLayers.map((layer) => ({
      ...layer,
      ...(allowInspection
        ? {}
        : {
            inspectionChecklist: undefined,
            customInspectionItems: undefined,
            removedInspectionKeys: undefined,
            inspectionMeta: undefined,
          }),
    })),
  };
}

function redactLidar(
  lidar: LidarStationState | undefined,
  perms: Set<ModulePermission>
): LidarStationState | undefined {
  if (!lidar) return undefined;
  const allowActivity = perms.has('activity') || perms.has('project_status');
  const allowInspection = perms.has('inspection') || perms.has('project_status');
  if (!allowActivity && !allowInspection) return undefined;
  if (allowActivity && allowInspection) return lidar;

  return {
    ...lidar,
    footings: lidar.footings.map((ft) => ({
      ...ft,
      ...(allowInspection
        ? {}
        : { inspectionChecklist: undefined, inspectionMeta: undefined }),
    })),
    subsystems: lidar.subsystems.map((sub) => ({
      ...sub,
      ...(allowInspection
        ? {}
        : { inspectionChecklist: undefined, inspectionMeta: undefined }),
    })),
  };
}

/**
 * Redacts full project state down to ONLY the modules and fields the scoped
 * user is permitted to access, omitting sensitive wage rates/payroll/logs.
 */
export function buildRedactedProjectState(
  state: MastProjectState,
  user: Pick<AdminSessionUser, 'role' | 'permissions'>
): MastProjectState {
  if (user.role === 'super_admin') {
    return state;
  }

  const perms = expandEffectivePermissions(
    user.permissions as StaffPermission[]
  );
  const canMaterials = perms.has('materials_inventory');
  const canHauling = perms.has('hauling');
  const canEquipment = perms.has('equipment_inventory');
  const canRoster = perms.has('manpower_roster');
  const canPayroll = perms.has('payroll');

  const safeFoundations = (state.foundations ?? []).map((f) =>
    redactFoundation(f, perms)
  );

  const resolvedRoster = resolveManpowerRoster(state);
  const redactedRoster: ManpowerMember[] =
    canRoster || canPayroll
      ? resolvedRoster.map((m) =>
          canPayroll ? m : { ...m, dailyRatePhp: 0 }
        )
      : [];

  return {
    projectType: state.projectType,
    ...(state.enabledModules ? { enabledModules: state.enabledModules } : {}),
    projectName: state.projectName,
    location: state.location,
    preparedBy: state.preparedBy,
    contractor: state.contractor,
    towerHeightM: state.towerHeightM,
    lastUpdated: state.lastUpdated,
    reportDetails: state.reportDetails,
    foundations: safeFoundations,
    verticalMast: redactVerticalMast(state.verticalMast, perms),
    lidar: redactLidar(state.lidar, perms),
    ...(state.generalConstruction ? { generalConstruction: state.generalConstruction } : {}),
    haulingLogs: canHauling || canPayroll ? state.haulingLogs ?? [] : [],
    materialsTracking: canMaterials
      ? resolveProjectMaterialsTracking(state)
      : undefined,
    centralMaterials: canMaterials ? state.centralMaterials : undefined,
    haulingRateConfig: canPayroll
      ? state.haulingRateConfig
      : { creditBlockKg: 0, ratePerBlockPhp: 0 },
    haulerRoster:
      canHauling || canRoster || canPayroll ? state.haulerRoster : undefined,
    haulerPayouts: canPayroll ? state.haulerPayouts ?? [] : undefined,
    manpowerRoster: redactedRoster,
    manpowerIdConfig: canRoster ? state.manpowerIdConfig : undefined,
    civilAttendance: canPayroll ? state.civilAttendance ?? [] : undefined,
    civilPayrollHistory: canPayroll
      ? state.civilPayrollHistory ?? []
      : undefined,
    haulerPayrollHistory: canPayroll
      ? state.haulerPayrollHistory ?? []
      : undefined,
    dailyLogs: perms.has('daily_logs') ? state.dailyLogs ?? [] : [],
    weeklyReports: perms.has('project_status')
      ? state.weeklyReports ?? []
      : undefined,
    weeklyReportStartDay: perms.has('project_status')
      ? state.weeklyReportStartDay
      : undefined,
    inventory: state.inventory ?? [],
    equipmentTools: canEquipment ? state.equipmentTools ?? [] : undefined,
    projectFiles: perms.has('files') ? state.projectFiles ?? [] : undefined,
    clientCloseout: perms.has('client_closeout')
      ? state.clientCloseout
      : undefined,
  };
}

function mergeFoundationsByPerm(
  existing: FoundationRecord[],
  incoming: FoundationRecord[],
  perms: Set<ModulePermission>
): FoundationRecord[] {
  const allowActivity = perms.has('activity') || perms.has('project_status');
  const allowInspection = perms.has('inspection') || perms.has('project_status');
  if (allowActivity && allowInspection) {
    return incoming;
  }
  const existingMap = new Map(existing.map((f) => [f.id, f]));
  return incoming.map((inc) => {
    const prev = existingMap.get(inc.id);
    if (!prev) return inc;
    return {
      ...prev,
      ...(allowActivity
        ? {
            status: inc.status,
            checklist: inc.checklist,
            manualMaterials: inc.manualMaterials,
            customSpecs: inc.customSpecs,
            pourDate: inc.pourDate,
            completedDate: inc.completedDate,
            stageDates: inc.stageDates,
            actualCementBagsUsed: inc.actualCementBagsUsed,
            actualSandBagsUsed: inc.actualSandBagsUsed,
            actualGravelBagsUsed: inc.actualGravelBagsUsed,
            notes: inc.notes,
          }
        : {}),
      ...(allowInspection
        ? {
            inspectionChecklist: inc.inspectionChecklist,
            customInspectionItems: inc.customInspectionItems,
            removedInspectionKeys: inc.removedInspectionKeys,
            inspectionMeta: inc.inspectionMeta,
            pourCard: inc.pourCard,
            rebarWorkControl: inc.rebarWorkControl,
          }
        : {}),
    };
  });
}

function mergeVerticalMastByPerm(
  existing: VerticalMastState | undefined,
  incoming: VerticalMastState | undefined,
  perms: Set<ModulePermission>
): VerticalMastState | undefined {
  if (!incoming) return existing;
  const allowActivity = perms.has('activity') || perms.has('project_status');
  const allowInspection = perms.has('inspection') || perms.has('project_status');
  if ((allowActivity && allowInspection) || !existing) {
    return incoming;
  }
  const prevSecMap = new Map(existing.sections.map((s) => [s.id, s]));
  const prevGuyMap = new Map(existing.guyLayers.map((g) => [g.id, g]));
  return {
    ...existing,
    ...(allowActivity
      ? {
          platformStatus: incoming.platformStatus,
          lightningRodStatus: incoming.lightningRodStatus,
        }
      : {}),
    sections: incoming.sections.map((sec) => {
      const prev = prevSecMap.get(sec.id);
      if (!prev) return sec;
      return {
        ...prev,
        ...(allowActivity
          ? {
              status: sec.status,
              checklist: sec.checklist,
              installedDate: sec.installedDate,
              verifiedDate: sec.verifiedDate,
              stageDates: sec.stageDates,
              verticalityMm: sec.verticalityMm,
              notes: sec.notes,
            }
          : {}),
        ...(allowInspection
          ? {
              inspectionChecklist: sec.inspectionChecklist,
              customInspectionItems: sec.customInspectionItems,
              removedInspectionKeys: sec.removedInspectionKeys,
              inspectionMeta: sec.inspectionMeta,
            }
          : {}),
      };
    }),
    guyLayers: incoming.guyLayers.map((layer) => {
      const prev = prevGuyMap.get(layer.id);
      if (!prev) return layer;
      return {
        ...prev,
        ...(allowActivity
          ? {
              status: layer.status,
              sectors: layer.sectors,
              installedDate: layer.installedDate,
              verifiedDate: layer.verifiedDate,
              notes: layer.notes,
            }
          : {}),
        ...(allowInspection
          ? {
              inspectionChecklist: layer.inspectionChecklist,
              customInspectionItems: layer.customInspectionItems,
              removedInspectionKeys: layer.removedInspectionKeys,
              inspectionMeta: layer.inspectionMeta,
            }
          : {}),
      };
    }),
  };
}

/**
 * Validates and merges a partial patch from a scoped account onto existing D1 state,
 * enforcing module-level write permissions and protecting sensitive wage fields.
 */
export function applyScopedStatePatch(
  existing: MastProjectState,
  rawPatch: Record<string, unknown>,
  user: Pick<AdminSessionUser, 'role' | 'permissions'>
): MastProjectState {
  if (user.role === 'super_admin') {
    return {
      ...existing,
      ...(rawPatch as Partial<MastProjectState>),
    };
  }

  const perms = expandEffectivePermissions(
    user.permissions as StaffPermission[]
  );

  for (const key of Object.keys(rawPatch)) {
    const allowedPerms = TOP_LEVEL_PERMISSION_MAP[key];
    if (!allowedPerms) {
      throw new CommandError(
        `Field "${key}" cannot be modified by a scoped account.`,
        403
      );
    }
    if (!canAny(perms, allowedPerms)) {
      throw new CommandError(
        `This account does not have permission to update "${key}".`,
        403
      );
    }
  }

  const next: MastProjectState = JSON.parse(
    JSON.stringify(existing)
  ) as MastProjectState;

  if ('projectType' in rawPatch && rawPatch.projectType !== undefined) {
    next.projectType = rawPatch.projectType as MastProjectState['projectType'];
  }
  if ('enabledModules' in rawPatch && Array.isArray(rawPatch.enabledModules)) {
    next.enabledModules = rawPatch.enabledModules as ProjectModuleKey[];
  }
  if ('lastUpdated' in rawPatch && typeof rawPatch.lastUpdated === 'string') {
    next.lastUpdated = rawPatch.lastUpdated;
  }
  if ('foundations' in rawPatch && Array.isArray(rawPatch.foundations)) {
    next.foundations = mergeFoundationsByPerm(
      next.foundations ?? [],
      rawPatch.foundations as FoundationRecord[],
      perms
    );
  }
  if ('verticalMast' in rawPatch) {
    next.verticalMast = mergeVerticalMastByPerm(
      next.verticalMast,
      rawPatch.verticalMast as VerticalMastState | undefined,
      perms
    );
  }
  if ('lidar' in rawPatch && rawPatch.lidar !== undefined) {
    next.lidar = rawPatch.lidar as LidarStationState;
  }
  if ('generalConstruction' in rawPatch && rawPatch.generalConstruction !== undefined) {
    next.generalConstruction = rawPatch.generalConstruction as GeneralConstructionState;
  }
  if ('weeklyReports' in rawPatch) {
    const photoSynced = syncWeeklyReportPhotosToDailyLogs(
      (rawPatch.weeklyReports as MastProjectState['weeklyReports']) ?? [],
      next.dailyLogs ?? []
    );
    const synced = syncWeeklyReportActivitiesToDailyLogs(
      photoSynced.weeklyReports,
      photoSynced.dailyLogs
    );
    next.weeklyReports = synced.weeklyReports;
    next.dailyLogs = synced.dailyLogs;
  }
  if ('weeklyReportStartDay' in rawPatch) {
    next.weeklyReportStartDay =
      rawPatch.weeklyReportStartDay as MastProjectState['weeklyReportStartDay'];
  }
  if ('dailyLogs' in rawPatch && Array.isArray(rawPatch.dailyLogs)) {
    const photoSynced = syncDailyLogPhotosToWeeklyReports(
      rawPatch.dailyLogs as MastProjectState['dailyLogs'],
      next.weeklyReports
    );
    const synced = syncDailyLogActivitiesToWeeklyReports(
      photoSynced.dailyLogs,
      photoSynced.weeklyReports
    );
    next.dailyLogs = synced.dailyLogs;
    if (next.weeklyReports !== undefined || synced.weeklyReports.length > 0) {
      next.weeklyReports = synced.weeklyReports;
    }
  }
  if ('haulingLogs' in rawPatch && Array.isArray(rawPatch.haulingLogs)) {
    next.haulingLogs = rawPatch.haulingLogs as MastProjectState['haulingLogs'];
  }
  if ('haulingRateConfig' in rawPatch) {
    next.haulingRateConfig =
      rawPatch.haulingRateConfig as MastProjectState['haulingRateConfig'];
  }
  if ('haulerRoster' in rawPatch) {
    next.haulerRoster =
      rawPatch.haulerRoster as MastProjectState['haulerRoster'];
  }
  if ('haulerPayouts' in rawPatch) {
    next.haulerPayouts =
      rawPatch.haulerPayouts as MastProjectState['haulerPayouts'];
  }
  if ('materialsTracking' in rawPatch) {
    next.materialsTracking =
      rawPatch.materialsTracking as MastProjectState['materialsTracking'];
  }
  if ('centralMaterials' in rawPatch) {
    next.centralMaterials =
      rawPatch.centralMaterials as MastProjectState['centralMaterials'];
  }
  if ('equipmentTools' in rawPatch) {
    next.equipmentTools =
      rawPatch.equipmentTools as MastProjectState['equipmentTools'];
  }
  if ('manpowerRoster' in rawPatch && Array.isArray(rawPatch.manpowerRoster)) {
    const incomingRoster = rawPatch.manpowerRoster as ManpowerMember[];
    if (perms.has('payroll')) {
      next.manpowerRoster = incomingRoster;
    } else {
      // Roster-only user cannot view or overwrite wage rates.
      const prevRateById = new Map(
        resolveManpowerRoster(existing).map((m) => [m.id, m.dailyRatePhp])
      );
      next.manpowerRoster = incomingRoster.map((m) => ({
        ...m,
        dailyRatePhp: prevRateById.get(m.id) ?? 0,
      }));
    }
  }
  if ('manpowerIdConfig' in rawPatch) {
    next.manpowerIdConfig =
      rawPatch.manpowerIdConfig as MastProjectState['manpowerIdConfig'];
  }
  if ('civilAttendance' in rawPatch) {
    next.civilAttendance =
      rawPatch.civilAttendance as MastProjectState['civilAttendance'];
  }
  if ('civilPayrollHistory' in rawPatch) {
    next.civilPayrollHistory =
      rawPatch.civilPayrollHistory as MastProjectState['civilPayrollHistory'];
  }
  if ('haulerPayrollHistory' in rawPatch) {
    next.haulerPayrollHistory =
      rawPatch.haulerPayrollHistory as MastProjectState['haulerPayrollHistory'];
  }
  if ('clientCloseout' in rawPatch) {
    next.clientCloseout =
      rawPatch.clientCloseout as MastProjectState['clientCloseout'];
  }
  if ('projectFiles' in rawPatch) {
    next.projectFiles =
      rawPatch.projectFiles as MastProjectState['projectFiles'];
  }

  return next;
}
