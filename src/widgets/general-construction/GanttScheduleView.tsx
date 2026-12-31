import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Link2,
  Plus,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  computeWorkPackageProgressPct,
  createCustomWorkPackage,
  WORK_PACKAGE_STATUS_META,
  WORK_PACKAGE_STATUS_ORDER,
} from '@/entities/project/generalConstruction';
import type {
  ConstructionWorkPackage,
  WorkPackageStatus,
} from '@/entities/project/types';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';

type ZoomMode = 'day' | 'week' | 'month';

function parseIsoUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function addDaysIso(iso: string, days: number): string {
  const ms = parseIsoUtcMs(iso) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDays(startIso: string, endIso: string): number {
  return Math.round((parseIsoUtcMs(endIso) - parseIsoUtcMs(startIso)) / 86_400_000);
}

function formatShortDate(iso: string): string {
  const dt = new Date(parseIsoUtcMs(iso));
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function GanttScheduleView() {
  const project = useProjectStore((s) => s.project);
  const addConstructionWorkPackage = useProjectStore(
    (s) => s.addConstructionWorkPackage
  );
  const updateConstructionWorkPackage = useProjectStore(
    (s) => s.updateConstructionWorkPackage
  );
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const setSelectedWorkPackageId = useUiStore((s) => s.setSelectedWorkPackageId);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const today = todayLocalIso();
  const [zoom, setZoom] = useState<ZoomMode>('week');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingQuick, setAddingQuick] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickZone, setQuickZone] = useState('');
  const [quickStart, setQuickStart] = useState(today);
  const [quickTarget, setQuickTarget] = useState(addDaysIso(today, 10));

  const packages = project.generalConstruction?.workPackages ?? [];

  const scopeTags = useMemo(() => {
    const tags = new Set<string>();
    for (const wp of packages) {
      tags.add(wp.scopePackTag?.trim() || 'General');
    }
    return Array.from(tags);
  }, [packages]);

  const filteredPackages = useMemo(
    () =>
      packages.filter(
        (wp) =>
          scopeFilter === 'all' ||
          (wp.scopePackTag?.trim() || 'General') === scopeFilter
      ),
    [packages, scopeFilter]
  );

  const scheduled = useMemo(
    () =>
      filteredPackages.filter(
        (wp) =>
          Boolean(wp.startDate && wp.targetDate && wp.startDate <= wp.targetDate)
      ),
    [filteredPackages]
  );

  const unscheduled = useMemo(
    () =>
      filteredPackages.filter(
        (wp) => !wp.startDate || !wp.targetDate || wp.startDate > wp.targetDate
      ),
    [filteredPackages]
  );

  const stats = useMemo(() => {
    let overdue = 0;
    let completed = 0;
    let active = 0;
    for (const wp of filteredPackages) {
      if (wp.status === 'completed') completed += 1;
      else if (wp.status !== 'not_started') active += 1;
      if (
        wp.status !== 'completed' &&
        wp.targetDate &&
        wp.targetDate < today
      ) {
        overdue += 1;
      }
    }
    return {
      total: filteredPackages.length,
      scheduled: scheduled.length,
      unscheduled: unscheduled.length,
      overdue,
      completed,
      active,
    };
  }, [filteredPackages, scheduled.length, unscheduled.length, today]);

  const timelineBounds = useMemo(() => {
    if (scheduled.length === 0) {
      const start = addDaysIso(today, -3);
      const end = addDaysIso(today, 35);
      return { start, end, totalDays: diffDays(start, end) + 1 };
    }
    let minStart = scheduled[0].startDate!;
    let maxEnd = scheduled[0].targetDate!;
    for (const wp of scheduled) {
      if (wp.startDate! < minStart) minStart = wp.startDate!;
      if (wp.targetDate! > maxEnd) maxEnd = wp.targetDate!;
    }
    const start = addDaysIso(minStart, -2);
    const end = addDaysIso(maxEnd, 4);
    return {
      start,
      end,
      totalDays: Math.max(14, diffDays(start, end) + 1),
    };
  }, [scheduled, today]);

  const dayWidthPx = zoom === 'day' ? 32 : zoom === 'week' ? 16 : 7;
  const chartWidthPx = timelineBounds.totalDays * dayWidthPx;

  const ticks = useMemo(() => {
    const step = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 14;
    const out: Array<{ iso: string; offsetDays: number; label: string }> = [];
    for (let d = 0; d < timelineBounds.totalDays; d += step) {
      const iso = addDaysIso(timelineBounds.start, d);
      out.push({
        iso,
        offsetDays: d,
        label: formatShortDate(iso),
      });
    }
    return out;
  }, [timelineBounds, zoom]);

  const todayOffsetDays = diffDays(timelineBounds.start, today);
  const showTodayMarker =
    todayOffsetDays >= 0 && todayOffsetDays <= timelineBounds.totalDays;

  const packageById = useMemo(
    () => new Map(packages.map((w) => [w.id, w])),
    [packages]
  );

  const handleAutoScheduleUnscheduled = () => {
    if (unscheduled.length === 0) return;
    let cursor = scheduled.length > 0 ? timelineBounds.end : today;
    for (const wp of unscheduled) {
      const startDate = wp.startDate || cursor;
      const targetDate =
        wp.targetDate && wp.targetDate >= startDate
          ? wp.targetDate
          : addDaysIso(startDate, 9);
      updateConstructionWorkPackage(wp.id, { startDate, targetDate });
      cursor = addDaysIso(startDate, 5);
    }
    pushToast({
      tone: 'success',
      message: `Assigned schedule dates to ${unscheduled.length} work ${
        unscheduled.length === 1 ? 'package' : 'packages'
      }.`,
    });
  };

  const handleCreateQuickPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) return;
    const created = createCustomWorkPackage({
      name: quickName.trim(),
      zoneOrLocation: quickZone.trim() || 'Sitewide',
      startDate: quickStart,
      targetDate: quickTarget >= quickStart ? quickTarget : quickStart,
    });
    const newId = addConstructionWorkPackage(created);
    setQuickName('');
    setQuickZone('');
    setAddingQuick(false);
    setEditingId(newId);
    pushToast({ tone: 'success', message: `Added "${created.name}" to schedule.` });
  };

  const editingPkg: ConstructionWorkPackage | undefined = editingId
    ? packageById.get(editingId)
    : undefined;

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
      {/* Header Banner */}
      <div className="border border-stone-300 bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
              Schedule &amp; Timeline Module
            </div>
            <h2 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5">
              Gantt Chart Schedule —{' '}
              {project.reportDetails?.projectName?.trim() || project.projectName}
            </h2>
            <p className="text-xs text-neutral-600 mt-0.5">
              Track work package timelines, dependencies, target milestones, and schedule health across your project scope.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {unscheduled.length > 0 && (
              <button
                type="button"
                onClick={handleAutoScheduleUnscheduled}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-teal-700 bg-teal-700 hover:bg-teal-800 text-white text-xs font-mono uppercase cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Schedule ({unscheduled.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddingQuick((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Task</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-stone-200 text-xs">
          <div className="border border-stone-200 bg-[#F7F6F2] px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-neutral-500">
              Total Tasks
            </div>
            <div className="text-base font-bold text-neutral-950 tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="border border-stone-200 bg-[#F7F6F2] px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-neutral-500">
              Scheduled
            </div>
            <div className="text-base font-bold text-neutral-950 tabular-nums">
              {stats.scheduled}
            </div>
          </div>
          <div className="border border-sky-200 bg-sky-50/70 px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-sky-800">
              In Progress
            </div>
            <div className="text-base font-bold text-sky-950 tabular-nums">
              {stats.active}
            </div>
          </div>
          <div className="border border-emerald-200 bg-emerald-50/70 px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-emerald-800">
              Completed
            </div>
            <div className="text-base font-bold text-emerald-950 tabular-nums">
              {stats.completed}
            </div>
          </div>
          <div
            className={`border px-3 py-2 col-span-2 sm:col-span-1 ${
              stats.overdue > 0
                ? 'border-rose-300 bg-rose-50'
                : 'border-stone-200 bg-[#F7F6F2]'
            }`}
          >
            <div
              className={`text-[10px] font-mono uppercase ${
                stats.overdue > 0 ? 'text-rose-700' : 'text-neutral-500'
              }`}
            >
              Overdue
            </div>
            <div
              className={`text-base font-bold tabular-nums ${
                stats.overdue > 0 ? 'text-rose-800' : 'text-neutral-950'
              }`}
            >
              {stats.overdue}
            </div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 print:hidden">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-2.5 py-1 text-[11px] font-mono uppercase cursor-pointer ${
                scopeFilter === 'all'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700'
              }`}
            >
              All Scopes ({packages.length})
            </button>
            {scopeTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setScopeFilter(tag)}
                className={`px-2.5 py-1 text-[11px] font-mono uppercase cursor-pointer ${
                  scopeFilter === tag
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="inline-flex border border-stone-300 bg-[#F2F0EA] p-0.5">
            {(['day', 'week', 'month'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setZoom(mode)}
                className={`px-2.5 py-1 text-[11px] font-mono uppercase cursor-pointer ${
                  zoom === mode
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'text-neutral-700 hover:text-neutral-950'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Add Task Form */}
      {addingQuick && (
        <form
          onSubmit={handleCreateQuickPackage}
          className="border border-neutral-950 bg-[#F2F0EA] p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs print:hidden"
        >
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
              Task / Work Package Name *
            </label>
            <input
              type="text"
              required
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="e.g. Second Floor Slab Pouring"
              className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
              Start Date
            </label>
            <input
              type="date"
              required
              value={quickStart}
              onChange={(e) => setQuickStart(e.target.value)}
              className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
              Target Finish
            </label>
            <input
              type="date"
              required
              value={quickTarget}
              onChange={(e) => setQuickTarget(e.target.value)}
              className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
            />
          </div>
          <div className="flex gap-1.5">
            <button
              type="submit"
              className="flex-1 min-h-9 px-3 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setAddingQuick(false)}
              className="min-h-9 px-2.5 border border-stone-300 bg-white text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Gantt Chart Grid */}
      {packages.length === 0 ? (
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
          <Calendar className="w-8 h-8 text-stone-300 mx-auto" />
          <div className="text-sm font-bold text-neutral-800">
            No work packages scheduled yet
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Add tasks above or open <strong>Work Packages</strong> to add Building, Drainage, Roadwork, or Custom scope packages.
          </p>
          <button
            type="button"
            onClick={() => setActiveAppTab('activity')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Open Work Packages</span>
          </button>
        </div>
      ) : (
        <div className="border border-stone-300 bg-white overflow-hidden">
          <div className="flex flex-col lg:flex-row">
            {/* Left Task Column */}
            <div className="lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-stone-300">
              <div className="h-10 px-3 bg-[#F2F0EA] border-b border-stone-300 flex items-center justify-between text-[10.5px] font-mono font-bold uppercase text-neutral-600">
                <span>Work Package</span>
                <span>Progress</span>
              </div>
              <div className="divide-y divide-stone-200">
                {scheduled.map((wp) => {
                  const pct = computeWorkPackageProgressPct(wp);
                  const isOverdue =
                    wp.status !== 'completed' &&
                    Boolean(wp.targetDate && wp.targetDate < today);
                  const selected = editingId === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => setEditingId(selected ? null : wp.id)}
                      className={`w-full h-12 px-3 flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                        selected ? 'bg-[#F2F0EA]' : 'hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold px-1 bg-stone-100 border border-stone-300 text-neutral-700 shrink-0">
                            {wp.code}
                          </span>
                          <span className="text-xs font-semibold text-neutral-950 truncate">
                            {wp.name}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 flex items-center gap-1.5 mt-0.5">
                          <span>
                            {wp.startDate} → {wp.targetDate}
                          </span>
                          {isOverdue && (
                            <span className="text-rose-600 font-bold">
                              · Overdue
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-neutral-800 tabular-nums shrink-0">
                        {pct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Scrollable Timeline */}
            <div className="flex-1 overflow-x-auto">
              <div style={{ width: `${chartWidthPx}px`, minWidth: '100%' }}>
                {/* Timeline Header */}
                <div className="relative h-10 bg-[#F2F0EA] border-b border-stone-300">
                  {ticks.map((t) => (
                    <div
                      key={t.iso}
                      style={{ left: `${t.offsetDays * dayWidthPx}px` }}
                      className="absolute top-0 bottom-0 border-l border-stone-300/80 pl-1.5 flex items-center text-[10px] font-mono text-neutral-600 whitespace-nowrap"
                    >
                      {t.label}
                    </div>
                  ))}
                </div>

                {/* Timeline Bars */}
                <div className="relative divide-y divide-stone-200">
                  {showTodayMarker && (
                    <div
                      style={{ left: `${todayOffsetDays * dayWidthPx}px` }}
                      title={`Today (${today})`}
                      className="absolute top-0 bottom-0 w-0.5 bg-rose-500/80 z-10 pointer-events-none"
                    />
                  )}
                  {scheduled.map((wp) => {
                    const startOff = Math.max(
                      0,
                      diffDays(timelineBounds.start, wp.startDate!)
                    );
                    const durationDays = Math.max(
                      1,
                      diffDays(wp.startDate!, wp.targetDate!) + 1
                    );
                    const leftPx = startOff * dayWidthPx;
                    const widthPx = Math.max(dayWidthPx, durationDays * dayWidthPx);
                    const pct = computeWorkPackageProgressPct(wp);
                    const meta =
                      WORK_PACKAGE_STATUS_META[wp.status] ??
                      WORK_PACKAGE_STATUS_META.not_started;
                    const isOverdue =
                      wp.status !== 'completed' &&
                      Boolean(wp.targetDate && wp.targetDate < today);
                    const depLabels = (wp.dependsOn ?? [])
                      .map((id) => packageById.get(id)?.code)
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <div key={wp.id} className="relative h-12 flex items-center">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingId(editingId === wp.id ? null : wp.id)
                          }
                          style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                          title={`${wp.code}: ${wp.name} (${pct}%)`}
                          className={`absolute h-7 border text-left overflow-hidden cursor-pointer transition ${
                            isOverdue
                              ? 'border-rose-600 bg-rose-100'
                              : 'border-neutral-900/30 bg-stone-200'
                          }`}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: isOverdue ? '#e11d48' : meta.barColor,
                            }}
                            className="h-full transition-all"
                          />
                          <span className="absolute inset-0 px-2 flex items-center justify-between gap-1 text-[10px] font-mono font-bold text-neutral-950 mix-blend-normal truncate">
                            <span className="truncate bg-white/75 px-1">
                              {wp.code} · {pct}%
                              {depLabels ? ` (after ${depLabels})` : ''}
                            </span>
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Bar Editor */}
      {editingPkg && (
        <div className="border border-neutral-950 bg-white p-4 space-y-3 text-xs print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
            <div className="font-bold text-sm text-neutral-950">
              Schedule Details — {editingPkg.code}: {editingPkg.name}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedWorkPackageId(editingPkg.id);
                  setActiveAppTab('activity');
                }}
                className="px-2.5 py-1 border border-stone-300 bg-[#F7F6F2] text-[11px] font-semibold cursor-pointer"
              >
                Open Full Package →
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-2.5 py-1 border border-stone-300 text-[11px] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={editingPkg.startDate ?? ''}
                onChange={(e) =>
                  updateConstructionWorkPackage(editingPkg.id, {
                    startDate: e.target.value || undefined,
                  })
                }
                className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Target Date
              </label>
              <input
                type="date"
                value={editingPkg.targetDate ?? ''}
                onChange={(e) =>
                  updateConstructionWorkPackage(editingPkg.id, {
                    targetDate: e.target.value || undefined,
                  })
                }
                className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Status
              </label>
              <select
                value={editingPkg.status}
                onChange={(e) => {
                  const status = e.target.value as WorkPackageStatus;
                  updateConstructionWorkPackage(editingPkg.id, {
                    status,
                    ...(status === 'completed'
                      ? {
                          completedQty: editingPkg.plannedQty,
                          completedDate: editingPkg.completedDate || today,
                        }
                      : {}),
                  });
                }}
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {WORK_PACKAGE_STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {WORK_PACKAGE_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Predecessor (Depends On)
              </label>
              <div className="flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <select
                  value={editingPkg.dependsOn?.[0] ?? ''}
                  onChange={(e) =>
                    updateConstructionWorkPackage(editingPkg.id, {
                      dependsOn: e.target.value ? [e.target.value] : [],
                    })
                  }
                  className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">None (Independent)</option>
                  {packages
                    .filter((other) => other.id !== editingPkg.id)
                    .map((other) => (
                      <option key={other.id} value={other.id}>
                        {other.code} — {other.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unscheduled Packages Strip */}
      {unscheduled.length > 0 && (
        <div className="border border-amber-300 bg-amber-50/70 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <Clock className="w-4 h-4 text-amber-700" />
              <span>
                {unscheduled.length} Unscheduled{' '}
                {unscheduled.length === 1 ? 'Work Package' : 'Work Packages'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleAutoScheduleUnscheduled}
              className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-mono uppercase cursor-pointer"
            >
              Auto-Assign Dates
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unscheduled.map((wp) => (
              <button
                key={wp.id}
                type="button"
                onClick={() => setEditingId(wp.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-amber-300 bg-white hover:border-neutral-950 text-xs cursor-pointer"
              >
                <span className="font-mono font-bold text-[10.5px]">{wp.code}</span>
                <span>{wp.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-600 pt-1">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-sky-600 inline-block" />
          In Progress
        </span>
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          Overdue (Red line = Today)
        </span>
      </div>
    </div>
  );
}
