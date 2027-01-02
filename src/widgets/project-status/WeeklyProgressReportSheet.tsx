import { Fragment, useMemo } from 'react';
import {
  buildOverallProjectStatusReportData,
  formatDateWithWeekday,
} from '@/entities/project/calculations';
import { resolveWeeklyActivityScope } from '@/entities/project/activityLink';
import {
  getDiagramTraceSummary,
  projectStateAsOfDate,
} from '@/entities/project/diagramDateTrace';
import { resolveWeeklyDocumentationScope } from '@/entities/project/documentationPhotoLink';
import type {
  MastProjectState,
  WeeklyProgressReportEntry,
  WeeklyReportActivityStatus,
} from '@/entities/project/types';
import { computeVerticalMastMetrics } from '@/entities/project/verticalMastCalculations';
import {
  computeLogHaulingPct,
  computeMaterialDeliveryPct,
  computeWeeklyActivityStats,
  computeWeeklyLogHaulingSummary,
  computeWeeklyMaterialDeliverySummary,
  countLookaheadActivities,
  formatMaterialDeliveryPct,
  formatWeekRangeLabel,
  groupWeeklyActivitiesByDate,
  groupWeeklyDelaysByDate,
  groupWeeklyMaterialsByFoundation,
  normalizeLookaheadDays,
  normalizeWeeklyDelayItems,
  normalizeWeeklyLogHaulingItems,
  resolveWeeklyDelayCategory,
  resolveWeeklyMaterialDisplayName,
  sortLookaheadDaysChronologically,
  syncFoundationMaterialItemsWithCentralPool,
} from '@/entities/project/weeklyReport';
import type { MastSelectionTarget } from '@/shared/state/uiStore';
import { OverallVerticalMastStatusSheet } from '@/widgets/mast-tower/OverallVerticalMastStatusSheet';
import { OverallLidarStatusSheet } from '@/widgets/lidar/OverallLidarStatusSheet';
import { OverallProjectStatusSheet } from './OverallProjectStatusSheet';
import { computeLidarMetrics } from '@/entities/project/lidarCalculations';

const STATUS_STYLE: Record<
  WeeklyReportActivityStatus,
  { dot: string; badge: string }
> = {
  Completed: {
    dot: '#059669',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
  Ongoing: {
    dot: '#0284c7',
    badge: 'bg-sky-50 text-sky-800 border-sky-300',
  },
  Pending: {
    dot: '#64748b',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  Delayed: {
    dot: '#d97706',
    badge: 'bg-amber-50 text-amber-800 border-amber-300',
  },
};

export function WeeklyProgressReportSheet({
  project,
  report,
  onSelectFoundation,
  onSelectMastTarget,
  clientSafe = false,
  showMaterialDelivery,
  showLogHauling,
  showIndividualFoundationStatus,
  diagramTraceDateOverride,
}: {
  project: MastProjectState;
  report: WeeklyProgressReportEntry;
  onSelectFoundation?: (id: string) => void;
  onSelectMastTarget?: (target: MastSelectionTarget) => void;
  clientSafe?: boolean;
  /** Overrides report.showMaterialDeliveryOnPrint when explicitly passed (e.g. live PDF print modal toggle). */
  showMaterialDelivery?: boolean;
  /** Overrides report.showLogHaulingOnPrint when explicitly passed (e.g. live PDF print modal toggle). */
  showLogHauling?: boolean;
  /** Overrides report.showIndividualFoundationStatusOnPrint when explicitly passed (e.g. live PDF print modal toggle). */
  showIndividualFoundationStatus?: boolean;
  /** Optional explicit trace date ('YYYY-MM-DD') or '' to force live current diagram state. */
  diagramTraceDateOverride?: string | null;
}) {
  const isVerticalMast = project.projectType === 'vertical_mast';
  const isLidarProject = project.projectType === 'lidar';
  const includeMaterialDelivery =
    showMaterialDelivery ?? report.showMaterialDeliveryOnPrint !== false;
  const includeLogHauling =
    showLogHauling ?? report.showLogHaulingOnPrint !== false;
  const includeIndividualFoundationStatus =
    showIndividualFoundationStatus ??
    report.showIndividualFoundationStatusOnPrint !== false;

  const effectiveTraceDate = useMemo(() => {
    if (diagramTraceDateOverride !== undefined) {
      return diagramTraceDateOverride?.trim() || '';
    }
    if (report.disableDiagramDateTrace) return '';
    return report.diagramAsOfDate?.trim() || report.weekEndDate?.trim() || '';
  }, [
    diagramTraceDateOverride,
    report.disableDiagramDateTrace,
    report.diagramAsOfDate,
    report.weekEndDate,
  ]);

  const tracedProject = useMemo(
    () => (effectiveTraceDate ? projectStateAsOfDate(project, effectiveTraceDate) : project),
    [project, effectiveTraceDate]
  );

  const traceSummary = useMemo(
    () => (effectiveTraceDate ? getDiagramTraceSummary(project, effectiveTraceDate) : null),
    [project, effectiveTraceDate]
  );

  const overallProgressPct = useMemo(() => {
    if (isLidarProject) {
      return computeLidarMetrics(tracedProject).overallProgressPct;
    }
    if (isVerticalMast) {
      return computeVerticalMastMetrics(tracedProject).overallProgressPct;
    }
    return buildOverallProjectStatusReportData(tracedProject).metrics.overallProgressPct;
  }, [isLidarProject, isVerticalMast, tracedProject]);

  const visibleActivities = useMemo(
    () =>
      (report.activities ?? []).filter(
        (a) => resolveWeeklyActivityScope(a) !== 'daily_only'
      ),
    [report.activities]
  );

  const validActivities = useMemo(
    () => visibleActivities.filter((a) => a.description.trim().length > 0),
    [visibleActivities]
  );

  const activityDayGroups = useMemo(
    () => groupWeeklyActivitiesByDate(validActivities),
    [validActivities]
  );

  const hasDatedActivities = useMemo(
    () => activityDayGroups.some((g) => g.date.length > 0),
    [activityDayGroups]
  );

  const validDelays = useMemo(
    () => normalizeWeeklyDelayItems(report.delayItems),
    [report.delayItems]
  );

  const delayDayGroups = useMemo(
    () => groupWeeklyDelaysByDate(validDelays),
    [validDelays]
  );

  const hasDatedDelays = useMemo(
    () => delayDayGroups.some((g) => g.date.length > 0),
    [delayDayGroups]
  );

  const validLookaheadDays = useMemo(
    () =>
      sortLookaheadDaysChronologically(
        normalizeLookaheadDays(report.nextWeekPlanDays)
      ),
    [report.nextWeekPlanDays]
  );

  const lookaheadCounts = useMemo(
    () => countLookaheadActivities(validLookaheadDays),
    [validLookaheadDays]
  );

  const validDocs = useMemo(
    () =>
      (report.documentationItems ?? []).filter(
        (d) =>
          resolveWeeklyDocumentationScope(d) !== 'daily_only' &&
          (Boolean(d.photoDataUrl) || d.description.trim().length > 0)
      ),
    [report.documentationItems]
  );

  const validMaterialItems = useMemo(
    () =>
      syncFoundationMaterialItemsWithCentralPool(
        (report.materialDeliveryItems ?? []).filter(
          (m) =>
            m.materialName.trim().length > 0 ||
            (Number(m.estimatedRequiredQty) || 0) > 0 ||
            (Number(m.stockyardQty) || 0) > 0 ||
            (Number(m.siteQty) || 0) > 0
        ),
        report.centralMaterialPool
      ),
    [report.materialDeliveryItems, report.centralMaterialPool]
  );

  const materialGroups = useMemo(
    () => groupWeeklyMaterialsByFoundation(validMaterialItems, project.foundations),
    [validMaterialItems, project.foundations]
  );

  const hasFoundationMaterialGroups = useMemo(
    () => materialGroups.some((g) => g.foundationId.length > 0),
    [materialGroups]
  );

  const foundationMaterialGroupCount = useMemo(
    () => materialGroups.filter((g) => g.foundationId.length > 0).length,
    [materialGroups]
  );

  const materialSummary = useMemo(
    () => computeWeeklyMaterialDeliverySummary(validMaterialItems),
    [validMaterialItems]
  );

  const validLogHaulingItems = useMemo(
    () => normalizeWeeklyLogHaulingItems(report.logHaulingItems),
    [report.logHaulingItems]
  );

  const logHaulingSummary = useMemo(
    () => computeWeeklyLogHaulingSummary(validLogHaulingItems),
    [validLogHaulingItems]
  );

  const shouldRenderLogHaulingSection =
    includeLogHauling &&
    (validLogHaulingItems.length > 0 || Boolean(report.logHaulingNotes?.trim()));

  const stats = useMemo(
    () => computeWeeklyActivityStats(visibleActivities),
    [visibleActivities]
  );

  const periodLabel = formatWeekRangeLabel(
    report.weekStartDate,
    report.weekEndDate
  );

  const defaultHeading = isLidarProject
    ? 'WEEKLY PV LIDAR STATION PROGRESS REPORT'
    : isVerticalMast
      ? 'WEEKLY VERTICAL MAST PROGRESS REPORT'
      : 'WEEKLY PROGRESS REPORT';
  const titleOverride = report.title?.trim()
    ? report.title.trim().toUpperCase()
    : defaultHeading;

  const subtitleOverride = `Week #${report.weekNumber} (${periodLabel}) · Overall Progress: ${overallProgressPct}% · Weekly Activities: ${stats.completed}/${stats.total} Completed`;

  const topBanner = (
    <div className="border-b-2 border-slate-900 bg-slate-50 grid grid-cols-12 divide-y sm:divide-y-0 sm:divide-x pdf-desktop:divide-y-0 pdf-desktop:divide-x print:divide-y-0 print:divide-x divide-slate-900 text-[11px]">
      <div className="col-span-6 sm:col-span-2 pdf-desktop:col-span-2 print:col-span-2 px-2.5 py-1.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
          Report Week
        </div>
        <div className="font-bold text-slate-900 tabular-nums mt-0.5">
          Week #{report.weekNumber}
        </div>
      </div>

      <div className="col-span-6 sm:col-span-4 pdf-desktop:col-span-4 print:col-span-4 px-2.5 py-1.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
          Reporting Period
        </div>
        <div className="font-semibold text-slate-900 mt-0.5">{periodLabel}</div>
      </div>

      <div className="col-span-8 sm:col-span-4 pdf-desktop:col-span-4 print:col-span-4 px-2.5 py-1.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
          Weekly Activity Status
        </div>
        <div
          data-testid="sheet-activity-status-banner"
          className="font-semibold text-slate-900 tabular-nums mt-0.5"
        >
          {stats.total} Total ·{' '}
          <span className="text-emerald-700">{stats.completed} Done</span> ·{' '}
          <span className="text-sky-700">{stats.ongoing} Ongoing</span>
          {stats.pending > 0 && (
            <span className="text-slate-600"> · {stats.pending} Pending</span>
          )}
          {stats.delayed > 0 && (
            <span className="text-amber-700"> · {stats.delayed} Delayed</span>
          )}
          {validDelays.length > 0 && (
            <span className="text-amber-800 font-bold">
              {' '}
              · {validDelays.length}{' '}
              {validDelays.length === 1 ? 'Delay Logged' : 'Delays Logged'}
            </span>
          )}
        </div>
      </div>

      <div className="col-span-4 sm:col-span-2 pdf-desktop:col-span-2 print:col-span-2 px-2.5 py-1.5">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
          {effectiveTraceDate ? 'Diagram Snapshot' : 'Documentation'}
        </div>
        {effectiveTraceDate ? (
          <div className="mt-0.5 space-y-0.5">
            <div
              data-testid="sheet-diagram-trace-badge"
              className="font-bold text-sky-800 text-[10.5px] leading-tight"
            >
              As of {formatDateWithWeekday(effectiveTraceDate)}
            </div>
            {!clientSafe && traceSummary && traceSummary.undatedCheckedCount > 0 && (
              <div className="text-[9.5px] font-semibold text-amber-700 leading-tight">
                {traceSummary.undatedCheckedCount} undated stage
                {traceSummary.undatedCheckedCount === 1 ? '' : 's'}
              </div>
            )}
          </div>
        ) : (
          <div className="font-bold text-slate-900 tabular-nums mt-0.5">
            {validDocs.length} {validDocs.length === 1 ? 'Entry' : 'Entries'}
          </div>
        )}
      </div>
    </div>
  );

  const additionalSections = (
    <>
      {/* Weekly Activities & Status Table */}
      <div className="border-t-2 border-slate-900">
        <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2">
          <span>Activities for the Week — Week #{report.weekNumber}</span>
          <span
            data-testid="sheet-activity-summary-header"
            className="text-[11px] font-semibold text-slate-600 normal-case tabular-nums"
          >
            {stats.completed}/{stats.total} Completed ({stats.completionPct}%)
          </span>
        </div>

        {report.summaryNotes?.trim() && (
          <div className="px-3 py-2 bg-slate-50/70 border-b border-slate-900 text-[11px] leading-relaxed space-y-0.5">
            <div className="font-bold uppercase text-[10px] tracking-wider text-slate-600">
              Weekly Summary:
            </div>
            <div className="text-slate-800 whitespace-pre-line">
              {report.summaryNotes.trim()}
            </div>
          </div>
        )}

        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[680px] print:min-w-0 table-fixed text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-900 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-800">
              <th className="px-2 py-1.5 border-r border-slate-900 text-center w-9">
                #
              </th>
              <th className="px-2 py-1.5 border-r border-slate-900 w-28">
                Location
              </th>
              <th className="px-2 py-1.5 border-r border-slate-900">
                Activity Description
              </th>
              <th className="px-2 py-1.5 border-r border-slate-900 text-center w-28">
                Status
              </th>
              <th className="px-2 py-1.5 w-40">Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 text-[11px]">
            {validActivities.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-4 text-center text-slate-500 italic"
                >
                  No weekly activities recorded for this reporting period.
                </td>
              </tr>
            ) : hasDatedActivities ? (
              activityDayGroups.map((group) => {
                const dayStats = computeWeeklyActivityStats(group.items);
                return (
                  <Fragment key={group.date || '__undated__'}>
                    <tr className="bg-slate-100/90 border-t border-b border-slate-900 break-inside-avoid">
                      <td
                        colSpan={3}
                        className="px-2.5 py-1.5 border-r border-slate-900 font-bold text-slate-900 text-[11px] break-words"
                      >
                        {group.date
                          ? formatDateWithWeekday(group.date)
                          : 'General / Unscheduled'}
                      </td>
                      <td
                        colSpan={2}
                        className="px-2.5 py-1.5 text-[10px] font-semibold text-slate-600 tabular-nums"
                      >
                        {dayStats.total}{' '}
                        {dayStats.total === 1 ? 'activity' : 'activities'}
                        {dayStats.completed > 0
                          ? ` · ${dayStats.completed} Completed`
                          : ''}
                      </td>
                    </tr>
                    {group.items.map((act, idx) => {
                      const style =
                        STATUS_STYLE[act.status] ?? STATUS_STYLE.Ongoing;
                      return (
                        <tr key={act.id} className="break-inside-avoid">
                          <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top font-bold text-slate-700 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 align-top font-semibold text-slate-900 break-words">
                            {act.location?.trim() || 'Site Wide'}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 align-top text-slate-900 break-words">
                            {act.description.trim()}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${style.badge}`}
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: style.dot }}
                              />
                              {act.status}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 align-top text-[10.5px] text-slate-700 break-words">
                            {act.remarks?.trim() || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })
            ) : (
              validActivities.map((act, idx) => {
                const style = STATUS_STYLE[act.status] ?? STATUS_STYLE.Ongoing;
                return (
                  <tr key={act.id} className="break-inside-avoid">
                    <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top font-bold text-slate-700 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-2 py-1.5 border-r border-slate-900 align-top font-semibold text-slate-900 break-words">
                      {act.location?.trim() || 'Site Wide'}
                    </td>
                    <td className="px-2 py-1.5 border-r border-slate-900 align-top text-slate-900 break-words">
                      {act.description.trim()}
                    </td>
                    <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${style.badge}`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: style.dot }}
                        />
                        {act.status}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 align-top text-[10.5px] text-slate-700 break-words">
                      {act.remarks?.trim() || '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>

        {validDelays.length > 0 && (
          <div
            data-testid="print-weekly-delays-section"
            className="border-t-2 border-slate-900"
          >
            <div className="px-3 py-1.5 bg-amber-50 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2 text-slate-900">
              <span>
                Project Delays &amp; Implementation Constraints — Week #
                {report.weekNumber}
              </span>
              <span className="text-[11px] font-bold text-amber-900 normal-case tabular-nums">
                {hasDatedDelays
                  ? `${delayDayGroups.length} ${delayDayGroups.length === 1 ? 'Day' : 'Days'} · `
                  : ''}
                {validDelays.length}{' '}
                {validDelays.length === 1 ? 'Delay Reported' : 'Delays Reported'}
              </span>
            </div>

            <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[700px] print:min-w-0 table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-900 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-800">
                  <th className="px-2 py-1.5 border-r border-slate-900 text-center w-9">
                    #
                  </th>
                  <th className="px-2 py-1.5 border-r border-slate-900 w-28">
                    {hasDatedDelays ? 'Affected Area' : 'Date / Area'}
                  </th>
                  <th className="px-2 py-1.5 border-r border-slate-900 w-28">
                    Category
                  </th>
                  <th className="px-2 py-1.5 border-r border-slate-900">
                    Delay / Constraint Description
                  </th>
                  <th className="px-2 py-1.5 w-52">
                    Schedule Impact &amp; Mitigation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 text-[11px]">
                {hasDatedDelays
                  ? delayDayGroups.map((group) => (
                      <Fragment key={group.date || '__undated__'}>
                        <tr
                          data-testid="print-weekly-delay-day-row"
                          className="bg-amber-50/75 border-t border-b border-slate-900 break-inside-avoid"
                        >
                          <td
                            colSpan={3}
                            className="px-2.5 py-1.5 border-r border-slate-900 font-bold text-slate-900 text-[11px] break-words"
                          >
                            {group.date
                              ? formatDateWithWeekday(group.date)
                              : 'General / During Week'}
                          </td>
                          <td
                            colSpan={2}
                            className="px-2.5 py-1.5 text-[10px] font-bold text-amber-900 tabular-nums"
                          >
                            {group.items.length}{' '}
                            {group.items.length === 1 ? 'delay' : 'delays'}
                          </td>
                        </tr>
                        {group.items.map((delay, idx) => {
                          const category = resolveWeeklyDelayCategory(
                            delay.category
                          );
                          return (
                            <tr key={delay.id} className="break-inside-avoid">
                              <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top font-bold text-amber-900 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-900 align-top font-semibold text-slate-900 break-words">
                                {delay.location?.trim() || 'Site Wide'}
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-900 align-top">
                                <span className="inline-block px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-[9.5px] font-bold text-amber-900 leading-tight break-words">
                                  {category}
                                </span>
                              </td>
                              <td className="px-2 py-1.5 border-r border-slate-900 align-top text-slate-900 break-words whitespace-pre-line">
                                {delay.description || '—'}
                              </td>
                              <td className="px-2 py-1.5 align-top text-[10.5px] text-slate-800 break-words space-y-1">
                                {delay.impact ? (
                                  <div>
                                    <span className="font-bold text-amber-900">
                                      Impact:{' '}
                                    </span>
                                    <span>{delay.impact}</span>
                                  </div>
                                ) : null}
                                {delay.mitigation ? (
                                  <div>
                                    <span className="font-bold text-slate-700">
                                      Action:{' '}
                                    </span>
                                    <span>{delay.mitigation}</span>
                                  </div>
                                ) : null}
                                {!delay.impact && !delay.mitigation && (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))
                  : validDelays.map((delay, idx) => {
                      const category = resolveWeeklyDelayCategory(
                        delay.category
                      );
                      return (
                        <tr key={delay.id} className="break-inside-avoid">
                          <td className="px-2 py-1.5 border-r border-slate-900 text-center align-top font-bold text-amber-900 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 align-top break-words">
                            <div className="font-semibold text-slate-900 text-[10.5px]">
                              During Week
                            </div>
                            <div className="text-[10px] font-medium text-slate-600 mt-0.5">
                              {delay.location?.trim() || 'Site Wide'}
                            </div>
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 align-top">
                            <span className="inline-block px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-[9.5px] font-bold text-amber-900 leading-tight break-words">
                              {category}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900 align-top text-slate-900 break-words whitespace-pre-line">
                            {delay.description || '—'}
                          </td>
                          <td className="px-2 py-1.5 align-top text-[10.5px] text-slate-800 break-words space-y-1">
                            {delay.impact ? (
                              <div>
                                <span className="font-bold text-amber-900">
                                  Impact:{' '}
                                </span>
                                <span>{delay.impact}</span>
                              </div>
                            ) : null}
                            {delay.mitigation ? (
                              <div>
                                <span className="font-bold text-slate-700">
                                  Action:{' '}
                                </span>
                                <span>{delay.mitigation}</span>
                              </div>
                            ) : null}
                            {!delay.impact && !delay.mitigation && (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
            </div>
          </div>
        )}

        {(validLookaheadDays.length > 0 || report.nextWeekPlan?.trim()) && (
          <div
            data-testid="print-lookahead-section"
            className="border-t-2 border-slate-900"
          >
            <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2">
              <span>Next Week Plan / Lookahead</span>
              {validLookaheadDays.length > 0 && (
                <span className="text-[11px] font-semibold text-slate-600 normal-case tabular-nums">
                  {lookaheadCounts.dayCount}{' '}
                  {lookaheadCounts.dayCount === 1 ? 'Day' : 'Days'} ·{' '}
                  {lookaheadCounts.activityCount}{' '}
                  {lookaheadCounts.activityCount === 1
                    ? 'Planned Activity'
                    : 'Planned Activities'}
                </span>
              )}
            </div>

            {validLookaheadDays.length > 0 && (
              <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[540px] print:min-w-0 text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-900 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-800">
                    <th className="px-2.5 py-1.5 border-r border-slate-900 w-48">
                      Target Date
                    </th>
                    <th className="px-2.5 py-1.5">Planned Activities</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300 text-[11px]">
                  {validLookaheadDays.map((day) => (
                    <tr key={day.id} className="break-inside-avoid">
                      <td className="px-2.5 py-1.5 border-r border-slate-900 align-top font-bold text-slate-900 whitespace-nowrap">
                        {day.date.trim()
                          ? formatDateWithWeekday(day.date)
                          : 'Unscheduled Date'}
                      </td>
                      <td className="px-2.5 py-1.5 align-top text-slate-900">
                        <ul className="list-disc pl-4 space-y-0.5 leading-snug">
                          {day.activities.map((item, idx) => (
                            <li key={`${day.id}-${idx}`}>{item}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}

            {report.nextWeekPlan?.trim() && (
              <div
                className={`px-3 py-2 bg-slate-50/70 text-[11px] leading-relaxed space-y-0.5 ${
                  validLookaheadDays.length > 0
                    ? 'border-t border-slate-900'
                    : ''
                }`}
              >
                <div className="font-bold uppercase text-[10px] tracking-wider text-slate-600">
                  {validLookaheadDays.length > 0
                    ? 'Additional Lookahead Notes:'
                    : 'Next Week Plan / Lookahead:'}
                </div>
                <div className="text-slate-800 whitespace-pre-line">
                  {report.nextWeekPlan.trim()}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Material Delivery Progress Table (toggleable for PDF / Print — quantities kept private, progress % & remarks only) */}
      {includeMaterialDelivery && (
        <div className="border-t-2 border-slate-900">
          <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Material Delivery Progress
              {hasFoundationMaterialGroups ? ' by Foundation' : ''} — Week #
              {report.weekNumber}
            </span>
            <span
              data-testid="sheet-material-summary-header"
              className="text-[11px] font-semibold text-slate-600 normal-case tabular-nums"
            >
              {foundationMaterialGroupCount > 0 && (
                <>
                  {foundationMaterialGroupCount}{' '}
                  {foundationMaterialGroupCount === 1
                    ? 'Foundation'
                    : 'Foundations'}{' '}
                  ·{' '}
                </>
              )}
              {materialSummary.itemCount}{' '}
              {materialSummary.itemCount === 1 ? 'Material' : 'Materials'} · Overall Site Delivery:{' '}
              <strong className="text-slate-900">
                {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
              </strong>
            </span>
          </div>

          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[640px] print:min-w-0 text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-900 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-800">
                <th className="px-2 py-1.5 border-r border-slate-900 text-center w-10">
                  #
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900">
                  Material
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900 text-center w-48">
                  Delivery Progress
                </th>
                <th className="px-2 py-1.5 w-60">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[11px]">
              {validMaterialItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-4 text-center text-slate-500 italic"
                  >
                    No material delivery progress recorded for this reporting period.
                  </td>
                </tr>
              ) : hasFoundationMaterialGroups ? (
                materialGroups.map((group) => {
                  const groupPct = group.summary.overallDeliveryPct;
                  const groupBarWidth = Math.min(100, Math.max(0, groupPct));
                  const groupBarColor =
                    groupPct >= 100
                      ? 'bg-emerald-700'
                      : groupPct >= 50
                        ? 'bg-sky-700'
                        : 'bg-amber-600';
                  return (
                    <Fragment key={group.foundationId || '__general__'}>
                      <tr className="bg-slate-100/90 border-t border-b border-slate-900 break-inside-avoid">
                        <td
                          colSpan={2}
                          className="px-2.5 py-1.5 border-r border-slate-900 font-bold text-slate-900 text-[11px]"
                        >
                          <span>{group.label}</span>
                          {group.sublabel && (
                            <span className="ml-1.5 font-normal text-[10px] text-slate-600">
                              — {group.sublabel}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-900">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-300 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${groupBarColor}`}
                                style={{ width: `${groupBarWidth}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10.5px] text-slate-900 tabular-nums w-11 text-right">
                              {formatMaterialDeliveryPct(groupPct)}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                          {group.summary.itemCount}{' '}
                          {group.summary.itemCount === 1 ? 'material' : 'materials'}
                        </td>
                      </tr>
                      {group.items.map((mat, idx) => {
                        const pct = computeMaterialDeliveryPct(
                          mat.estimatedRequiredQty,
                          mat.siteQty
                        );
                        const barWidth = Math.min(100, Math.max(0, pct));
                        const barColor =
                          pct >= 100
                            ? 'bg-emerald-600'
                            : pct >= 50
                              ? 'bg-sky-600'
                              : 'bg-amber-500';
                        return (
                          <tr key={mat.id} className="break-inside-avoid">
                            <td className="px-2 py-1.5 border-r border-slate-900 text-center font-bold text-slate-600 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-900 font-semibold text-slate-900">
                              {resolveWeeklyMaterialDisplayName(
                                mat,
                                report.centralMaterialPool
                              )}
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-900">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${barColor}`}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className="font-bold text-[10.5px] text-slate-900 tabular-nums w-11 text-right">
                                  {formatMaterialDeliveryPct(pct)}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-[10.5px] text-slate-700">
                              {mat.remarks?.trim() || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })
              ) : (
                validMaterialItems.map((mat, idx) => {
                  const pct = computeMaterialDeliveryPct(
                    mat.estimatedRequiredQty,
                    mat.siteQty
                  );
                  const barWidth = Math.min(100, Math.max(0, pct));
                  const barColor =
                    pct >= 100
                      ? 'bg-emerald-600'
                      : pct >= 50
                        ? 'bg-sky-600'
                        : 'bg-amber-500';
                  return (
                    <tr key={mat.id} className="break-inside-avoid">
                      <td className="px-2 py-1.5 border-r border-slate-900 text-center font-bold text-slate-700 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900 font-semibold text-slate-900">
                        {resolveWeeklyMaterialDisplayName(
                          mat,
                          report.centralMaterialPool
                        )}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <span className="font-bold text-[10.5px] text-slate-900 tabular-nums w-11 text-right">
                            {formatMaterialDeliveryPct(pct)}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-[10.5px] text-slate-700">
                        {mat.remarks?.trim() || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {validMaterialItems.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-slate-100 text-[11px] font-bold text-slate-900">
                  <td
                    colSpan={2}
                    className="px-2 py-1.5 border-r border-slate-900 uppercase tracking-wide text-[10.5px]"
                  >
                    Overall Material Delivery Progress
                  </td>
                  <td className="px-2 py-1.5 border-r border-slate-900">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2.5 bg-slate-300 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            materialSummary.overallDeliveryPct >= 100
                              ? 'bg-emerald-700'
                              : materialSummary.overallDeliveryPct >= 50
                                ? 'bg-sky-700'
                                : 'bg-amber-600'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(0, materialSummary.overallDeliveryPct))}%`,
                          }}
                        />
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[10.5px] font-bold tabular-nums">
                        {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
                      </span>
                    </div>
                  </td>
                  <td
                    data-testid="sheet-material-summary-footer"
                    className="px-2 py-1.5 text-[10px] font-medium text-slate-600"
                  >
                    {foundationMaterialGroupCount > 0
                      ? `${foundationMaterialGroupCount} ${foundationMaterialGroupCount === 1 ? 'foundation' : 'foundations'} · `
                      : ''}
                    {materialSummary.itemCount}{' '}
                    {materialSummary.itemCount === 1 ? 'material tracked' : 'materials tracked'}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
          </div>

          {report.materialDeliveryNotes?.trim() && (
            <div className="px-3 py-2 bg-slate-50/70 border-t border-slate-900 text-[11px] leading-relaxed space-y-0.5">
              <div className="font-bold uppercase text-[10px] tracking-wider text-slate-600">
                Material Notes / Remarks:
              </div>
              <div className="text-slate-800 whitespace-pre-line break-words">
                {report.materialDeliveryNotes.trim()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Log Hauling Progress (Felled Logs on Site -> Stockyard) */}
      {shouldRenderLogHaulingSection && (
        <div
          data-testid="print-weekly-log-hauling-section"
          className="border-t-2 border-slate-900"
        >
          <div className="px-3 py-1.5 bg-emerald-50/75 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Log Hauling Progress (Felled Logs: Site → Stockyard) — Week #
              {report.weekNumber}
            </span>
            <span className="text-[11px] font-semibold text-slate-700 normal-case tabular-nums">
              {logHaulingSummary.itemCount}{' '}
              {logHaulingSummary.itemCount === 1 ? 'Batch' : 'Batches'} · Overall
              Hauled to Stockyard:{' '}
              <strong className="text-emerald-900">
                {formatMaterialDeliveryPct(logHaulingSummary.overallHaulingPct)}
              </strong>
            </span>
          </div>

          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[680px] print:min-w-0 table-fixed text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-900 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-800">
                <th className="px-2 py-1.5 border-r border-slate-900 w-9 text-center">
                  #
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900 w-32">
                  Source Area
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900">
                  Felled Logs / Description
                </th>
                <th className="px-2 py-1.5 border-r border-slate-900 text-center w-44">
                  Hauling Progress
                </th>
                <th className="px-2 py-1.5 w-52">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300 text-[11px]">
              {validLogHaulingItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-4 text-center text-slate-500 italic"
                  >
                    No felled log hauling progress recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                validLogHaulingItems.map((logItem, idx) => {
                  const pct = computeLogHaulingPct(
                    logItem.felledSiteQty,
                    logItem.hauledToStockyardQty
                  );
                  const barWidth = Math.min(100, Math.max(0, pct));
                  const barColor =
                    pct >= 100
                      ? 'bg-emerald-600'
                      : pct >= 50
                        ? 'bg-sky-600'
                        : 'bg-amber-500';
                  return (
                    <tr key={logItem.id} className="break-inside-avoid">
                      <td className="px-2 py-1.5 border-r border-slate-900 text-center font-bold text-slate-700 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900 font-semibold text-slate-800 break-words">
                        {logItem.location?.trim() || 'Site Wide'}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900 font-semibold text-slate-900 break-words">
                        {logItem.logDescription.trim() || 'Felled Logs'}
                      </td>
                      <td className="px-2 py-1.5 border-r border-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <span className="font-bold text-[10.5px] text-slate-900 tabular-nums w-11 text-right">
                            {formatMaterialDeliveryPct(pct)}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-[10.5px] text-slate-700 break-words">
                        {logItem.remarks?.trim() || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {validLogHaulingItems.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-slate-100 text-[11px] font-bold text-slate-900">
                  <td
                    colSpan={3}
                    className="px-2 py-1.5 border-r border-slate-900 uppercase tracking-wide text-[10.5px]"
                  >
                    Overall Log Hauling Progress (Site → Stockyard)
                  </td>
                  <td className="px-2 py-1.5 border-r border-slate-900">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2.5 bg-slate-300 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            logHaulingSummary.overallHaulingPct >= 100
                              ? 'bg-emerald-700'
                              : logHaulingSummary.overallHaulingPct >= 50
                                ? 'bg-sky-700'
                                : 'bg-amber-600'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(0, logHaulingSummary.overallHaulingPct))}%`,
                          }}
                        />
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[10.5px] font-bold tabular-nums">
                        {formatMaterialDeliveryPct(
                          logHaulingSummary.overallHaulingPct
                        )}
                      </span>
                    </div>
                  </td>
                  <td
                    data-testid="sheet-log-hauling-summary-footer"
                    className="px-2 py-1.5 text-[10px] font-medium text-slate-600 tabular-nums"
                  >
                    {logHaulingSummary.itemCount}{' '}
                    {logHaulingSummary.itemCount === 1
                      ? 'log batch tracked'
                      : 'log batches tracked'}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
          </div>

          {report.logHaulingNotes?.trim() && (
            <div className="px-3 py-2 bg-slate-50/70 border-t border-slate-900 text-[11px] leading-relaxed space-y-0.5">
              <div className="font-bold uppercase text-[10px] tracking-wider text-slate-600">
                Log Hauling Notes / Remarks:
              </div>
              <div className="text-slate-800 whitespace-pre-line">
                {report.logHaulingNotes.trim()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Weekly Documentation Photo Grid */}
      <div className="border-t-2 border-slate-900">
        <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-xs flex flex-wrap items-center justify-between gap-2">
          <span>Weekly Site Documentation — Week #{report.weekNumber}</span>
          <span className="text-[11px] font-semibold text-slate-600 normal-case tabular-nums">
            {validDocs.length}{' '}
            {validDocs.length === 1 ? 'Documentation Item' : 'Documentation Items'}
          </span>
        </div>

        {validDocs.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-slate-500 italic">
            No weekly photo documentation attached for this period.
          </div>
        ) : (
          <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 pdf-desktop:grid-cols-2 print:grid-cols-2 gap-2.5">
            {validDocs.map((doc, idx) => (
              <div
                key={doc.id}
                className="border border-slate-900 bg-white flex flex-col break-inside-avoid"
              >
                <div className="px-2.5 py-1 bg-slate-50 border-b border-slate-900 flex items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-slate-900 tabular-nums">
                      Photo #{idx + 1}
                    </span>
                    {doc.location?.trim() && (
                      <span className="px-1.5 py-0.2 rounded bg-white border border-slate-300 font-semibold text-slate-700 truncate">
                        {doc.location.trim()}
                      </span>
                    )}
                  </div>
                  {doc.date?.trim() && (
                    <span className="text-slate-600 font-medium shrink-0">
                      {formatDateWithWeekday(doc.date)}
                    </span>
                  )}
                </div>

                {doc.photoDataUrl ? (
                  <div className="h-48 bg-slate-50 border-b border-slate-300 flex items-center justify-center p-1.5">
                    <img
                      src={doc.photoDataUrl}
                      alt={doc.description || doc.photoName || `Weekly Photo ${idx + 1}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-24 bg-slate-50 border-b border-slate-300 flex items-center justify-center text-[10.5px] text-slate-400 italic">
                    No photo attached
                  </div>
                )}

                <div className="px-2.5 py-2 space-y-0.5 text-[11px]">
                  <div className="font-semibold text-slate-900 leading-snug">
                    {doc.description.trim() || 'Site documentation'}
                  </div>
                  {doc.remarks?.trim() && (
                    <div className="text-[10.5px] text-slate-600 leading-snug">
                      Remarks: {doc.remarks.trim()}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  if (isLidarProject) {
    return (
      <OverallLidarStatusSheet
        project={tracedProject}
        titleOverride={titleOverride}
        subtitleOverride={subtitleOverride}
        reportDateOverride={report.weekEndDate || project.lastUpdated}
        preparedByOverride={report.preparedBy?.trim() || undefined}
        topBanner={topBanner}
        additionalSections={additionalSections}
      />
    );
  }

  if (isVerticalMast) {
    return (
      <OverallVerticalMastStatusSheet
        project={tracedProject}
        onSelectTarget={onSelectMastTarget}
        clientSafe={clientSafe}
        titleOverride={titleOverride}
        subtitleOverride={subtitleOverride}
        reportDateOverride={report.weekEndDate || project.lastUpdated}
        preparedByOverride={report.preparedBy?.trim() || undefined}
        topBanner={topBanner}
        additionalSections={additionalSections}
      />
    );
  }

  return (
    <OverallProjectStatusSheet
      project={tracedProject}
      onSelectFoundation={onSelectFoundation}
      clientSafe={clientSafe}
      titleOverride={titleOverride}
      subtitleOverride={subtitleOverride}
      reportDateOverride={report.weekEndDate || project.lastUpdated}
      preparedByOverride={report.preparedBy?.trim() || undefined}
      topBanner={topBanner}
      additionalSections={additionalSections}
      showIndividualFoundationStatus={includeIndividualFoundationStatus}
    />
  );
}
