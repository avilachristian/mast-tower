import { memo, useState } from 'react';
import { Check, Link2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  DEFAULT_ACTIVITY_ROUTE_LOCATIONS,
  normalizeCustomActivityLocations,
} from '@/entities/project/activityLocations';
import {
  findMatchingWeeklyReportsForActivityDate,
  resolveDailyActivityDate,
  resolveDailyActivityScope,
} from '@/entities/project/activityLink';
import { useProjectStore } from '@/shared/state/projectStore';
import { ActivityLocationSelect } from '@/shared/ui/ActivityLocationSelect';
import type {
  DailyLogActivityItem,
  DailyLogActivityStatus,
  DocumentationPhotoScope,
  FoundationRecord,
  GuyLayerRecord,
  TowerSectionRecord,
  WeeklyProgressReportEntry,
} from '@/entities/project/types';

const ACTIVITY_STATUS_BADGE: Record<DailyLogActivityStatus, string> = {
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Ongoing: 'bg-sky-50 text-sky-700 border-sky-200',
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  Delayed: 'bg-amber-50 text-amber-800 border-amber-200',
};

const ACTIVITY_SCOPE_OPTIONS: ReadonlyArray<{
  value: DocumentationPhotoScope;
  label: string;
  shortLabel: string;
}> = [
  { value: 'shared', label: 'Shared (Daily + Weekly)', shortLabel: 'Shared' },
  { value: 'daily_only', label: 'Daily Log Only', shortLabel: 'Daily' },
  { value: 'weekly_only', label: 'Weekly Only (Moves on Save)', shortLabel: 'Weekly' },
];

export interface DailyLogActivitiesSectionProps {
  isVerticalMast: boolean;
  isLidarProject?: boolean;
  logDate?: string;
  weeklyReports?: readonly WeeklyProgressReportEntry[];
  activities: DailyLogActivityItem[];
  activitiesSummary: string;
  onActivitiesSummaryChange: (val: string) => void;
  selectedFoundations: string[];
  onToggleFoundation: (id: string) => void;
  foundations: FoundationRecord[];
  lidarLocations?: Array<{ id: string; label: string }>;
  verticalMastSections: TowerSectionRecord[];
  verticalMastGuyLayers: GuyLayerRecord[];
  customLocations?: readonly string[];
  activityStatuses: readonly DailyLogActivityStatus[];
  onAddActivityRow: () => void;
  onOpenAddModal: () => void;
  onOpenEditModal: (act: DailyLogActivityItem, index: number) => void;
  onRemoveActivityRow: (index: number) => void;
  onUpdateActivityRow: (index: number, patch: Partial<DailyLogActivityItem>) => void;
}

export const DailyLogActivitiesSection = memo(function DailyLogActivitiesSection({
  isVerticalMast,
  isLidarProject = false,
  logDate = '',
  weeklyReports = [],
  activities,
  activitiesSummary,
  onActivitiesSummaryChange,
  selectedFoundations,
  onToggleFoundation,
  foundations,
  lidarLocations = [],
  verticalMastSections,
  verticalMastGuyLayers,
  customLocations,
  activityStatuses,
  onAddActivityRow,
  onOpenAddModal,
  onOpenEditModal,
  onRemoveActivityRow,
  onUpdateActivityRow,
}: DailyLogActivitiesSectionProps) {
  const storeCustomLocations = useProjectStore(
    (s) => s.project.customActivityLocations
  );
  const customActivityLocationsRaw = customLocations ?? storeCustomLocations;
  const addCustomActivityLocation = useProjectStore(
    (s) => s.addCustomActivityLocation
  );
  const [addingCustomChip, setAddingCustomChip] = useState(false);
  const [customChipText, setCustomChipText] = useState('');

  const extraLocationChips = [
    ...DEFAULT_ACTIVITY_ROUTE_LOCATIONS,
    ...normalizeCustomActivityLocations(
      customActivityLocationsRaw,
      foundations.map((f) => f.id)
    ),
  ];

  const handleSaveCustomChip = () => {
    const trimmed = customChipText.trim();
    if (!trimmed) return;
    addCustomActivityLocation(trimmed);
    if (!selectedFoundations.includes(trimmed)) {
      onToggleFoundation(trimmed);
    }
    setCustomChipText('');
    setAddingCustomChip(false);
  };

  return (
    <section className="space-y-2.5 pt-2 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          4. Activities &amp; Status
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddActivityRow}
            className="hidden md:inline text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
          >
            + Add Activity
          </button>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="md:hidden inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Activity
          </button>
        </div>
      </div>

      <div>
        <span className="text-[11px] font-medium text-slate-600 block mb-1">
          {isLidarProject
            ? 'PV LiDAR Station Components Worked On'
            : isVerticalMast
              ? 'Tower Sections & Guy Layers Worked On'
              : 'Foundations Worked On'}
        </span>
        {isLidarProject ? (
          <div className="flex flex-wrap gap-1.5 sm:gap-1">
            {lidarLocations.map((loc) => {
              const active = selectedFoundations.includes(loc.id);
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => onToggleFoundation(loc.id)}
                  className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded border text-xs sm:text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-cyan-700 text-white border-cyan-700'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {loc.id}
                </button>
              );
            })}
          </div>
        ) : isVerticalMast ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">
                Guy Layers:
              </span>
              {verticalMastGuyLayers.map((g) => {
                const active = selectedFoundations.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onToggleFoundation(g.id)}
                    className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border text-xs sm:text-[10px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {g.id}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1 max-h-24 overflow-y-auto p-1.5 rounded border border-slate-200 bg-slate-50/50">
              <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">
                Sections:
              </span>
              {verticalMastSections.map((s) => {
                const active = selectedFoundations.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onToggleFoundation(s.id)}
                    className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded border text-xs sm:text-[10px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {s.id}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 sm:gap-1">
            {foundations.map((f) => {
              const active = selectedFoundations.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onToggleFoundation(f.id)}
                  className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded border text-xs sm:text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.id}
                </button>
              );
            })}
          </div>
        )}

        {/* Access Path, Hauling Path & Saved Custom Locations */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-1 mt-2">
          <span className="text-[10px] font-bold text-slate-500 uppercase mr-1">
            Paths / Custom:
          </span>
          {extraLocationChips.map((loc) => {
            const active = selectedFoundations.includes(loc);
            return (
              <button
                key={loc}
                type="button"
                onClick={() => onToggleFoundation(loc)}
                className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded border text-xs sm:text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {loc}
              </button>
            );
          })}
          {addingCustomChip ? (
            <span className="inline-flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={customChipText}
                onChange={(e) => setCustomChipText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomChip();
                  } else if (e.key === 'Escape') {
                    setAddingCustomChip(false);
                    setCustomChipText('');
                  }
                }}
                placeholder="Custom location..."
                className="w-32 px-2 py-1 rounded border border-sky-400 bg-white text-[11px] text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveCustomChip}
                disabled={!customChipText.trim()}
                aria-label="Save custom location"
                className="p-1 rounded bg-sky-600 text-white disabled:bg-slate-300 cursor-pointer"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingCustomChip(false);
                  setCustomChipText('');
                }}
                aria-label="Cancel custom location"
                className="p-1 rounded border border-slate-300 bg-white text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCustomChipText('');
                setAddingCustomChip(true);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-dashed border-slate-300 bg-white hover:border-sky-500 text-[11px] font-semibold text-sky-700 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Custom Location
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Cards + Modal Trigger */}
      <div className="md:hidden space-y-2">
        {activities.map((act, idx) => {
          const scope = resolveDailyActivityScope(act);
          const actDate = resolveDailyActivityDate(act, logDate);
          const matchingWeeks = actDate
            ? findMatchingWeeklyReportsForActivityDate(weeklyReports, actDate)
            : [];
          const scopeBadge =
            scope === 'daily_only'
              ? {
                  label: 'Daily Only',
                  tone: 'bg-slate-100 text-slate-700 border-slate-200',
                }
              : scope === 'weekly_only'
                ? {
                    label:
                      matchingWeeks.length > 0
                        ? `Move to Week #${matchingWeeks[0].weekNumber}`
                        : 'Weekly Only',
                    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                  }
                : matchingWeeks.length > 0
                  ? {
                      label: `Shared · Week #${matchingWeeks.map((w) => w.weekNumber).join(', #')}`,
                      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    }
                  : {
                      label: 'Shared',
                      tone: 'bg-sky-50 text-sky-700 border-sky-200',
                    };

          return (
            <div
              key={act.id}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex items-start justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-800">
                    {act.foundationId || 'Site'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                      ACTIVITY_STATUS_BADGE[act.status]
                    }`}
                  >
                    {act.status}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${scopeBadge.tone}`}
                  >
                    <Link2 className="w-2.5 h-2.5 shrink-0" />
                    {scopeBadge.label}
                  </span>
                </div>
                <div className="text-xs font-medium text-slate-900">
                  {act.description.trim() || (
                    <span className="text-slate-400 italic">
                      Tap Edit to describe activity...
                    </span>
                  )}
                </div>
                {(act.planDate || act.actualDate || act.pctComplete !== undefined || (act.delayDays ?? 0) > 0) && (
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                    {act.planDate && (
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 tabular-nums">
                        Plan: {act.planDate}
                      </span>
                    )}
                    {act.actualDate && (
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 tabular-nums">
                        Actual: {act.actualDate}
                      </span>
                    )}
                    {act.pctComplete !== undefined && (
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-semibold tabular-nums">
                        {act.pctComplete}%
                      </span>
                    )}
                    {(act.delayDays ?? 0) > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-semibold tabular-nums">
                        Delay: {act.delayDays}d
                      </span>
                    )}
                  </div>
                )}
                {act.remarks && (
                  <div className="text-[11px] text-slate-500">
                    Remarks: {act.remarks}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenEditModal(act, idx)}
                  aria-label="Edit activity"
                  title="Edit Activity"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveActivityRow(idx)}
                  aria-label="Remove activity"
                  title="Remove Activity"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
            <tr>
              <th className="px-2 py-1.5 font-semibold w-24">Location</th>
              <th className="px-2 py-1.5 font-semibold">Activity Description</th>
              <th className="px-2 py-1.5 font-semibold w-28">Plan Date</th>
              <th className="px-2 py-1.5 font-semibold w-28">Actual Date</th>
              <th className="px-2 py-1.5 font-semibold w-24">Status</th>
              <th className="px-1.5 py-1.5 font-semibold w-14 text-center">%</th>
              <th className="px-1.5 py-1.5 font-semibold w-14 text-center">Delay</th>
              <th className="px-2 py-1.5 font-semibold">Remarks</th>
              <th className="px-2 py-1.5 font-semibold w-36">Link / Scope</th>
              <th className="w-7" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activities.map((act, idx) => {
              const scope = resolveDailyActivityScope(act);
              const actDate = resolveDailyActivityDate(act, logDate);
              const matchingWeeks = actDate
                ? findMatchingWeeklyReportsForActivityDate(weeklyReports, actDate)
                : [];
              const canMoveToWeeklyOnly = matchingWeeks.length > 0;

              return (
                <tr key={act.id}>
                  <td className="px-1.5 py-1 align-top">
                    <ActivityLocationSelect
                      emptyLabel="Site"
                      ariaLabel="Activity location"
                      value={act.foundationId ?? ''}
                      foundations={foundations}
                      isVerticalMast={isVerticalMast}
                      isLidarProject={isLidarProject}
                      lidarLocations={lidarLocations}
                      verticalMastSections={verticalMastSections}
                      verticalMastGuyLayers={verticalMastGuyLayers}
                      customLocations={customActivityLocationsRaw}
                      onChange={(nextLoc) =>
                        onUpdateActivityRow(idx, { foundationId: nextLoc })
                      }
                      className="w-full min-w-[95px] rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-semibold text-slate-700"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="text"
                      value={act.description}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, { description: e.target.value })
                      }
                      placeholder="Activity description"
                      className="w-full min-w-[140px] rounded border border-slate-300 px-1.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="date"
                      aria-label="Activity plan date"
                      value={act.planDate ?? ''}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, { planDate: e.target.value })
                      }
                      className="w-full rounded border border-slate-200 px-1 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="date"
                      aria-label="Activity actual date"
                      value={act.actualDate ?? ''}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, { actualDate: e.target.value })
                      }
                      className="w-full rounded border border-slate-200 px-1 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <select
                      value={act.status}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, {
                          status: e.target.value as DailyLogActivityStatus,
                        })
                      }
                      aria-label="Activity status"
                      className="w-full min-w-[84px] rounded border border-slate-300 bg-white px-1 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      {activityStatuses.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label="Activity percentage complete"
                      value={act.pctComplete ?? ''}
                      placeholder={
                        act.status === 'Completed'
                          ? '100'
                          : act.status === 'Ongoing'
                            ? '50'
                            : '0'
                      }
                      onChange={(e) =>
                        onUpdateActivityRow(idx, {
                          pctComplete:
                            e.target.value === ''
                              ? undefined
                              : Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                ),
                        })
                      }
                      className="w-full rounded border border-slate-200 px-1 py-1 text-[11px] text-center text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="number"
                      min={0}
                      aria-label="Activity delay days"
                      value={act.delayDays ?? 0}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, {
                          delayDays: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded border border-slate-200 px-1 py-1 text-[11px] text-center text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1 align-top">
                    <input
                      type="text"
                      value={act.remarks ?? ''}
                      onChange={(e) =>
                        onUpdateActivityRow(idx, { remarks: e.target.value })
                      }
                      placeholder="Remarks"
                      className="w-full min-w-[85px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1 align-top">
                    <div className="space-y-0.5">
                      <div
                        className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5 text-[9.5px] font-semibold"
                        role="group"
                        aria-label={`Activity sharing scope ${idx + 1}`}
                      >
                        {ACTIVITY_SCOPE_OPTIONS.map((opt) => {
                          const disabled =
                            opt.value === 'weekly_only' &&
                            !canMoveToWeeklyOnly &&
                            scope !== 'weekly_only';
                          const active = scope === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={disabled}
                              title={
                                disabled
                                  ? `No Weekly Report covers ${actDate || 'this date'} yet. Create that Weekly Report first or keep Shared.`
                                  : opt.label
                              }
                              onClick={() =>
                                onUpdateActivityRow(idx, { shareScope: opt.value })
                              }
                              className={`px-1.5 py-0.5 rounded transition ${
                                active
                                  ? opt.value === 'shared'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : opt.value === 'weekly_only'
                                      ? 'bg-indigo-600 text-white shadow-2xs'
                                      : 'bg-slate-800 text-white shadow-2xs'
                                  : disabled
                                    ? 'text-slate-300 cursor-not-allowed'
                                    : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                      <div className="text-[9.5px] leading-tight text-slate-500 truncate max-w-[140px]">
                        {scope === 'shared' ? (
                          matchingWeeks.length > 0 ? (
                            <span className="text-emerald-700 font-semibold">
                              Week #{matchingWeeks.map((w) => w.weekNumber).join(', #')}
                            </span>
                          ) : (
                            <span className="text-sky-700">
                              Auto-links to Week
                            </span>
                          )
                        ) : scope === 'daily_only' ? (
                          <span>Daily only</span>
                        ) : (
                          <span className="text-indigo-700 font-semibold">
                            Moves to Week #{matchingWeeks[0]?.weekNumber ?? '?'}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="pr-1.5 py-1 align-top text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveActivityRow(idx)}
                      aria-label="Remove activity"
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <label className="block text-xs">
        <span className="font-semibold text-slate-700">
          Overall Activity Summary (optional if listed above)
        </span>
        <textarea
          rows={2}
          value={activitiesSummary}
          onChange={(e) => onActivitiesSummaryChange(e.target.value)}
          placeholder="Brief daily accomplishment summary..."
          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
        />
      </label>
    </section>
  );
});
