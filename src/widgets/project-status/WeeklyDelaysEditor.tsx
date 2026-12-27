import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  FileDown,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/shared/lib/dateUtils';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import type {
  DailyActivityLogEntry,
  FoundationRecord,
  WeeklyReportDelayCategory,
  WeeklyReportDelayItem,
} from '@/entities/project/types';
import type { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  WEEKLY_DELAY_CATEGORY_OPTIONS,
  buildWeekDelayDayDates,
  collectDelaysForDateFromDailyLogs,
  createEmptyWeeklyDelay,
  getNextWeeklyDelayDate,
  groupWeeklyDelaysByDate,
  resolveWeeklyDelayCategory,
} from '@/entities/project/weeklyReport';

type VerticalMastOverviewData = ReturnType<typeof buildVerticalMastOverviewData>;

const DELAY_CATEGORY_BADGE: Record<WeeklyReportDelayCategory, string> = {
  Weather: 'bg-amber-50 text-amber-800 border-amber-200',
  Materials: 'bg-orange-50 text-orange-800 border-orange-200',
  Manpower: 'bg-rose-50 text-rose-800 border-rose-200',
  Equipment: 'bg-purple-50 text-purple-800 border-purple-200',
  'Site Access / Logistics': 'bg-yellow-50 text-yellow-800 border-yellow-200',
  'Permit / Client / ROW': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Technical / Design': 'bg-sky-50 text-sky-800 border-sky-200',
  'Safety / Other': 'bg-slate-100 text-slate-700 border-slate-200',
};

function hasDelayContent(item: WeeklyReportDelayItem): boolean {
  return (
    (item.description ?? '').trim().length > 0 ||
    (item.impact ?? '').trim().length > 0 ||
    (item.mitigation ?? '').trim().length > 0
  );
}

function AutoGrowDelayTextarea({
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
    el.style.height = `${Math.max(36, el.scrollHeight)}px`;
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
      className="w-full min-w-0 resize-none overflow-hidden rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none transition break-words"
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

interface WeeklyDelaysEditorProps {
  delayItems: readonly WeeklyReportDelayItem[];
  weekStartDate: string;
  weekEndDate: string;
  matchingDailyLogDelayCount: number;
  dailyLogs: readonly DailyActivityLogEntry[];
  foundations: readonly FoundationRecord[];
  isVerticalMast: boolean;
  verticalMastOverview: VerticalMastOverviewData | null;
  locationOptions: ReadonlySet<string>;
  onChangeDelayItems: (next: WeeklyReportDelayItem[]) => void;
  onImportDelaysFromDailyLogs: () => void;
  onImportDayDelaysFromDailyLogs: (dateIso: string) => void;
}

export function WeeklyDelaysEditor({
  delayItems,
  weekStartDate,
  weekEndDate,
  matchingDailyLogDelayCount,
  dailyLogs,
  foundations,
  isVerticalMast,
  verticalMastOverview,
  locationOptions,
  onChangeDelayItems,
  onImportDelaysFromDailyLogs,
  onImportDayDelaysFromDailyLogs,
}: WeeklyDelaysEditorProps) {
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
  }, [delayItems]);

  // Keep open undated delay card mounted while the user clears or edits text
  const visibleDelays = useMemo(() => {
    if (keepEmptyUndated && delayItems.length > 0) {
      return delayItems;
    }
    const hasMeaningfulOrDated = delayItems.some(
      (d) => (d.date ?? '').trim().length > 0 || hasDelayContent(d)
    );
    return hasMeaningfulOrDated ? delayItems : [];
  }, [delayItems, keepEmptyUndated]);

  const dayGroups = useMemo(
    () => groupWeeklyDelaysByDate(visibleDelays),
    [visibleDelays]
  );

  const filledCount = useMemo(
    () => visibleDelays.filter(hasDelayContent).length,
    [visibleDelays]
  );

  const dailyLogDelayDateSet = useMemo(() => {
    const dates = new Set<string>();
    const checked = new Set<string>();
    for (const log of dailyLogs) {
      const iso = log.date?.trim();
      if (!iso || checked.has(iso)) continue;
      checked.add(iso);
      if (collectDelaysForDateFromDailyLogs(dailyLogs, iso).delayItems.length > 0) {
        dates.add(iso);
      }
    }
    return dates;
  }, [dailyLogs]);

  const handleAddDay = () => {
    const nextDate = getNextWeeklyDelayDate(visibleDelays, weekStartDate);
    const created = createEmptyWeeklyDelay(nextDate, '', 'Weather');
    pendingFocusIdRef.current = created.id;
    setKeepEmptyUndated(true);
    onChangeDelayItems([...visibleDelays, created]);
  };

  const handleGenerateWeekDays = () => {
    const missingDates = buildWeekDelayDayDates(weekStartDate, weekEndDate, {
      existingDelays: visibleDelays,
    });
    if (missingDates.length === 0) return;
    const created = missingDates.map((iso) =>
      createEmptyWeeklyDelay(iso, '', 'Weather')
    );
    pendingFocusIdRef.current = created[0].id;
    const merged = groupWeeklyDelaysByDate([
      ...visibleDelays,
      ...created,
    ]).flatMap((g) => g.items);
    onChangeDelayItems(merged);
  };

  const handleChangeGroupDate = (oldDate: string, nextDate: string) => {
    const normalizedOld = oldDate.trim();
    const normalizedNext = nextDate.trim();
    if (!normalizedNext || !/^\d{4}-\d{2}-\d{2}$/.test(normalizedNext)) {
      return;
    }
    if (normalizedNext === normalizedOld) return;
    const collides = visibleDelays.some(
      (item) => (item.date ?? '').trim() === normalizedNext
    );
    if (collides) {
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        message: `${formatDateWithWeekday(normalizedNext)} already has its own delay card. Pick a different date or add items directly in that card.`,
      });
      return;
    }
    const updated = visibleDelays.map((item) =>
      (item.date ?? '').trim() === normalizedOld
        ? { ...item, date: normalizedNext }
        : item
    );
    onChangeDelayItems(
      groupWeeklyDelaysByDate(updated).flatMap((g) => g.items)
    );
  };

  const handleRemoveDay = (dateKey: string) => {
    const normalized = dateKey.trim();
    if (!normalized) {
      setKeepEmptyUndated(false);
    }
    onChangeDelayItems(
      visibleDelays.filter((item) => (item.date ?? '').trim() !== normalized)
    );
  };

  const handleUpdateDelay = (
    id: string,
    patch: Partial<WeeklyReportDelayItem>
  ) => {
    setKeepEmptyUndated(true);
    onChangeDelayItems(
      visibleDelays.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      )
    );
  };

  const handleInsertDelayInDay = (dateKey: string, afterItemId?: string) => {
    const created = createEmptyWeeklyDelay(dateKey, '', 'Weather');
    pendingFocusIdRef.current = created.id;

    if (!afterItemId) {
      const next = [...visibleDelays, created];
      onChangeDelayItems(
        groupWeeklyDelaysByDate(next).flatMap((g) => g.items)
      );
      return;
    }

    const idx = visibleDelays.findIndex((item) => item.id === afterItemId);
    if (idx === -1) {
      const next = [...visibleDelays, created];
      onChangeDelayItems(
        groupWeeklyDelaysByDate(next).flatMap((g) => g.items)
      );
      return;
    }

    const next = [...visibleDelays];
    next.splice(idx + 1, 0, created);
    onChangeDelayItems(next);
  };

  const handleRemoveDelayItem = (dateKey: string, itemId: string) => {
    const normalized = dateKey.trim();
    const dayItems = visibleDelays.filter(
      (item) => (item.date ?? '').trim() === normalized
    );
    if (dayItems.length <= 1) {
      onChangeDelayItems(
        visibleDelays.map((item) =>
          item.id === itemId
            ? {
                ...item,
                location: '',
                category: 'Weather',
                description: '',
                impact: '',
                mitigation: '',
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
    onChangeDelayItems(visibleDelays.filter((item) => item.id !== itemId));
  };

  const renderLocationOptions = (currentLocation?: string) => (
    <>
      <option value="">Site Wide</option>
      {currentLocation && !locationOptions.has(currentLocation) && (
        <option value={currentLocation}>{currentLocation}</option>
      )}
      {isVerticalMast && verticalMastOverview ? (
        <>
          <optgroup label="Guy Layers">
            {verticalMastOverview.vm.guyLayers.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id} (+{g.elevationM}m)
              </option>
            ))}
          </optgroup>
          <optgroup label="Tower Sections">
            {verticalMastOverview.vm.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} ({s.elevationFromM}–{s.elevationToM}m)
              </option>
            ))}
          </optgroup>
          <optgroup label="Ground Anchors">
            {foundations.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id}
              </option>
            ))}
          </optgroup>
        </>
      ) : (
        foundations.map((f) => (
          <option key={f.id} value={f.id}>
            {f.id}
          </option>
        ))
      )}
    </>
  );

  return (
    <section
      data-testid="weekly-delays-editor"
      className="rounded-xl border border-amber-200/90 bg-white shadow-2xs overflow-hidden min-w-0"
    >
      {/* Section Header */}
      <div className="px-3.5 sm:px-4 py-2.5 border-b border-amber-200/80 bg-amber-50/70 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0 sm:flex-1">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                2B. Project Delays &amp; Constraints (Per Day — For Management)
              </h3>
              {filledCount > 0 && (
                <span
                  data-testid="weekly-delays-summary-badge"
                  className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 tabular-nums whitespace-nowrap"
                >
                  {dayGroups.length}{' '}
                  {dayGroups.length === 1 ? 'Day' : 'Days'} · {filledCount}{' '}
                  {filledCount === 1 ? 'Delay' : 'Delays'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Log one or multiple weather, material, logistics, manpower, equipment, or approval delays per day (press Enter for next delay)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full min-w-0">
          {matchingDailyLogDelayCount > 0 && (
            <button
              type="button"
              onClick={onImportDelaysFromDailyLogs}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-900 transition cursor-pointer"
              title="Import recorded delays from Daily Logs within this reporting week"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span>Import Daily Delays ({matchingDailyLogDelayCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleGenerateWeekDays}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-amber-300/90 bg-white hover:bg-amber-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            title="Create delay day cards for every date in this reporting week"
          >
            <CalendarPlus className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            <span>Generate Week Days</span>
          </button>
          <button
            type="button"
            data-testid="weekly-delays-add-day-btn"
            onClick={handleAddDay}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Day</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 sm:p-4 space-y-3 min-w-0">
        {dayGroups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-amber-200 bg-amber-50/35 px-4 py-4 text-center space-y-2.5">
            <p className="text-xs text-slate-600">
              No implementation delays recorded for this week. Add a delay day to log multiple delays per day so management can review schedule impacts and recovery actions.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {matchingDailyLogDelayCount > 0 && (
                <button
                  type="button"
                  onClick={onImportDelaysFromDailyLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>
                    Import Daily Delays ({matchingDailyLogDelayCount})
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddDay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Delay Day</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateWeekDays}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-amber-700" />
                <span>Generate Week Days</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {dayGroups.map((group, dayIdx) => {
              const dayFilledCount = group.items.filter(hasDelayContent).length;
              const weekdayLabel = group.date
                ? formatDateWithWeekday(group.date)
                : 'General / During Week';
              const hasMatchingDayDelays =
                Boolean(group.date) && dailyLogDelayDateSet.has(group.date);

              return (
                <div
                  key={group.date || '__undated__'}
                  data-testid={`weekly-delay-day-${dayIdx}`}
                  className="rounded-lg border border-amber-200/90 bg-white overflow-hidden min-w-0"
                >
                  {/* Day Header */}
                  <div className="px-3 py-2 bg-amber-50/55 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <DayDateInput
                        ariaLabel={`Delay date for day ${dayIdx + 1}`}
                        value={group.date}
                        onCommit={(nextDate) =>
                          handleChangeGroupDate(group.date, nextDate)
                        }
                        className="h-7 rounded-md border border-amber-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-amber-600 focus:outline-none max-w-full"
                      />
                      <span
                        data-testid={`weekly-delay-day-label-${dayIdx}`}
                        className="text-xs font-bold text-slate-900 break-words"
                      >
                        {weekdayLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[10px] font-bold text-amber-900 tabular-nums shrink-0">
                        {dayFilledCount}{' '}
                        {dayFilledCount === 1 ? 'delay' : 'delays'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                      {hasMatchingDayDelays && (
                        <button
                          type="button"
                          onClick={() =>
                            onImportDayDelaysFromDailyLogs(group.date)
                          }
                          aria-label={`Import daily delays for ${group.date}`}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-amber-300 bg-white hover:bg-amber-50 text-[11px] font-semibold text-amber-900 transition cursor-pointer"
                          title={`Pull recorded delays from Daily Log dated ${group.date}`}
                        >
                          <FileDown className="w-3 h-3 shrink-0" />
                          <span>Import Day Delays</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveDay(group.date)}
                        aria-label={`Remove delay day ${dayIdx + 1}`}
                        title="Remove day and all its delays"
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Per-Day Delays List */}
                  <div className="p-2.5 sm:p-3 space-y-2 min-w-0">
                    <ul className="space-y-2">
                      {group.items.map((item, itemIdx) => {
                        const category = resolveWeeklyDelayCategory(
                          item.category
                        );
                        const canRemove =
                          group.items.length > 1 || hasDelayContent(item);

                        return (
                          <li
                            key={item.id}
                            data-testid={`weekly-delay-item-${dayIdx}-${itemIdx}`}
                            className="rounded-lg border border-amber-200/75 bg-amber-50/20 p-2 sm:p-2.5 space-y-2 min-w-0"
                          >
                            {/* Row 1: Delay / Bottleneck Description + Remove */}
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="w-5 pt-1.5 text-right text-[11px] font-bold text-amber-700 tabular-nums shrink-0 select-none">
                                {itemIdx + 1}.
                              </span>
                              <div className="flex-1 min-w-0">
                                <AutoGrowDelayTextarea
                                  textareaRef={(el) => {
                                    if (el) {
                                      inputRefs.current.set(item.id, el);
                                    } else {
                                      inputRefs.current.delete(item.id);
                                    }
                                  }}
                                  ariaLabel={`Delay ${itemIdx + 1} description for day ${dayIdx + 1}`}
                                  value={item.description}
                                  onChange={(nextVal) =>
                                    handleUpdateDelay(item.id, {
                                      description: nextVal,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleInsertDelayInDay(
                                        group.date,
                                        item.id
                                      );
                                    } else if (
                                      e.key === 'Backspace' &&
                                      item.description === '' &&
                                      !item.impact &&
                                      !item.mitigation &&
                                      group.items.length > 1
                                    ) {
                                      e.preventDefault();
                                      handleRemoveDelayItem(
                                        group.date,
                                        item.id
                                      );
                                    }
                                  }}
                                  placeholder={
                                    itemIdx === 0
                                      ? 'Describe what delayed implementation... (Press Enter to log another delay on this day)'
                                      : 'Log another delay on this day...'
                                  }
                                />
                              </div>
                              {canRemove && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveDelayItem(group.date, item.id)
                                  }
                                  aria-label={`Remove delay ${itemIdx + 1} for day ${dayIdx + 1}`}
                                  title="Remove delay"
                                  className="mt-1 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Row 2: Cause Category & Affected Area */}
                            <div className="sm:pl-7 grid grid-cols-1 sm:grid-cols-12 gap-1.5 min-w-0">
                              <div className="sm:col-span-6 min-w-0">
                                <label className="block space-y-0.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Delay Cause / Category
                                  </span>
                                  <select
                                    aria-label={`Delay ${itemIdx + 1} category for day ${dayIdx + 1}`}
                                    value={category}
                                    onChange={(e) =>
                                      handleUpdateDelay(item.id, {
                                        category: e.target
                                          .value as WeeklyReportDelayCategory,
                                      })
                                    }
                                    className={`w-full min-w-0 h-8 rounded-md border px-2 text-[11px] font-bold focus:outline-none ${
                                      DELAY_CATEGORY_BADGE[category]
                                    }`}
                                  >
                                    {WEEKLY_DELAY_CATEGORY_OPTIONS.map(
                                      (opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      )
                                    )}
                                  </select>
                                </label>
                              </div>

                              <div className="sm:col-span-6 min-w-0">
                                <label className="block space-y-0.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Affected Area
                                  </span>
                                  <select
                                    aria-label={`Delay ${itemIdx + 1} affected area for day ${dayIdx + 1}`}
                                    value={item.location ?? ''}
                                    onChange={(e) =>
                                      handleUpdateDelay(item.id, {
                                        location: e.target.value,
                                      })
                                    }
                                    className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 focus:border-amber-500 focus:outline-none truncate"
                                  >
                                    {renderLocationOptions(item.location)}
                                  </select>
                                </label>
                              </div>
                            </div>

                            {/* Row 3: Schedule Impact & Mitigation / Recovery Action */}
                            <div className="sm:pl-7 grid grid-cols-1 sm:grid-cols-12 gap-1.5 min-w-0">
                              <div className="sm:col-span-6 min-w-0">
                                <label className="block space-y-0.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                    Impact on Schedule / Work
                                  </span>
                                  <input
                                    type="text"
                                    aria-label={`Delay ${itemIdx + 1} impact for day ${dayIdx + 1}`}
                                    value={item.impact ?? ''}
                                    onChange={(e) =>
                                      handleUpdateDelay(item.id, {
                                        impact: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., 4 hours lost; PF-0 concrete pour moved to Thursday"
                                    className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
                                  />
                                </label>
                              </div>

                              <div className="sm:col-span-6 min-w-0">
                                <label className="block space-y-0.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                    Mitigation / Recovery Action (optional)
                                  </span>
                                  <input
                                    type="text"
                                    aria-label={`Delay ${itemIdx + 1} mitigation for day ${dayIdx + 1}`}
                                    value={item.mitigation ?? ''}
                                    onChange={(e) =>
                                      handleUpdateDelay(item.id, {
                                        mitigation: e.target.value,
                                      })
                                    }
                                    placeholder="e.g., Installed tarpaulin shelter; extended crew shift"
                                    className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
                                  />
                                </label>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="pl-1 pt-0.5">
                      <button
                        type="button"
                        data-testid={`weekly-delay-add-item-${dayIdx}`}
                        onClick={() => handleInsertDelayInDay(group.date)}
                        aria-label={`Add delay for day ${dayIdx + 1}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-amber-800 hover:bg-amber-50 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add delay</span>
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
