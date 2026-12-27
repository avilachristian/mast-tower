import type {
  CompanyEquipmentItem,
  EquipmentToolCategory,
  EquipmentToolStatus,
} from './types';
import { todayLocalIso } from '@/shared/lib/dateUtils';

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentToolCategory, string> = {
  heavy_equipment: 'Heavy Equipment',
  power_tools: 'Power Tools',
  hand_tools: 'Hand Tools',
  survey_testing: 'Survey & Testing',
  rigging_safety: 'Rigging & Safety',
  other: 'Other',
};

export const EQUIPMENT_CATEGORY_ORDER: readonly EquipmentToolCategory[] = [
  'heavy_equipment',
  'power_tools',
  'hand_tools',
  'survey_testing',
  'rigging_safety',
  'other',
];

export const EQUIPMENT_STATUS_META: Record<
  EquipmentToolStatus,
  {
    label: string;
    badgeClass: string;
  }
> = {
  operational: {
    label: 'Operational',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  needs_repair: {
    label: 'Needs Repair',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
  },
  damaged: {
    label: 'Damaged',
    badgeClass: 'border-rose-300 bg-rose-50 text-rose-800',
  },
  missing: {
    label: 'Missing / Lost',
    badgeClass: 'border-rose-400 bg-rose-100 text-rose-900',
  },
  returned: {
    label: 'Returned to Yard',
    badgeClass: 'border-stone-300 bg-stone-100 text-stone-700',
  },
};

export const EQUIPMENT_STATUS_ORDER: readonly EquipmentToolStatus[] = [
  'operational',
  'needs_repair',
  'damaged',
  'missing',
  'returned',
];

export interface EquipmentToolsSummary {
  itemCount: number;
  totalUnits: number;
  operationalItems: number;
  attentionItems: number;
  returnedItems: number;
}

export function computeEquipmentToolsSummary(
  items: readonly CompanyEquipmentItem[] = []
): EquipmentToolsSummary {
  let totalUnits = 0;
  let operationalItems = 0;
  let attentionItems = 0;
  let returnedItems = 0;

  for (const item of items) {
    totalUnits += Math.max(0, Number(item.quantity) || 0);
    if (item.status === 'operational') {
      operationalItems += 1;
    } else if (item.status === 'returned') {
      returnedItems += 1;
    } else {
      attentionItems += 1;
    }
  }

  return {
    itemCount: items.length,
    totalUnits,
    operationalItems,
    attentionItems,
    returnedItems,
  };
}

export function createStandardCompanyEquipmentPresets(
  dateIso = todayLocalIso()
): Omit<CompanyEquipmentItem, 'id'>[] {
  return [
    {
      name: '1-Bagger Concrete Mixer',
      category: 'heavy_equipment',
      unit: 'unit',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Foundation concreting mixer',
      updatedAt: dateIso,
    },
    {
      name: 'Concrete Vibrator (Gasoline)',
      category: 'heavy_equipment',
      unit: 'unit',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Shaft + vibrator poker head',
      updatedAt: dateIso,
    },
    {
      name: 'Portable Generator Set',
      category: 'heavy_equipment',
      unit: 'unit',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Field power supply',
      updatedAt: dateIso,
    },
    {
      name: 'Manual Bar Cutter & Bender',
      category: 'hand_tools',
      unit: 'set',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Rebar fabrication station',
      updatedAt: dateIso,
    },
    {
      name: 'Angle Grinder / Cut-Off Saw',
      category: 'power_tools',
      unit: 'unit',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Steel / bolt fabrication',
      updatedAt: dateIso,
    },
    {
      name: 'Calibrated Torque Wrench Set',
      category: 'hand_tools',
      unit: 'set',
      quantity: 1,
      status: 'operational',
      location: 'Warehouse',
      lastCheckedDate: dateIso,
      remarks: 'Tower splice & anchor bolt tightening',
      updatedAt: dateIso,
    },
    {
      name: 'Full-Body Harness & Lanyard',
      category: 'rigging_safety',
      unit: 'sets',
      quantity: 4,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Tower climber fall arrest PPE',
      updatedAt: dateIso,
    },
    {
      name: 'Total Station / Optical Level',
      category: 'survey_testing',
      unit: 'set',
      quantity: 1,
      status: 'operational',
      location: 'Site',
      lastCheckedDate: dateIso,
      remarks: 'Layout, elevation & verticality check',
      updatedAt: dateIso,
    },
  ];
}
