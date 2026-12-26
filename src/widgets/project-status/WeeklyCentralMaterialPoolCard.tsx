import { useEffect, useState } from 'react';
import { FileDown, Plus, Trash2, Warehouse } from 'lucide-react';
import type { WeeklyReportCentralMaterialPoolItem } from '@/entities/project/types';
import {
  countUniqueWeeklyMaterials,
  type CentralMaterialPoolBalance,
} from '@/entities/project/weeklyReport';

function PoolQtyInput({
  value,
  onCommit,
  ariaLabel,
  className,
}: {
  value: number;
  onCommit: (next: number) => void;
  ariaLabel?: string;
  className: string;
}) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(() => String(value));

  useEffect(() => {
    if (!focused) {
      setRaw(String(value));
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
        setRaw(String(clean));
      }}
      className={className}
    />
  );
}

interface WeeklyCentralMaterialPoolCardProps {
  pool: readonly WeeklyReportCentralMaterialPoolItem[];
  balances: readonly CentralMaterialPoolBalance[];
  onAddPoolItem: () => void;
  onAddStandardPool: () => void;
  onSyncFromInventory?: () => void;
  syncButtonLabel?: string;
  syncStatusBadge?: string;
  onUpdatePoolItem: (
    id: string,
    patch: Partial<WeeklyReportCentralMaterialPoolItem>
  ) => void;
  onRemovePoolItem: (id: string) => void;
}

export function WeeklyCentralMaterialPoolCard({
  pool,
  balances,
  onAddPoolItem,
  onAddStandardPool,
  onSyncFromInventory,
  syncButtonLabel = 'Pull Live Inventory',
  syncStatusBadge,
  onUpdatePoolItem,
  onRemovePoolItem,
}: WeeklyCentralMaterialPoolCardProps) {
  const balanceById = new Map(balances.map((b) => [b.poolItem.id, b]));
  const totalEstimatedRequired = pool.reduce(
    (sum, p) => sum + Math.max(0, Number(p.estimatedRequiredQty) || 0),
    0
  );
  const totalStockyardPool = pool.reduce(
    (sum, p) => sum + Math.max(0, Number(p.stockyardQty) || 0),
    0
  );
  const totalSitePool = balances.reduce((sum, b) => sum + b.totalSiteQty, 0);
  const totalAllocated = balances.reduce((sum, b) => sum + b.allocatedSiteQty, 0);
  const totalFree = balances.reduce((sum, b) => sum + b.freeSiteQty, 0);
  const uniquePoolCount = countUniqueWeeklyMaterials(pool);

  return (
    <div
      data-testid="central-material-pool"
      className="rounded-lg border border-sky-200/90 bg-sky-50/35 overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2 bg-sky-50/90 border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Warehouse className="w-4 h-4 text-sky-700 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Central Sitewide Material Source
              </h4>
              {uniquePoolCount > 0 && (
                <span
                  data-testid="central-pool-unique-count"
                  className="px-1.5 py-0.5 rounded bg-white border border-sky-200 text-[10px] font-bold text-sky-900 tabular-nums"
                >
                  {uniquePoolCount}{' '}
                  {uniquePoolCount === 1 ? 'Material' : 'Materials'}
                </span>
              )}
              {syncStatusBadge && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                  {syncStatusBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              Input total sitewide materials here (sand, gravel, cement, rebars) — foundations draw free unused on-site stock from this central pool
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onSyncFromInventory && (
            <button
              type="button"
              onClick={onSyncFromInventory}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-sky-200 bg-white hover:bg-sky-50 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
              title="Pull live quantities from the project's consolidated Materials Inventory into this report"
            >
              <FileDown className="w-3 h-3" />
              <span>{syncButtonLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddStandardPool}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
            title="Add Cement, Sand, Gravel, and Rebars to the central sitewide source"
          >
            <Plus className="w-3 h-3" />
            <span>Standard Source</span>
          </button>
          <button
            type="button"
            onClick={onAddPoolItem}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Sitewide Material</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {pool.length === 0 ? (
        <div className="p-4 text-center space-y-2 bg-white/70">
          <p className="text-xs text-slate-600">
            No central sitewide materials entered yet. Add your sitewide stock (e.g. Sand, Gravel, Cement, Rebars) so individual foundations can automatically pull unused on-site quantities.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onAddStandardPool}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Standard Sitewide Materials</span>
            </button>
            <button
              type="button"
              onClick={onAddPoolItem}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Material</span>
            </button>
            {onSyncFromInventory && (
              <button
                type="button"
                onClick={onSyncFromInventory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-semibold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{syncButtonLabel}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 sm:p-3 bg-white">
          {/* Mobile Cards */}
          <div className="md:hidden space-y-2">
            {pool.map((item, idx) => {
              const bal = balanceById.get(item.id);
              const allocated = bal?.allocatedSiteQty ?? 0;
              const free = bal?.freeSiteQty ?? item.siteQty;
              const over = bal?.overAllocatedQty ?? 0;
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                      Central Source #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-bold tabular-nums ${
                          over > 0
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : free > 0
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        {over > 0
                          ? `Over by ${over.toLocaleString()}`
                          : `${free.toLocaleString()} free`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemovePoolItem(item.id)}
                        aria-label={`Remove central material ${idx + 1}`}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      list="weekly-foundation-material-suggestions"
                      value={item.materialName}
                      onChange={(e) =>
                        onUpdatePoolItem(item.id, {
                          materialName: e.target.value,
                        })
                      }
                      placeholder="Material (e.g. Sand)"
                      className="col-span-2 h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={item.unit ?? ''}
                      onChange={(e) =>
                        onUpdatePoolItem(item.id, { unit: e.target.value })
                      }
                      placeholder="Unit"
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 text-center"
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        Est. Req
                      </span>
                      <PoolQtyInput
                        value={item.estimatedRequiredQty ?? 0}
                        onCommit={(next) =>
                          onUpdatePoolItem(item.id, {
                            estimatedRequiredQty: next,
                          })
                        }
                        className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-right tabular-nums"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        Stockyard
                      </span>
                      <PoolQtyInput
                        value={item.stockyardQty}
                        onCommit={(next) =>
                          onUpdatePoolItem(item.id, { stockyardQty: next })
                        }
                        className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-right tabular-nums"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-sky-700">
                        On-Site Pool
                      </span>
                      <PoolQtyInput
                        value={item.siteQty}
                        onCommit={(next) =>
                          onUpdatePoolItem(item.id, { siteQty: next })
                        }
                        className="w-full h-8 rounded-md border border-sky-300 bg-sky-50/40 px-2 text-xs font-bold text-sky-900 text-right tabular-nums"
                      />
                    </label>
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Allocated
                      </span>
                      <div className="h-8 rounded-md border border-slate-200 bg-slate-100/80 px-2 flex items-center justify-end text-xs font-semibold text-slate-700 tabular-nums">
                        {allocated.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10.5px] font-bold uppercase text-slate-500">
                  <th className="py-1.5 pl-2 pr-1 w-8 text-center">#</th>
                  <th className="py-1.5 px-1.5">Sitewide Material</th>
                  <th className="py-1.5 px-1.5 w-20 text-center">Unit</th>
                  <th className="py-1.5 px-1.5 w-28 text-right">
                    Est. Req Qty
                  </th>
                  <th className="py-1.5 px-1.5 w-28 text-right">
                    Stockyard Qty
                  </th>
                  <th className="py-1.5 px-1.5 w-32 text-right text-sky-800">
                    Total On-Site Qty
                  </th>
                  <th className="py-1.5 px-1.5 w-28 text-right">
                    Used by Pads
                  </th>
                  <th className="py-1.5 px-1.5 w-32 text-right">
                    Free / Unused
                  </th>
                  <th className="py-1.5 pr-2 w-9 text-center" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pool.map((item, idx) => {
                  const bal = balanceById.get(item.id);
                  const allocated = bal?.allocatedSiteQty ?? 0;
                  const free = bal?.freeSiteQty ?? item.siteQty;
                  const over = bal?.overAllocatedQty ?? 0;
                  const allocCount = bal?.allocationCount ?? 0;

                  return (
                    <tr
                      key={item.id}
                      data-testid={`central-pool-row-${idx}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-1.5 pl-2 pr-1 text-center font-bold text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          list="weekly-foundation-material-suggestions"
                          aria-label={`Central material name ${idx + 1}`}
                          value={item.materialName}
                          onChange={(e) =>
                            onUpdatePoolItem(item.id, {
                              materialName: e.target.value,
                            })
                          }
                          placeholder="e.g. Washed Sand, Crushed Gravel, Portland Cement"
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          aria-label={`Central material unit ${idx + 1}`}
                          value={item.unit ?? ''}
                          onChange={(e) =>
                            onUpdatePoolItem(item.id, { unit: e.target.value })
                          }
                          placeholder="bags"
                          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 text-center focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <PoolQtyInput
                          ariaLabel={`Central estimated required quantity ${idx + 1}`}
                          value={item.estimatedRequiredQty ?? 0}
                          onCommit={(next) =>
                            onUpdatePoolItem(item.id, {
                              estimatedRequiredQty: next,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right text-slate-800 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <PoolQtyInput
                          ariaLabel={`Central stockyard quantity ${idx + 1}`}
                          value={item.stockyardQty}
                          onCommit={(next) =>
                            onUpdatePoolItem(item.id, { stockyardQty: next })
                          }
                          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right text-slate-800 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <PoolQtyInput
                          ariaLabel={`Central total on-site quantity ${idx + 1}`}
                          value={item.siteQty}
                          onCommit={(next) =>
                            onUpdatePoolItem(item.id, { siteQty: next })
                          }
                          className="w-full rounded-md border border-sky-300 bg-sky-50/40 px-2 py-1.5 text-xs text-right font-bold text-sky-900 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right tabular-nums text-slate-700">
                        <span className="font-semibold">
                          {allocated.toLocaleString()}
                        </span>
                        {allocCount > 0 && (
                          <span className="block text-[10px] text-slate-400">
                            {allocCount} {allocCount === 1 ? 'pad' : 'pads'}
                          </span>
                        )}
                      </td>
                      <td className="px-1.5 py-1.5 text-right tabular-nums">
                        {over > 0 ? (
                          <span
                            title="Foundations are allocated more on-site quantity than available in this central source"
                            className="inline-flex items-center px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700"
                          >
                            Over -{over.toLocaleString()}
                          </span>
                        ) : (
                          <span
                            data-testid={`central-pool-free-${idx}`}
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold ${
                              free > 0
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-slate-100 border-slate-200 text-slate-500'
                            }`}
                          >
                            {free.toLocaleString()} {item.unit?.trim() || ''}
                          </span>
                        )}
                      </td>
                      <td className="pr-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onRemovePoolItem(item.id)}
                          aria-label={`Remove central material ${idx + 1}`}
                          title="Remove from central source"
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/90 text-[11px] font-bold text-slate-700">
                  <td
                    colSpan={3}
                    className="py-1.5 pl-2 pr-1.5 uppercase tracking-wider text-slate-500"
                  >
                    Central Pool Totals
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-slate-800 tabular-nums">
                    {totalEstimatedRequired.toLocaleString()}
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-slate-800 tabular-nums">
                    {totalStockyardPool.toLocaleString()}
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-sky-900 tabular-nums">
                    {totalSitePool.toLocaleString()}
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-slate-800 tabular-nums">
                    {totalAllocated.toLocaleString()}
                  </td>
                  <td className="py-1.5 px-1.5 text-right text-emerald-700 tabular-nums">
                    {totalFree.toLocaleString()} free
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
