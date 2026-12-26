import { Fragment, useMemo } from 'react';
import {
  buildUnifiedMaterialsReportProjection,
  type MaterialsReportPhaseScope,
} from '@/entities/project/materialsTracking';
import type { MastProjectState } from '@/entities/project/types';
import {
  computeMaterialDeliveryPct,
  formatMaterialDeliveryPct,
  resolveWeeklyMaterialDisplayName,
} from '@/entities/project/weeklyReport';
import {
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';

export type { MaterialsReportPhaseScope };

function formatNum(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString()
    : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function MaterialsReportSheet({
  project,
  phaseScope = 'active',
}: {
  project: MastProjectState;
  phaseScope?: MaterialsReportPhaseScope;
}) {
  const activePhase = project.projectType ?? 'foundation';
  const projection = useMemo(
    () => buildUnifiedMaterialsReportProjection(project, phaseScope),
    [project, phaseScope]
  );

  const {
    tracking,
    centralBalances,
    foundationGroups,
    overallSummary,
    totalEstimatedRequired,
    totalStockyardPool,
    totalSitePool,
    totalAllocatedToPads,
    totalFreePool,
    totalHauledKg,
  } = projection;

  const reportDetails = useMemo(() => resolveReportDetails(project), [project]);
  const scopeLabel =
    phaseScope === 'all'
      ? 'All Project Materials'
      : activePhase === 'vertical_mast'
        ? 'Vertical Mast Phase'
        : 'Foundation Phase';

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 space-y-4">
      <ReportLetterhead
        details={reportDetails}
        defaultTitle="MATERIALS INVENTORY REPORT"
        subtitle={`Consolidated Central Source & Foundation Allocations · ${scopeLabel} · ${centralBalances.length} Central Items · ${foundationGroups.length} ${foundationGroups.length === 1 ? 'Group' : 'Groups'}`}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={project.lastUpdated}
      />

      {/* 4-Column Summary KPI Strip */}
      <div className="border-2 border-slate-900 bg-white text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 pdf-desktop:grid-cols-4 print:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x pdf-desktop:divide-y-0 pdf-desktop:divide-x print:divide-y-0 print:divide-x divide-slate-900">
          <div className="p-2.5">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
              Central Pool Materials
            </div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {centralBalances.length}{' '}
              {centralBalances.length === 1 ? 'material' : 'materials'}
            </div>
            <div className="text-[10px] text-slate-500">
              {scopeLabel} · Est. Req: {formatNum(totalEstimatedRequired)}
            </div>
          </div>

          <div className="p-2.5">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
              Stockyard &amp; On-Site Pool
            </div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              Yard {formatNum(totalStockyardPool)} · Site{' '}
              {formatNum(totalSitePool)}
            </div>
            <div className="text-[10px] text-slate-500 tabular-nums">
              Allocated: {formatNum(totalAllocatedToPads)} · Free:{' '}
              {formatNum(totalFreePool)}
            </div>
          </div>

          <div className="p-2.5">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
              Foundation Allocations
            </div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {foundationGroups.length}{' '}
              {foundationGroups.length === 1 ? 'group' : 'groups'}
            </div>
            <div className="text-[10px] text-emerald-700 font-semibold tabular-nums">
              {formatMaterialDeliveryPct(overallSummary.overallDeliveryPct)} overall delivery
            </div>
          </div>

          <div className="p-2.5">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
              Horse Hauling Logged
            </div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {formatNum(totalHauledKg)} kg
            </div>
            <div className="text-[10px] text-slate-500 tabular-nums">
              {projection.haulingTripsCount}{' '}
              {projection.haulingTripsCount === 1 ? 'trip entry' : 'trip entries'}
            </div>
          </div>
        </div>
      </div>

      {/* Table 1: Central Sitewide Material Source */}
      <div className="border-2 border-slate-900 bg-white text-xs">
        <div className="px-3 py-1.5 border-b border-slate-900 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-800">
          1. Central Sitewide Material Source
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-left text-[10.5px]">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-50 text-[9.5px] font-bold uppercase text-slate-600">
                <th className="px-2.5 py-1.5 border-r border-slate-900">
                  Sitewide Material &amp; Unit
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right">
                  Est. Req
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right">
                  Stockyard Qty
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right">
                  Total On-Site
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right">
                  Used by Pads
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right">
                  Free / Unallocated
                </th>
                <th className="px-2 py-1.5">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {centralBalances.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    No central sitewide materials configured yet. Add materials in Materials Inventory or the Weekly Progress Report.
                  </td>
                </tr>
              ) : (
                centralBalances.map((bal) => {
                  const { poolItem } = bal;
                  return (
                    <tr
                      key={poolItem.id}
                      className="border-b last:border-b-0 border-slate-300 odd:bg-white even:bg-slate-50/40 break-inside-avoid"
                    >
                      <td className="px-2.5 py-1.5 border-r border-slate-900 font-bold text-slate-900">
                        {poolItem.materialName || 'Material'}{' '}
                        <span className="font-normal text-slate-500">
                          ({poolItem.unit || 'bags'})
                        </span>
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums text-slate-700">
                        {formatNum(Number(poolItem.estimatedRequiredQty) || 0)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums text-slate-800">
                        {formatNum(Number(poolItem.stockyardQty) || 0)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums font-bold text-sky-900">
                        {formatNum(bal.totalSiteQty)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums text-slate-700">
                        {formatNum(bal.allocatedSiteQty)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums font-bold">
                        {bal.overAllocatedQty > 0 ? (
                          <span className="text-rose-700">
                            Over -{formatNum(bal.overAllocatedQty)}
                          </span>
                        ) : (
                          <span
                            className={
                              bal.freeSiteQty > 0
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }
                          >
                            {formatNum(bal.freeSiteQty)}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-slate-600">
                        {poolItem.remarks?.trim() || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table 2: Per-Foundation Material Delivery Breakdown */}
      <div className="border-2 border-slate-900 bg-white text-xs">
        <div className="px-3 py-1.5 border-b border-slate-900 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-800">
          2. Per-Foundation Material Allocation &amp; Delivery Breakdown
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-left text-[10.5px]">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-50 text-[9.5px] font-bold uppercase text-slate-600">
                <th className="px-2 py-1.5 border-r border-slate-900 w-8 text-center">
                  #
                </th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">
                  Material
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-center w-16">
                  Unit
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right w-24">
                  Est. Req
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right w-24">
                  Stockyard
                </th>
                <th className="px-2 py-1.5 border-r border-slate-300 text-right w-24">
                  On-Site
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900 text-right w-20">
                  Delivery %
                </th>
                <th className="px-2 py-1.5">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {foundationGroups.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    No per-foundation material allocations recorded for{' '}
                    {scopeLabel.toLowerCase()}.
                  </td>
                </tr>
              ) : (
                foundationGroups.map((group) => (
                  <Fragment key={group.foundationId || '__general__'}>
                    <tr className="bg-slate-100/90 border-t border-b border-slate-900 font-bold text-slate-900 break-inside-avoid">
                      <td
                        colSpan={3}
                        className="px-2.5 py-1.5 border-r border-slate-300 uppercase tracking-wide text-[10px]"
                      >
                        {group.label}
                        {group.sublabel ? ` — ${group.sublabel}` : ''}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-300 text-right tabular-nums">
                        {formatNum(group.summary.totalEstimatedRequired)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-300 text-right tabular-nums">
                        {formatNum(group.summary.totalStockyardQty)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-300 text-right tabular-nums text-sky-900">
                        {formatNum(group.summary.totalSiteQty)}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900 text-right tabular-nums">
                        {formatMaterialDeliveryPct(
                          group.summary.overallDeliveryPct
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-[9.5px] font-normal text-slate-600">
                        {group.summary.itemCount}{' '}
                        {group.summary.itemCount === 1 ? 'material' : 'materials'}
                      </td>
                    </tr>
                    {group.items.map((mat, idx) => {
                      const pct = computeMaterialDeliveryPct(
                        mat.estimatedRequiredQty,
                        mat.siteQty
                      );
                      return (
                        <tr
                          key={mat.id}
                          className="border-b border-slate-200 odd:bg-white even:bg-slate-50/40 break-inside-avoid"
                        >
                          <td className="px-2 py-1.5 border-r border-slate-900 text-center text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2.5 py-1.5 border-r border-slate-900 font-semibold text-slate-900">
                            {resolveWeeklyMaterialDisplayName(
                              mat,
                              tracking.centralPool
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-center text-slate-600">
                            {mat.unit?.trim() || '—'}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums text-slate-700">
                            {formatNum(Number(mat.estimatedRequiredQty) || 0)}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums text-slate-700">
                            {formatNum(Number(mat.stockyardQty) || 0)}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-right tabular-nums font-semibold text-sky-900">
                            {formatNum(Number(mat.siteQty) || 0)}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 text-right tabular-nums font-bold text-slate-900">
                            {formatMaterialDeliveryPct(pct)}
                          </td>
                          <td className="px-2 py-1.5 text-slate-600">
                            {mat.remarks?.trim() || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-900 bg-slate-50 px-3 py-1.5 text-[9.5px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>
            Consolidated from Project Materials Tracking &amp; Latest Weekly Report · Quantities reconcile Central Source vs. Foundation Pad allocations
          </span>
          {tracking.notes?.trim() && (
            <span className="font-medium text-slate-700">
              Notes: {tracking.notes.trim()}
            </span>
          )}
        </div>
      </div>

      <ReportSignoffFooter
        details={reportDetails}
        fallbackDate={project.lastUpdated}
      />
    </div>
  );
}
