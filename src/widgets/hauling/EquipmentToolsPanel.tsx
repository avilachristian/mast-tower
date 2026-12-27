import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import {
  computeEquipmentToolsSummary,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CATEGORY_ORDER,
  EQUIPMENT_STATUS_META,
  EQUIPMENT_STATUS_ORDER,
} from '@/entities/project/equipmentTools';
import type {
  CompanyEquipmentItem,
  EquipmentToolCategory,
  EquipmentToolStatus,
} from '@/entities/project/types';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { EquipmentToolModal } from './EquipmentToolModal';

const EMPTY_EQUIPMENT_TOOLS: CompanyEquipmentItem[] = [];

export function EquipmentToolsPanel({
  searchQuery = '',
}: {
  searchQuery?: string;
}) {
  const equipmentTools = useProjectStore(
    (s) => s.project.equipmentTools ?? EMPTY_EQUIPMENT_TOOLS
  );
  const addEquipmentTool = useProjectStore((s) => s.addEquipmentTool);
  const updateEquipmentTool = useProjectStore((s) => s.updateEquipmentTool);
  const deleteEquipmentTool = useProjectStore((s) => s.deleteEquipmentTool);
  const addStandardEquipmentTools = useProjectStore(
    (s) => s.addStandardEquipmentTools
  );
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const [categoryFilter, setCategoryFilter] = useState<'all' | EquipmentToolCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentToolStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CompanyEquipmentItem | null>(null);

  const summary = useMemo(
    () => computeEquipmentToolsSummary(equipmentTools),
    [equipmentTools]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return equipmentTools.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        EQUIPMENT_CATEGORY_LABELS[item.category].toLowerCase().includes(q) ||
        (item.serialNo ?? '').toLowerCase().includes(q) ||
        (item.location ?? '').toLowerCase().includes(q) ||
        (item.custodian ?? '').toLowerCase().includes(q) ||
        (item.remarks ?? '').toLowerCase().includes(q)
      );
    });
  }, [equipmentTools, categoryFilter, statusFilter, searchQuery]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: CompanyEquipmentItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleSave = (
    payload: Omit<CompanyEquipmentItem, 'id' | 'updatedAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      updateEquipmentTool(editingId, payload);
      pushToast({ tone: 'success', message: `Updated ${payload.name}.` });
    } else {
      addEquipmentTool(payload);
      pushToast({ tone: 'success', message: `Added ${payload.name} to Equipment & Tools.` });
    }
  };

  const handleAddStandardSet = () => {
    const added = addStandardEquipmentTools();
    if (added > 0) {
      pushToast({
        tone: 'success',
        message: `Added ${added} standard company equipment & tool items.`,
      });
    } else {
      pushToast({
        tone: 'info',
        message: 'Standard equipment & tools are already in the inventory.',
      });
    }
  };

  const handleDelete = async (item: CompanyEquipmentItem) => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Remove Equipment / Tool?',
      message: `Delete "${item.name}" (${item.quantity} ${item.unit}) from the company inventory?`,
      confirmLabel: 'Delete Item',
    });
    if (ok) {
      deleteEquipmentTool(item.id);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="border border-stone-300 bg-white p-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
            Tracked Items
          </div>
          <div className="text-lg font-extrabold text-neutral-950 mt-0.5 tabular-nums">
            {summary.itemCount}
          </div>
          <div className="text-[11px] text-neutral-600 tabular-nums">
            {summary.totalUnits.toLocaleString()} total units/sets
          </div>
        </div>

        <div className="border border-emerald-300 bg-emerald-50/50 p-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-800">
            Operational
          </div>
          <div className="text-lg font-extrabold text-emerald-950 mt-0.5 tabular-nums">
            {summary.operationalItems}
          </div>
          <div className="text-[11px] text-emerald-800">
            Ready &amp; working on site
          </div>
        </div>

        <div className="border border-amber-300 bg-amber-50/50 p-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800">
            Repair / Damaged / Missing
          </div>
          <div className="text-lg font-extrabold text-amber-950 mt-0.5 tabular-nums">
            {summary.attentionItems}
          </div>
          <div className="text-[11px] text-amber-800">
            Requires inspection or replacement
          </div>
        </div>

        <div className="border border-stone-300 bg-white p-3">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
            Returned to Yard
          </div>
          <div className="text-lg font-extrabold text-neutral-900 mt-0.5 tabular-nums">
            {summary.returnedItems}
          </div>
          <div className="text-[11px] text-neutral-600">
            Pulled back / stored in warehouse
          </div>
        </div>
      </div>

      {/* Category & Condition Filter Bar */}
      <div className="border border-stone-300 bg-white p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1 border text-[11px] font-semibold cursor-pointer transition ${
              categoryFilter === 'all'
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-stone-300 bg-[#F7F6F2] text-neutral-700 hover:border-neutral-950'
            }`}
          >
            All Categories
          </button>
          {EQUIPMENT_CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 border text-[11px] font-semibold cursor-pointer transition ${
                categoryFilter === cat
                  ? 'border-neutral-950 bg-neutral-950 text-white'
                  : 'border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
              }`}
            >
              {EQUIPMENT_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter equipment by condition"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EquipmentToolStatus)}
            className="min-h-8 border border-stone-300 bg-[#F7F6F2] px-2.5 py-1 text-xs font-semibold text-neutral-800 focus:border-neutral-950 focus:outline-none cursor-pointer"
          >
            <option value="all">All Conditions</option>
            {EQUIPMENT_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {EQUIPMENT_STATUS_META[st].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleAddStandardSet}
            className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-semibold text-neutral-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Standard Set</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1 min-h-8 px-3 py-1 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase tracking-wider cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Equipment</span>
          </button>
        </div>
      </div>

      {/* Empty State or List */}
      {filteredItems.length === 0 ? (
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
          <Wrench className="w-8 h-8 text-stone-300 mx-auto" />
          <div className="text-sm font-bold text-neutral-800">
            {equipmentTools.length === 0
              ? 'No company equipment or tools tracked yet'
              : 'No equipment items match the selected filter'}
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            {equipmentTools.length === 0
              ? 'Track company-owned machinery, power tools, hand tools, rigging gear, and survey equipment deployed on site or kept in the warehouse.'
              : 'Adjust the category, condition filter, or search term to view tracked items.'}
          </p>
          {equipmentTools.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddStandardSet}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Standard Equipment Set</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Item</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredItems.map((item) => {
              const statusMeta = EQUIPMENT_STATUS_META[item.status];
              return (
                <div
                  key={item.id}
                  className="border border-stone-300 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-neutral-950 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{EQUIPMENT_CATEGORY_LABELS[item.category]}</span>
                        {item.serialNo && (
                          <span className="font-mono text-neutral-700">
                            · #{item.serialNo}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        aria-label={`Edit ${item.name}`}
                        className="h-9 w-9 inline-flex items-center justify-center border border-stone-300 bg-white text-neutral-600 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        aria-label={`Delete ${item.name}`}
                        className="h-9 w-9 inline-flex items-center justify-center border border-rose-200 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-[#F7F6F2] border border-stone-200 px-2.5 py-1.5">
                      <div className="text-[10px] font-mono uppercase text-neutral-500">
                        Qty &amp; Unit
                      </div>
                      <div className="font-bold text-neutral-900 tabular-nums">
                        {item.quantity} {item.unit}
                      </div>
                    </div>
                    <div className="bg-[#F7F6F2] border border-stone-200 px-2.5 py-1.5">
                      <div className="text-[10px] font-mono uppercase text-neutral-500">
                        Location / Custodian
                      </div>
                      <div className="font-semibold text-neutral-800 truncate">
                        {[item.location, item.custodian].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <select
                      aria-label={`Condition for ${item.name}`}
                      value={item.status}
                      onChange={(e) =>
                        updateEquipmentTool(item.id, {
                          status: e.target.value as EquipmentToolStatus,
                        })
                      }
                      className={`px-2 py-1 border text-[11px] font-bold cursor-pointer focus:outline-none ${statusMeta.badgeClass}`}
                    >
                      {EQUIPMENT_STATUS_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {EQUIPMENT_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    {item.lastCheckedDate && (
                      <span className="text-[10px] font-mono text-neutral-500 tabular-nums">
                        Checked: {item.lastCheckedDate}
                      </span>
                    )}
                  </div>

                  {item.remarks && (
                    <div className="text-[11px] text-neutral-600 border-t border-stone-100 pt-1.5">
                      {item.remarks}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block border border-stone-300 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F2F0EA] border-b border-stone-300 text-[10.5px] font-mono uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Equipment / Tool</th>
                  <th className="px-2.5 py-2.5 font-bold w-36">Category</th>
                  <th className="px-2.5 py-2.5 font-bold w-28">Tag / Serial</th>
                  <th className="px-2.5 py-2.5 font-bold text-right w-24">Qty</th>
                  <th className="px-2.5 py-2.5 font-bold w-40">Location / Custodian</th>
                  <th className="px-2.5 py-2.5 font-bold w-36">Condition</th>
                  <th className="px-2.5 py-2.5 font-bold w-28">Checked</th>
                  <th className="px-2.5 py-2.5 text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredItems.map((item) => {
                  const statusMeta = EQUIPMENT_STATUS_META[item.status];
                  return (
                    <tr key={item.id} className="hover:bg-[#F7F6F2]/70 align-top">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-neutral-950">{item.name}</div>
                        {item.remarks && (
                          <div className="text-[11px] text-neutral-500 mt-0.5">
                            {item.remarks}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-neutral-700 whitespace-nowrap">
                        {EQUIPMENT_CATEGORY_LABELS[item.category]}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-[11px] text-neutral-700 whitespace-nowrap">
                        {item.serialNo || '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-bold text-neutral-950 whitespace-nowrap tabular-nums">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-2.5 py-2.5 text-neutral-700">
                        <div className="font-semibold text-neutral-900">
                          {item.location || '—'}
                        </div>
                        {item.custodian && (
                          <div className="text-[10.5px] text-neutral-500">
                            {item.custodian}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2">
                        <select
                          aria-label={`Condition for ${item.name}`}
                          value={item.status}
                          onChange={(e) =>
                            updateEquipmentTool(item.id, {
                              status: e.target.value as EquipmentToolStatus,
                            })
                          }
                          className={`w-full px-2 py-1 border text-[11px] font-bold cursor-pointer focus:outline-none ${statusMeta.badgeClass}`}
                        >
                          {EQUIPMENT_STATUS_ORDER.map((st) => (
                            <option key={st} value={st}>
                              {EQUIPMENT_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-[11px] text-neutral-600 whitespace-nowrap tabular-nums">
                        {item.lastCheckedDate || '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            aria-label={`Edit ${item.name}`}
                            className="p-1.5 text-neutral-500 hover:text-neutral-950 hover:bg-stone-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            aria-label={`Delete ${item.name}`}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <EquipmentToolModal
        open={modalOpen}
        editingItem={editingItem}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
