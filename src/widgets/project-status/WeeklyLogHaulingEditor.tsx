import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Copy, Plus, Trash2, Trees } from 'lucide-react';
import type {
  FoundationRecord,
  WeeklyReportLogHaulingItem,
} from '@/entities/project/types';
import {
  WEEKLY_LOG_HAULING_UNIT_OPTIONS,
  computeLogHaulingPct,
  computeLogRemainingOnSiteQty,
  computeWeeklyLogHaulingSummary,
  createEmptyWeeklyLogHaulingItem,
  formatMaterialDeliveryPct,
} from '@/entities/project/weeklyReport';

function LogQtyInput({
  value,
  onCommit,
  ariaLabel,
  className,
}: {
  value: number;
  onCommit: (next: number) => void;
  ariaLabel: string;
  className: string;
}) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(() => (value ? String(value) : ''));

  useEffect(() => {
    if (!focused) {
      setRaw(value ? String(value) : '');
    }
  }, [value, focused]);

  return (
    <input
      type="number"
      min={0}
      step="any"
      aria-label={ariaLabel}
      value={raw}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const next = e.target.value;
        setRaw(next);
        if (next.trim() === '') {
          onCommit(0);
          return;
        }
        if (next.endsWith('.')) return;
        const n = Number(next);
        if (Number.isFinite(n)) onCommit(Math.max(0, n));
      }}
      onBlur={() => {
        setFocused(false);
        const n = Number(raw);
        const clean = raw.trim() !== '' && Number.isFinite(n) ? Math.max(0, n) : 0;
        onCommit(clean);
        setRaw(clean ? String(clean) : '');
      }}
      placeholder="0"
      className={className}
    />
  );
}

const LOG_AREA_PRESETS = [
  'Access Trail',
  'Clearing Perimeter',
  'Guy Anchor Corridor',
  'Tower Pad Clearing',
] as const;

interface WeeklyLogHaulingEditorProps {
  items: readonly WeeklyReportLogHaulingItem[];
  notes: string;
  showOnPrint: boolean;
  foundations: readonly FoundationRecord[];
  precedingWeekNumber?: number | null;
  onChangeItems: (next: WeeklyReportLogHaulingItem[]) => void;
  onChangeNotes: (notes: string) => void;
  onChangeShowOnPrint: (show: boolean) => void;
  onCopyFromPrecedingWeek?: () => void;
}

export function WeeklyLogHaulingEditor({
  items,
  notes,
  showOnPrint,
  foundations,
  precedingWeekNumber,
  onChangeItems,
  onChangeNotes,
  onChangeShowOnPrint,
  onCopyFromPrecedingWeek,
}: WeeklyLogHaulingEditorProps) {
  const summary = useMemo(() => computeWeeklyLogHaulingSummary(items), [items]);

  const knownLocations = useMemo(() => {
    const set = new Set<string>(LOG_AREA_PRESETS);
    for (const f of foundations) {
      set.add(f.id);
    }
    return set;
  }, [foundations]);

  const handleAddRow = (presetDescription = '', presetLocation = '') => {
    onChangeItems([
      ...items,
      createEmptyWeeklyLogHaulingItem(presetDescription, 'logs', presetLocation),
    ]);
  };

  const handleUpdateRow = (
    id: string,
    patch: Partial<WeeklyReportLogHaulingItem>
  ) => {
    onChangeItems(
      items.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveRow = (id: string) => {
    onChangeItems(items.filter((row) => row.id !== id));
  };

  const renderLocationOptions = (currentLocation?: string) => (
    <>
      <option value="">Site Wide</option>
      {currentLocation && !knownLocations.has(currentLocation) && (
        <option value={currentLocation}>{currentLocation}</option>
      )}
      <optgroup label="Clearing Zones">
        {LOG_AREA_PRESETS.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </optgroup>
      {foundations.length > 0 && (
        <optgroup label="Foundation Areas">
          {foundations.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );

  return (
    <section
      data-testid="weekly-section-panel-log-hauling"
      className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden min-w-0"
    >
      <datalist id="weekly-log-hauling-suggestions">
        <option value="Assorted Felled Logs" />
        <option value="Hardwood Logs" />
        <option value="Large Timber Logs" />
        <option value="Cleared Site Logs" />
        <option value="Softwood / Palm Logs" />
        <option value="Cut Timber / Poles" />
      </datalist>

      {/* Section Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <Trees className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                4. Log Hauling Progress (Felled Logs: Site → Stockyard)
              </h3>
              {summary.itemCount > 0 && (
                <span
                  data-testid="log-hauling-header-pct"
                  className="text-[11px] font-bold text-emerald-800 tabular-nums"
                >
                  · {formatMaterialDeliveryPct(summary.overallHaulingPct)} Hauled
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              Track felled logs cleared on site and hauled out to the stockyard — only hauling progress % and remarks print on the weekly PDF
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {precedingWeekNumber && onCopyFromPrecedingWeek && (
            <button
              type="button"
              data-testid="copy-preceding-log-hauling-btn"
              onClick={onCopyFromPrecedingWeek}
              title={`Copy felled log hauling items from Week #${precedingWeekNumber}`}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-emerald-200 bg-white hover:bg-emerald-50 text-[11px] font-semibold text-emerald-800 transition cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy from Week #{precedingWeekNumber}</span>
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showOnPrint}
              onChange={(e) => onChangeShowOnPrint(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
            <span>Show on PDF Print</span>
          </label>
          <button
            type="button"
            data-testid="add-log-hauling-row-btn"
            onClick={() => handleAddRow()}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Log Batch</span>
          </button>
        </div>
      </div>

      <div className="p-3 sm:p-4 space-y-3.5 min-w-0">
        {/* Flow & KPI Strip */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
            <span className="text-slate-900 font-bold">Felled Logs on Site</span>
            <ArrowRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="text-emerald-800 font-bold">Hauled to Stockyard</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
            <span className="text-slate-600">
              Felled on Site:{' '}
              <strong
                data-testid="log-hauling-total-felled"
                className="text-slate-900"
              >
                {summary.totalFelledSiteQty.toLocaleString()}
              </strong>
            </span>
            <span className="text-slate-600">
              Hauled to Stockyard:{' '}
              <strong
                data-testid="log-hauling-total-hauled"
                className="text-emerald-800"
              >
                {summary.totalHauledToStockyardQty.toLocaleString()}
              </strong>
            </span>
            <span className="text-slate-600">
              Remaining on Site:{' '}
              <strong
                data-testid="log-hauling-total-remaining"
                className="text-amber-800"
              >
                {summary.totalRemainingOnSiteQty.toLocaleString()}
              </strong>
            </span>
            <span
              data-testid="log-hauling-overall-pct"
              className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold"
            >
              {formatMaterialDeliveryPct(summary.overallHaulingPct)}
            </span>
          </div>
        </div>

        {/* Empty State or Rows */}
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-2.5">
            <Trees className="w-6 h-6 text-emerald-600/80 mx-auto" />
            <div className="text-xs font-semibold text-slate-800">
              No felled log hauling entries recorded for this week yet
            </div>
            <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
              Add felled log batches from clearing areas or foundation pads and update how many have been hauled from site to the stockyard.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleAddRow('Assorted Felled Logs', '')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Site-Wide Log Batch</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleAddRow(
                    'Felled Clearing Logs',
                    foundations[0]?.id ?? 'Access Trail'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Add {foundations[0]?.id ? `${foundations[0].id} Clearing Logs` : 'Access Trail Logs'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 min-w-0">
            {/* Mobile Stacked Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {items.map((item, idx) => {
                const pct = computeLogHaulingPct(
                  item.felledSiteQty,
                  item.hauledToStockyardQty
                );
                const remaining = computeLogRemainingOnSiteQty(
                  item.felledSiteQty,
                  item.hauledToStockyardQty
                );
                const pctColor =
                  pct >= 100
                    ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    : pct >= 50
                      ? 'text-sky-800 bg-sky-50 border-sky-200'
                      : 'text-amber-800 bg-amber-50 border-amber-200';
                return (
                  <div
                    key={item.id}
                    data-testid={`log-hauling-mobile-row-${idx}`}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                        Log Batch #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-bold tabular-nums ${pctColor}`}
                        >
                          {formatMaterialDeliveryPct(pct)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(item.id)}
                          aria-label={`Remove log batch ${idx + 1}`}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Source Area
                        </span>
                        <select
                          aria-label={`Log batch ${idx + 1} source area`}
                          value={item.location ?? ''}
                          onChange={(e) =>
                            handleUpdateRow(item.id, {
                              location: e.target.value || undefined,
                            })
                          }
                          className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          {renderLocationOptions(item.location)}
                        </select>
                      </label>

                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Unit
                        </span>
                        <select
                          aria-label={`Log batch ${idx + 1} unit`}
                          value={item.unit || 'logs'}
                          onChange={(e) =>
                            handleUpdateRow(item.id, { unit: e.target.value })
                          }
                          className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          {!WEEKLY_LOG_HAULING_UNIT_OPTIONS.includes(
                            item.unit || 'logs'
                          ) && (
                            <option value={item.unit || 'logs'}>
                              {item.unit}
                            </option>
                          )}
                          {WEEKLY_LOG_HAULING_UNIT_OPTIONS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Felled Logs / Batch Description
                      </span>
                      <input
                        type="text"
                        list="weekly-log-hauling-suggestions"
                        aria-label={`Log batch ${idx + 1} description`}
                        value={item.logDescription}
                        onChange={(e) =>
                          handleUpdateRow(item.id, {
                            logDescription: e.target.value,
                          })
                        }
                        placeholder="e.g. Assorted Felled Logs, Hardwood Logs"
                        className="w-full h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-2 items-end">
                      <label className="block space-y-0.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Felled (Site)
                        </span>
                        <LogQtyInput
                          ariaLabel={`Log batch ${idx + 1} felled on site`}
                          value={item.felledSiteQty}
                          onCommit={(val) =>
                            handleUpdateRow(item.id, {
                              felledSiteQty: val,
                            })
                          }
                          className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                      </label>

                      <label className="block space-y-0.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          Hauled (Yard)
                        </span>
                        <LogQtyInput
                          ariaLabel={`Log batch ${idx + 1} hauled to stockyard`}
                          value={item.hauledToStockyardQty}
                          onCommit={(val) =>
                            handleUpdateRow(item.id, {
                              hauledToStockyardQty: val,
                            })
                          }
                          className="w-full h-8 rounded-md border border-emerald-300 bg-white px-2 text-xs font-semibold text-emerald-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                      </label>

                      <div className="space-y-0.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          Remaining
                        </span>
                        <div className="h-8 rounded-md border border-slate-200 bg-slate-100 px-2 flex items-center text-xs font-bold text-slate-800 tabular-nums">
                          {remaining.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Remarks
                      </span>
                      <input
                        type="text"
                        aria-label={`Log batch ${idx + 1} remarks`}
                        value={item.remarks ?? ''}
                        onChange={(e) =>
                          handleUpdateRow(item.id, { remarks: e.target.value })
                        }
                        placeholder="Hauling crew, trail condition, or stockyard stacking notes..."
                        className="w-full h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                      />
                    </label>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table (md+) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-2 px-2 w-8 text-center">#</th>
                    <th className="py-2 px-2 w-36">Source Area</th>
                    <th className="py-2 px-2 min-w-[180px]">
                      Felled Logs / Description
                    </th>
                    <th className="py-2 px-2 w-20">Unit</th>
                    <th className="py-2 px-2 w-24 text-right">
                      Felled (Site)
                    </th>
                    <th className="py-2 px-2 w-28 text-right text-emerald-800">
                      Hauled (Yard)
                    </th>
                    <th className="py-2 px-2 w-24 text-right text-amber-800">
                      Remaining
                    </th>
                    <th className="py-2 px-2 w-32 text-center">Progress</th>
                    <th className="py-2 px-2 min-w-[150px]">Remarks</th>
                    <th className="py-2 px-1.5 w-9 text-center" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {items.map((item, idx) => {
                    const pct = computeLogHaulingPct(
                      item.felledSiteQty,
                      item.hauledToStockyardQty
                    );
                    const remaining = computeLogRemainingOnSiteQty(
                      item.felledSiteQty,
                      item.hauledToStockyardQty
                    );
                    const barWidth = Math.min(100, Math.max(0, pct));
                    const barColor =
                      pct >= 100
                        ? 'bg-emerald-600'
                        : pct >= 50
                          ? 'bg-sky-600'
                          : 'bg-amber-500';
                    return (
                      <tr
                        key={item.id}
                        data-testid={`log-hauling-row-${idx}`}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-1.5 px-2 text-center font-bold text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-1.5">
                          <select
                            aria-label={`Log batch ${idx + 1} source area`}
                            value={item.location ?? ''}
                            onChange={(e) =>
                              handleUpdateRow(item.id, {
                                location: e.target.value || undefined,
                              })
                            }
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-[11.5px] font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                          >
                            {renderLocationOptions(item.location)}
                          </select>
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            list="weekly-log-hauling-suggestions"
                            aria-label={`Log batch ${idx + 1} description`}
                            value={item.logDescription}
                            onChange={(e) =>
                              handleUpdateRow(item.id, {
                                logDescription: e.target.value,
                              })
                            }
                            placeholder="e.g. Assorted Felled Logs, Hardwood Logs"
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <select
                            aria-label={`Log batch ${idx + 1} unit`}
                            value={item.unit || 'logs'}
                            onChange={(e) =>
                              handleUpdateRow(item.id, { unit: e.target.value })
                            }
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-1.5 text-[11.5px] font-semibold text-slate-700 focus:border-emerald-600 focus:outline-none"
                          >
                            {!WEEKLY_LOG_HAULING_UNIT_OPTIONS.includes(
                              item.unit || 'logs'
                            ) && (
                              <option value={item.unit || 'logs'}>
                                {item.unit}
                              </option>
                            )}
                            {WEEKLY_LOG_HAULING_UNIT_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-1.5">
                          <LogQtyInput
                            ariaLabel={`Log batch ${idx + 1} felled on site`}
                            value={item.felledSiteQty}
                            onCommit={(val) =>
                              handleUpdateRow(item.id, {
                                felledSiteQty: val,
                              })
                            }
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-right text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-1.5">
                          <LogQtyInput
                            ariaLabel={`Log batch ${idx + 1} hauled to stockyard`}
                            value={item.hauledToStockyardQty}
                            onCommit={(val) =>
                              handleUpdateRow(item.id, {
                                hauledToStockyardQty: val,
                              })
                            }
                            className="w-full h-8 rounded-md border border-emerald-200 bg-emerald-50/30 px-2 text-right text-xs font-bold text-emerald-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right font-semibold text-slate-700 tabular-nums">
                          {remaining.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{ width: `${barWidth}%` }}
                              />
                            </div>
                            <span className="w-10 text-right text-[11px] font-bold text-slate-900 tabular-nums">
                              {formatMaterialDeliveryPct(pct)}
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5">
                          <input
                            type="text"
                            aria-label={`Log batch ${idx + 1} remarks`}
                            value={item.remarks ?? ''}
                            onChange={(e) =>
                              handleUpdateRow(item.id, {
                                remarks: e.target.value,
                              })
                            }
                            placeholder="Hauling notes..."
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(item.id)}
                            aria-label={`Remove log batch ${idx + 1}`}
                            title="Remove log batch"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50/90 font-bold text-slate-900">
                    <td
                      colSpan={4}
                      className="py-2 px-2 text-[11px] uppercase tracking-wider text-slate-600"
                    >
                      Total Log Hauling ({summary.itemCount}{' '}
                      {summary.itemCount === 1 ? 'Batch' : 'Batches'})
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      {summary.totalFelledSiteQty.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-right text-emerald-800 tabular-nums">
                      {summary.totalHauledToStockyardQty.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-right text-amber-800 tabular-nums">
                      {summary.totalRemainingOnSiteQty.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold tabular-nums">
                        {formatMaterialDeliveryPct(summary.overallHaulingPct)}
                      </span>
                    </td>
                    <td
                      colSpan={2}
                      className="py-2 px-2 text-[10.5px] font-medium text-slate-500"
                    >
                      Auto: Hauled ÷ Felled on Site
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Log Hauling Notes */}
        <div className="pt-3 border-t border-slate-200">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
              Log Hauling Notes / Remarks (optional — shown on PDF print)
            </span>
            <textarea
              rows={2}
              aria-label="Log hauling notes"
              value={notes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder="Add log hauling schedule, trail clearance updates, stockyard stacking status, or equipment notes..."
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
