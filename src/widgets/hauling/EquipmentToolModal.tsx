import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Wrench, X } from 'lucide-react';
import {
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
import { todayLocalIso } from '@/shared/lib/dateUtils';

interface EquipmentToolModalProps {
  open: boolean;
  editingItem: CompanyEquipmentItem | null;
  onClose: () => void;
  onSave: (
    payload: Omit<CompanyEquipmentItem, 'id' | 'updatedAt'>,
    editingId?: string
  ) => void;
}

export function EquipmentToolModal({
  open,
  editingItem,
  onClose,
  onSave,
}: EquipmentToolModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentToolCategory>('power_tools');
  const [serialNo, setSerialNo] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('unit');
  const [status, setStatus] = useState<EquipmentToolStatus>('operational');
  const [location, setLocation] = useState('Site');
  const [custodian, setCustodian] = useState('');
  const [lastCheckedDate, setLastCheckedDate] = useState(() => todayLocalIso());
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setSerialNo(editingItem.serialNo ?? '');
      setQuantity(String(editingItem.quantity));
      setUnit(editingItem.unit || 'unit');
      setStatus(editingItem.status);
      setLocation(editingItem.location ?? '');
      setCustodian(editingItem.custodian ?? '');
      setLastCheckedDate(editingItem.lastCheckedDate || todayLocalIso());
      setRemarks(editingItem.remarks ?? '');
    } else {
      setName('');
      setCategory('power_tools');
      setSerialNo('');
      setQuantity('1');
      setUnit('unit');
      setStatus('operational');
      setLocation('Site');
      setCustodian('');
      setLastCheckedDate(todayLocalIso());
      setRemarks('');
    }
  }, [open, editingItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    if (!cleanedName) return;
    onSave(
      {
        name: cleanedName,
        category,
        serialNo: serialNo.trim() || undefined,
        unit: unit.trim() || 'unit',
        quantity: Math.max(0, Number(quantity) || 0),
        status,
        location: location.trim() || undefined,
        custodian: custodian.trim() || undefined,
        lastCheckedDate: lastCheckedDate || todayLocalIso(),
        remarks: remarks.trim() || undefined,
      },
      editingItem?.id
    );
    onClose();
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Equipment or Tool' : 'Add Equipment or Tool'}
      className="fixed inset-0 z-50 bg-neutral-950/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg border border-stone-300 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-neutral-950 text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-950">
                {editingItem ? 'Edit Equipment / Tool' : 'Add Equipment / Tool'}
              </h2>
              <p className="text-[11px] text-neutral-600">
                Track company machinery, power tools, hand tools &amp; safety gear
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment modal"
            className="p-1.5 border border-stone-300 bg-white text-neutral-600 hover:text-neutral-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
              Equipment / Tool Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 1-Bagger Concrete Mixer, Angle Grinder, Torque Wrench"
              required
              className="w-full min-h-10 border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EquipmentToolCategory)}
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
              >
                {EQUIPMENT_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {EQUIPMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Asset Tag / Serial No.
              </label>
              <input
                type="text"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="e.g. GSL-EQ-014"
                className="w-full min-h-10 border border-stone-300 bg-white px-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Quantity
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-bold text-neutral-950 tabular-nums focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Unit
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="unit, set, pcs"
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Condition
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EquipmentToolStatus)}
                className="w-full min-h-10 border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
              >
                {EQUIPMENT_STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {EQUIPMENT_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Site / Stockyard / Warehouse"
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Custodian / Issued To
              </label>
              <input
                type="text"
                value={custodian}
                onChange={(e) => setCustodian(e.target.value)}
                placeholder="e.g. Foreman / Crew Lead"
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                Last Checked
              </label>
              <input
                type="date"
                value={lastCheckedDate}
                onChange={(e) => setLastCheckedDate(e.target.value)}
                className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 tabular-nums focus:border-neutral-950 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
              Remarks / Maintenance Notes
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional serial accessories, calibration status, or repair note"
              className="w-full min-h-10 border border-stone-300 bg-white px-3 py-1.5 text-xs text-neutral-800 focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {editingItem ? 'Save Changes' : 'Add Equipment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
