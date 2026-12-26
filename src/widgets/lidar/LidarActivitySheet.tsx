import {
  formatDateWithWeekday,
  getReportableInspections,
} from '@/entities/project/calculations';
import {
  FOUNDATION_CHECKLIST_STEPS,
  STATUS_META,
} from '@/entities/project/mast2Baseline';
import {
  LIDAR_DESIGN_SPECS,
  LIDAR_SUBSYSTEM_STATUS_META,
  getLidarSubsystemChecklistSteps,
} from '@/entities/project/lidarBaseline';
import {
  buildLidarInspectionRows,
  buildLidarOverviewData,
} from '@/entities/project/lidarCalculations';
import type {
  LidarSubsystemId,
  MastProjectState,
} from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import {
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';
import { LidarElevation2D } from './LidarElevation2D';
import { LidarPlan2D } from './LidarPlan2D';

export function LidarActivitySheet({
  project,
  target,
  onSelectTarget,
}: {
  project: MastProjectState;
  target: LidarSelectionTarget;
  onSelectTarget?: (t: LidarSelectionTarget) => void;
}) {
  const { lidar } = buildLidarOverviewData(project);
  const reportDetails = resolveReportDetails(project);

  const isFooting = target.kind === 'footing';
  const footing = isFooting
    ? lidar.footings.find((f) => f.id === target.id) ?? lidar.footings[0]
    : undefined;
  const subsystem = !isFooting
    ? lidar.subsystems.find((s) => s.id === target.id) ?? lidar.subsystems[0]
    : undefined;

  const activeTarget: LidarSelectionTarget = isFooting && footing
    ? { kind: 'footing', id: footing.id }
    : { kind: 'subsystem', id: subsystem!.id };

  const statusLabel =
    isFooting && footing
      ? STATUS_META[footing.status].label
      : subsystem
        ? LIDAR_SUBSYSTEM_STATUS_META[subsystem.status].label
        : 'Pending';

  const statusColor =
    isFooting && footing
      ? STATUS_META[footing.status].color
      : subsystem
        ? LIDAR_SUBSYSTEM_STATUS_META[subsystem.status].color
        : '#64748b';

  const checklistRows =
    isFooting && footing
      ? FOUNDATION_CHECKLIST_STEPS.map((step) => ({
          key: step.key,
          label: step.shortLabel,
          desc: step.label,
          done: Boolean(footing.checklist[step.key]),
        }))
      : subsystem
        ? getLidarSubsystemChecklistSteps(subsystem.id as LidarSubsystemId).map(
            (step) => ({
              key: step.key,
              label: step.label,
              desc: step.desc,
              done: Boolean(subsystem.checklist[step.key]),
            })
          )
        : [];

  const inspectionRows = getReportableInspections(
    buildLidarInspectionRows(
      activeTarget.kind,
      activeTarget.id,
      footing ?? subsystem
    )
  );

  const photos = (footing?.photos ?? subsystem?.photos ?? []).filter((p) =>
    Boolean(p.photoDataUrl)
  );

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2">
      <ReportLetterhead
        details={reportDetails}
        defaultTitle={`PV LIDAR STATION ACTIVITY REPORT — ${activeTarget.id}`}
        allowDocumentTitleOverride
        subtitle={`${LIDAR_DESIGN_SPECS.drawingRefs[0]} · ${
          footing
            ? `${footing.name} (${footing.widthMm}×${footing.lengthMm}×${footing.heightMm} mm)`
            : `${subsystem?.name ?? ''} (${subsystem?.dimensionsSummary ?? ''})`
        }`}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={project.lastUpdated}
      />

      <div className="border-2 border-slate-900 bg-white text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 pdf-desktop:grid-cols-12 print:grid-cols-12 border-b-2 border-slate-900 divide-y sm:divide-y-0 sm:divide-x-2 pdf-desktop:divide-y-0 pdf-desktop:divide-x-2 print:divide-y-0 print:divide-x-2 divide-slate-900">
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2">
            <LidarPlan2D
              lidar={lidar}
              selectedTarget={activeTarget}
              onSelectTarget={onSelectTarget}
              compact
            />
          </div>
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2">
            <LidarElevation2D
              lidar={lidar}
              selectedTarget={activeTarget}
              onSelectTarget={onSelectTarget}
              compact
            />
          </div>
        </div>

        {/* Metadata Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-slate-900 border-b-2 border-slate-900 bg-slate-50">
          <div className="p-2">
            <div className="text-[10px] text-slate-500 font-bold uppercase">
              Element ID
            </div>
            <div className="font-extrabold text-slate-900">{activeTarget.id}</div>
          </div>
          <div className="p-2">
            <div className="text-[10px] text-slate-500 font-bold uppercase">
              Specification
            </div>
            <div className="font-semibold text-slate-900">
              {footing ? footing.anchorSpec : subsystem?.dimensionsSummary}
            </div>
          </div>
          <div className="p-2">
            <div className="text-[10px] text-slate-500 font-bold uppercase">
              Current Stage
            </div>
            <div className="font-extrabold" style={{ color: statusColor }}>
              {statusLabel}
            </div>
          </div>
          <div className="p-2">
            <div className="text-[10px] text-slate-500 font-bold uppercase">
              Dates
            </div>
            <div className="text-slate-700 font-medium">
              {footing
                ? [
                    footing.pourDate
                      ? `Pour: ${formatDateWithWeekday(footing.pourDate)}`
                      : null,
                    footing.completedDate
                      ? `Done: ${formatDateWithWeekday(footing.completedDate)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'
                : [
                    subsystem?.installedDate
                      ? `Mounted: ${formatDateWithWeekday(subsystem.installedDate)}`
                      : null,
                    subsystem?.verifiedDate
                      ? `Verified: ${formatDateWithWeekday(subsystem.verifiedDate)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
            </div>
          </div>
        </div>

        {/* Checklist Table */}
        <div className="border-b-2 border-slate-900">
          <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-[11px]">
            Work Stage Checklist ({checklistRows.filter((r: { done: boolean }) => r.done).length}/
            {checklistRows.length} Done)
          </div>
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-900 text-[10px] uppercase text-slate-600">
                <th className="px-2.5 py-1.5 border-r border-slate-900 w-10">#</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Activity Step</th>
                <th className="px-2.5 py-1.5 border-r border-slate-900">Criteria</th>
                <th className="px-2.5 py-1.5 text-center w-24">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {checklistRows.map((row: { key: string; label: string; desc: string; done: boolean }, idx: number) => (
                <tr key={row.key}>
                  <td className="px-2.5 py-1 border-r border-slate-900 text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-2.5 py-1 border-r border-slate-900 font-semibold">
                    {row.label}
                  </td>
                  <td className="px-2.5 py-1 border-r border-slate-900 text-slate-600">
                    {row.desc}
                  </td>
                  <td className="px-2.5 py-1 text-center font-bold">
                    <span className={row.done ? 'text-emerald-700' : 'text-slate-500'}>
                      {row.done ? 'Done' : 'Pending'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Inspection Summary */}
        <div className={photos.length > 0 || (footing?.notes || subsystem?.notes) ? 'border-b-2 border-slate-900' : ''}>
          <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-[11px]">
            QA/QC Readings ({inspectionRows.length})
          </div>
          {inspectionRows.length === 0 ? (
            <div className="px-3 py-2 text-slate-500 italic">
              All inspection items currently set to Pending.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-900 text-[10px] uppercase text-slate-600">
                  <th className="px-2.5 py-1.5 border-r border-slate-900 w-10">#</th>
                  <th className="px-2.5 py-1.5 border-r border-slate-900">Item</th>
                  <th className="px-2.5 py-1.5 border-r border-slate-900">Spec</th>
                  <th className="px-2.5 py-1.5 border-r border-slate-900">Reading</th>
                  <th className="px-2.5 py-1.5 text-center w-24">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {inspectionRows.map((item, idx) => (
                  <tr key={item.key}>
                    <td className="px-2.5 py-1 border-r border-slate-900 text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 font-medium">
                      {item.description}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 text-slate-600">
                      {item.planMeasurement}
                    </td>
                    <td className="px-2.5 py-1 border-r border-slate-900 font-semibold">
                      {item.actualMeasurement || '—'}
                    </td>
                    <td className="px-2.5 py-1 text-center font-bold">
                      {item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {(footing?.notes || subsystem?.notes) && (
          <div className="p-2.5 bg-slate-50 text-[11px]">
            <span className="font-bold uppercase text-slate-600 mr-1.5">
              Field Remarks:
            </span>
            <span>{footing?.notes || subsystem?.notes}</span>
          </div>
        )}
      </div>

      <ReportSignoffFooter details={reportDetails} fallbackDate={project.lastUpdated} />
    </div>
  );
}
