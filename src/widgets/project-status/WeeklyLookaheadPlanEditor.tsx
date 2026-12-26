import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CalendarDays,
  CalendarPlus,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/shared/lib/dateUtils';
import type {
  WeekStartDay,
  WeeklyReportLookaheadDay,
} from '@/entities/project/types';
import {
  buildNextWeekLookaheadDays,
  countLookaheadActivities,
  createEmptyLookaheadDay,
  getNextLookaheadDate,
  sortLookaheadDaysChronologically,
} from '@/entities/project/weeklyReport';

interface WeeklyLookaheadPlanEditorProps {
  days: readonly WeeklyReportLookaheadDay[];
  generalNotes: string;
  weekEndDate: string;
  weekStartDay: WeekStartDay;
  extendToSunday: boolean;
  onChangeDays: (nextDays: WeeklyReportLookaheadDay[]) => void;
  onChangeGeneralNotes: (notes: string) => void;
}

export function WeeklyLookaheadPlanEditor({
  days,
  generalNotes,
  weekEndDate,
  weekStartDay,
  extendToSunday,
  onChangeDays,
  onChangeGeneralNotes,
}: WeeklyLookaheadPlanEditorProps) {
  const [showGeneralNotes, setShowGeneralNotes] = useState(
    () => generalNotes.trim().length > 0
  );
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (generalNotes.trim().length > 0 && !showGeneralNotes) {
      setShowGeneralNotes(true);
    }
  }, [generalNotes, showGeneralNotes]);

  useEffect(() => {
    const key = pendingFocusKeyRef.current;
    if (!key) return;
    const el = inputRefs.current.get(key);
    if (el) {
      el.focus();
      pendingFocusKeyRef.current = null;
    }
  }, [days]);

  const counts = useMemo(() => countLookaheadActivities(days), [days]);

  const isOutOfOrder = useMemo(() => {
    if (days.length <= 1) return false;
    const sorted = sortLookaheadDaysChronologically(days);
    return sorted.some((d, idx) => d.id !== days[idx]?.id);
  }, [days]);

  const handleAddDay = () => {
    const suggestedDate = getNextLookaheadDate(
      days,
      weekEndDate,
      extendToSunday
    );
    const nextDay = createEmptyLookaheadDay(suggestedDate);
    pendingFocusKeyRef.current = `${nextDay.id}:0`;
    onChangeDays([...days, nextDay]);
  };

  const handleGenerateNextWeek = () => {
    const generated = buildNextWeekLookaheadDays(weekEndDate, {
      extendToSunday,
      weekStartDay,
      existingDays: days,
    });
    if (generated.length === 0) return;
    const merged = sortLookaheadDaysChronologically([...days, ...generated]);
    pendingFocusKeyRef.current = `${generated[0].id}:0`;
    onChangeDays(merged);
  };

  const handleSortByDate = () => {
    onChangeDays(sortLookaheadDaysChronologically(days));
  };

  const handleUpdateDayDate = (dayId: string, nextDate: string) => {
    onChangeDays(
      days.map((d) => (d.id === dayId ? { ...d, date: nextDate } : d))
    );
  };

  const handleRemoveDay = (dayId: string) => {
    onChangeDays(days.filter((d) => d.id !== dayId));
  };

  const handleUpdateActivity = (
    dayId: string,
    activityIdx: number,
    value: string
  ) => {
    onChangeDays(
      days.map((d) => {
        if (d.id !== dayId) return d;
        const nextActivities = [...d.activities];
        nextActivities[activityIdx] = value;
        return { ...d, activities: nextActivities };
      })
    );
  };

  const handleInsertActivity = (dayId: string, afterIdx?: number) => {
    let targetIdx = 0;
    const nextDays = days.map((d) => {
      if (d.id !== dayId) return d;
      const nextActivities = [...d.activities];
      if (
        typeof afterIdx === 'number' &&
        afterIdx >= 0 &&
        afterIdx < nextActivities.length
      ) {
        targetIdx = afterIdx + 1;
        nextActivities.splice(targetIdx, 0, '');
      } else {
        targetIdx = nextActivities.length;
        nextActivities.push('');
      }
      return { ...d, activities: nextActivities };
    });
    pendingFocusKeyRef.current = `${dayId}:${targetIdx}`;
    onChangeDays(nextDays);
  };

  const handleRemoveActivity = (dayId: string, activityIdx: number) => {
    let focusPrevious = false;
    const nextDays = days.map((d) => {
      if (d.id !== dayId) return d;
      if (d.activities.length <= 1) {
        return { ...d, activities: [''] };
      }
      focusPrevious = true;
      return {
        ...d,
        activities: d.activities.filter((_, idx) => idx !== activityIdx),
      };
    });
    if (focusPrevious) {
      pendingFocusKeyRef.current = `${dayId}:${Math.max(0, activityIdx - 1)}`;
    }
    onChangeDays(nextDays);
  };

  return (
    <div
      data-testid="lookahead-plan-editor"
      className="rounded-lg border border-slate-200 bg-slate-50/55 overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="w-4 h-4 text-sky-600 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                Next Week Plan / Lookahead (Per-Day Planned Activities)
              </span>
              {counts.activityCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700 tabular-nums">
                  {counts.dayCount} {counts.dayCount === 1 ? 'Day' : 'Days'} ·{' '}
                  {counts.activityCount}{' '}
                  {counts.activityCount === 1 ? 'Activity' : 'Activities'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Set each target date and list planned site activities (press Enter to add the next item)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isOutOfOrder && (
            <button
              type="button"
              onClick={handleSortByDate}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
              title="Sort planned days chronologically by date"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span>Sort by Date</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleGenerateNextWeek}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-sky-200 bg-white hover:bg-sky-50 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
            title="Auto-create daily slots for next week starting after this reporting period"
          >
            <CalendarPlus className="w-3 h-3" />
            <span>Generate Next Week</span>
          </button>
          <button
            type="button"
            onClick={handleAddDay}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Day</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-2.5 sm:p-3 space-y-2.5">
        {days.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/80 px-4 py-4 text-center space-y-2">
            <p className="text-xs text-slate-600">
              No per-day planned activities added yet. Pick a date and list the target works for each day of next week.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleAddDay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Planned Day</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateNextWeek}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-semibold cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Generate Next Week</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {days.map((day, dayIdx) => {
              const dayActivities = day.activities ?? [];
              const nonEmptyCount = dayActivities.filter(
                (a) => a.trim().length > 0
              ).length;
              const weekdayLabel = day.date.trim()
                ? formatDateWithWeekday(day.date)
                : 'Select a date';

              return (
                <div
                  key={day.id}
                  data-testid={`lookahead-day-${dayIdx}`}
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col"
                >
                  {/* Day Card Header */}
                  <div className="px-2.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <input
                        type="date"
                        aria-label={`Lookahead date for day ${dayIdx + 1}`}
                        value={day.date}
                        onChange={(e) =>
                          handleUpdateDayDate(day.id, e.target.value)
                        }
                        className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                      <span
                        data-testid={`lookahead-day-label-${dayIdx}`}
                        className="text-xs font-bold text-slate-800 truncate"
                      >
                        {weekdayLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 tabular-nums">
                        {nonEmptyCount} planned
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDay(day.id)}
                        aria-label={`Remove lookahead day ${dayIdx + 1}`}
                        title="Remove day"
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Planned Activities List */}
                  <div className="p-2.5 space-y-1.5 flex-1">
                    <ul className="space-y-1.5">
                      {dayActivities.map((activity, actIdx) => {
                        const refKey = `${day.id}:${actIdx}`;
                        const canRemoveRow =
                          dayActivities.length > 1 ||
                          activity.trim().length > 0;

                        return (
                          <li
                            key={refKey}
                            className="flex items-center gap-1.5 group"
                          >
                            <span className="w-5 text-right text-[11px] font-bold text-slate-400 tabular-nums shrink-0 select-none">
                              {actIdx + 1}.
                            </span>
                            <input
                              ref={(el) => {
                                if (el) {
                                  inputRefs.current.set(refKey, el);
                                } else {
                                  inputRefs.current.delete(refKey);
                                }
                              }}
                              type="text"
                              aria-label={`Planned activity ${actIdx + 1} for day ${dayIdx + 1}`}
                              value={activity}
                              onChange={(e) =>
                                handleUpdateActivity(
                                  day.id,
                                  actIdx,
                                  e.target.value
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleInsertActivity(day.id, actIdx);
                                } else if (
                                  e.key === 'Backspace' &&
                                  activity === '' &&
                                  day.activities.length > 1
                                ) {
                                  e.preventDefault();
                                  handleRemoveActivity(day.id, actIdx);
                                }
                              }}
                              placeholder={
                                actIdx === 0
                                  ? 'e.g. Excavate I-A1 anchor pit / Haul cement to site'
                                  : 'Add another planned activity...'
                              }
                              className="flex-1 min-w-0 h-8 rounded-md border border-slate-200 bg-slate-50/40 focus:bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none transition"
                            />
                            {canRemoveRow && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveActivity(day.id, actIdx)
                                }
                                aria-label={`Remove planned activity ${actIdx + 1} for day ${dayIdx + 1}`}
                                title="Remove activity"
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="pl-6 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleInsertActivity(day.id)}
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

        {/* Optional General Lookahead Notes (also preserves legacy free-text nextWeekPlan) */}
        {showGeneralNotes ? (
          <label className="block space-y-1 pt-0.5">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
              Additional Lookahead Notes (optional)
            </span>
            <textarea
              rows={2}
              value={generalNotes}
              onChange={(e) => onChangeGeneralNotes(e.target.value)}
              placeholder="Any overall lookahead reminders, weather contingencies, or coordination notes..."
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </label>
        ) : (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowGeneralNotes(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition cursor-pointer"
            >
              <StickyNote className="w-3 h-3" />
              <span>Add general lookahead note</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
