import { Suspense, lazy, useMemo } from 'react';
import {
  Calendar,
  CalendarRange,
  ClipboardCheck,
  FileCheck2,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import {
  computeGeneralConstructionMetrics,
  computeWorkPackageProgressPct,
  WORK_PACKAGE_STATUS_META,
  WORK_PACKAGE_STATUS_ORDER,
} from '@/entities/project/generalConstruction';
import { isProjectModuleEnabled } from '@/entities/project/projectModules';
import type { WorkPackageStatus } from '@/entities/project/types';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { WeeklyProgressReportView } from '@/widgets/project-status/WeeklyProgressReportView';

const LazyClientCloseoutWorkspace = lazy(() =>
  import('@/widgets/client-closeout/ClientCloseoutWorkspace').then((m) => ({
    default: m.ClientCloseoutWorkspace,
  }))
);

export function GeneralConstructionStatusView() {
  const project = useProjectStore((s) => s.project);
  const updateGeneralConstructionMeta = useProjectStore(
    (s) => s.updateGeneralConstructionMeta
  );
  const updateConstructionWorkPackage = useProjectStore(
    (s) => s.updateConstructionWorkPackage
  );
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const setSettingsSubTab = useUiStore((s) => s.setSettingsSubTab);
  const setSelectedWorkPackageId = useUiStore((s) => s.setSelectedWorkPackageId);
  const projectStatusSubTab = useUiStore((s) => s.projectStatusSubTab);
  const setProjectStatusSubTab = useUiStore((s) => s.setProjectStatusSubTab);

  const today = todayLocalIso();
  const gc = project.generalConstruction;
  const packages = gc?.workPackages ?? [];
  const metrics = useMemo(
    () => computeGeneralConstructionMetrics(project, today),
    [project, today]
  );

  const hasWorkPackages = isProjectModuleEnabled(project, 'work_packages');
  const hasGantt = isProjectModuleEnabled(project, 'gantt_schedule');
  const hasInspection = isProjectModuleEnabled(project, 'qa_inspection');
  const weeklyReportCount = project.weeklyReports?.length ?? 0;

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
      {/* Top Sub-tab Navigation */}
      <div className="border border-stone-300 bg-white p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('dashboard')}
            className={`px-3 py-1.5 text-xs font-mono uppercase cursor-pointer ${
              projectStatusSubTab === 'dashboard' ||
              projectStatusSubTab === 'overall_report'
                ? 'bg-neutral-950 text-white font-bold'
                : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700 hover:border-neutral-950'
            }`}
          >
            Status Dashboard
          </button>
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('weekly_report')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase cursor-pointer ${
              projectStatusSubTab === 'weekly_report'
                ? 'bg-neutral-950 text-white font-bold'
                : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700 hover:border-neutral-950'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>Weekly Report ({weeklyReportCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('client_closeout')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase cursor-pointer ${
              projectStatusSubTab === 'client_closeout'
                ? 'bg-neutral-950 text-white font-bold'
                : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700 hover:border-neutral-950'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Closeout</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setSettingsSubTab('modules');
            setActiveAppTab('settings');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 bg-[#F7F6F2] hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Customize Modules</span>
        </button>
      </div>

      {projectStatusSubTab === 'weekly_report' ? (
        <WeeklyProgressReportView project={project} />
      ) : projectStatusSubTab === 'client_closeout' ? (
        <Suspense fallback={<div className="p-6 text-xs text-neutral-500">Loading closeout...</div>}>
          <LazyClientCloseoutWorkspace project={project} />
        </Suspense>
      ) : (
        <div className="space-y-4">
          {/* Executive Summary Card */}
          <section className="border border-stone-300 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 bg-neutral-950 text-white text-[10px] font-mono font-bold uppercase">
                    {gc?.template === 'building'
                      ? 'Building Construction'
                      : 'Custom Workspace'}
                  </span>
                  {gc?.appliedScopePacks.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 border border-stone-300 bg-[#F7F6F2] text-[10px] font-mono uppercase text-neutral-700"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <h2 className="text-lg font-bold text-neutral-950 truncate">
                  {project.reportDetails?.projectName?.trim() || project.projectName}
                </h2>
                <input
                  type="text"
                  value={gc?.scopeSummary ?? ''}
                  onChange={(e) =>
                    updateGeneralConstructionMeta({ scopeSummary: e.target.value })
                  }
                  placeholder="Scope summary (e.g. 3-Storey Commercial Building + Perimeter Drainage)..."
                  className="w-full max-w-2xl border-b border-dashed border-stone-300 focus:border-neutral-950 bg-transparent py-0.5 text-xs text-neutral-700 focus:outline-none"
                />
              </div>

              <div className="text-left lg:text-right shrink-0">
                <div className="text-[10px] font-mono font-bold uppercase text-neutral-500">
                  Weighted Overall Progress
                </div>
                <div className="text-3xl font-bold text-neutral-950 tabular-nums">
                  {metrics.overallProgressPct}%
                </div>
              </div>
            </div>

            <div className="w-full h-3 bg-stone-200 overflow-hidden">
              <div
                style={{ width: `${metrics.overallProgressPct}%` }}
                className="h-full bg-neutral-950 transition-all duration-300"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="border border-stone-200 bg-[#F7F6F2] p-3">
                <div className="text-[10px] font-mono uppercase text-neutral-500">
                  Work Packages
                </div>
                <div className="text-lg font-bold text-neutral-950 tabular-nums">
                  {metrics.totalPackages}
                </div>
              </div>
              <div className="border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="text-[10px] font-mono uppercase text-emerald-800">
                  Completed
                </div>
                <div className="text-lg font-bold text-emerald-950 tabular-nums">
                  {metrics.completedPackages}
                </div>
              </div>
              <div className="border border-sky-200 bg-sky-50/70 p-3">
                <div className="text-[10px] font-mono uppercase text-sky-800">
                  In Progress
                </div>
                <div className="text-lg font-bold text-sky-950 tabular-nums">
                  {metrics.inProgressPackages}
                </div>
              </div>
              <div className="border border-indigo-200 bg-indigo-50/70 p-3">
                <div className="text-[10px] font-mono uppercase text-indigo-800">
                  QA Inspection
                </div>
                <div className="text-lg font-bold text-indigo-950 tabular-nums">
                  {metrics.pendingInspectionPackages}
                </div>
              </div>
              <div
                className={`border p-3 ${
                  metrics.overduePackages > 0
                    ? 'border-rose-300 bg-rose-50'
                    : 'border-stone-200 bg-[#F7F6F2]'
                }`}
              >
                <div
                  className={`text-[10px] font-mono uppercase ${
                    metrics.overduePackages > 0
                      ? 'text-rose-700'
                      : 'text-neutral-500'
                  }`}
                >
                  Schedule Overdue
                </div>
                <div
                  className={`text-lg font-bold tabular-nums ${
                    metrics.overduePackages > 0
                      ? 'text-rose-800'
                      : 'text-neutral-950'
                  }`}
                >
                  {metrics.overduePackages}
                </div>
              </div>
              <div className="border border-stone-200 bg-[#F7F6F2] p-3">
                <div className="text-[10px] font-mono uppercase text-neutral-500">
                  Daily Logs
                </div>
                <div className="text-lg font-bold text-neutral-950 tabular-nums">
                  {project.dailyLogs.length}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {hasWorkPackages && (
                <button
                  type="button"
                  onClick={() => setActiveAppTab('activity')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Manage Work Packages &amp; Scope Packs</span>
                </button>
              )}
              {hasGantt && (
                <button
                  type="button"
                  onClick={() => setActiveAppTab('gantt_schedule')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Open Gantt Schedule</span>
                </button>
              )}
              {hasInspection && (
                <button
                  type="button"
                  onClick={() => setActiveAppTab('inspection')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>QA/QC Inspections</span>
                </button>
              )}
            </div>
          </section>

          {/* Scope Pack Breakdown */}
          {metrics.scopePackSummaries.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {metrics.scopePackSummaries.map((pack) => (
                <div
                  key={pack.tag}
                  className="border border-stone-300 bg-white p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-950">{pack.tag}</span>
                    <span className="font-mono font-bold text-neutral-800 tabular-nums">
                      {pack.avgProgressPct}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-stone-200 overflow-hidden">
                    <div
                      style={{ width: `${pack.avgProgressPct}%` }}
                      className="h-full bg-teal-700"
                    />
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500">
                    {pack.completedCount} / {pack.count} packages completed
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Work Packages Summary Table */}
          <div className="border border-stone-300 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F2F0EA] border-b border-stone-300 text-[10.5px] font-mono uppercase text-neutral-600">
                <tr>
                  <th className="px-3 py-2.5">Package</th>
                  <th className="px-2.5 py-2.5">Scope</th>
                  <th className="px-2.5 py-2.5">Quantity</th>
                  <th className="px-2.5 py-2.5">Status</th>
                  <th className="px-2.5 py-2.5 text-right">Weight</th>
                  <th className="px-3 py-2.5 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {packages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-neutral-500">
                      No work packages yet. Open <strong>Work Packages</strong> to add Building, Drainage, Roadwork, or Custom packages.
                    </td>
                  </tr>
                ) : (
                  packages.map((wp) => {
                    const pct = computeWorkPackageProgressPct(wp);
                    return (
                      <tr key={wp.id} className="hover:bg-[#F7F6F2]/70">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWorkPackageId(wp.id);
                              setActiveAppTab('activity');
                            }}
                            className="font-bold text-neutral-950 hover:underline text-left cursor-pointer"
                          >
                            {wp.code} — {wp.name}
                          </button>
                          <div className="text-[11px] text-neutral-500">
                            {wp.zoneOrLocation}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 border border-stone-300 bg-[#F7F6F2] text-[10px] font-mono uppercase">
                            {wp.scopePackTag}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {wp.completedQty} / {wp.plannedQty} {wp.unit}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <select
                            aria-label={`Status for ${wp.name}`}
                            value={wp.status}
                            onChange={(e) => {
                              const status = e.target.value as WorkPackageStatus;
                              updateConstructionWorkPackage(wp.id, {
                                status,
                                ...(status === 'completed'
                                  ? {
                                      completedQty: wp.plannedQty,
                                      completedDate: wp.completedDate || today,
                                    }
                                  : {}),
                              });
                            }}
                            className="border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold"
                          >
                            {WORK_PACKAGE_STATUS_ORDER.map((st) => (
                              <option key={st} value={st}>
                                {WORK_PACKAGE_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                          {wp.weightPct}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
