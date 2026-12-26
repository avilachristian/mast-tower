import { useMemo, type ReactNode } from 'react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import { STATUS_META } from '@/entities/project/mast2Baseline';
import {
  LIDAR_DESIGN_SPECS,
  LIDAR_SUBSYSTEM_STATUS_META,
} from '@/entities/project/lidarBaseline';
import { buildLidarOverviewData } from '@/entities/project/lidarCalculations';
import type { MastProjectState } from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import {
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';
import { LidarElevation2D } from './LidarElevation2D';
import { LidarPlan2D } from './LidarPlan2D';

export function OverallLidarStatusSheet({
  project,
  onSelectTarget,
  titleOverride,
  subtitleOverride,
  reportDateOverride,
  preparedByOverride,
  topBanner,
  additionalSections,
}: {
  project: MastProjectState;
  onSelectTarget?: (target: LidarSelectionTarget) => void;
  titleOverride?: string;
  subtitleOverride?: string;
  reportDateOverride?: string;
  preparedByOverride?: string;
  topBanner?: ReactNode;
  additionalSections?: ReactNode;
}) {
  const { lidar, metrics } = useMemo(
    () => buildLidarOverviewData(project),
    [project]
  );

  const reportDetails = useMemo(
    () =>
      resolveReportDetails(project, {
        ...(reportDateOverride ? { reportDate: reportDateOverride } : {}),
        ...(preparedByOverride ? { preparedBy: preparedByOverride } : {}),
      }),
    [project, reportDateOverride, preparedByOverride]
  );

  const effectiveSubtitle =
    subtitleOverride ??
    `Overall Station Progress: ${metrics.overallProgressPct}% · ${metrics.completedFootings}/${metrics.totalFootings} Footings Complete · ${metrics.commissionedSubsystems}/${metrics.totalSubsystems} Systems Commissioned`;

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2">
      <ReportLetterhead
        details={reportDetails}
        defaultTitle={titleOverride || 'OVERALL PV LIDAR STATION STATUS REPORT'}
        subtitle={effectiveSubtitle}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={reportDateOverride || project.lastUpdated}
      />

      <div className="border-2 border-slate-900 bg-white text-xs">
        {topBanner}

        {/* Dual 2D CAD Diagrams */}
        <div className="grid grid-cols-1 sm:grid-cols-12 pdf-desktop:grid-cols-12 print:grid-cols-12 border-b-2 border-slate-900 divide-y sm:divide-y-0 sm:divide-x-2 pdf-desktop:divide-y-0 pdf-desktop:divide-x-2 print:divide-y-0 print:divide-x-2 divide-slate-900">
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2 flex flex-col">
            <div className="text-[11px] font-bold text-slate-700 text-center pb-1 uppercase tracking-wide">
              2D Compound Plan ({LIDAR_DESIGN_SPECS.compoundLengthMm} ×{' '}
              {LIDAR_DESIGN_SPECS.compoundWidthMm} mm Enclosure)
            </div>
            <LidarPlan2D
              lidar={lidar}
              onSelectTarget={onSelectTarget}
              compact
            />
          </div>
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2 flex flex-col">
            <div className="text-[11px] font-bold text-slate-700 text-center pb-1 uppercase tracking-wide">
              2D Side &amp; Front Elevations ({LIDAR_DESIGN_SPECS.pvArraySpanMm} mm PV Span)
            </div>
            <LidarElevation2D
              lidar={lidar}
              onSelectTarget={onSelectTarget}
              compact
            />
          </div>
        </div>

        {/* Station Progress Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 pdf-desktop:grid-cols-4 print:grid-cols-4 divide-x divide-slate-900 border-b-2 border-slate-900 bg-slate-50">
          <div className="p-2.5">
            <div className="text-[10px] font-bold text-slate-500 uppercase">
              Overall Progress
            </div>
            <div className="text-lg font-extrabold text-slate-900">
              {metrics.overallProgressPct}%
            </div>
            <div className="text-[10px] text-slate-600">
              40% Civil / 60% Systems
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] font-bold text-slate-500 uppercase">
              Concrete Footings
            </div>
            <div className="text-lg font-extrabold text-slate-900">
              {metrics.completedFootings} / {metrics.totalFootings}
            </div>
            <div className="text-[10px] text-slate-600">
              Poured: {metrics.pouredConcreteCuM}/{metrics.totalConcreteCuM} cu.m
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] font-bold text-slate-500 uppercase">
              Station Subsystems
            </div>
            <div className="text-lg font-extrabold text-slate-900">
              {metrics.commissionedSubsystems} / {metrics.totalSubsystems}
            </div>
            <div className="text-[10px] text-slate-600">
              Mounted/Active: {metrics.erectedOrBeyondSubsystems}/
              {metrics.totalSubsystems}
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] font-bold text-slate-500 uppercase">
              Field Manpower
            </div>
            <div className="text-lg font-extrabold text-slate-900">
              {metrics.totalManDays} md
            </div>
            <div className="text-[10px] text-slate-600">
              {metrics.totalManHours} man-hours logged
            </div>
          </div>
        </div>

        {/* Subsystems & Structural Scope Table */}
        <div className="border-b-2 border-slate-900">
          <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-[11px]">
            Station Structural, PV &amp; LiDAR Systems (6 Components)
          </div>
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-900 text-[10px] uppercase text-slate-600">
                <th className="px-2.5 py-1.5 border-r border-slate-900">ID</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Component</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Dimensions / Spec</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Stage</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900 text-right">Wt%</th>
                <th className="px-2.5 py-1.5">Dates / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {lidar.subsystems.map((sub) => {
                const meta = LIDAR_SUBSYSTEM_STATUS_META[sub.status];
                return (
                  <tr key={sub.id} className="break-inside-avoid">
                    <td className="px-2.5 py-1 border-r border-slate-900 font-bold">
                      {sub.id}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 font-semibold">
                      {sub.name}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 text-slate-600">
                      {sub.dimensionsSummary}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 font-bold">
                      <span style={{ color: meta.color }}>{meta.label}</span>
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 text-right font-mono">
                      {sub.weightPct}%
                    </td>
                    <td className="px-2.5 py-1 text-slate-600">
                      {[
                        sub.installedDate
                          ? `Mounted: ${formatDateWithWeekday(sub.installedDate)}`
                          : null,
                        sub.verifiedDate
                          ? `Verified: ${formatDateWithWeekday(sub.verifiedDate)}`
                          : null,
                        sub.notes?.trim() || null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 9 Concrete Footings Table */}
        <div className={additionalSections ? 'border-b-2 border-slate-900' : ''}>
          <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-[11px]">
            Concrete Footings &amp; Plinth Schedule (8× PV Footings + 1× LiDAR Plinth)
          </div>
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-900 text-[10px] uppercase text-slate-600">
                <th className="px-2.5 py-1.5 border-r border-slate-900">Pad ID</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Row / Assignment</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Size (mm)</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Status</th>
                <th className="px-2.5 py-1.5">Pour / Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {lidar.footings.map((f) => (
                <tr key={f.id} className="break-inside-avoid">
                  <td className="px-2.5 py-1 border-r border-slate-900 font-bold">
                    {f.id}
                  </td>
                  <td className="px-2.5 py-1 border-r border-slate-900">
                    {f.rowLabel}
                  </td>
                  <td className="px-2.5 py-1 border-r border-slate-900 font-mono text-[10.5px]">
                    {f.widthMm}×{f.lengthMm}×{f.heightMm}
                  </td>
                  <td className="px-2.5 py-1 border-r border-slate-900 font-bold">
                    <span style={{ color: STATUS_META[f.status].color }}>
                      {STATUS_META[f.status].label}
                    </span>
                  </td>
                  <td className="px-2.5 py-1 text-slate-600">
                    {[
                      f.pourDate ? `Pour: ${formatDateWithWeekday(f.pourDate)}` : null,
                      f.completedDate
                        ? `Done: ${formatDateWithWeekday(f.completedDate)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {additionalSections}
      </div>

      <ReportSignoffFooter details={reportDetails} fallbackDate={project.lastUpdated} />
    </div>
  );
}
