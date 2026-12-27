import { useMemo, useState } from 'react';
import {
  ArrowRight,
  FileText,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeHaulerCreditLedgers,
  resolveHaulingRateConfig,
  type HaulingTripSummary,
} from '@/entities/project/haulingInventory';
import { resolveKnownHaulerNames } from '@/entities/project/manpowerPayroll';
import {
  buildUnifiedHaulingMaterialOptions,
  getLatestWeeklyReport,
  resolveProjectMaterialsTracking,
} from '@/entities/project/materialsTracking';
import {
  computeWeeklyMaterialDeliverySummary,
  countUniqueWeeklyMaterials,
  formatMaterialDeliveryPct,
} from '@/entities/project/weeklyReport';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore, type HaulingTripInput } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { UnifiedMaterialsBoard } from '@/widgets/materials/UnifiedMaterialsBoard';
import { HaulingRateConfigControl } from './HaulingRateConfigControl';
import { HaulingTripModal } from './HaulingTripModal';

type SubTab = 'inventory' | 'hauling_log';

function formatNum(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function HaulingInventoryView() {
  const project = useProjectStore((s) => s.project);
  const addHaulingTrip = useProjectStore((s) => s.addHaulingTrip);
  const replaceHaulingTrip = useProjectStore((s) => s.replaceHaulingTrip);
  const deleteHaulingLogs = useProjectStore((s) => s.deleteHaulingLogs);
  const setProjectMaterialsTracking = useProjectStore(
    (s) => s.setProjectMaterialsTracking
  );
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const setManpowerSubTab = useUiStore((s) => s.setManpowerSubTab);
  const setManpowerPaymentMode = useUiStore((s) => s.setManpowerPaymentMode);
  const setMaterialsReportOpen = useUiStore((s) => s.setMaterialsReportOpen);

  const [subTab, setSubTab] = useState<SubTab>('inventory');
  const [searchQuery, setSearchQuery] = useState('');

  // Trip modal state
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<HaulingTripSummary | null>(null);

  const tracking = useMemo(
    () => resolveProjectMaterialsTracking(project),
    [project]
  );

  const latestWeeklyReport = useMemo(
    () => getLatestWeeklyReport(project.weeklyReports),
    [project.weeklyReports]
  );

  const haulingMaterialOptions = useMemo(
    () => buildUnifiedHaulingMaterialOptions(project),
    [project]
  );

  const materialSummary = useMemo(
    () => computeWeeklyMaterialDeliverySummary(tracking.foundationItems),
    [tracking.foundationItems]
  );

  const centralPoolCount = useMemo(
    () => countUniqueWeeklyMaterials(tracking.centralPool),
    [tracking.centralPool]
  );

  const rateConfig = useMemo(
    () => resolveHaulingRateConfig(project),
    [project]
  );

  const {
    tripsNewestFirst,
    ledgers,
    totalHauledKg,
    totalCredits,
    totalEarnedPhp,
    totalBalanceDuePhp,
    totalActiveExcessKg,
  } = useMemo(
    () =>
      computeHaulerCreditLedgers(
        project.haulingLogs,
        project.haulerPayouts ?? [],
        haulingMaterialOptions,
        rateConfig
      ),
    [project.haulingLogs, project.haulerPayouts, haulingMaterialOptions, rateConfig]
  );

  const knownHaulers = useMemo(
    () => resolveKnownHaulerNames(project),
    [project]
  );

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tripsNewestFirst;
    return tripsNewestFirst.filter(
      (trip) =>
        trip.haulerName.toLowerCase().includes(q) ||
        trip.date.includes(q) ||
        trip.items.some((i) => (i.itemLabel ?? i.material).toLowerCase().includes(q))
    );
  }, [tripsNewestFirst, searchQuery]);

  const handleOpenNewTrip = () => {
    setEditingTrip(null);
    setTripModalOpen(true);
  };

  const handleEditTrip = (trip: HaulingTripSummary) => {
    setEditingTrip(trip);
    setTripModalOpen(true);
  };

  const handleSaveTrip = (trip: HaulingTripInput, editingItemIds?: string[]) => {
    if (editingItemIds && editingItemIds.length > 0) {
      replaceHaulingTrip(editingItemIds, trip);
    } else {
      addHaulingTrip(trip);
    }
  };

  const handleDeleteTrip = async (trip: HaulingTripSummary) => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Hauling Trip?',
      message: `Delete ${trip.haulerName} — Trip ${trip.tripNumber} (${formatDateWithWeekday(trip.date)})?`,
      detail: `${formatNum(trip.totalKg)} kg across ${trip.items.length} material item${trip.items.length === 1 ? '' : 's'} will be removed and hauler ${formatNum(rateConfig.creditBlockKg)} kg credits/carried excess will recalculate automatically.`,
      confirmLabel: 'Delete Trip',
    });
    if (ok) {
      deleteHaulingLogs(trip.items.map((i) => i.id));
    }
  };

  const handleOpenHaulerPayroll = () => {
    setActiveAppTab('manpower');
    setManpowerSubTab('payment');
    setManpowerPaymentMode('hauler');
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 space-y-4">
      {/* Top Action Header & KPI Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-sky-600" />
            <span>Materials Inventory &amp; Horse Hauling</span>
          </h2>
          <p className="text-xs text-slate-500">
            Unified Central Source &amp; Per-Foundation Tracking (synced with Weekly Report) · Hauling rate: ₱{rateConfig.ratePerBlockPhp.toLocaleString()} per completed {formatNum(rateConfig.creditBlockKg)} kg
          </p>
          <div className="mt-1.5">
            <HaulingRateConfigControl project={project} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMaterialsReportOpen(true, 'active')}
            className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-sky-600" />
            <span>Materials Report</span>
          </button>
          <button
            type="button"
            onClick={handleOpenHaulerPayroll}
            className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-sky-600" />
            <span>Hauler Payroll</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
          <button
            type="button"
            onClick={handleOpenNewTrip}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Log Hauling Trip</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Hauled
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatNum(totalHauledKg)} kg
          </div>
          <div className="text-[11px] text-slate-500">
            {tripsNewestFirst.length} trip{tripsNewestFirst.length === 1 ? '' : 's'} logged
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Hauler Credits Earned
          </div>
          <div className="text-lg font-extrabold text-emerald-900 mt-0.5">
            ₱{totalEarnedPhp.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-700">
            {totalCredits} × {formatNum(rateConfig.creditBlockKg)}kg · Due:{' '}
            {totalBalanceDuePhp < 0 ? '-' : ''}₱
            {Math.abs(totalBalanceDuePhp).toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
            Carried Excess Pool
          </div>
          <div className="text-lg font-extrabold text-amber-900 mt-0.5">
            {formatNum(totalActiveExcessKg)} kg
          </div>
          <div className="text-[11px] text-amber-700">
            Across {ledgers.length} active hauler{ledgers.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Unified Material Delivery
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
          </div>
          <div className="text-[11px] text-slate-500">
            {centralPoolCount} central · {materialSummary.itemCount} pad item
            {materialSummary.itemCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Sub-Navigation + Search/Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-xl p-2 shadow-2xs">
        <div className="grid grid-cols-2 sm:inline-flex rounded-lg bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('inventory')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
              subTab === 'inventory'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Inventory</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('hauling_log')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
              subTab === 'hauling_log'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Hauling ({tripsNewestFirst.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                subTab === 'inventory'
                  ? 'Filter materials or pads...'
                  : 'Search hauler, date, item...'
              }
              className="w-full min-h-9 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 1: UNIFIED MATERIALS INVENTORY ================= */}
      {subTab === 'inventory' && (
        <UnifiedMaterialsBoard
          foundations={project.foundations}
          pool={tracking.centralPool}
          items={tracking.foundationItems}
          searchQuery={searchQuery}
          syncStatusBadge={
            latestWeeklyReport
              ? `Synced with Week #${latestWeeklyReport.weekNumber}`
              : 'Authoritative Project Source'
          }
          onChange={({ pool, items }) =>
            setProjectMaterialsTracking({
              ...tracking,
              centralPool: pool,
              foundationItems: items,
            })
          }
        />
      )}

      {/* ================= SUB-TAB 2: HORSE HAULING LOG ================= */}
      {subTab === 'hauling_log' && (
        <div className="space-y-3">
          {filteredTrips.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
              <Truck className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                No hauling trips logged yet
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Log each horse hauler&apos;s Trip 1 or Trip 2 with material weight (kg) and quantity (pcs/bags). Credits of ₱{rateConfig.ratePerBlockPhp.toLocaleString()} unlock automatically per completed {formatNum(rateConfig.creditBlockKg)} kg, carrying any excess forward.
              </p>
              <button
                type="button"
                onClick={handleOpenNewTrip}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Log First Hauling Trip
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Cards (Hauling Trips) */}
              <div className="md:hidden space-y-2.5">
                {filteredTrips.map((trip) => (
                  <div
                    key={trip.tripKey}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">
                            {trip.haulerName}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                            Trip {trip.tripNumber}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateWithWeekday(trip.date)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditTrip(trip)}
                          aria-label={`Edit ${trip.haulerName} Trip ${trip.tripNumber}`}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrip(trip)}
                          aria-label={`Delete ${trip.haulerName} Trip ${trip.tripNumber}`}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Clean Mixed-Materials List */}
                    <div className="rounded-lg bg-slate-50 border border-slate-200 divide-y divide-slate-200/70">
                      {trip.items.map((item) => (
                        <div
                          key={item.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold text-slate-800 truncate">
                            {item.itemLabel || item.material}
                          </span>
                          <span className="text-slate-600 shrink-0 font-medium">
                            {formatNum(item.quantity)} {item.unitLabel} ·{' '}
                            <strong className="text-slate-900">{formatNum(item.totalKg)} kg</strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    {trip.remarks && (
                      <div className="text-[11px] text-slate-500">{trip.remarks}</div>
                    )}

                    {/* Trip Weight / Credit / Excess Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px]">
                      <span className="font-bold text-slate-800">
                        Total: {formatNum(trip.totalKg)} kg
                        {trip.priorExcessKg > 0 && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            (+{formatNum(trip.priorExcessKg)} prior)
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {trip.creditsEarned > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                            +{trip.creditsEarned} credit (₱{trip.payoutEarnedPhp.toLocaleString()})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                            ₱0 (below {formatNum(rateConfig.creditBlockKg)} kg)
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                          {formatNum(trip.excessAfterKg)} kg excess
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (Hauling Trips) */}
              <div className="hidden md:block rounded-xl border border-slate-200 bg-white shadow-2xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-bold w-32">Date</th>
                      <th className="px-3 py-2.5 font-bold w-40">Hauler</th>
                      <th className="px-2 py-2.5 font-bold text-center w-20">Trip</th>
                      <th className="px-3 py-2.5 font-bold">Materials Hauled (Qty &amp; kg)</th>
                      <th className="px-2 py-2.5 font-bold text-right w-24">Trip kg</th>
                      <th className="px-2 py-2.5 font-bold text-right w-24">Prior Excess</th>
                      <th className="px-2 py-2.5 font-bold text-right w-32">Credit ({formatNum(rateConfig.creditBlockKg)}kg)</th>
                      <th className="px-2 py-2.5 font-bold text-right w-28">New Excess</th>
                      <th className="px-2 py-2.5 text-right w-20">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTrips.map((trip) => (
                      <tr key={trip.tripKey} className="hover:bg-slate-50/70 align-top">
                        <td className="px-3 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                          {formatDateWithWeekday(trip.date)}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-900">
                          {trip.haulerName}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                            Trip {trip.tripNumber}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {trip.items.map((item) => (
                              <span
                                key={item.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-800"
                              >
                                <strong className="text-slate-900">
                                  {item.itemLabel || item.material}:
                                </strong>
                                <span>
                                  {formatNum(item.quantity)} {item.unitLabel}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold text-sky-800">
                                  {formatNum(item.totalKg)} kg
                                </span>
                              </span>
                            ))}
                          </div>
                          {trip.remarks && (
                            <div className="text-[10px] text-slate-500 mt-1">
                              {trip.remarks}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                          {formatNum(trip.totalKg)} kg
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-500 whitespace-nowrap">
                          {formatNum(trip.priorExcessKg)} kg
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap">
                          {trip.creditsEarned > 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                              {trip.creditsEarned} × ₱{rateConfig.ratePerBlockPhp.toLocaleString()}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                            {formatNum(trip.excessAfterKg)} kg
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditTrip(trip)}
                              aria-label={`Edit ${trip.haulerName} Trip ${trip.tripNumber}`}
                              className="p-1.5 rounded text-slate-500 hover:text-sky-700 hover:bg-sky-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTrip(trip)}
                              aria-label={`Delete ${trip.haulerName} Trip ${trip.tripNumber}`}
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      <HaulingTripModal
        open={tripModalOpen}
        project={project}
        editingTrip={editingTrip}
        knownHaulers={knownHaulers}
        onClose={() => setTripModalOpen(false)}
        onSave={handleSaveTrip}
      />
    </div>
  );
}
