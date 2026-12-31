import { useMemo, useState } from 'react';
import {
  FileText,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import { computeEquipmentToolsSummary } from '@/entities/project/equipmentTools';
import {
  groupHaulingLogsByTrip,
  type GroupedHaulingTrip,
} from '@/entities/project/haulingInventory';
import { resolveKnownHaulerNames } from '@/entities/project/manpowerPayroll';
import {
  getLatestWeeklyReport,
  resolveProjectMaterialsTracking,
} from '@/entities/project/materialsTracking';
import {
  computeWeeklyMaterialDeliverySummary,
  countUniqueWeeklyMaterials,
  formatMaterialDeliveryPct,
} from '@/entities/project/weeklyReport';
import { isProjectModuleEnabled } from '@/entities/project/projectModules';
import { canAccess } from '@/shared/api/access';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore, type HaulingTripInput } from '@/shared/state/projectStore';
import { useUiStore, type HaulingInventorySubTab } from '@/shared/state/uiStore';
import { UnifiedMaterialsBoard } from '@/widgets/materials/UnifiedMaterialsBoard';
import { EquipmentToolsPanel } from './EquipmentToolsPanel';
import { HaulingTripModal } from './HaulingTripModal';

function formatNum(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString()
    : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function HaulingInventoryView({
  initialSubTab,
}: {
  initialSubTab?: HaulingInventorySubTab;
}) {
  const project = useProjectStore((s) => s.project);
  const addHaulingTrip = useProjectStore((s) => s.addHaulingTrip);
  const replaceHaulingTrip = useProjectStore((s) => s.replaceHaulingTrip);
  const deleteHaulingLogs = useProjectStore((s) => s.deleteHaulingLogs);
  const setProjectMaterialsTracking = useProjectStore(
    (s) => s.setProjectMaterialsTracking
  );
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);
  const authUser = useAuthStore((s) => s.user);
  const moduleInventoryEnabled = isProjectModuleEnabled(
    project,
    'inventory_materials'
  );
  const moduleHaulingEnabled = isProjectModuleEnabled(project, 'hauling');
  const canMaterials =
    moduleInventoryEnabled &&
    (!authUser || canAccess(authUser, 'materials_inventory'));
  const canHauling =
    moduleHaulingEnabled && (!authUser || canAccess(authUser, 'hauling'));
  const canEquipment =
    moduleInventoryEnabled &&
    (!authUser || canAccess(authUser, 'equipment_inventory'));

  const storeSubTab = useUiStore((s) => s.haulingInventorySubTab);
  const requestedSubTab = initialSubTab ?? storeSubTab;
  const subTab: HaulingInventorySubTab =
    requestedSubTab === 'materials' && canMaterials
      ? 'materials'
      : requestedSubTab === 'hauling' && canHauling
        ? 'hauling'
        : requestedSubTab === 'equipment' && canEquipment
          ? 'equipment'
          : canMaterials
            ? 'materials'
            : canHauling
              ? 'hauling'
              : 'equipment';
  const setSubTab = useUiStore((s) => s.setHaulingInventorySubTab);
  const setMaterialsReportOpen = useUiStore((s) => s.setMaterialsReportOpen);
  const setHaulingReportOpen = useUiStore((s) => s.setHaulingReportOpen);
  const setEquipmentReportOpen = useUiStore((s) => s.setEquipmentReportOpen);

  const [searchQuery, setSearchQuery] = useState('');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<GroupedHaulingTrip | null>(null);

  const tracking = useMemo(
    () => resolveProjectMaterialsTracking(project),
    [project]
  );

  const latestWeeklyReport = useMemo(
    () => getLatestWeeklyReport(project.weeklyReports),
    [project.weeklyReports]
  );

  const materialSummary = useMemo(
    () => computeWeeklyMaterialDeliverySummary(tracking.foundationItems),
    [tracking.foundationItems]
  );

  const centralPoolCount = useMemo(
    () => countUniqueWeeklyMaterials(tracking.centralPool),
    [tracking.centralPool]
  );

  const equipmentSummary = useMemo(
    () => computeEquipmentToolsSummary(project.equipmentTools ?? []),
    [project.equipmentTools]
  );

  const tripsNewestFirst = useMemo(
    () => groupHaulingLogsByTrip(project.haulingLogs, 'desc'),
    [project.haulingLogs]
  );

  const haulingSummary = useMemo(() => {
    const totalHauledKg = Number(
      tripsNewestFirst.reduce((sum, trip) => sum + trip.totalKg, 0).toFixed(2)
    );
    const activeHaulers = new Set(
      tripsNewestFirst.map((t) => t.haulerName.trim().toLowerCase()).filter(Boolean)
    ).size;
    return {
      totalHauledKg,
      tripCount: tripsNewestFirst.length,
      activeHaulers,
    };
  }, [tripsNewestFirst]);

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

  const handleEditTrip = (trip: GroupedHaulingTrip) => {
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

  const handleDeleteTrip = async (trip: GroupedHaulingTrip) => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Hauling Trip?',
      message: `Delete ${trip.haulerName} — Trip ${trip.tripNumber} (${formatDateWithWeekday(trip.date)})?`,
      detail: `${formatNum(trip.totalKg)} kg across ${trip.items.length} material item${trip.items.length === 1 ? '' : 's'} will be removed from the hauling log.`,
      confirmLabel: 'Delete Trip',
    });
    if (ok) {
      deleteHaulingLogs(trip.items.map((i) => i.id));
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
      {/* Clean Header Bar */}
      <div className="border border-stone-300 bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
            Site Logistics &amp; Asset Tracking
          </div>
          <h2 className="text-base sm:text-lg font-bold text-neutral-950 flex items-center gap-2 mt-0.5">
            <Warehouse className="w-5 h-5 text-neutral-900 shrink-0" />
            <span>
              {moduleHaulingEnabled
                ? 'Materials, Hauling & Equipment Inventory'
                : 'Materials & Equipment Inventory'}
            </span>
          </h2>
          <p className="text-xs text-neutral-600 mt-0.5">
            {moduleHaulingEnabled
              ? 'Central sitewide pool synced with Weekly Reports, individual allocations, hauling weights, and company tools.'
              : 'Central sitewide materials pool synced with Weekly Reports and company tools & equipment.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (subTab === 'hauling') {
                setHaulingReportOpen(true);
              } else if (subTab === 'equipment') {
                setEquipmentReportOpen(true);
              } else {
                setMaterialsReportOpen(true, 'active');
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>
              {subTab === 'hauling'
                ? 'Hauling Report'
                : subTab === 'equipment'
                  ? 'Equipment Report'
                  : 'Materials Report'}
            </span>
          </button>

          {canHauling && (
            <button
              type="button"
              onClick={handleOpenNewTrip}
              className="inline-flex items-center justify-center gap-1.5 min-h-9 px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Log Hauling Trip</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Sub-Navigation + Integrated Filter */}
      <div className="border border-stone-300 bg-[#F2F0EA] p-2 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Inventory and hauling sections"
          className="flex flex-wrap sm:inline-flex gap-1"
        >
          {canMaterials && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'materials'}
              onClick={() => setSubTab('materials')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition cursor-pointer ${
                subTab === 'materials'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>Materials</span>
              <span
                className={`hidden sm:inline px-1.5 py-0.2 text-[10px] tabular-nums ${
                  subTab === 'materials'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-100 text-neutral-700'
                }`}
              >
                {centralPoolCount}
              </span>
            </button>
          )}

          {canHauling && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'hauling'}
              onClick={() => setSubTab('hauling')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition cursor-pointer ${
                subTab === 'hauling'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
              }`}
            >
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>Hauling</span>
              <span
                className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                  subTab === 'hauling'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-100 text-neutral-700'
                }`}
              >
                {haulingSummary.tripCount}
              </span>
            </button>
          )}

          {canEquipment && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'equipment'}
              onClick={() => setSubTab('equipment')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition cursor-pointer ${
                subTab === 'equipment'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>Equipment</span>
              <span
                className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                  subTab === 'equipment'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-100 text-neutral-700'
                }`}
              >
                {equipmentSummary.itemCount}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-3 pr-2 text-[11px] font-mono text-neutral-600 tabular-nums">
            <span>
              Delivery:{' '}
              <strong className="text-neutral-950">
                {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
              </strong>
            </span>
            <span>·</span>
            <span>
              Hauled:{' '}
              <strong className="text-neutral-950">
                {formatNum(haulingSummary.totalHauledKg)} kg
              </strong>
            </span>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                subTab === 'materials'
                  ? 'Filter material name or batch...'
                  : subTab === 'hauling'
                    ? 'Filter hauler, date, item...'
                    : 'Filter tool, serial, location...'
              }
              className="w-full min-h-9 border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* ================= TAB 1: MATERIALS INVENTORY ================= */}
      {subTab === 'materials' && canMaterials && (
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

      {/* ================= TAB 2: HAULING LOG (NO EXCESS, CREDITS, OR RATE) ================= */}
      {subTab === 'hauling' && (
        <div className="space-y-3.5">
          {/* Clean Hauling KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="border border-stone-300 bg-white p-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                Total Weight Hauled
              </div>
              <div className="text-lg font-extrabold text-neutral-950 mt-0.5 tabular-nums">
                {formatNum(haulingSummary.totalHauledKg)} kg
              </div>
              <div className="text-[11px] text-neutral-600">
                Cumulative logged material weight
              </div>
            </div>

            <div className="border border-stone-300 bg-white p-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                Trips Logged
              </div>
              <div className="text-lg font-extrabold text-neutral-950 mt-0.5 tabular-nums">
                {haulingSummary.tripCount}
              </div>
              <div className="text-[11px] text-neutral-600">
                Recorded horse hauling deliveries
              </div>
            </div>

            <div className="border border-stone-300 bg-white p-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                Active Haulers
              </div>
              <div className="text-lg font-extrabold text-neutral-950 mt-0.5 tabular-nums">
                {haulingSummary.activeHaulers}
              </div>
              <div className="text-[11px] text-neutral-600">
                Haulers with recorded trips
              </div>
            </div>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
              <Truck className="w-8 h-8 text-stone-300 mx-auto" />
              <div className="text-sm font-bold text-neutral-800">
                {tripsNewestFirst.length === 0
                  ? 'No hauling trips logged yet'
                  : 'No hauling trips match your search'}
              </div>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                Log each hauler&apos;s Trip 1 or Trip 2 with hauled materials, quantities, and total weights (kg).
              </p>
              {tripsNewestFirst.length === 0 && (
                <button
                  type="button"
                  onClick={handleOpenNewTrip}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log First Hauling Trip</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Cards (Hauling Trips) */}
              <div className="md:hidden space-y-2.5">
                {filteredTrips.map((trip) => (
                  <div
                    key={trip.tripKey}
                    className="border border-stone-300 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-neutral-950">
                            {trip.haulerName}
                          </span>
                          <span className="px-2 py-0.5 bg-[#F2F0EA] border border-stone-300 text-neutral-800 text-[10px] font-mono font-bold uppercase">
                            Trip {trip.tripNumber}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          {formatDateWithWeekday(trip.date)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditTrip(trip)}
                          aria-label={`Edit ${trip.haulerName} Trip ${trip.tripNumber}`}
                          className="h-9 w-9 inline-flex items-center justify-center border border-stone-300 bg-white text-neutral-600 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrip(trip)}
                          aria-label={`Delete ${trip.haulerName} Trip ${trip.tripNumber}`}
                          className="h-9 w-9 inline-flex items-center justify-center border border-rose-200 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="bg-[#F7F6F2] border border-stone-200 divide-y divide-stone-200">
                      {trip.items.map((item) => (
                        <div
                          key={item.id}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold text-neutral-800 truncate">
                            {item.itemLabel || item.material}
                          </span>
                          <span className="text-neutral-600 shrink-0 font-medium tabular-nums">
                            {formatNum(item.quantity)} {item.unitLabel} ·{' '}
                            <strong className="text-neutral-950">{formatNum(item.totalKg)} kg</strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    {trip.remarks && (
                      <div className="text-[11px] text-neutral-600">{trip.remarks}</div>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-stone-100 text-xs font-bold text-neutral-950 tabular-nums">
                      <span className="text-[11px] font-mono uppercase text-neutral-500">
                        Total Trip Weight
                      </span>
                      <span>{formatNum(trip.totalKg)} kg</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (Hauling Trips) */}
              <div className="hidden md:block border border-stone-300 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F2F0EA] border-b border-stone-300 text-[10.5px] font-mono uppercase tracking-wider text-neutral-600">
                    <tr>
                      <th className="px-3 py-2.5 font-bold w-36">Date</th>
                      <th className="px-3 py-2.5 font-bold w-44">Hauler</th>
                      <th className="px-2 py-2.5 font-bold text-center w-20">Trip</th>
                      <th className="px-3 py-2.5 font-bold">Materials Hauled (Qty &amp; kg)</th>
                      <th className="px-3 py-2.5 font-bold text-right w-28">Total Weight</th>
                      <th className="px-2.5 py-2.5 text-right w-20">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredTrips.map((trip) => (
                      <tr key={trip.tripKey} className="hover:bg-[#F7F6F2]/70 align-top">
                        <td className="px-3 py-2.5 font-medium text-neutral-800 whitespace-nowrap">
                          {formatDateWithWeekday(trip.date)}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-neutral-950">
                          {trip.haulerName}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className="inline-block px-2 py-0.5 bg-[#F2F0EA] border border-stone-300 text-neutral-800 text-[10px] font-mono font-bold uppercase">
                            Trip {trip.tripNumber}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {trip.items.map((item) => (
                              <span
                                key={item.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F7F6F2] border border-stone-200 text-[11px] text-neutral-800 tabular-nums"
                              >
                                <strong className="text-neutral-950">
                                  {item.itemLabel || item.material}:
                                </strong>
                                <span>
                                  {formatNum(item.quantity)} {item.unitLabel}
                                </span>
                                <span className="text-stone-400">·</span>
                                <span className="font-semibold text-neutral-950">
                                  {formatNum(item.totalKg)} kg
                                </span>
                              </span>
                            ))}
                          </div>
                          {trip.remarks && (
                            <div className="text-[10.5px] text-neutral-500 mt-1">
                              {trip.remarks}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-neutral-950 whitespace-nowrap tabular-nums">
                          {formatNum(trip.totalKg)} kg
                        </td>
                        <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditTrip(trip)}
                              aria-label={`Edit ${trip.haulerName} Trip ${trip.tripNumber}`}
                              className="p-1.5 text-neutral-500 hover:text-neutral-950 hover:bg-stone-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTrip(trip)}
                              aria-label={`Delete ${trip.haulerName} Trip ${trip.tripNumber}`}
                              className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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

      {/* ================= TAB 3: COMPANY EQUIPMENT & TOOLS INVENTORY ================= */}
      {subTab === 'equipment' && <EquipmentToolsPanel searchQuery={searchQuery} />}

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
