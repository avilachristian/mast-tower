import { useMemo } from 'react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeEquipmentToolsSummary,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CATEGORY_ORDER,
  EQUIPMENT_STATUS_META,
} from '@/entities/project/equipmentTools';
import type {
  CompanyEquipmentItem,
  EquipmentToolCategory,
  EquipmentToolStatus,
  MastProjectState,
} from '@/entities/project/types';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';

const EMPTY_EQUIPMENT_TOOLS: CompanyEquipmentItem[] = [];

export function EquipmentToolsReportSheet({
  project,
  categoryFilter = 'all',
  statusFilter = 'all',
}: {
  project: MastProjectState;
  categoryFilter?: 'all' | EquipmentToolCategory;
  statusFilter?: 'all' | EquipmentToolStatus;
}) {
  const details = resolveReportDetails(project);
  const equipmentTools = project.equipmentTools ?? EMPTY_EQUIPMENT_TOOLS;

  const filteredItems = useMemo(() => {
    return equipmentTools.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [equipmentTools, categoryFilter, statusFilter]);

  const summary = useMemo(
    () => computeEquipmentToolsSummary(filteredItems),
    [filteredItems]
  );

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<EquipmentToolCategory, { items: number; units: number }>();
    for (const item of filteredItems) {
      const prev = counts.get(item.category) ?? { items: 0, units: 0 };
      counts.set(item.category, {
        items: prev.items + 1,
        units: prev.units + Math.max(0, Number(item.quantity) || 0),
      });
    }
    return EQUIPMENT_CATEGORY_ORDER.filter((cat) => counts.has(cat)).map((cat) => ({
      category: cat,
      label: EQUIPMENT_CATEGORY_LABELS[cat],
      ...counts.get(cat)!,
    }));
  }, [filteredItems]);

  const filterSummaryParts: string[] = [];
  if (categoryFilter !== 'all') {
    filterSummaryParts.push(`Category: ${EQUIPMENT_CATEGORY_LABELS[categoryFilter]}`);
  }
  if (statusFilter !== 'all') {
    filterSummaryParts.push(`Condition: ${EQUIPMENT_STATUS_META[statusFilter].label}`);
  }
  const subtitle =
    filterSummaryParts.length > 0
      ? `FIELD ASSET & TOOL REGISTER · ${filterSummaryParts.join(' · ')}`
      : 'COMPANY EQUIPMENT, TOOLS & ASSET CONDITION REGISTER';

  const latestCheckedDate = useMemo(() => {
    let latest = '';
    for (const item of filteredItems) {
      if (item.lastCheckedDate && item.lastCheckedDate > latest) {
        latest = item.lastCheckedDate;
      }
    }
    return latest || todayLocalIso();
  }, [filteredItems]);

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 space-y-4">
      <ReportLetterhead
        details={details}
        defaultTitle="COMPANY EQUIPMENT & TOOLS INVENTORY REPORT"
        subtitle={subtitle}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={formatDateWithWeekday(latestCheckedDate)}
      />

      {/* Executive Summary Strip */}
      <div className="border-2 border-slate-900 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-900">
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Tracked Items
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {summary.itemCount}
          </div>
          <div className="text-[11px] text-slate-600">
            {summary.returnedItems} returned to yard
          </div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Total Units
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {summary.totalUnits.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-600">
            Combined asset count
          </div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Operational
          </div>
          <div className="text-xl font-black text-emerald-700 mt-0.5 tabular-nums">
            {summary.operationalItems}
          </div>
          <div className="text-[11px] text-slate-600">
            Ready for field deployment
          </div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Needs Attention
          </div>
          <div className="text-xl font-black text-amber-700 mt-0.5 tabular-nums">
            {summary.attentionItems}
          </div>
          <div className="text-[11px] text-slate-600">
            Repair / damaged / missing
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 && (
        <section className="break-inside-avoid">
          <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 border-b border-slate-900 pb-1 mb-2">
            1. Category Allocation Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {categoryBreakdown.map((entry) => (
              <div
                key={entry.category}
                className="border border-slate-300 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-slate-800">{entry.label}</span>
                <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                  {entry.items} items · {entry.units} units
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Equipment & Tools Table */}
      <section>
        <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 border-b border-slate-900 pb-1 mb-2">
          {categoryBreakdown.length > 0
            ? '2. Detailed Equipment & Tools Inventory'
            : '1. Detailed Equipment & Tools Inventory'}
        </h3>
        {filteredItems.length === 0 ? (
          <div className="border border-dashed border-slate-300 p-4 text-xs text-slate-500 text-center">
            No company equipment or tools match the selected filters.
          </div>
        ) : (
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-mono text-[10px] uppercase">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">#</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Equipment / Tool
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Category
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Serial / ID
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">
                  Qty
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Location / Custodian
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Condition
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Checked
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item, idx) => {
                const statusMeta = EQUIPMENT_STATUS_META[item.status];
                return (
                  <tr key={item.id} className="align-top break-inside-avoid">
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[11px] text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5">
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      {item.remarks && (
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {item.remarks}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700 whitespace-nowrap">
                      {EQUIPMENT_CATEGORY_LABELS[item.category]}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {item.serialNo || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                      <div className="font-medium text-slate-900">
                        {item.location || '—'}
                      </div>
                      {item.custodian && (
                        <div className="text-[10.5px] text-slate-600">
                          {item.custodian}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-1.5 py-0.5 border text-[10px] font-bold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                      {item.lastCheckedDate || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td colSpan={4} className="border border-slate-300 px-2.5 py-1.5">
                  Total ({summary.itemCount} line items)
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {summary.totalUnits.toLocaleString()} units
                </td>
                <td colSpan={3} className="border border-slate-300 px-2 py-1.5 text-[11px] font-normal text-slate-600">
                  Operational: {summary.operationalItems} · Attention: {summary.attentionItems} · Returned: {summary.returnedItems}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      <ReportSignoffFooter />
    </div>
  );
}
