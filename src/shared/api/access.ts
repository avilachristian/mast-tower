import type {
  CentralMaterialItem,
  CivilWorksAttendanceRecord,
  CivilWorksPayrollSnapshot,
  CompanyEquipmentItem,
  DailyActivityLogEntry,
  FoundationRecord,
  FoundationType,
  GeneralConstructionState,
  HaulerPayrollSnapshot,
  HaulerPayoutRecord,
  HaulingLogEntry,
  HaulingRateConfig,
  LidarStationState,
  ManpowerIdCardConfig,
  ManpowerMember,
  MastProjectState,
  ProjectFileItem,
  ProjectMaterialsTracking,
  ProjectModuleKey,
  ReportDetailsSpec,
  SavedProjectRecord,
  VerticalMastState,
  WeeklyProgressReportEntry,
  ClientCloseoutReportsData,
} from '@/entities/project/types';

export type ModulePermission =
  | 'project_status'
  | 'activity'
  | 'inspection'
  | 'materials_inventory'
  | 'hauling'
  | 'equipment_inventory'
  | 'daily_logs'
  | 'manpower_roster'
  | 'payroll'
  | 'client_closeout'
  | 'files'
  | 'reports_hub';

export type LegacyStaffPermission = 'manpower_payroll' | 'hauling_inventory';
export type StaffPermission = ModulePermission | LegacyStaffPermission;

export const ALL_MODULE_PERMISSIONS: readonly ModulePermission[] = [
  'project_status',
  'activity',
  'inspection',
  'materials_inventory',
  'hauling',
  'equipment_inventory',
  'daily_logs',
  'manpower_roster',
  'payroll',
  'client_closeout',
  'files',
  'reports_hub',
];

export const ALL_STAFF_PERMISSIONS: readonly StaffPermission[] = [
  ...ALL_MODULE_PERMISSIONS,
  'manpower_payroll',
  'hauling_inventory',
];

export const MODULE_PERMISSION_META: ReadonlyArray<{
  id: ModulePermission;
  label: string;
  description: string;
  group: 'Construction & Field' | 'Inventory & Hauling' | 'Workforce & Docs';
}> = [
  {
    id: 'project_status',
    label: 'Project Status & Weekly Reports',
    description: 'View & update Weekly Progress Reports, Overall Status, and print Weekly/Overall reports.',
    group: 'Construction & Field',
  },
  {
    id: 'activity',
    label: '2D Activity & Progress',
    description: 'Update foundation/mast/LiDAR stage progress & print 2D Activity reports.',
    group: 'Construction & Field',
  },
  {
    id: 'inspection',
    label: 'QA/QC Inspection',
    description: 'Fill QA/QC inspection checklists, pour cards, rebar control & print Inspection reports.',
    group: 'Construction & Field',
  },
  {
    id: 'daily_logs',
    label: 'Daily Construction Logs (DSR)',
    description: 'Log daily site reports, photos & print single or batch Daily Construction Logs.',
    group: 'Construction & Field',
  },
  {
    id: 'materials_inventory',
    label: 'Material Inventory',
    description: 'Manage Central Material Pool, Individual Foundation Materials & Materials Report.',
    group: 'Inventory & Hauling',
  },
  {
    id: 'hauling',
    label: 'Hauling Logs',
    description: 'Record hauling trips, weights, haulers & print Day/Week/Month/All-Time Hauling Reports.',
    group: 'Inventory & Hauling',
  },
  {
    id: 'equipment_inventory',
    label: 'Equipment & Tools Inventory',
    description: 'Track company tools/equipment condition, custodians & print Equipment Reports.',
    group: 'Inventory & Hauling',
  },
  {
    id: 'manpower_roster',
    label: 'Manpower Roster & ID Cards',
    description: 'Manage worker & hauler roster profiles, photos & print QR ID cards (wage rates hidden without Payroll).',
    group: 'Workforce & Docs',
  },
  {
    id: 'payroll',
    label: 'Payroll & Attendance',
    description: 'Record daily/QR attendance, civil/hauler rates, payroll snapshots, payouts & print Payrolls.',
    group: 'Workforce & Docs',
  },
  {
    id: 'client_closeout',
    label: 'Client Closeout Forms',
    description: 'Edit and print Self-Check, Punchlist Clearing, Completion Report, Certificate & PAT.',
    group: 'Workforce & Docs',
  },
  {
    id: 'files',
    label: 'Project Files (Google Drive)',
    description: 'Upload, link, and view categorized plans, references, and project documents.',
    group: 'Workforce & Docs',
  },
  {
    id: 'reports_hub',
    label: 'Reports Hub Shortcut',
    description: 'Centralized Reports Hub view showing printable reports for permitted modules.',
    group: 'Workforce & Docs',
  },
];

export const ACCESS_ROLE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  description: string;
  permissions: ModulePermission[];
}> = [
  {
    id: 'full_access',
    label: 'All App Modules',
    description: 'Access every operational section and print report across assigned projects (excludes Admin Account/Sync settings).',
    permissions: [...ALL_MODULE_PERMISSIONS],
  },
  {
    id: 'hauling_only',
    label: 'Hauling Only',
    description: 'Hauling trip entry and Day/Week/Month/All-Time Hauling Reports only.',
    permissions: ['hauling', 'reports_hub'],
  },
  {
    id: 'materials_only',
    label: 'Materials Inventory Only',
    description: 'Central & Foundation material balances plus Materials Inventory Reports.',
    permissions: ['materials_inventory', 'reports_hub'],
  },
  {
    id: 'equipment_only',
    label: 'Equipment Inventory Only',
    description: 'Company equipment & tools register plus printable Equipment Reports.',
    permissions: ['equipment_inventory', 'reports_hub'],
  },
  {
    id: 'payroll_timekeeper',
    label: 'Roster, Attendance & Payroll',
    description: 'Manpower roster, QR ID card printing, attendance scanning, rates & payroll sheets.',
    permissions: ['manpower_roster', 'payroll', 'reports_hub'],
  },
  {
    id: 'warehouse_logistics',
    label: 'Materials + Hauling + Equipment',
    description: 'Complete Inventory & Hauling suite along with all three inventory/hauling print reports.',
    permissions: ['materials_inventory', 'hauling', 'equipment_inventory', 'reports_hub'],
  },
  {
    id: 'field_engineer',
    label: 'Field Supervisor (Progress + QA/QC + DSR)',
    description: 'Project Status, 2D Activity, QA/QC Inspection, Daily Logs, Closeout, Files & Reports.',
    permissions: [
      'project_status',
      'activity',
      'inspection',
      'daily_logs',
      'client_closeout',
      'files',
      'reports_hub',
    ],
  },
];

export interface AccessUser {
  id: string;
  username: string;
  displayName: string;
  role: 'super_admin' | 'staff' | 'safety_officer';
  permissions: StaffPermission[];
  projectIds: string[];
  isActive: boolean;
}

export interface SafetyOfficerSecretStatus {
  configured: boolean;
  hasUsername: boolean;
  hasPassword: boolean;
  provisioned: boolean;
  schemaMode: 'native' | 'compat' | 'unprovisioned';
  usernameCollision: boolean;
}

/**
 * Expands legacy coarse permissions (`manpower_payroll`, `hauling_inventory`)
 * into granular module permissions while keeping fine-grained selections exact.
 */
export function expandEffectivePermissions(
  permissions: readonly StaffPermission[] = []
): Set<ModulePermission> {
  const out = new Set<ModulePermission>();
  for (const perm of permissions) {
    if (perm === 'hauling_inventory') {
      out.add('materials_inventory');
      out.add('hauling');
      out.add('equipment_inventory');
    } else if (perm === 'manpower_payroll') {
      out.add('manpower_roster');
      out.add('payroll');
    } else if (ALL_MODULE_PERMISSIONS.includes(perm)) {
      out.add(perm);
    }
  }
  return out;
}

export function canAccess(
  user: AccessUser | null,
  permission: StaffPermission
): boolean {
  if (!user?.isActive) return false;
  if (user.role === 'super_admin') return true;
  if (user.permissions.includes(permission)) return true;
  if (permission === 'hauling_inventory' || permission === 'manpower_payroll') {
    return false;
  }
  return expandEffectivePermissions(user.permissions).has(permission);
}

export function canAccessAnyInventorySubTab(user: AccessUser | null): boolean {
  return (
    canAccess(user, 'materials_inventory') ||
    canAccess(user, 'hauling') ||
    canAccess(user, 'equipment_inventory')
  );
}

export function canAccessAnyManpowerSubTab(user: AccessUser | null): boolean {
  return canAccess(user, 'manpower_roster') || canAccess(user, 'payroll');
}

export function canUploadProjectMedia(user: AccessUser | null): boolean {
  if (!user?.isActive) return false;
  if (user.role === 'super_admin') return true;
  return (
    canAccess(user, 'project_status') ||
    canAccess(user, 'activity') ||
    canAccess(user, 'inspection') ||
    canAccess(user, 'daily_logs') ||
    canAccess(user, 'manpower_roster') ||
    canAccess(user, 'client_closeout')
  );
}

export interface ScopedStatePatch {
  projectType?: MastProjectState['projectType'];
  enabledModules?: ProjectModuleKey[];
  activePhase?: 'foundation' | 'vertical_mast';
  lastUpdated?: string;
  foundations?: FoundationRecord[];
  verticalMast?: VerticalMastState;
  lidar?: LidarStationState;
  generalConstruction?: GeneralConstructionState;
  weeklyReports?: WeeklyProgressReportEntry[];
  weeklyReportStartDay?: MastProjectState['weeklyReportStartDay'];
  dailyLogs?: DailyActivityLogEntry[];
  haulingLogs?: HaulingLogEntry[];
  haulingRateConfig?: HaulingRateConfig;
  haulerRoster?: string[];
  haulerPayouts?: HaulerPayoutRecord[];
  materialsTracking?: ProjectMaterialsTracking;
  centralMaterials?: CentralMaterialItem[];
  equipmentTools?: CompanyEquipmentItem[];
  manpowerRoster?: ManpowerMember[];
  manpowerIdConfig?: ManpowerIdCardConfig;
  civilAttendance?: CivilWorksAttendanceRecord[];
  civilPayrollHistory?: CivilWorksPayrollSnapshot[];
  haulerPayrollHistory?: HaulerPayrollSnapshot[];
  clientCloseout?: ClientCloseoutReportsData;
  projectFiles?: ProjectFileItem[];
}

export interface ScopedStateResponse {
  project: SavedProjectRecord;
  permissions: StaffPermission[];
  expandedPermissions: ModulePermission[];
}

export interface StaffWorkspaceDto {
  id: string;
  version: number;
  permissions: StaffPermission[];
  context: Pick<
    MastProjectState,
    | 'projectName'
    | 'location'
    | 'contractor'
    | 'preparedBy'
    | 'projectType'
    | 'lastUpdated'
  > & { reportDetails?: ReportDetailsSpec };
  haulerNames: string[];
  destinations: { id: string; name: string; type?: FoundationType }[];
  haulingLogs: HaulingLogEntry[];
  haulingRateConfig: HaulingRateConfig;
  materialsTracking?: ProjectMaterialsTracking;
  haulingMaterialOptions?: CentralMaterialItem[];
  manpowerRoster?: ManpowerMember[];
  civilAttendance?: CivilWorksAttendanceRecord[];
  civilPayrollHistory?: CivilWorksPayrollSnapshot[];
  haulerPayrollHistory?: HaulerPayrollSnapshot[];
  haulerPayouts?: HaulerPayoutRecord[];
}

export type StaffCommandType =
  | 'member.save'
  | 'attendance.save'
  | 'payroll.create'
  | 'payroll.status'
  | 'payout.save'
  | 'hauling.save'
  | 'materials.tracking.save'
  | 'material.save'
  | 'material.delete'
  | 'rates.save';

export interface StaffCommand {
  operationId: string;
  expectedVersion: number;
  type: StaffCommandType;
  payload: Record<string, unknown>;
}

export interface AuditEntry {
  id: string;
  project_id: string | null;
  user_id: string;
  username: string;
  display_name: string;
  domain: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  diff_json: string;
  operation_id: string;
  version_before: number | null;
  version_after: number | null;
  created_at: string;
}
