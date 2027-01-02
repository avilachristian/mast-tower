import { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  ClipboardEdit,
  Eye,
  FileCheck2,
  FileText,
  Layers,
  Pencil,
  Printer,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import { FOUNDATION_CHECKLIST_STEPS, STATUS_META } from '@/entities/project/mast2Baseline';
import {
  LIDAR_FOOTING_STATUS_ORDER,
  LIDAR_LAYOUT_VARIANTS,
  LIDAR_SUBSYSTEM_STAGE_ORDER,
  LIDAR_SUBSYSTEM_STATUS_META,
  getLidarSubsystemChecklistSteps,
  resolveLidarLayoutVariant,
} from '@/entities/project/lidarBaseline';
import { buildLidarOverviewData } from '@/entities/project/lidarCalculations';
import type {
  FoundationStageChecklist,
  FoundationStatus,
  LidarSubsystemChecklist,
  LidarSubsystemId,
  LidarSubsystemStatus,
} from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore, type LidarSelectionTarget } from '@/shared/state/uiStore';
import { WeeklyProgressReportView } from '@/widgets/project-status/WeeklyProgressReportView';
import { LidarPlan2D } from './LidarPlan2D';
import { OverallLidarStatusSheet } from './OverallLidarStatusSheet';

const LazyClientCloseoutWorkspace = lazy(() =>
  import('@/widgets/client-closeout/ClientCloseoutWorkspace').then((m) => ({
    default: m.ClientCloseoutWorkspace,
  }))
);

export function LidarStatusView() {
  const project = useProjectStore((s) => s.project);
  const setLidarLayoutVariant = useProjectStore(
    (s) => s.setLidarLayoutVariant
  );
  const updateLidarFootingStatus = useProjectStore(
    (s) => s.updateLidarFootingStatus
  );
  const updateLidarFootingDetails = useProjectStore(
    (s) => s.updateLidarFootingDetails
  );
  const batchUpdateLidarFootings = useProjectStore(
    (s) => s.batchUpdateLidarFootings
  );
  const updateLidarSubsystemStatus = useProjectStore(
    (s) => s.updateLidarSubsystemStatus
  );
  const updateLidarSubsystemDetails = useProjectStore(
    (s) => s.updateLidarSubsystemDetails
  );

  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const selectedLidarTarget = useUiStore((s) => s.selectedLidarTarget);
  const setSelectedLidarTarget = useUiStore((s) => s.setSelectedLidarTarget);
  const setOverallReportOpen = useUiStore((s) => s.setOverallReportOpen);
  const projectStatusSubTab = useUiStore((s) => s.projectStatusSubTab);
  const setProjectStatusSubTab = useUiStore((s) => s.setProjectStatusSubTab);
  const weeklyReportCount = project.weeklyReports?.length ?? 0;

  const [tableTab, setTableTab] = useState<'subsystems' | 'footings'>('subsystems');
  const [batchFootingScope, setBatchFootingScope] = useState<'pv_all' | 'pv_rear' | 'pv_front' | 'all_9'>('pv_all');
  const [batchFootingStatus, setBatchFootingStatus] = useState<FoundationStatus>('completed');

  const [editingFootingId, setEditingFootingId] = useState<string | null>(null);
  const [footingForm, setFootingForm] = useState<{
    pourDate: string;
    completedDate: string;
    stageDates: Partial<Record<keyof FoundationStageChecklist, string>>;
    notes: string;
  }>({
    pourDate: '',
    completedDate: '',
    stageDates: {},
    notes: '',
  });

  const [editingSubId, setEditingSubId] = useState<LidarSubsystemId | null>(null);
  const [subForm, setSubForm] = useState<{
    installedDate: string;
    verifiedDate: string;
    stageDates: Partial<Record<keyof LidarSubsystemChecklist, string>>;
    notes: string;
  }>({
    installedDate: '',
    verifiedDate: '',
    stageDates: {},
    notes: '',
  });

  const { lidar, metrics, subsystemStageCounts, footingStageCounts } = useMemo(
    () => buildLidarOverviewData(project),
    [project]
  );

  const handleSelectTarget = (target: LidarSelectionTarget) => {
    setSelectedLidarTarget(target);
  };

  const handleJumpToActivity = (target: LidarSelectionTarget) => {
    setSelectedLidarTarget(target);
    setActiveAppTab('activity');
  };

  const handleApplyBatchFootings = () => {
    const pvIds = lidar.footings
      .filter((f) => f.role === 'pv_footing')
      .map((f) => f.id);
    const halfPv = Math.ceil(pvIds.length / 2);
    const ids =
      batchFootingScope === 'all_9'
        ? lidar.footings.map((f) => f.id)
        : batchFootingScope === 'pv_rear'
          ? pvIds.slice(0, halfPv)
          : batchFootingScope === 'pv_front'
            ? pvIds.slice(halfPv)
            : pvIds;
    batchUpdateLidarFootings(ids, batchFootingStatus);
  };

  const activeLayoutVariant = resolveLidarLayoutVariant(lidar.layoutVariant);

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 lg:p-6 space-y-4 sm:space-y-5">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('dashboard')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
              projectStatusSubTab === 'dashboard'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Station Overview</span>
          </button>
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('overall_report')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
              projectStatusSubTab === 'overall_report'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Overall Report Preview</span>
          </button>
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('weekly_report')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
              projectStatusSubTab === 'weekly_report'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
              <span>Weekly Progress Report</span>
              {weeklyReportCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700">
                  {weeklyReportCount}
                </span>
              )}
            </button>
          <button
            type="button"
            onClick={() => setProjectStatusSubTab('client_closeout')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
              projectStatusSubTab === 'client_closeout'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Closeout Reports</span>
          </button>
        </div>

        {projectStatusSubTab !== 'weekly_report' &&
          projectStatusSubTab !== 'client_closeout' && (
            <button
              type="button"
              onClick={() => setOverallReportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Overall Station Report</span>
            </button>
          )}
      </div>

      {projectStatusSubTab === 'overall_report' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
          <OverallLidarStatusSheet
            project={project}
            onSelectTarget={(t) => {
              handleSelectTarget(t);
              setProjectStatusSubTab('dashboard');
            }}
          />
        </div>
      ) : projectStatusSubTab === 'client_closeout' ? (
        <div className="-mx-3 sm:-mx-4 lg:-mx-6">
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs text-slate-500">
                Loading Closeout Reports...
              </div>
            }
          >
            <LazyClientCloseoutWorkspace project={project} />
          </Suspense>
        </div>
      ) : projectStatusSubTab === 'weekly_report' ? (
        <WeeklyProgressReportView
          project={project}
          onSelectFoundation={(id) => {
            if (id.startsWith('PV-F') || id === 'LDR-PAD') {
              handleJumpToActivity({ kind: 'footing', id });
            } else {
              handleJumpToActivity({ kind: 'subsystem', id });
            }
          }}
        />
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Overall Station Progress
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-slate-900">
                  {metrics.overallProgressPct}%
                </span>
                <span className="text-[11px] text-slate-500">
                  Civil {metrics.civilProgressPct}% · Systems {metrics.subsystemProgressPct}%
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${metrics.overallProgressPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Concrete Footings ({metrics.totalFootings})
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {metrics.completedFootings}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  / {metrics.totalFootings}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                PV: {metrics.pvFootingsCompleted}/{metrics.pvFootingsTotal} · LiDAR Plinth:{' '}
                {metrics.lidarPlinthCompleted ? 'Done' : 'Active/Pending'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Station Systems (6)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {metrics.commissionedSubsystems}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  / {metrics.totalSubsystems}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Mounted/Wired: {metrics.erectedOrBeyondSubsystems}/{metrics.totalSubsystems}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                CAD Footprint &amp; Manpower
              </div>
              <div className="mt-1 text-lg font-extrabold text-slate-900">
                6.0m × 4.0m Enclosure
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                4.6m PV Span · {metrics.totalManDays} man-days ({metrics.totalManHours} hrs)
              </div>
            </div>
          </div>

          {/* PV Foundation Layout Version Selector (8 vs 12 Footings) */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">
                PV Foundation Version &amp; Compound Layout
              </div>
              <div className="text-[11px] text-slate-500">
                Switch between 8 PV pads (1 row), 12 PV pads (1 row), or 12 PV pads (2 rows with LiDAR beside Row 2).
              </div>
            </div>
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              {LIDAR_LAYOUT_VARIANTS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLidarLayoutVariant(opt.id)}
                  title={opt.description}
                  className={`px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
                    activeLayoutVariant === opt.id
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive 2D Compound Plan Diagram with Activities Legend */}
          <div className="space-y-3">
            <LidarPlan2D
              lidar={lidar}
              selectedTarget={selectedLidarTarget}
              onSelectTarget={handleSelectTarget}
            />

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Inspecting <strong>{selectedLidarTarget.id}</strong> — Click any PV footing (PV-F1..F{metrics.pvFootingsTotal}), LiDAR plinth, fence, or station unit on the diagram above.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleJumpToActivity(selectedLidarTarget)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                >
                  <ClipboardEdit className="w-3.5 h-3.5" />
                  <span>Open Activity Log</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAppTab('inspection')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>QA/QC Inspection</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stage Distribution + Batch Footings Tool */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Stage Distribution
                </h3>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTableTab('subsystems')}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      tableTab === 'subsystems'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Systems (6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableTab('footings')}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      tableTab === 'footings'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Footings ({metrics.totalFootings})
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {(tableTab === 'subsystems'
                  ? subsystemStageCounts
                  : footingStageCounts.filter((r) => r.count > 0 || r.status === 'not_started' || r.status === 'completed')
                ).map((row) => (
                  <div key={row.status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        {row.label}
                      </span>
                      <span className="font-bold text-slate-900">
                        {row.count} ({row.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${row.pct}%`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Batch Footing Progress Updater
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Quickly update multiple PV concrete footings (400×400×300 mm) or all {metrics.totalFootings} pads together.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <select
                  value={batchFootingScope}
                  onChange={(e) =>
                    setBatchFootingScope(
                      e.target.value as 'pv_all' | 'pv_rear' | 'pv_front' | 'all_9'
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900"
                >
                  <option value="pv_all">All {metrics.pvFootingsTotal} PV Footings (PV-F1..F{metrics.pvFootingsTotal})</option>
                  <option value="pv_rear">First Half / Row 1</option>
                  <option value="pv_front">Second Half / Row 2</option>
                  <option value="all_9">All {metrics.totalFootings} Pads (incl. LDR-PAD)</option>
                </select>
                <select
                  value={batchFootingStatus}
                  onChange={(e) =>
                    setBatchFootingStatus(e.target.value as FoundationStatus)
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900"
                >
                  {LIDAR_FOOTING_STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleApplyBatchFootings}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Apply Status to Selected Group
              </button>
            </div>
          </div>

          {/* Interactive Ledger Tables */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {tableTab === 'subsystems'
                  ? 'Station Subsystems & Structural Scope (6)'
                  : 'Concrete Footings & Plinth Schedule (9)'}
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTableTab('subsystems')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    tableTab === 'subsystems'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Station Systems ({lidar.subsystems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('footings')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    tableTab === 'footings'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Concrete Footings ({lidar.footings.length})
                </button>
              </div>
            </div>

            {tableTab === 'subsystems' ? (
              <>
              <div className="md:hidden divide-y divide-slate-200">
                {lidar.subsystems.map((sub) => (
                  <div
                    key={sub.id}
                    className={`p-3 space-y-2 text-xs ${
                      selectedLidarTarget.kind === 'subsystem' &&
                      selectedLidarTarget.id === sub.id
                        ? 'bg-sky-50/60'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectTarget({ kind: 'subsystem', id: sub.id })
                          }
                          className="font-bold text-sky-700 hover:underline cursor-pointer"
                        >
                          {sub.id} · {sub.name}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {sub.dimensionsSummary} · {sub.specSummary}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubId(sub.id);
                            setSubForm({
                              installedDate: sub.installedDate ?? '',
                              verifiedDate: sub.verifiedDate ?? '',
                              stageDates: { ...(sub.stageDates ?? {}) },
                              notes: sub.notes ?? '',
                            });
                          }}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          title="Edit dates & notes"
                          aria-label={`Edit ${sub.id}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleJumpToActivity({ kind: 'subsystem', id: sub.id })
                          }
                          className="h-9 px-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                          <span>Log</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <select
                      aria-label={`Stage for ${sub.id}`}
                      value={sub.status}
                      onChange={(e) =>
                        updateLidarSubsystemStatus(
                          sub.id,
                          e.target.value as LidarSubsystemStatus
                        )
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                    >
                      {LIDAR_SUBSYSTEM_STAGE_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {LIDAR_SUBSYSTEM_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    {(sub.installedDate || sub.verifiedDate || sub.notes) && (
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        {sub.installedDate && (
                          <div>Mounted: {formatDateWithWeekday(sub.installedDate)}</div>
                        )}
                        {sub.verifiedDate && (
                          <div>Verified: {formatDateWithWeekday(sub.verifiedDate)}</div>
                        )}
                        {sub.notes && (
                          <div className="text-slate-500">{sub.notes}</div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Subsystem</th>
                      <th className="px-3 py-2">Dimensions / Spec</th>
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-3 py-2">Dates / Notes</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lidar.subsystems.map((sub) => (
                      <tr
                        key={sub.id}
                        className={`hover:bg-slate-50/70 ${
                          selectedLidarTarget.kind === 'subsystem' &&
                          selectedLidarTarget.id === sub.id
                            ? 'bg-sky-50/60'
                            : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectTarget({ kind: 'subsystem', id: sub.id })
                            }
                            className="hover:underline text-sky-700 cursor-pointer"
                          >
                            {sub.id}
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{sub.name}</div>
                          <div className="text-[11px] text-slate-500">{sub.specSummary}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                          {sub.dimensionsSummary}
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={sub.status}
                            onChange={(e) =>
                              updateLidarSubsystemStatus(
                                sub.id,
                                e.target.value as LidarSubsystemStatus
                              )
                            }
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                          >
                            {LIDAR_SUBSYSTEM_STAGE_ORDER.map((st) => (
                              <option key={st} value={st}>
                                {LIDAR_SUBSYSTEM_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          <div>
                            {sub.installedDate && (
                              <span>Mounted: {formatDateWithWeekday(sub.installedDate)} </span>
                            )}
                            {sub.verifiedDate && (
                              <span>· Verified: {formatDateWithWeekday(sub.verifiedDate)}</span>
                            )}
                          </div>
                          {sub.notes && (
                            <div className="text-slate-500 truncate max-w-[220px]">
                              {sub.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              const nextStageDates = { ...(sub.stageDates ?? {}) };
                              if (sub.installedDate && !nextStageDates.frameMounted) {
                                nextStageDates.frameMounted = sub.installedDate;
                              }
                              if (sub.verifiedDate && !nextStageDates.wiredCommissioned) {
                                nextStageDates.wiredCommissioned = sub.verifiedDate;
                              }
                              setEditingSubId(sub.id);
                              setSubForm({
                                installedDate: sub.installedDate ?? '',
                                verifiedDate: sub.verifiedDate ?? '',
                                stageDates: nextStageDates,
                                notes: sub.notes ?? '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            title="Edit dates & notes"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleJumpToActivity({ kind: 'subsystem', id: sub.id })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                          >
                            <span>Log</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              <>
              <div className="md:hidden divide-y divide-slate-200">
                {lidar.footings.map((f) => (
                  <div
                    key={f.id}
                    className={`p-3 space-y-2 text-xs ${
                      selectedLidarTarget.kind === 'footing' &&
                      selectedLidarTarget.id === f.id
                        ? 'bg-sky-50/60'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectTarget({ kind: 'footing', id: f.id })
                          }
                          className="font-bold text-sky-700 hover:underline cursor-pointer"
                        >
                          {f.id} · {f.name}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {f.rowLabel} · {f.widthMm}×{f.lengthMm}×{f.heightMm} mm ({f.concreteCuM} m³)
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const nextStageDates = { ...(f.stageDates ?? {}) };
                            if (f.pourDate && !nextStageDates.concretePoured) {
                              nextStageDates.concretePoured = f.pourDate;
                            }
                            if (f.completedDate && !nextStageDates.curingAndBackfillDone) {
                              nextStageDates.curingAndBackfillDone = f.completedDate;
                            }
                            setEditingFootingId(f.id);
                            setFootingForm({
                              pourDate: f.pourDate ?? '',
                              completedDate: f.completedDate ?? '',
                              stageDates: nextStageDates,
                              notes: f.notes ?? '',
                            });
                          }}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          title="Edit dates & notes"
                          aria-label={`Edit ${f.id}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleJumpToActivity({ kind: 'footing', id: f.id })
                          }
                          className="h-9 px-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                          <span>Log</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <select
                      aria-label={`Stage for ${f.id}`}
                      value={f.status}
                      onChange={(e) =>
                        updateLidarFootingStatus(
                          f.id,
                          e.target.value as FoundationStatus
                        )
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                    >
                      {LIDAR_FOOTING_STATUS_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    {(f.pourDate || f.completedDate || f.notes) && (
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        {f.pourDate && (
                          <div>Pour: {formatDateWithWeekday(f.pourDate)}</div>
                        )}
                        {f.completedDate && (
                          <div>Done: {formatDateWithWeekday(f.completedDate)}</div>
                        )}
                        {f.notes && <div className="text-slate-500">{f.notes}</div>}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Pad ID</th>
                      <th className="px-3 py-2">Row / Role</th>
                      <th className="px-3 py-2">Dimensions &amp; Anchors</th>
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-3 py-2">Pour / Completed</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lidar.footings.map((f) => (
                      <tr
                        key={f.id}
                        className={`hover:bg-slate-50/70 ${
                          selectedLidarTarget.kind === 'footing' &&
                          selectedLidarTarget.id === f.id
                            ? 'bg-sky-50/60'
                            : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectTarget({ kind: 'footing', id: f.id })
                            }
                            className="hover:underline text-sky-700 cursor-pointer"
                          >
                            {f.id}
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{f.name}</div>
                          <div className="text-[11px] text-slate-500">{f.rowLabel}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          <div className="font-mono text-[11px]">
                            {f.widthMm}×{f.lengthMm}×{f.heightMm} mm ({f.concreteCuM} m³)
                          </div>
                          <div className="text-[11px] text-slate-500">{f.anchorSpec}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={f.status}
                            onChange={(e) =>
                              updateLidarFootingStatus(
                                f.id,
                                e.target.value as FoundationStatus
                              )
                            }
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                          >
                            {LIDAR_FOOTING_STATUS_ORDER.map((st) => (
                              <option key={st} value={st}>
                                {STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {f.pourDate && <div>Pour: {formatDateWithWeekday(f.pourDate)}</div>}
                          {f.completedDate && (
                            <div>Done: {formatDateWithWeekday(f.completedDate)}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              const nextStageDates = { ...(f.stageDates ?? {}) };
                              if (f.pourDate && !nextStageDates.concretePoured) {
                                nextStageDates.concretePoured = f.pourDate;
                              }
                              if (f.completedDate && !nextStageDates.curingAndBackfillDone) {
                                nextStageDates.curingAndBackfillDone = f.completedDate;
                              }
                              setEditingFootingId(f.id);
                              setFootingForm({
                                pourDate: f.pourDate ?? '',
                                completedDate: f.completedDate ?? '',
                                stageDates: nextStageDates,
                                notes: f.notes ?? '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            title="Edit dates & notes"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleJumpToActivity({ kind: 'footing', id: f.id })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                          >
                            <span>Log</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Edit Footing Modal */}
      {editingFootingId && (() => {
        const editingFooting = lidar.footings.find((f) => f.id === editingFootingId);
        return (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingFootingId(null)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900">
                Edit Footing {editingFootingId}
              </h4>
              <button
                type="button"
                onClick={() => setEditingFootingId(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-slate-700">Pour Date</span>
                <input
                  type="date"
                  value={footingForm.pourDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFootingForm((p) => ({
                      ...p,
                      pourDate: val,
                      stageDates: { ...p.stageDates, concretePoured: val || undefined },
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Completed Date</span>
                <input
                  type="date"
                  value={footingForm.completedDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFootingForm((p) => ({
                      ...p,
                      completedDate: val,
                      stageDates: {
                        ...p.stageDates,
                        curingAndBackfillDone: val || undefined,
                      },
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>
            {editingFooting &&
              FOUNDATION_CHECKLIST_STEPS.some(
                (step) => editingFooting.checklist[step.key]
              ) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    Stage Checklist Dates (Diagram Trace)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {FOUNDATION_CHECKLIST_STEPS.filter(
                      (step) => editingFooting.checklist[step.key]
                    ).map((step) => {
                      const val = footingForm.stageDates[step.key] ?? '';
                      return (
                        <label key={step.key} className="block space-y-0.5">
                          <span className="flex items-center justify-between gap-1 text-[10.5px] font-medium text-slate-600">
                            <span className="truncate">{step.shortLabel}</span>
                            {!val && (
                              <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-semibold shrink-0">
                                Set date
                              </span>
                            )}
                          </span>
                          <input
                            type="date"
                            value={val}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setFootingForm((p) => ({
                                ...p,
                                stageDates: {
                                  ...p.stageDates,
                                  [step.key]: nextVal || undefined,
                                },
                                ...(step.key === 'concretePoured'
                                  ? { pourDate: nextVal }
                                  : {}),
                                ...(step.key === 'curingAndBackfillDone'
                                  ? { completedDate: nextVal }
                                  : {}),
                              }));
                            }}
                            className={`w-full h-8 rounded-lg border bg-white px-2 text-xs text-slate-900 ${
                              !val ? 'border-amber-400' : 'border-slate-300'
                            }`}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            <label className="block">
              <span className="font-semibold text-slate-700">Notes</span>
              <textarea
                rows={3}
                value={footingForm.notes}
                onChange={(e) =>
                  setFootingForm((p) => ({ ...p, notes: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingFootingId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateLidarFootingDetails(editingFootingId, {
                    pourDate: footingForm.pourDate || undefined,
                    completedDate: footingForm.completedDate || undefined,
                    stageDates: footingForm.stageDates,
                    notes: footingForm.notes,
                  });
                  setEditingFootingId(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Edit Subsystem Modal */}
      {editingSubId && (() => {
        const editingSub = lidar.subsystems.find((sub) => sub.id === editingSubId);
        return (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingSubId(null)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900">
                Edit Subsystem {editingSubId}
              </h4>
              <button
                type="button"
                onClick={() => setEditingSubId(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-slate-700">Installed Date</span>
                <input
                  type="date"
                  value={subForm.installedDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubForm((p) => ({
                      ...p,
                      installedDate: val,
                      stageDates: { ...p.stageDates, frameMounted: val || undefined },
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">
                  Verified / Commissioned Date
                </span>
                <input
                  type="date"
                  value={subForm.verifiedDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubForm((p) => ({
                      ...p,
                      verifiedDate: val,
                      stageDates: {
                        ...p.stageDates,
                        wiredCommissioned: val || undefined,
                      },
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>
            {editingSub &&
              getLidarSubsystemChecklistSteps(editingSub.id).some(
                (step) => editingSub.checklist[step.key]
              ) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    Stage Checklist Dates (Diagram Trace)
                  </div>
                  <div className="space-y-2">
                    {getLidarSubsystemChecklistSteps(editingSub.id)
                      .filter((step) => editingSub.checklist[step.key])
                      .map((step) => {
                        const val = subForm.stageDates[step.key] ?? '';
                        return (
                          <label
                            key={step.key}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 flex-1 min-w-[160px]">
                              <span>{step.label}</span>
                              {!val && (
                                <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-semibold shrink-0">
                                  Set date
                                </span>
                              )}
                            </span>
                            <input
                              type="date"
                              value={val}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setSubForm((p) => ({
                                  ...p,
                                  stageDates: {
                                    ...p.stageDates,
                                    [step.key]: nextVal || undefined,
                                  },
                                  ...(step.key === 'frameMounted'
                                    ? { installedDate: nextVal }
                                    : {}),
                                  ...(step.key === 'wiredCommissioned'
                                    ? { verifiedDate: nextVal }
                                    : {}),
                                }));
                              }}
                              className={`h-8 rounded-lg border bg-white px-2 text-xs text-slate-900 ${
                                !val ? 'border-amber-400' : 'border-slate-300'
                              }`}
                            />
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            <label className="block">
              <span className="font-semibold text-slate-700">Notes</span>
              <textarea
                rows={3}
                value={subForm.notes}
                onChange={(e) =>
                  setSubForm((p) => ({ ...p, notes: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSubId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateLidarSubsystemDetails(editingSubId, {
                    installedDate: subForm.installedDate || undefined,
                    verifiedDate: subForm.verifiedDate || undefined,
                    stageDates: subForm.stageDates,
                    notes: subForm.notes,
                  });
                  setEditingSubId(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
