import {
  deriveOverallInspectionStatus,
  getReportableInspections,
} from '@/entities/project/calculations';
import { STATUS_META } from '@/entities/project/mast2Baseline';
import {
  LIDAR_DESIGN_SPECS,
  LIDAR_SUBSYSTEM_STATUS_META,
} from '@/entities/project/lidarBaseline';
import {
  buildLidarInspectionRows,
  buildLidarOverviewData,
} from '@/entities/project/lidarCalculations';
import type { MastProjectState } from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import {
  InspectionSignoffRow,
  ReportLetterhead,
  ReportSignoffFooter,
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';
import {
  resolveInspectionSignoffs,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';
import { LidarElevation2D } from './LidarElevation2D';
import { LidarPlan2D } from './LidarPlan2D';

export function LidarInspectionSheet({
  project,
  target,
}: {
  project: MastProjectState;
  target: LidarSelectionTarget;
}) {
  const { lidar } = buildLidarOverviewData(project);
  const isFooting = target.kind === 'footing';
  const footing = isFooting
    ? lidar.footings.find((f) => f.id === target.id) ?? lidar.footings[0]
    : undefined;
  const subsystem = !isFooting
    ? lidar.subsystems.find((s) => s.id === target.id) ?? lidar.subsystems[0]
    : undefined;

  const holder = footing ?? subsystem;
  const meta = holder?.inspectionMeta ?? {};
  const signoffOverrides = useReportSignoffOverrides();
  const baseDate = meta.inspectionDate?.trim() || project.lastUpdated;
  const baseDetails = resolveReportDetails(project, {
    reportDate: baseDate,
    preparedBy: meta.inspectorName,
    ...(meta.inspectorSignatureUrl?.trim()
      ? { preparedSignatureUrl: meta.inspectorSignatureUrl.trim() }
      : {}),
  });
  const {
    inspectionDate,
    reportDetails,
    inspectorName,
    inspectorSignatureUrl,
    verifiedBy,
    verifiedSignatureUrl,
  } = resolveInspectionSignoffs({
    project,
    meta,
    baseDetails,
    overrides: signoffOverrides,
  });

  if (!holder) {
    return (
      <div className="bg-white text-slate-900 p-6 text-center text-xs text-slate-500">
        LiDAR inspection target ({target.id}) is unavailable.
      </div>
    );
  }

  const allRows = buildLidarInspectionRows(target.kind, holder.id, holder);
  const rows = getReportableInspections(allRows);
  const photoRows = rows.filter((r) => Boolean(r.photoDataUrl));
  const overallStatus = deriveOverallInspectionStatus(meta.overallStatus, rows);
  const passedCount = rows.filter((i) => i.status === 'Passed').length;

  const stageLabel = footing
    ? STATUS_META[footing.status].label
    : subsystem
      ? LIDAR_SUBSYSTEM_STATUS_META[subsystem.status].label
      : 'Pending';

  const statusBadgeClass =
    overallStatus === 'Passed'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-500'
      : overallStatus === 'For Rectification'
        ? 'bg-rose-50 text-rose-800 border-rose-500'
        : 'bg-amber-50 text-amber-800 border-amber-500';

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2">
      <ReportLetterhead
        details={reportDetails}
        defaultTitle={`PV LIDAR QA/QC INSPECTION CHECKLIST — ${holder.id}`}
        subtitle={`${LIDAR_DESIGN_SPECS.drawingRefs[0]} · ${holder.name} (${stageLabel})`}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={inspectionDate}
      />

      <div className="border-2 border-slate-900 bg-white text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 pdf-desktop:grid-cols-12 print:grid-cols-12 border-b-2 border-slate-900 divide-y sm:divide-y-0 sm:divide-x-2 pdf-desktop:divide-y-0 pdf-desktop:divide-x-2 print:divide-y-0 print:divide-x-2 divide-slate-900">
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2">
            <LidarPlan2D lidar={lidar} selectedTarget={target} compact />
          </div>
          <div className="sm:col-span-6 pdf-desktop:col-span-6 print:col-span-6 p-2">
            <LidarElevation2D lidar={lidar} selectedTarget={target} compact />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b-2 border-slate-900 bg-slate-50">
          <div>
            <span className="font-bold text-slate-900 mr-2">{holder.id}:</span>
            <span className="text-slate-700">{holder.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-600">
              Passed: <strong>{passedCount}/{rows.length}</strong>
            </span>
            <span className={`px-2 py-0.5 rounded border font-bold ${statusBadgeClass}`}>
              {overallStatus}
            </span>
          </div>
        </div>

        <div className="border-b-2 border-slate-900">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-900 text-[10px] uppercase text-slate-700">
                <th className="px-2 py-1.5 border-r border-slate-900 w-8">#</th>
                <th className="px-2 py-1.5 border-r border-slate-900">Inspection Item</th>
                <th className="px-2 py-1.5 border-r border-slate-900">Design Spec</th>
                <th className="px-2 py-1.5 border-r border-slate-900">Actual</th>
                <th className="px-2 py-1.5 border-r border-slate-900 text-center w-24">Result</th>
                <th className="px-2 py-1.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {rows.map((row, idx) => (
                <tr key={row.key}>
                  <td className="px-2 py-1 border-r border-slate-900 text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-2 py-1 border-r border-slate-900 font-medium text-slate-900">
                    {row.description}
                  </td>
                  <td className="px-2 py-1 border-r border-slate-900 text-slate-700">
                    {row.planMeasurement}
                  </td>
                  <td className="px-2 py-1 border-r border-slate-900 font-semibold text-slate-900">
                    {row.actualMeasurement || '—'}
                  </td>
                  <td className="px-2 py-1 border-r border-slate-900 text-center font-bold">
                    <span
                      className={
                        row.status === 'Passed'
                          ? 'text-emerald-700'
                          : row.status === 'For Rectification'
                            ? 'text-rose-700'
                            : row.status === 'N/A'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                      }
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-2 py-1 text-slate-600">{row.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {photoRows.length > 0 && (
          <div className="border-b-2 border-slate-900">
            <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-900 font-bold uppercase text-[11px]">
              Inspection Photos ({photoRows.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 pdf-desktop:grid-cols-2 print:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-900">
              {photoRows.map((row) => (
                <div key={row.key} className="p-2.5 border-b border-slate-300 break-inside-avoid">
                  <img
                    src={row.photoDataUrl}
                    alt={row.description}
                    className="w-full h-44 object-cover border border-slate-400 bg-white"
                  />
                  <div className="mt-1 text-[10.5px]">
                    <div className="font-bold text-slate-900">{row.description}</div>
                    <div className="text-slate-600">
                      Reading: {row.actualMeasurement || '—'} · Result: {row.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <InspectionSignoffRow
          inspectorLabel="QA/QC Inspector"
          inspectorName={inspectorName}
          inspectorSignatureUrl={inspectorSignatureUrl}
          verifiedBy={verifiedBy}
          verifiedSignatureUrl={verifiedSignatureUrl}
          inspectionDate={inspectionDate}
        />
      </div>

      <ReportSignoffFooter details={reportDetails} fallbackDate={inspectionDate} />
    </div>
  );
}
