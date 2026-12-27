import { useMemo } from 'react';
import { resolveSelfCheckReportModel } from '@/entities/project/clientCloseout';
import type { MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact 7-page replica of `Self check report.pdf` (Stages 1.0 Excavation Works
 * through 1.6 Backfill Soil Compaction, 6 photographs per stage page).
 */
export function SelfCheckReportSheet({
  project,
}: {
  project: MastProjectState;
}) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(() => {
    const base = resolveSelfCheckReportModel(project);
    return {
      ...base,
      stages: base.stages.map((st) => {
        const mapped = applyRepresentativeSignoffOverrides(
          {
            submittedBy: st.subcon,
            checkedBy: st.gedi,
            verifiedBy: { name: '', position: '', signatureUrl: '', date: '' },
          },
          signoffOverrides
        );
        return {
          ...st,
          subcon: mapped.submittedBy,
          gedi: mapped.checkedBy,
        };
      }),
    };
  }, [project, signoffOverrides]);

  return (
    <div className="bg-white text-slate-900 p-3 sm:p-5 pdf-desktop:p-5 print:p-1.5 space-y-6 print:space-y-0">
      {model.stages.map((stage, stageIdx) => (
        <div
          key={stage.key}
          className={`border-2 border-slate-900 bg-white text-[10.5px] ${
            stageIdx < model.stages.length - 1
              ? 'break-after-page print:break-after-page'
              : ''
          }`}
        >
          {/* Logo Header + SELF-CHECK REPORT Banner */}
          <div className="border-b border-slate-900 px-3 pt-2 pb-1">
            <ClientTemplateLogoBar
              logos={project.reportDetails?.logos}
              logoHeightPx={project.reportDetails?.logoHeightPx}
            />
            <div className="text-center font-bold text-sm tracking-wide text-slate-950 -mt-1 pb-1">
              SELF-CHECK REPORT
            </div>
          </div>

          {/* 2x2 Project Header Grid */}
          <table className="w-full border-collapse table-fixed text-[10.5px]">
            <tbody>
              <tr className="border-b border-slate-900">
                <td className="w-[16%] border-r border-slate-900 px-2 py-1 font-bold">
                  Project Name:
                </td>
                <td className="w-[34%] border-r border-slate-900 px-2 py-1 font-semibold">
                  {model.projectName}
                </td>
                <td className="w-[15%] border-r border-slate-900 px-2 py-1 font-bold">
                  Region:
                </td>
                <td className="w-[35%] px-2 py-1">{model.region}</td>
              </tr>
              <tr className="border-b border-slate-900">
                <td className="border-r border-slate-900 px-2 py-1 font-bold">
                  Tower Type:
                </td>
                <td className="border-r border-slate-900 px-2 py-1">
                  {model.towerType}
                </td>
                <td className="border-r border-slate-900 px-2 py-1 font-bold">
                  Site Address:
                </td>
                <td className="px-2 py-1">{model.siteAddress}</td>
              </tr>
            </tbody>
          </table>

          {/* Red Stage Callout */}
          <div className="border-b border-slate-900 px-2.5 py-1.5 space-y-0.5">
            <div className="font-bold text-[#c00000] text-[11px] underline underline-offset-2">
              {stage.heading}
            </div>
            {stage.criteriaLines.map((line, i) => (
              <div
                key={i}
                className="text-[10px] italic text-slate-800 leading-snug"
              >
                {line}
              </div>
            ))}
          </div>

          {/* PHOTOGRAPHS Banner */}
          <div className="bg-slate-200 border-b border-slate-900 px-2 py-1 text-center font-bold text-[10.5px] tracking-wider uppercase text-slate-950">
            PHOTOGRAPHS
          </div>

          {/* 2x3 Photographs Grid */}
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-900 border-b border-slate-900">
            {stage.photos.map((photo, idx) => (
              <div
                key={idx}
                className="h-[190px] p-2 flex items-center justify-center bg-white"
              >
                {photo?.photoDataUrl ? (
                  <img
                    src={photo.photoDataUrl}
                    alt={`${stage.heading} photo ${idx + 1}`}
                    className="max-h-[172px] w-full object-contain"
                  />
                ) : null}
              </div>
            ))}
          </div>

          {/* Bottom 2-Party Representative Signoff Table */}
          <table className="w-full border-collapse table-fixed text-[10px]">
            <thead>
              <tr className="border-b border-slate-900 font-bold text-center text-slate-950">
                <th className="w-1/2 border-r border-slate-900 px-2 py-1 uppercase">
                  SUBCON REPRESENTATIVE
                </th>
                <th className="w-1/2 px-2 py-1 uppercase">
                  {stage.secondRepLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-900">
                <td className="border-r border-slate-900 p-0">
                  <div className="grid grid-cols-12">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1 font-medium">
                      Name:
                    </div>
                    <div className="col-span-8 px-2 py-1 font-semibold">
                      {stage.subcon.name}
                    </div>
                  </div>
                </td>
                <td className="p-0">
                  <div className="grid grid-cols-12">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1 font-medium">
                      Name:
                    </div>
                    <div className="col-span-8 px-2 py-1 font-semibold">
                      {stage.gedi.name}
                    </div>
                  </div>
                </td>
              </tr>
              <tr className="border-b border-slate-900">
                <td className="border-r border-slate-900 p-0">
                  <div className="grid grid-cols-12 items-center min-h-[34px]">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1.5 font-medium h-full flex items-center">
                      Signature:
                    </div>
                    <div className="col-span-8 px-2 py-0.5 flex items-center justify-center">
                      {stage.subcon.signatureUrl ? (
                        <img
                          src={stage.subcon.signatureUrl}
                          alt="Subcon signature"
                          className="max-h-7 w-auto object-contain"
                        />
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="p-0">
                  <div className="grid grid-cols-12 items-center min-h-[34px]">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1.5 font-medium h-full flex items-center">
                      Signature:
                    </div>
                    <div className="col-span-8 px-2 py-0.5 flex items-center justify-center">
                      {stage.gedi.signatureUrl ? (
                        <img
                          src={stage.gedi.signatureUrl}
                          alt="Representative signature"
                          className="max-h-7 w-auto object-contain"
                        />
                      ) : null}
                    </div>
                  </div>
                </td>
              </tr>
              <tr>
                <td className="border-r border-slate-900 p-0">
                  <div className="grid grid-cols-12">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1 font-medium">
                      Date:
                    </div>
                    <div className="col-span-8 px-2 py-1 tabular-nums">
                      {stage.subcon.date}
                    </div>
                  </div>
                </td>
                <td className="p-0">
                  <div className="grid grid-cols-12">
                    <div className="col-span-4 border-r border-slate-900 px-2 py-1 font-medium">
                      Date:
                    </div>
                    <div className="col-span-8 px-2 py-1 tabular-nums">
                      {stage.gedi.date}
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
