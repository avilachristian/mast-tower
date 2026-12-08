import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AlertTriangle, FileDown, Plus, X } from 'lucide-react';
import { formatDateWithWeekday } from '@/shared/lib/dateUtils';
import type {
  FoundationRecord,
  WeeklyReportDelayCategory,
  WeeklyReportDelayItem,
} from '@/entities/project/types';
import type { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  WEEKLY_DELAY_CATEGORY_OPTIONS,
  createEmptyWeeklyDelay,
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

function AutoGrowDelayTextarea({
  textareaRef,
  value,
  onChange,
  ariaLabel,
  placeholder,
}: {
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  value: string;
  onChange: (nextValue: string) => void;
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
      placeholder={placeholder}
      className="w-full min-w-0 resize-none overflow-hidden rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none transition break-words"
    />
  );
}

interface WeeklyDelaysEditorProps {
  delayItems: readonly WeeklyReportDelayItem[];
  weekStartDate: string;
  weekEndDate: string;
  matchingDailyLogDelayCount: number;
  foundations: readonly FoundationRecord[];
  isVerticalMast: boolean;
  verticalMastOverview: VerticalMastOverviewData | null;
  locationOptions: ReadonlySet<string>;
  onChangeDelayItems: (next: WeeklyReportDelayItem[]) => void;
  onImportDelaysFromDailyLogs: () => void;
}

export function WeeklyDelaysEditor({
  delayItems,
  weekStartDate,
  weekEndDate,
  matchingDailyLogDelayCount,
  foundations,
  isVerticalMast,
  verticalMastOverview,
  locationOptions,
  onChangeDelayItems,
  onImportDelaysFromDailyLogs,
}: WeeklyDelaysEditorProps) {
  const inputRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const pendingFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    const id = pendingFocusIdRef.current;
    if (!id) return;
    const el = inputRefs.current.get(id);
    if (el) {
      el.focus();
      pendingFocusIdRef.current = null;
    }
  }, [delayItems]);

  const filledCount = useMemo(
    () =>
      delayItems.filter(
        (d) =>
          (d.description ?? '').trim().length > 0 ||
          (d.impact ?? '').trim().length > 0 ||
          (d.mitigation ?? '').trim().length > 0
      ).length,
    [delayItems]
  );

  const handleAddDelay = () => {
    const defaultDate = weekEndDate || weekStartDate || '';
    const created = createEmptyWeeklyDelay(defaultDate, '', 'Weather');
    pendingFocusIdRef.current = created.id;
    onChangeDelayItems([...delayItems, created]);
  };

  const handleUpdateDelay = (
    id: string,
    patch: Partial<WeeklyReportDelayItem>
  ) => {
    onChangeDelayItems(
      delayItems.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveDelay = (id: string) => {
    onChangeDelayItems(delayItems.filter((item) => item.id !== id));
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
      <div className="px-3.5 sm:px-4 py-2.5 border-b border-amber-200/80 bg-amber-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                2B. Project Delays &amp; Constraints (For Management)
              </h3>
              {filledCount > 0 && (
                <span
                  data-testid="weekly-delays-summary-badge"
                  className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 tabular-nums"
                >
                  {filledCount} {filledCount === 1 ? 'Delay' : 'Delays'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              Log weather, material, logistics, manpower, equipment, or approval constraints delaying implementation this week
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
            onClick={handleAddDelay}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Delay</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 sm:p-4 space-y-2.5 min-w-0">
        {delayItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-amber-200 bg-amber-50/35 px-4 py-4 text-center space-y-2">
            <p className="text-xs text-slate-600">
              No implementation delays recorded for this week. Add any factors holding back progress so management can review schedule impacts and recovery actions.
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
                onClick={handleAddDelay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Project Delay</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {delayItems.map((item, idx) => {
              const category = resolveWeeklyDelayCategory(item.category);
              return (
                <li
                  key={item.id}
                  data-testid={`weekly-delay-item-${idx}`}
                  className="rounded-lg border border-amber-200/80 bg-amber-50/25 p-2.5 sm:p-3 space-y-2 min-w-0"
                >
                  {/* Row 1: Delay / Bottleneck Description + Remove */}
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="w-5 pt-1.5 text-right text-[11px] font-bold text-amber-700 tabular-nums shrink-0 select-none">
                      {idx + 1}.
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
                        ariaLabel={`Delay ${idx + 1} description`}
                        value={item.description}
                        onChange={(nextVal) =>
                          handleUpdateDelay(item.id, { description: nextVal })
                        }
                        placeholder="Describe what delayed implementation this week (e.g., Heavy monsoon rain halted excavation and hauling along access trail)..."
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDelay(item.id)}
                      aria-label={`Remove delay ${idx + 1}`}
                      title="Remove delay"
                      className="mt-1 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Row 2: Date, Cause Category, Affected Area */}
                  <div className="pl-7 grid grid-cols-1 sm:grid-cols-12 gap-1.5 min-w-0">
                    <div className="sm:col-span-4 min-w-0">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Date{item.date ? ` (${formatDateWithWeekday(item.date).split(',')[0]})` : ''}
                        </span>
                        <input
                          type="date"
                          aria-label={`Delay ${idx + 1} date`}
                          value={item.date ?? ''}
                          onChange={(e) =>
                            handleUpdateDelay(item.id, { date: e.target.value })
                          }
                          className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 focus:border-amber-500 focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="sm:col-span-4 min-w-0">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Delay Cause / Category
                        </span>
                        <select
                          aria-label={`Delay ${idx + 1} category`}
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
                          {WEEKLY_DELAY_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="sm:col-span-4 min-w-0">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Affected Area
                        </span>
                        <select
                          aria-label={`Delay ${idx + 1} affected area`}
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

                  {/* Row 3: Schedule Impact & Mitigation / Management Action */}
                  <div className="pl-7 grid grid-cols-1 sm:grid-cols-12 gap-1.5 min-w-0">
                    <div className="sm:col-span-6 min-w-0">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          Impact on Schedule / Work
                        </span>
                        <input
                          type="text"
                          aria-label={`Delay ${idx + 1} impact`}
                          value={item.impact ?? ''}
                          onChange={(e) =>
                            handleUpdateDelay(item.id, {
                              impact: e.target.value,
                            })
                          }
                          placeholder="e.g., 1.5 days lost; PF-0 concrete pouring moved to Thursday"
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
                          aria-label={`Delay ${idx + 1} mitigation`}
                          value={item.mitigation ?? ''}
                          onChange={(e) =>
                            handleUpdateDelay(item.id, {
                              mitigation: e.target.value,
                            })
                          }
                          placeholder="e.g., Installed tarpaulin shelter; extended weekend crew shift"
                          className="w-full min-w-0 h-8 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
