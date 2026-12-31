import { create } from 'zustand';
import type { FoundationChecklistViolation } from '@/entities/project/foundationValidation';
import type { VerticalMastOrderViolation } from '@/entities/project/verticalMastValidation';
import {
  createCoalescedIdbWriter,
  FIRST_LAUNCH_COMPLETED_KEY,
  idbGet,
  isIndexedDbAvailable,
  LEGACY_STORAGE_KEY,
  WORKSPACE_INDEX_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '@/shared/storage/indexedDb';

export type ActiveAppTab =
  | 'project_status'
  | 'activity'
  | 'gantt_schedule'
  | 'inspection'
  | 'hauling_inventory'
  | 'daily_logs'
  | 'manpower'
  | 'safety_osh'
  | 'site_survey'
  | 'reports'
  | 'files'
  | 'project_details'
  | 'settings';

export type ProjectStatusSubTab =
  | 'dashboard'
  | 'overall_report'
  | 'weekly_report'
  | 'client_closeout';

export type SettingsSubTab =
  | 'sync_storage'
  | 'project_details'
  | 'modules'
  | 'portfolio'
  | 'accounts'
  | 'general';

export type ClientCloseoutDocType =
  | 'self_check'
  | 'punchlist'
  | 'completion_report'
  | 'completion_certificate'
  | 'pat';
export type ManpowerSubTab = 'roster' | 'payment';
export type ManpowerPaymentMode = 'civil_works' | 'hauler';
export type HaulingInventorySubTab = 'materials' | 'hauling' | 'equipment';

export type PayrollPrintTarget =
  | { kind: 'civil'; snapshotId?: string }
  | { kind: 'hauler'; snapshotId?: string };

export type MastSelectionTarget = {
  kind: 'section' | 'guy_layer';
  id: string;
};

export type LidarSelectionTarget = {
  kind: 'footing' | 'subsystem';
  id: string;
};

export type PrintPaperSize = 'A4' | 'A3' | 'letter' | 'legal';
export type PrintOrientation = 'portrait' | 'landscape';
export type MastVerticalScale = 1 | 1.5 | 2 | 3;

export const PAYROLL_SHOW_SIGNATURE_STORAGE_KEY = 'mast2-payroll-show-signature-v1';
export const PAYROLL_SHOW_STATUS_STORAGE_KEY = 'mast2-payroll-show-status-v1';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'mast2-sidebar-collapsed-v1';

function readSavedBooleanPref(
  key: string,
  defaultValue: boolean,
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  if (!storage) return defaultValue;
  try {
    const val = storage.getItem(key);
    if (val === '0' || val === 'false') return false;
    if (val === '1' || val === 'true') return true;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

function persistBooleanPref(
  key: string,
  value: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  if (!storage) return;
  try {
    storage.setItem(key, value ? '1' : '0');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function readSavedPayrollShowSignature(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  return readSavedBooleanPref(PAYROLL_SHOW_SIGNATURE_STORAGE_KEY, true, storage);
}

export function persistPayrollShowSignature(
  show: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  persistBooleanPref(PAYROLL_SHOW_SIGNATURE_STORAGE_KEY, show, storage);
}

export function readSavedPayrollShowStatus(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  return readSavedBooleanPref(PAYROLL_SHOW_STATUS_STORAGE_KEY, true, storage);
}

export function persistPayrollShowStatus(
  show: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  persistBooleanPref(PAYROLL_SHOW_STATUS_STORAGE_KEY, show, storage);
}

export function readSavedSidebarCollapsed(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  const fallback = typeof window !== 'undefined' ? window.innerWidth < 1024 : false;
  return readSavedBooleanPref(SIDEBAR_COLLAPSED_STORAGE_KEY, fallback, storage);
}

export function persistSidebarCollapsed(
  collapsed: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  persistBooleanPref(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed, storage);
}

const firstLaunchIdbWriter = createCoalescedIdbWriter<string>(FIRST_LAUNCH_COMPLETED_KEY);
let uiHydrationPromise: Promise<void> | null = null;

/**
 * Returns true only on the user's very first launch (no saved projects or prior
 * workspace entry), so the Project Launcher appears first on initial startup
 * and subsequent visits go directly to the active project workspace.
 */
export function shouldOpenLauncherOnStartup(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  if (!storage) return false;
  try {
    if (
      storage.getItem(FIRST_LAUNCH_COMPLETED_KEY) ||
      storage.getItem(WORKSPACE_STORAGE_KEY) ||
      storage.getItem(LEGACY_STORAGE_KEY)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export type InspectionReportFormat =
  | 'checklist'
  | 'pour_card'
  | 'rebar_work_control';

interface UiState {
  activeAppTab: ActiveAppTab;
  projectStatusSubTab: ProjectStatusSubTab;
  settingsSubTab: SettingsSubTab;
  manpowerSubTab: ManpowerSubTab;
  manpowerPaymentMode: ManpowerPaymentMode;
  haulingInventorySubTab: HaulingInventorySubTab;
  payrollPrintTarget: PayrollPrintTarget | null;
  projectBrowserOpen: boolean;
  dailyLogPrintId: string | null;
  pendingEditDailyLogId: string | null;
  weeklyReportPrintId: string | null;
  reportOpen: boolean;
  inspectionReportOpen: boolean;
  inspectionReportFormat: InspectionReportFormat;
  activeCloseoutDoc: ClientCloseoutDocType;
  clientCloseoutPrintTarget: ClientCloseoutDocType | null;
  overallReportOpen: boolean;
  selectedMastTarget: MastSelectionTarget;
  selectedLidarTarget: LidarSelectionTarget;
  selectedWorkPackageId: string | null;
  mastVerticalScale: MastVerticalScale;
  printPaperSize: PrintPaperSize;
  printOrientation: PrintOrientation;
  mastOrderViolation: VerticalMastOrderViolation | null;
  foundationOrderViolation: FoundationChecklistViolation | null;
  payrollShowSignature: boolean;
  payrollShowStatus: boolean;
  sidebarCollapsed: boolean;

  setActiveAppTab: (tab: ActiveAppTab) => void;
  setProjectStatusSubTab: (subTab: ProjectStatusSubTab) => void;
  setSettingsSubTab: (subTab: SettingsSubTab) => void;
  setManpowerSubTab: (subTab: ManpowerSubTab) => void;
  setManpowerPaymentMode: (mode: ManpowerPaymentMode) => void;
  setHaulingInventorySubTab: (subTab: HaulingInventorySubTab) => void;
  setPayrollPrintTarget: (target: PayrollPrintTarget | null) => void;
  hydrateUiStorage: () => Promise<void>;
  setProjectBrowserOpen: (open: boolean) => void;
  setDailyLogPrintId: (id: string | null) => void;
  setPendingEditDailyLogId: (id: string | null) => void;
  setWeeklyReportPrintId: (id: string | null) => void;
  setReportOpen: (open: boolean) => void;
  setInspectionReportOpen: (open: boolean, format?: InspectionReportFormat) => void;
  setInspectionReportFormat: (format: InspectionReportFormat) => void;
  setActiveCloseoutDoc: (doc: ClientCloseoutDocType) => void;
  setClientCloseoutPrintTarget: (doc: ClientCloseoutDocType | null) => void;
  setOverallReportOpen: (open: boolean) => void;
  materialsReportOpen: boolean;
  materialsReportPhaseScope: 'active' | 'all';
  haulingReportOpen: boolean;
  equipmentReportOpen: boolean;
  setMaterialsReportOpen: (open: boolean, scope?: 'active' | 'all') => void;
  setHaulingReportOpen: (open: boolean) => void;
  setEquipmentReportOpen: (open: boolean) => void;
  setSelectedMastTarget: (target: MastSelectionTarget) => void;
  setSelectedLidarTarget: (target: LidarSelectionTarget) => void;
  setSelectedWorkPackageId: (id: string | null) => void;
  setMastVerticalScale: (scale: MastVerticalScale) => void;
  setPrintPaperSize: (size: PrintPaperSize) => void;
  setPrintOrientation: (orientation: PrintOrientation) => void;
  setMastOrderViolation: (violation: VerticalMastOrderViolation | null) => void;
  setFoundationOrderViolation: (
    violation: FoundationChecklistViolation | null
  ) => void;
  setPayrollShowSignature: (show: boolean) => void;
  setPayrollShowStatus: (show: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeAppTab: 'activity',
  projectStatusSubTab: 'dashboard',
  settingsSubTab: 'sync_storage',
  manpowerSubTab: 'roster',
  manpowerPaymentMode: 'civil_works',
  haulingInventorySubTab: 'materials',
  payrollPrintTarget: null,
  projectBrowserOpen: shouldOpenLauncherOnStartup(
    typeof window !== 'undefined' ? window.localStorage : null
  ),
  dailyLogPrintId: null,
  pendingEditDailyLogId: null,
  weeklyReportPrintId: null,
  reportOpen: false,
  inspectionReportOpen: false,
  inspectionReportFormat: 'checklist',
  activeCloseoutDoc: 'self_check',
  clientCloseoutPrintTarget: null,
  overallReportOpen: false,
  materialsReportOpen: false,
  materialsReportPhaseScope: 'active',
  haulingReportOpen: false,
  equipmentReportOpen: false,
  selectedMastTarget: { kind: 'section', id: 'S01' },
  selectedLidarTarget: { kind: 'footing', id: 'PV-F1' },
  selectedWorkPackageId: null,
  mastVerticalScale: 1,
  printPaperSize: 'A4',
  printOrientation: 'portrait',
  mastOrderViolation: null,
  foundationOrderViolation: null,
  payrollShowSignature: readSavedPayrollShowSignature(
    typeof window !== 'undefined' ? window.localStorage : null
  ),
  payrollShowStatus: readSavedPayrollShowStatus(
    typeof window !== 'undefined' ? window.localStorage : null
  ),
  sidebarCollapsed: readSavedSidebarCollapsed(
    typeof window !== 'undefined' ? window.localStorage : null
  ),

  setActiveAppTab: (tab) => set({ activeAppTab: tab }),
  setProjectStatusSubTab: (projectStatusSubTab) => set({ projectStatusSubTab }),
  setSettingsSubTab: (settingsSubTab) => set({ settingsSubTab }),
  setManpowerSubTab: (manpowerSubTab) => set({ manpowerSubTab }),
  setManpowerPaymentMode: (manpowerPaymentMode) => set({ manpowerPaymentMode }),
  setHaulingInventorySubTab: (haulingInventorySubTab) => set({ haulingInventorySubTab }),
  setPayrollPrintTarget: (payrollPrintTarget) => set({ payrollPrintTarget }),
  hydrateUiStorage: () => {
    if (uiHydrationPromise) return uiHydrationPromise;
    uiHydrationPromise = (async () => {
      if (typeof window === 'undefined') return;
      try {
        let hasPriorEntry = false;

        if (isIndexedDbAvailable()) {
          const [completed, workspace, workspaceIndex] = await Promise.all([
            idbGet<string>(FIRST_LAUNCH_COMPLETED_KEY),
            idbGet<unknown>(WORKSPACE_STORAGE_KEY),
            idbGet<unknown>(WORKSPACE_INDEX_STORAGE_KEY),
          ]);
          if (completed || workspace || workspaceIndex) {
            hasPriorEntry = true;
          }
        }

        const lsCompleted = window.localStorage.getItem(FIRST_LAUNCH_COMPLETED_KEY);
        const lsWorkspace = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
        const lsLegacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);

        if (lsCompleted || lsWorkspace || lsLegacy) {
          hasPriorEntry = true;
          if (lsCompleted && isIndexedDbAvailable()) {
            firstLaunchIdbWriter.enqueue(lsCompleted);
            await firstLaunchIdbWriter.flush();
            try {
              window.localStorage.removeItem(FIRST_LAUNCH_COMPLETED_KEY);
            } catch {
              // Ignore cleanup errors
            }
          }
        }

        set({ projectBrowserOpen: !hasPriorEntry });
      } catch {
        // Ignore storage errors
      }
    })();
    return uiHydrationPromise;
  },
  setProjectBrowserOpen: (open) => {
    if (!open && typeof window !== 'undefined') {
      if (isIndexedDbAvailable()) {
        firstLaunchIdbWriter.enqueue('1');
      } else {
        try {
          window.localStorage.setItem(FIRST_LAUNCH_COMPLETED_KEY, '1');
        } catch {
          // Ignore storage errors
        }
      }
    }
    set({ projectBrowserOpen: open });
  },
  setDailyLogPrintId: (id) => set({ dailyLogPrintId: id }),
  setPendingEditDailyLogId: (id) => set({ pendingEditDailyLogId: id }),
  setWeeklyReportPrintId: (id) => set({ weeklyReportPrintId: id }),
  setReportOpen: (open) => set({ reportOpen: open }),
  setInspectionReportOpen: (open, format) =>
    set((state) => ({
      inspectionReportOpen: open,
      inspectionReportFormat: format ?? state.inspectionReportFormat,
    })),
  setInspectionReportFormat: (inspectionReportFormat) =>
    set({ inspectionReportFormat }),
  setActiveCloseoutDoc: (activeCloseoutDoc) => set({ activeCloseoutDoc }),
  setClientCloseoutPrintTarget: (clientCloseoutPrintTarget) =>
    set({ clientCloseoutPrintTarget }),
  setOverallReportOpen: (open) => set({ overallReportOpen: open }),
  setMaterialsReportOpen: (open, scope) =>
    set((state) => ({
      materialsReportOpen: open,
      materialsReportPhaseScope: scope ?? state.materialsReportPhaseScope,
    })),
  setHaulingReportOpen: (haulingReportOpen) => set({ haulingReportOpen }),
  setEquipmentReportOpen: (equipmentReportOpen) => set({ equipmentReportOpen }),
  setSelectedMastTarget: (target) => set({ selectedMastTarget: target }),
  setSelectedLidarTarget: (target) => set({ selectedLidarTarget: target }),
  setSelectedWorkPackageId: (selectedWorkPackageId) => set({ selectedWorkPackageId }),
  setMastVerticalScale: (mastVerticalScale) => set({ mastVerticalScale }),
  setPrintPaperSize: (printPaperSize) => set({ printPaperSize }),
  setPrintOrientation: (printOrientation) => set({ printOrientation }),
  setMastOrderViolation: (mastOrderViolation) => set({ mastOrderViolation }),
  setFoundationOrderViolation: (foundationOrderViolation) =>
    set({ foundationOrderViolation }),
  setPayrollShowSignature: (payrollShowSignature) => {
    persistPayrollShowSignature(
      payrollShowSignature,
      typeof window !== 'undefined' ? window.localStorage : null
    );
    set({ payrollShowSignature });
  },
  setPayrollShowStatus: (payrollShowStatus) => {
    persistPayrollShowStatus(
      payrollShowStatus,
      typeof window !== 'undefined' ? window.localStorage : null
    );
    set({ payrollShowStatus });
  },
  setSidebarCollapsed: (sidebarCollapsed) => {
    persistSidebarCollapsed(
      sidebarCollapsed,
      typeof window !== 'undefined' ? window.localStorage : null
    );
    set({ sidebarCollapsed });
  },
}));

