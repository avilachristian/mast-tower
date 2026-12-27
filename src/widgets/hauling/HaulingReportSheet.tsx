import { formatDateWithWeekday } from '@/entities/project/calculations';
import { buildHaulingReportProjection } from '@/entities/project/haulingReport';
import type {
  MastProjectState,
  PayrollPeriodType,
} from '@/entities/project/types';
import {
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';

const PERIOD_SUBTITLE_MAP: Record<PayrollPeriodType, string> = {
  daily: 'DAILY HAULING LOG REPORT',
  weekly: 'WEEKLY HAULING SUMMARY REPORT',
  monthly: 'MONTHLY HAULING SUMMARY REPORT',
  overall: 'ALL-TIME HAULING SUMMARY REPORT',
};

function formatNumber(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString()
    : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function HaulingReportSheet({
  project,
  periodType,
  anchorDate,
  haulerFilter = '__all__',
}: {
  project: MastProjectState;
  periodType: PayrollPeriodType;
  anchorDate: string;
  haulerFilter?: string;
}) {
  const details = resolveReportDetails(project);
  const projection = buildHaulingReportProjection(project, {
    periodType,
    anchorDate,
    haulerFilter,
  });

  const haulerScopeLabel =
    haulerFilter && haulerFilter !== '__all__' ? ` · Hauler: ${haulerFilter}` : '';
  const subtitle = `${PERIOD_SUBTITLE_MAP[periodType]} · ${projection.periodLabel}${haulerScopeLabel}`;
  const headerDate =
    periodType === 'daily'
      ? formatDateWithWeekday(projection.startDate)
      : projection.periodLabel;

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 space-y-4">
      <ReportLetterhead
        details={details}
        defaultTitle="MATERIAL HAULING LOG & WEIGHT REPORT"
        subtitle={subtitle}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={headerDate}
      />

      {/* Executive Summary Strip */}
      <div className="border-2 border-slate-900 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-900">
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Total Weight Hauled
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {formatNumber(projection.totalKg)} kg
          </div>
          <div className="text-[11px] text-slate-600">{projection.periodLabel}</div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Hauling Trips
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {projection.tripCount}
          </div>
          <div className="text-[11px] text-slate-600">Recorded trip batches</div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Material Lines
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {projection.materialLineCount}
          </div>
          <div className="text-[11px] text-slate-600">
            {projection.byMaterial.length} distinct materials
          </div>
        </div>
        <div className="p-2.5 sm:p-3">
          <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
            Active Haulers
          </div>
          <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
            {projection.activeHaulersCount}
          </div>
          <div className="text-[11px] text-slate-600">
            {haulerFilter !== '__all__' ? 'Filtered view' : 'Personnel in period'}
          </div>
        </div>
      </div>

      {/* 1. Material Quantity & Weight Summary */}
      <section className="break-inside-avoid">
        <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 border-b border-slate-900 pb-1 mb-2">
          1. Hauled Material Summary
        </h3>
        {projection.byMaterial.length === 0 ? (
          <div className="border border-dashed border-slate-300 p-4 text-xs text-slate-500 text-center">
            No hauling records found for this period and filter.
          </div>
        ) : (
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-mono text-[10px] uppercase">
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Material
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Unit
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">
                  Total Qty
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">
                  Line Entries
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">
                  Total Weight (kg)
                </th>
              </tr>
            </thead>
            <tbody>
              {projection.byMaterial.map((row) => (
                <tr key={row.materialKey}>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                    {row.materialName}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-slate-600">
                    {row.unit}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold tabular-nums">
                    {formatNumber(row.totalQty)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right text-slate-600 tabular-nums">
                    {row.lineCount}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-bold text-slate-900 tabular-nums">
                    {formatNumber(row.totalKg)} kg
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5">
                  Total Materials Hauled ({projection.byMaterial.length} items)
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {projection.materialLineCount}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                  {formatNumber(projection.totalKg)} kg
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {/* 2. Hauler Weight Summary */}
      {projection.byHauler.length > 0 && (
        <section className="break-inside-avoid">
          <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 border-b border-slate-900 pb-1 mb-2">
            2. Hauler Trip & Weight Summary
          </h3>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-mono text-[10px] uppercase">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">
                  #
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Hauler Name
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">
                  Trips Completed
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">
                  Total Weight Hauled (kg)
                </th>
              </tr>
            </thead>
            <tbody>
              {projection.byHauler.map((row, idx) => (
                <tr key={row.haulerName}>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[11px] text-slate-500 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                    {row.haulerName}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold tabular-nums">
                    {row.tripsCompleted}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-bold text-slate-900 tabular-nums">
                    {formatNumber(row.totalKg)} kg
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                  Total ({projection.activeHaulersCount} haulers)
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {projection.tripCount}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                  {formatNumber(projection.totalKg)} kg
                </td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {/* 3. Detailed Hauling Trip Log */}
      {projection.trips.length > 0 && (
        <section>
          <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-900 border-b border-slate-900 pb-1 mb-2">
            3. Detailed Hauling Trip Log
          </h3>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-mono text-[10px] uppercase">
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Date
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Hauler
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">
                  Trip
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Materials Hauled
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">
                  Trip Weight
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">
                  Remarks
                </th>
              </tr>
            </thead>
            <tbody>
              {projection.trips.map((trip) => (
                <tr key={trip.tripKey} className="align-top break-inside-avoid">
                  <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                    {trip.date}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
                    {trip.haulerName}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    #{trip.tripNumber}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-slate-800">
                    <ul className="space-y-0.5">
                      {trip.items.map((item) => {
                        const name = (
                          item.itemLabel ||
                          item.material ||
                          'Material'
                        ).trim();
                        const unit = (item.unitLabel || 'pcs').trim();
                        return (
                          <li key={item.id} className="leading-snug">
                            <span className="font-semibold text-slate-900">
                              {formatNumber(item.quantity)} {unit}
                            </span>{' '}
                            {name}{' '}
                            <span className="text-[11px] text-slate-500 font-mono">
                              ({formatNumber(item.totalKg)} kg)
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                    {formatNumber(trip.totalKg)} kg
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600">
                    {trip.remarks || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td colSpan={4} className="border border-slate-300 px-2.5 py-1.5">
                  Total ({projection.tripCount} trips)
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {formatNumber(projection.totalKg)} kg
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5" />
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      <ReportSignoffFooter />
    </div>
  );
}
