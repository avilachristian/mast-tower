import { lazy, Suspense, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  IdCard,
  Layers,
  Package,
  Printer,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { resolveManpowerRoster } from '@/entities/project/manpowerPayroll';
import { resolveProjectEnabledModules } from '@/entities/project/projectModules';
import { canAccess } from '@/shared/api/access';
import { useAuthStore } from '@/shared/state/authStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { type ClientCloseoutDocType, useUiStore } from '@/shared/state/uiStore';

const ManpowerIdCardPrintModal = lazy(() =>
  import('@/widgets/manpower/ManpowerIdCardPrintModal').then((m) => ({
    default: m.ManpowerIdCardPrintModal,
  }))
);

const CLOSEOUT_FORMS: ReadonlyArray<{
  id: ClientCloseoutDocType;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'self_check',
    label: 'Self-Check Report (1.0–1.6)',
    subtitle: 'Pre-turnover verification checklist across site & civil items',
  },
  {
    id: 'punchlist',
    label: 'Punchlist Clearing Form',
    subtitle: 'Client inspection findings, corrective action & sign-off',
  },
  {
    id: 'completion_report',
    label: 'Civil Work Completion Report',
    subtitle: 'Final scope summary and contractor turnover submission',
  },
  {
    id: 'completion_certificate',
    label: 'Completion Certificate',
    subtitle: 'Formal completion sign-off certificate for project acceptance',
  },
  {
    id: 'pat',
    label: 'PAT Civil Work Form',
    subtitle: 'Preliminary Acceptance Test checklist and field verification',
  },
];

/**
 * Dedicated workspace hub consolidating all printable field, closeout, and payroll reports.
 */
export function ReportsHubPanel() {
  const project = useProjectStore((s) => s.project);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const authUser = useAuthStore((s) => s.user);
  const [idCardPrintOpen, setIdCardPrintOpen] = useState(false);
  const enabledModules = resolveProjectEnabledModules(project);
  const canProjectStatus =
    enabledModules.has('project_status') &&
    (!authUser || canAccess(authUser, 'project_status'));
  const canActivity =
    enabledModules.has('work_packages') &&
    (!authUser || canAccess(authUser, 'activity'));
  const canInspection =
    enabledModules.has('qa_inspection') &&
    (!authUser || canAccess(authUser, 'inspection'));
  const canMaterials =
    enabledModules.has('inventory_materials') &&
    (!authUser || canAccess(authUser, 'materials_inventory'));
  const canHauling =
    enabledModules.has('hauling') && (!authUser || canAccess(authUser, 'hauling'));
  const canEquipment =
    enabledModules.has('inventory_materials') &&
    (!authUser || canAccess(authUser, 'equipment_inventory'));
  const canDailyLogs =
    enabledModules.has('daily_logs') &&
    (!authUser || canAccess(authUser, 'daily_logs'));
  const canCloseout = !authUser || canAccess(authUser, 'client_closeout');
  const canPayroll =
    enabledModules.has('manpower') &&
    (!authUser || canAccess(authUser, 'payroll'));
  const canRoster =
    enabledModules.has('manpower') &&
    (!authUser || canAccess(authUser, 'manpower_roster'));
  const hasGroup1 =
    canProjectStatus ||
    canActivity ||
    canInspection ||
    canMaterials ||
    canHauling ||
    canEquipment ||
    canDailyLogs;
  const {
    setActiveAppTab,
    setProjectStatusSubTab,
    setOverallReportOpen,
    setWeeklyReportPrintId,
    setReportOpen,
    setInspectionReportOpen,
    setMaterialsReportOpen,
    setHaulingReportOpen,
    setEquipmentReportOpen,
    setDailyLogPrintId,
    setActiveCloseoutDoc,
    setClientCloseoutPrintTarget,
    setPayrollPrintTarget,
  } = useUiStore(
    useShallow((s) => ({
      setActiveAppTab: s.setActiveAppTab,
      setProjectStatusSubTab: s.setProjectStatusSubTab,
      setOverallReportOpen: s.setOverallReportOpen,
      setWeeklyReportPrintId: s.setWeeklyReportPrintId,
      setReportOpen: s.setReportOpen,
      setInspectionReportOpen: s.setInspectionReportOpen,
      setMaterialsReportOpen: s.setMaterialsReportOpen,
      setHaulingReportOpen: s.setHaulingReportOpen,
      setEquipmentReportOpen: s.setEquipmentReportOpen,
      setDailyLogPrintId: s.setDailyLogPrintId,
      setActiveCloseoutDoc: s.setActiveCloseoutDoc,
      setClientCloseoutPrintTarget: s.setClientCloseoutPrintTarget,
      setPayrollPrintTarget: s.setPayrollPrintTarget,
    }))
  );

  const isGeneralConstruction = project.projectType === 'general_construction';
  const isLidarProject = project.projectType === 'lidar';
  const isVerticalMast = project.projectType === 'vertical_mast';
  const projectDisplayName =
    project.reportDetails?.projectName?.trim() || project.projectName;

  const activityReportTitle = isGeneralConstruction
    ? 'Work Packages & Progress'
    : isLidarProject
      ? 'PV LiDAR Station Activity Report'
      : isVerticalMast
        ? 'Vertical Mast Erection Report'
        : 'Foundation Activity Report';

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6">
      {/* Header Banner */}
      <div className="border border-stone-300 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
            Print &amp; Submittal Center
          </div>
          <h2 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5">
            Project Reports — {projectDisplayName}
          </h2>
          <p className="text-xs text-neutral-600 mt-0.5">
            Preview, print, or save PDFs for field progress, materials, client closeout, and payroll reports.
          </p>
        </div>

        {canProjectStatus && !isGeneralConstruction && (
          <button
            type="button"
            onClick={() => setOverallReportOpen(true)}
            className="inline-flex items-center gap-2 min-h-10 px-3.5 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Overall Status Report</span>
          </button>
        )}
      </div>

      {/* Group 1: Progress & Field Reports */}
      {hasGroup1 && (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-600">
            01 · Progress &amp; Field Reports
          </h3>
          {canProjectStatus && (
            <button
              type="button"
              onClick={() => {
                setActiveAppTab('project_status');
                setProjectStatusSubTab('weekly_report');
              }}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Open Weekly Report Editor →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {canProjectStatus && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (isGeneralConstruction) {
                    setProjectStatusSubTab('dashboard');
                    setActiveAppTab('project_status');
                  } else {
                    setOverallReportOpen(true);
                  }
                }}
                className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 bg-neutral-950 text-white flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-950">
                    Overall Project Status Report
                  </div>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    {isGeneralConstruction
                      ? 'Work package completion, scope pack breakdown & schedule status.'
                      : isLidarProject
                        ? 'Full PV LiDAR footings & subsystems completion breakdown.'
                        : isVerticalMast
                          ? 'Tower sections & guy-wire anchor status summary.'
                          : 'Complete foundation pad & progress dashboard summary.'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setWeeklyReportPrintId('__latest__')}
                className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                  <CalendarRange className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-950">
                    Weekly Progress Report
                  </div>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    Latest weekly accomplishment, lookahead, delays &amp; materials delivery sheet.
                  </p>
                </div>
              </button>
            </>
          )}

          {canActivity && (
            <button
              type="button"
              onClick={() => {
                if (isGeneralConstruction) {
                  setActiveAppTab('activity');
                } else {
                  setReportOpen(true);
                }
              }}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  {activityReportTitle}
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  {isGeneralConstruction
                    ? 'Open Work Packages WBS, checklists, quantities & scope packs.'
                    : 'Selected unit activity breakdown, 2D diagram & field photo documentation.'}
                </p>
              </div>
            </button>
          )}

          {canInspection && (
            <button
              type="button"
              onClick={() => {
                if (isGeneralConstruction) {
                  setActiveAppTab('inspection');
                } else {
                  setInspectionReportOpen(true);
                }
              }}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  QA/QC Inspection Report
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  Quality control checklists, pour cards &amp; rebar work control printouts.
                </p>
              </div>
            </button>
          )}

          {canMaterials && (
            <button
              type="button"
              onClick={() => setMaterialsReportOpen(true, 'active')}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  Materials Inventory Report
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  Unified delivery ledger, issued balance, and phase stock utilization.
                </p>
              </div>
            </button>
          )}

          {canHauling && (
            <button
              type="button"
              onClick={() => setHaulingReportOpen(true)}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  Hauling Log &amp; Weight Report
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  Daily, weekly, monthly, or all-time trips, materials hauled &amp; weights.
                </p>
              </div>
            </button>
          )}

          {canEquipment && (
            <button
              type="button"
              onClick={() => setEquipmentReportOpen(true)}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  Equipment &amp; Tools Report
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  Company asset register, serial numbers, custodians, and condition status.
                </p>
              </div>
            </button>
          )}

          {canDailyLogs && (
            <button
              type="button"
              disabled={project.dailyLogs.length === 0}
              onClick={() => {
                if (project.dailyLogs[0]) {
                  setDailyLogPrintId(project.dailyLogs[0].id);
                }
              }}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 disabled:opacity-55 disabled:hover:border-stone-300 disabled:cursor-not-allowed p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950 flex items-center gap-1.5">
                  <span>Daily Construction Log</span>
                  {project.dailyLogs.length > 0 && (
                    <span className="px-1.5 py-0.2 bg-stone-100 text-[10px] font-mono text-neutral-700">
                      {project.dailyLogs.length}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  {project.dailyLogs.length > 0
                    ? `Print latest DSR (${project.dailyLogs[0].date}) or choose in Daily Logs.`
                    : 'Add at least one Daily Log entry to enable printing.'}
                </p>
              </div>
            </button>
          )}
        </div>
      </section>
      )}

      {/* Group 2: Client Closeout Submittals */}
      {canCloseout && (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-600">
            02 · Client Closeout Submittals (5 Forms)
          </h3>
          <button
            type="button"
            onClick={() => {
              setActiveAppTab('project_status');
              setProjectStatusSubTab('client_closeout');
            }}
            className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
          >
            Edit Closeout Inputs →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CLOSEOUT_FORMS.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => {
                setActiveCloseoutDoc(doc.id);
                setClientCloseoutPrintTarget(doc.id);
              }}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-3.5 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-8 h-8 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">{doc.label}</div>
                <p className="text-[11px] text-neutral-600 mt-0.5">{doc.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
      )}

      {/* Group 3: Payroll Reports */}
      {(canPayroll || canRoster) && (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-600">
            03 · Payroll &amp; Crew Accounting
          </h3>
          <button
            type="button"
            onClick={() => setActiveAppTab('manpower')}
            className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
          >
            Open Manpower &amp; Payroll →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {canPayroll && (
            <>
              <button
                type="button"
                onClick={() => setPayrollPrintTarget({ kind: 'civil' })}
                className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-950">Civil Works Payroll</div>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    Printable attendance sheet, overtime, cash advances &amp; net payout summary.
                  </p>
                </div>
              </button>

              {canHauling && (
                <button
                  type="button"
                  onClick={() => setPayrollPrintTarget({ kind: 'hauler' })}
                  className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
                >
                  <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-neutral-950">Hauler Payroll</div>
                    <p className="text-[11px] text-neutral-600 mt-1">
                      Per-kg hauling credit payout sheet with deductions and signature block.
                    </p>
                  </div>
                </button>
              )}
            </>
          )}

          {canRoster && (
            <button
              type="button"
              onClick={() => setIdCardPrintOpen(true)}
              className="text-left border border-stone-300 bg-white hover:border-neutral-950 p-4 flex items-start gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 bg-stone-100 border border-stone-300 text-neutral-800 flex items-center justify-center shrink-0">
                <IdCard className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950">
                  Manpower ID Card Generator
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  Back-to-back printable CR80 / custom ID cards with QR code, photo, logo &amp; expiry.
                </p>
              </div>
            </button>
          )}
        </div>
      </section>
      )}

      {idCardPrintOpen && (
        <Suspense fallback={null}>
          <ManpowerIdCardPrintModal
            open={idCardPrintOpen}
            project={project}
            projectId={activeProjectId}
            roster={resolveManpowerRoster(project)}
            onClose={() => setIdCardPrintOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
