import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  ClipboardList,
  FileDown,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  findMatchingDailyLogsForActivityDate,
  hasActivityContent,
  resolveWeeklyActivityScope,
} from '@/entities/project/activityLink';
import { formatDateWithWeekday } from '@/shared/lib/dateUtils';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { ActivityLocationSelect } from '@/shared/ui/ActivityLocationSelect';
import type {
  DailyActivityLogEntry,
  DocumentationPhotoScope,
  FoundationRecord,
  WeeklyReportActivityItem,
  WeeklyReportActivityStatus,
} from '@/entities/project/types';
import type { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  WEEKLY_ACTIVITY_STATUS_OPTIONS,
  buildWeekActivityDayDates,
  computeWeeklyActivityStats,
  createEmptyWeeklyActivity,
  getNextWeeklyActivityDate,
  groupWeeklyActivitiesByDate,
} from '@/entities/project/weeklyReport';

const WEEKLY_ACTIVITY_SCOPE_OPTIONS: ReadonlyArray<{
  value: DocumentationPhotoScope;
  label: string;
  shortLabel: string;
}> = [
  { value: 'shared', label: 'Shared (Daily + Weekly)', shortLabel: 'Shared' },
  { value: 'weekly_only', label: 'Weekly Report Only', shortLabel: 'Weekly Only' },
  { value: 'daily_only', label: 'Daily Log Only (Moves on Save)', shortLabel: 'Daily Only' },
];

type VerticalMastOverviewData = ReturnType<typeof buildVerticalMastOverviewData>;

const ACTIVITY_STATUS_BADGE: Record<WeeklyReportActivityStatus, string> = {
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Ongoing: 'bg-sky-50 text-sky-700 border-sky-200',
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  Delayed: 'bg-amber-50 text-amber-800 border-amber-200',
};

function AutoGrowTextarea({
  textareaRef,
  value,
  onChange,
  onKeyDown,
  ariaLabel,
  placeholder,
}: {
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  value: string;
  onChange: (nextValue: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  ariaLabel: string;
  placeholder: string;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = () => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(34, el.scrollHeight)}px`;
  };

  useLayoutEffect(() => {
    syncHeight();
  }, [value]);

  useEffect(() => {
    const el = localRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef(el);
      }}
      rows={1}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className="w-full min-w-0 resize-none overflow-hidden rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none transition break-words"
    />
  );
}

function DayDateInput({
  value,
  onCommit,
  ariaLabel,
  className,
}: {
  value: string;
  onCommit: (nextDate: string) => void;
  ariaLabel: string;
  className: string;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  return (
    <input
      type="date"
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
          onCommit(next);
        }
      }}
      onBlur={() => {
        setFocused(false);
        setDraft(value);
      }}
      className={className}
    />
  );
}

interface WeeklyActivitiesPerDayEditorProps {
  activities: readonly WeeklyReportActivityItem[];
  weekStartDate: string;
  weekEndDate: string;
  matchingDailyLogCount: number;
  unlinkedSharedDailyCount?: number;
  dailyLogs: readonly DailyActivityLogEntry[];
  foundations: readonly FoundationRecord[];
  isVerticalMast: boolean;
  verticalMastOverview: VerticalMastOverviewData | null;
  onChangeActivities: (next: WeeklyReportActivityItem[]) => void;
  onSyncSharedDailyActivities?: () => void;
  onRequestRemoveSharedActivity?: (sharedActivityId: string) => void;
  onImportAllFromDailyLogs: () => void;
  onImportDayFromDailyLogs: (dateIso: string) => void;
}

export function WeeklyActivitiesPerDayEditor({
  activities,
  weekStartDate,
  weekEndDate,
  matchingDailyLogCount,
  unlinkedSharedDailyCount = 0,
  dailyLogs,
  foundations,
  isVerticalMast,
  verticalMastOverview,
  onChangeActivities,
  onSyncSharedDailyActivities,
  onRequestRemoveSharedActivity,
  onImportAllFromDailyLogs,
  onImportDayFromDailyLogs,
}: WeeklyActivitiesPerDayEditorProps) {
  const inputRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const pendingFocusIdRef = useRef<string | null>(null);
  const [keepEmptyUndated, setKeepEmptyUndated] = useState(false);

  useEffect(() => {
    const id = pendingFocusIdRef.current;
    if (!id) return;
    const el = inputRefs.current.get(id);
    if (el) {
      el.focus();
      pendingFocusIdRef.current = null;
    }
  }, [activities]);

  // Treat purely blank undated placeholders as empty initially, but never unmount
  // an active undated card while the user is clearing/editing its text.
  const visibleActivities = useMemo(() => {
    if (keepEmptyUndated && activities.length > 0) {
      return activities;
    }
    const hasMeaningfulOrDated = activities.some(
      (a) =>
        (a.date ?? '').trim().length > 0 ||
        a.description.trim().length > 0 ||
        (a.remarks ?? '').trim().length > 0
    );
    return hasMeaningfulOrDated ? activities : [];
  }, [activities, keepEmptyUndated]);

  const dayGroups = useMemo(
    () => groupWeeklyActivitiesByDate(visibleActivities),
    [visibleActivities]
  );

  const stats = useMemo(
    () => computeWeeklyActivityStats(visibleActivities),
    [visibleActivities]
  );

  const dailyLogDateSet = useMemo(() => {
    const dates = new Set<string>();
    for (const log of dailyLogs) {
      if (log.date?.trim()) dates.add(log.date.trim());
    }
    return dates;
  }, [dailyLogs]);

  const handleAddDay = () => {
    const nextDate = getNextWeeklyActivityDate(
      visibleActivities,
      weekStartDate
    );
    const created = createEmptyWeeklyActivity('', nextDate);
    pendingFocusIdRef.current = created.id;
    setKeepEmptyUndated(true);
    onChangeActivities([...visibleActivities, created]);
  };

  const handleGenerateWeekDays = () => {
    const missingDates = buildWeekActivityDayDates(weekStartDate, weekEndDate, {
      existingActivities: visibleActivities,
    });
    if (missingDates.length === 0) return;
    const created = missingDates.map((iso) =>
      createEmptyWeeklyActivity('', iso)
    );
    pendingFocusIdRef.current = created[0].id;
    const merged = groupWeeklyActivitiesByDate([
      ...visibleActivities,
      ...created,
    ]).flatMap((g) => g.items);
    onChangeActivities(merged);
  };

  const handleChangeGroupDate = (oldDate: string, nextDate: string) => {
    const normalizedOld = oldDate.trim();
    const normalizedNext = nextDate.trim();
    if (!normalizedNext || !/^\d{4}-\d{2}-\d{2}$/.test(normalizedNext)) {
      return;
    }
    if (normalizedNext === normalizedOld) return;
    const collides = visibleActivities.some(
      (item) => (item.date ?? '').trim() === normalizedNext
    );
    if (collides) {
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        message: `${formatDateWithWeekday(normalizedNext)} already has its own activity card. Pick a different date or add items directly in that card.`,
      });
      return;
    }
    const updated = visibleActivities.map((item) =>
      (item.date ?? '').trim() === normalizedOld
        ? { ...item, date: normalizedNext }
        : item
    );
    onChangeActivities(
      groupWeeklyActivitiesByDate(updated).flatMap((g) => g.items)
    );
  };

  const isLinkedInDailyLogs = (item: WeeklyReportActivityItem): boolean => {
    const sharedId = item.sharedActivityId;
    if (!sharedId || resolveWeeklyActivityScope(item) !== 'shared') return false;
    if (!hasActivityContent(item)) return false;
    return dailyLogs.some((l) =>
      (l.activities ?? []).some((d) => d.sharedActivityId === sharedId)
    );
  };

  const handleRemoveDay = async (dateKey: string) => {
    const normalized = dateKey.trim();
    const dayItems = visibleActivities.filter(
      (item) => (item.date ?? '').trim() === normalized
    );
    const linkedSharedIds = dayItems
      .filter((item) => isLinkedInDailyLogs(item))
      .map((item) => item.sharedActivityId)
      .filter((id): id is string => Boolean(id));

    if (linkedSharedIds.length > 0) {
      const ok = await useFeedbackStore.getState().requestConfirm({
        tone: 'danger',
        title: `Delete ${linkedSharedIds.length} Shared Activit${linkedSharedIds.length === 1 ? 'y' : 'ies'}?`,
        message:
          'Removing this day includes activities linked with Daily Logs. Deleting them will remove those shared activities from both Weekly Reports and Daily Logs.',
        confirmLabel: 'Delete from Both',
      });
      if (!ok) return;
      for (const sharedId of linkedSharedIds) {
        onRequestRemoveSharedActivity?.(sharedId);
      }
    }

    if (!normalized) {
      setKeepEmptyUndated(false);
    }
    onChangeActivities(
      visibleActivities.filter((item) => (item.date ?? '').trim() !== normalized)
    );
  };

  const handleUpdateItem = (
    id: string,
    patch: Partial<WeeklyReportActivityItem>
  ) => {
    setKeepEmptyUndated(true);
    onChangeActivities(
      visibleActivities.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    );
  };

  const handleInsertItemInDay = (dateKey: string, afterItemId?: string) => {
    const created = createEmptyWeeklyActivity('', dateKey);
    pendingFocusIdRef.current = created.id;

    if (!afterItemId) {
      const next = [...visibleActivities, created];
      onChangeActivities(
        groupWeeklyActivitiesByDate(next).flatMap((g) => g.items)
      );
      return;
    }

    const idx = visibleActivities.findIndex((item) => item.id === afterItemId);
    if (idx === -1) {
      const next = [...visibleActivities, created];
      onChangeActivities(
        groupWeeklyActivitiesByDate(next).flatMap((g) => g.items)
      );
      return;
    }

    const next = [...visibleActivities];
    next.splice(idx + 1, 0, created);
    onChangeActivities(next);
  };

  const handleRemoveItem = async (dateKey: string, itemId: string) => {
    const normalized = dateKey.trim();
    const dayItems = visibleActivities.filter(
      (item) => (item.date ?? '').trim() === normalized
    );
    const targetItem = dayItems.find((i) => i.id === itemId);
    if (targetItem && isLinkedInDailyLogs(targetItem) && targetItem.sharedActivityId) {
      const matchedLogs = findMatchingDailyLogsForActivityDate(
        dailyLogs,
        normalized
      );
      const dayLabel =
        matchedLogs.length > 0
          ? `Daily Log Day #${matchedLogs[0].dayNumber} (${matchedLogs[0].date})`
          : 'matching Daily Logs';
      const ok = await useFeedbackStore.getState().requestConfirm({
        tone: 'danger',
        title: 'Delete Shared Activity?',
        message: `This activity is linked with ${dayLabel}. Deleting it will remove it from both Weekly Reports and Daily Logs. To keep it in Daily Logs only, switch its visibility to "Daily Only" instead.`,
        confirmLabel: 'Delete from Both',
      });
      if (!ok) return;
      onRequestRemoveSharedActivity?.(targetItem.sharedActivityId);
    }

    if (dayItems.length <= 1) {
      onChangeActivities(
        visibleActivities.map((item) =>
          item.id === itemId
            ? {
                ...item,
                sharedActivityId: undefined,
                description: '',
                location: '',
                remarks: '',
              }
            : item
        )
      );
      return;
    }

    const itemIdxInDay = dayItems.findIndex((i) => i.id === itemId);
    const prevTarget = dayItems[Math.max(0, itemIdxInDay - 1)];
    if (prevTarget && prevTarget.id !== itemId) {
      pendingFocusIdRef.current = prevTarget.id;
    }
    onChangeActivities(visibleActivities.filter((item) => item.id !== itemId));
  };

  return (
    <section
      data-testid="weekly-activities-per-day"
      className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden min-w-0"
    >
      {/* Section Header */}
      <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <ClipboardList className="w-4 h-4 text-sky-600 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                2. Activities for the Week (Per Day)
              </h3>
              {stats.total > 0 && (
                <span
                  data-testid="weekly-activities-summary-badge"
                  className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700 tabular-nums"
                >
                  {dayGroups.length}{' '}
                  {dayGroups.length === 1 ? 'Day' : 'Days'} · {stats.total}{' '}
                  {stats.total === 1 ? 'Activity' : 'Activities'} ·{' '}
                  {stats.completed} Done
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Record each day&apos;s site activities in list style (press Enter for next item) or import directly from Daily Logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full min-w-0">
          {unlinkedSharedDailyCount > 0 && onSyncSharedDailyActivities && (
            <button
              type="button"
              onClick={onSyncSharedDailyActivities}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 transition cursor-pointer"
              title="Link unlinked shared activities from matching Daily Logs"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>Sync Daily Activities ({unlinkedSharedDailyCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onImportAllFromDailyLogs}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 transition cursor-pointer"
            title="Import per-day activities from Daily Logs within this reporting week"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            <span>Import from Daily Logs ({matchingDailyLogCount})</span>
          </button>
          <button
            type="button"
            onClick={handleGenerateWeekDays}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            title="Create day cards for every date in this reporting week"
          >
            <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
            <span>Generate Week Days</span>
          </button>
          <button
            type="button"
            onClick={handleAddDay}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Day</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 sm:p-4 space-y-3 min-w-0">
        {dayGroups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-4 py-5 text-center space-y-2.5">
            <p className="text-xs text-slate-600">
              No daily activities recorded for this week yet. Import directly from your Daily Logs, generate this week&apos;s days, or add a day to start listing activities.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {matchingDailyLogCount > 0 && (
                <button
                  type="button"
                  onClick={onImportAllFromDailyLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>
                    Import from Daily Logs ({matchingDailyLogCount})
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddDay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Activity Day</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateWeekDays}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Generate Week Days</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {dayGroups.map((group, dayIdx) => {
              const dayStats = computeWeeklyActivityStats(group.items);
              const filledCount = dayStats.total;
              const doneCount = dayStats.completed;
              const weekdayLabel = group.date
                ? formatDateWithWeekday(group.date)
                : 'General / Unscheduled';
              const hasMatchingDayLog =
                Boolean(group.date) && dailyLogDateSet.has(group.date);

              return (
                <div
                  key={group.date || '__undated__'}
                  data-testid={`weekly-activity-day-${dayIdx}`}
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden min-w-0"
                >
                  {/* Day Header */}
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <DayDateInput
                        ariaLabel={`Activity date for day ${dayIdx + 1}`}
                        value={group.date}
                        onCommit={(nextDate) =>
                          handleChangeGroupDate(group.date, nextDate)
                        }
                        className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none max-w-full"
                      />
                      <span
                        data-testid={`weekly-activity-day-label-${dayIdx}`}
                        className="text-xs font-bold text-slate-800 break-words"
                      >
                        {weekdayLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                        {filledCount}{' '}
                        {filledCount === 1 ? 'activity' : 'activities'}
                        {doneCount > 0 ? ` · ${doneCount} done` : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                      {hasMatchingDayLog && (
                        <button
                          type="button"
                          onClick={() => onImportDayFromDailyLogs(group.date)}
                          aria-label={`Import daily log for ${group.date}`}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
                          title={`Pull activities from Daily Log dated ${group.date}`}
                        >
                          <FileDown className="w-3 h-3 shrink-0" />
                          <span>Import Day Log</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemoveDay(group.date)}
                        aria-label={`Remove activity day ${dayIdx + 1}`}
                        title="Remove day and its activities"
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Per-Day Activity List */}
                  <div className="p-2.5 sm:p-3 space-y-2 min-w-0">
                    <ul className="space-y-2">
                      {group.items.map((act, itemIdx) => {
                        const canRemove =
                          group.items.length > 1 ||
                          act.description.trim().length > 0 ||
                          (act.remarks ?? '').trim().length > 0;
                        const scope = resolveWeeklyActivityScope(act);
                        const matchingDayLogs = group.date
                          ? findMatchingDailyLogsForActivityDate(dailyLogs, group.date)
                          : [];
                        const canMoveToDailyOnly = matchingDayLogs.length > 0;

                        return (
                          <li
                            key={act.id}
                            className="rounded-lg border border-slate-200/80 bg-slate-50/45 p-2 sm:p-2.5 space-y-2 min-w-0"
                          >
                            {/* Row 1: Full-width auto-growing description + remove button */}
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="w-5 pt-1.5 text-right text-[11px] font-bold text-slate-400 tabular-nums shrink-0 select-none">
                                {itemIdx + 1}.
                              </span>
                              <div className="flex-1 min-w-0">
                                <AutoGrowTextarea
                                  textareaRef={(el) => {
                                    if (el) {
                                      inputRefs.current.set(act.id, el);
                                    } else {
                                      inputRefs.current.delete(act.id);
                                    }
                                  }}
                                  ariaLabel={`Activity ${itemIdx + 1} description for day ${dayIdx + 1}`}
                                  value={act.description}
                                  onChange={(nextVal) =>
                                    handleUpdateItem(act.id, {
                                      description: nextVal,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleInsertItemInDay(group.date, act.id);
                                    } else if (
                                      e.key === 'Backspace' &&
                                      act.description === '' &&
                                      group.items.length > 1
                                    ) {
                                      e.preventDefault();
                                      void handleRemoveItem(group.date, act.id);
                                    }
                                  }}
                                  placeholder={
                                    itemIdx === 0
                                      ? 'Describe activity accomplished or in progress... (Press Enter to add next item)'
                                      : 'Add another activity for this day...'
                                  }
                                />
                              </div>
                              {canRemove && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRemoveItem(group.date, act.id)
                                  }
                                  aria-label={`Remove activity ${itemIdx + 1} for day ${dayIdx + 1}`}
                                  title="Remove activity"
                                  className="mt-1 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Row 2: Responsive metadata grid (Location, Status, Remarks) — strictly zero overflow */}
                            <div className="sm:pl-7 grid grid-cols-1 sm:grid-cols-12 gap-1.5 min-w-0">
                              <div className="sm:col-span-4 md:col-span-3 min-w-0">
                                <ActivityLocationSelect
                                  emptyLabel="Site Wide"
                                  ariaLabel={`Activity ${itemIdx + 1} location for day ${dayIdx + 1}`}
                                  value={act.location ?? ''}
                                  foundations={foundations}
                                  isVerticalMast={isVerticalMast}
                                  verticalMastGuyLayers={verticalMastOverview?.vm.guyLayers}
                                  verticalMastSections={verticalMastOverview?.vm.sections}
                                  onChange={(nextLoc) =>
                                    handleUpdateItem(act.id, {
                                      location: nextLoc,
                                    })
                                  }
                                  className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 focus:border-sky-500 focus:outline-none truncate"
                                />
                              </div>

                              <div className="sm:col-span-4 md:col-span-3 min-w-0">
                                <select
                                  aria-label={`Activity ${itemIdx + 1} status for day ${dayIdx + 1}`}
                                  value={act.status}
                                  onChange={(e) =>
                                    handleUpdateItem(act.id, {
                                      status: e.target
                                        .value as WeeklyReportActivityStatus,
                                    })
                                  }
                                  className={`w-full min-w-0 h-8 rounded-md border px-2 text-[11px] font-bold focus:outline-none ${
                                    ACTIVITY_STATUS_BADGE[act.status]
                                  }`}
                                >
                                  {WEEKLY_ACTIVITY_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-4 md:col-span-6 min-w-0">
                                <input
                                  type="text"
                                  aria-label={`Activity ${itemIdx + 1} remarks for day ${dayIdx + 1}`}
                                  value={act.remarks ?? ''}
                                  onChange={(e) =>
                                    handleUpdateItem(act.id, {
                                      remarks: e.target.value,
                                    })
                                  }
                                  placeholder="Remarks / field note (optional)"
                                  className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Row 3: Visibility / Daily Log Link Control */}
                            <div className="sm:pl-7 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <div
                                className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[10px] font-semibold"
                                role="group"
                                aria-label={`Weekly activity ${itemIdx + 1} sharing scope for day ${dayIdx + 1}`}
                              >
                                {WEEKLY_ACTIVITY_SCOPE_OPTIONS.map((opt) => {
                                  const disabled =
                                    opt.value === 'daily_only' &&
                                    !canMoveToDailyOnly &&
                                    scope !== 'daily_only';
                                  const active = scope === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      disabled={disabled}
                                      title={
                                        disabled
                                          ? `No Daily Log exists for ${group.date || 'this date'} yet. Create that Daily Log first or keep Shared.`
                                          : opt.label
                                      }
                                      onClick={() =>
                                        handleUpdateItem(act.id, {
                                          shareScope: opt.value,
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded transition ${
                                        active
                                          ? opt.value === 'shared'
                                            ? 'bg-emerald-600 text-white shadow-2xs'
                                            : opt.value === 'daily_only'
                                              ? 'bg-slate-800 text-white shadow-2xs'
                                              : 'bg-indigo-600 text-white shadow-2xs'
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
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                                <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                                {scope === 'shared' ? (
                                  matchingDayLogs.length > 0 ? (
                                    <span className="text-emerald-700 font-semibold">
                                      Linked to Day #{matchingDayLogs[0].dayNumber} ({matchingDayLogs[0].date})
                                    </span>
                                  ) : group.date ? (
                                    <span className="text-sky-700">
                                      Auto-links when Daily Log for {group.date} is created
                                    </span>
                                  ) : (
                                    <span>Set a day date to link with a Daily Log</span>
                                  )
                                ) : scope === 'weekly_only' ? (
                                  <span>Limited to Weekly Report</span>
                                ) : (
                                  <span className="text-slate-700 font-semibold">
                                    Moves to Day #{matchingDayLogs[0]?.dayNumber ?? '?'} on Save
                                  </span>
                                )}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="pl-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleInsertItemInDay(group.date)}
                        aria-label={`Add activity for day ${dayIdx + 1}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-sky-700 hover:bg-sky-50 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add activity</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
