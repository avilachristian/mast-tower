import { useMemo } from 'react';
import { resolveCompletionReportModel } from '@/entities/project/clientCloseout';
import type { MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact 2-page replica of `Civil Work Completion Report.pdf`:
 * - Page 1: Compliance Status Checklist (5 items), Issue Records & 3-Party Signoffs
 * - Page 2: Annex 1 (Photos of completed site) 01..08
 */
export function CivilCompletionReportSheet({
  project,
}: {
  project: MastProjectState;
}) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(
    () =>
      applyRepresentativeSignoffOverrides(
        resolveCompletionReportModel(project),
        signoffOverrides
      ),
    [project, signoffOverrides]
  );

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 text-[10.5px] space-y-6 print:space-y-0">
      {/* ================= PAGE 1 ================= */}
      <div className="min-h-[960px] flex flex-col justify-between break-after-page print:break-after-page">
        <div>
          <ClientTemplateLogoBar
            logos={project.reportDetails?.logos}
            logoHeightPx={project.reportDetails?.logoHeightPx}
          />

          <div className="border-2 border-slate-900 bg-white">
            {/* Title */}
            <div className="border-b border-slate-900 px-3 py-1.5 text-center font-bold text-sm text-slate-950">
              Civil Work Completion Report
            </div>

            {/* Project Name / Region / Date */}
            <table className="w-full border-collapse table-fixed text-[10.5px]">
              <tbody>
                <tr className="border-b border-slate-900">
                  <td className="w-[24%] border-r border-slate-900 px-2 py-1 font-bold">
                    Project Name
                  </td>
                  <td colSpan={3} className="px-2 py-1 font-semibold">
                    {model.projectName}
                  </td>
                </tr>
                <tr className="border-b border-slate-900">
                  <td className="border-r border-slate-900 px-2 py-1 font-bold">
                    Region
                  </td>
                  <td className="w-[36%] border-r border-slate-900 px-2 py-1">
                    {model.region}
                  </td>
                  <td className="w-[14%] border-r border-slate-900 px-2 py-1 font-bold">
                    Date
                  </td>
                  <td className="w-[26%] px-2 py-1 tabular-nums">{model.date}</td>
                </tr>
              </tbody>
            </table>

            {/* 5-Row Compliance Table */}
            <table className="w-full border-collapse table-fixed text-[10px]">
              <thead>
                <tr className="border-b border-slate-900 font-bold text-center text-slate-950">
                  <th className="w-10 border-r border-slate-900 px-1.5 py-1.5">
                    No.
                  </th>
                  <th className="border-r border-slate-900 px-2 py-1.5 text-left">
                    Description
                  </th>
                  <th className="w-14 border-r border-slate-900 px-1 py-1.5">
                    Done
                  </th>
                  <th className="w-16 border-r border-slate-900 px-1 py-1.5">
                    Ongoing
                  </th>
                  <th className="w-18 border-r border-slate-900 px-1 py-1.5">
                    Uninvolved
                  </th>
                  <th className="w-28 px-2 py-1.5">Remark</th>
                </tr>
              </thead>
              <tbody>
                {model.items.map((item) => (
                  <tr
                    key={item.key}
                    className="border-b border-slate-900 text-[10px]"
                  >
                    <td className="border-r border-slate-900 px-1.5 py-1.5 text-center font-semibold tabular-nums">
                      {item.number}
                    </td>
                    <td className="border-r border-slate-900 px-2 py-1.5">
                      {item.description}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-1.5 text-center font-bold text-emerald-700">
                      {item.status === 'done' ? '✓' : ''}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-1.5 text-center font-bold text-sky-700">
                      {item.status === 'ongoing' ? '✓' : ''}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-1.5 text-center font-bold text-slate-700">
                      {item.status === 'uninvolved' ? '✓' : ''}
                    </td>
                    <td className="px-2 py-1.5 text-slate-800">{item.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Issue Records Box */}
            <div className="border-b border-slate-900 px-2.5 py-2 min-h-[110px]">
              <div className="font-bold text-[10.5px]">Issue Records:</div>
              {model.issueRecords && (
                <div className="mt-1.5 text-[10.5px] whitespace-pre-wrap text-slate-800">
                  {model.issueRecords}
                </div>
              )}
            </div>

            {/* 3-Party Representative Block matching template positions */}
            <div className="p-3 grid grid-cols-2 gap-x-8 gap-y-6 text-[10.5px]">
              <div className="space-y-3">
                <div className="font-bold">Sub-Contractor Representative</div>
                <div className="flex items-center gap-2 min-h-[28px]">
                  <span className="font-medium">Signature:</span>
                  {model.submittedBy.signatureUrl ? (
                    <img
                      src={model.submittedBy.signatureUrl}
                      alt="Sub-Contractor signature"
                      className="max-h-8 w-auto object-contain"
                    />
                  ) : (
                    <span className="text-slate-700 font-semibold">
                      {model.submittedBy.name}
                    </span>
                  )}
                </div>
                <div>
                  <span className="font-medium">Date:</span>{' '}
                  <span className="ml-1 tabular-nums">{model.submittedBy.date}</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="font-bold">GEDI-Representative</div>
                <div className="flex items-center gap-2 min-h-[28px]">
                  <span className="font-medium">Signature:</span>
                  {model.checkedBy.signatureUrl ? (
                    <img
                      src={model.checkedBy.signatureUrl}
                      alt="GEDI signature"
                      className="max-h-8 w-auto object-contain"
                    />
                  ) : (
                    <span className="text-slate-700 font-semibold">
                      {model.checkedBy.name}
                    </span>
                  )}
                </div>
                <div>
                  <span className="font-medium">Date:</span>{' '}
                  <span className="ml-1 tabular-nums">{model.checkedBy.date}</span>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="font-bold">PGPC-Representative</div>
                <div className="flex items-center gap-2 min-h-[28px]">
                  <span className="font-medium">Signature:</span>
                  {model.verifiedBy.signatureUrl ? (
                    <img
                      src={model.verifiedBy.signatureUrl}
                      alt="PGPC signature"
                      className="max-h-8 w-auto object-contain"
                    />
                  ) : (
                    <span className="text-slate-700 font-semibold">
                      {model.verifiedBy.name}
                    </span>
                  )}
                </div>
                <div>
                  <span className="font-medium">Date:</span>{' '}
                  <span className="ml-1 tabular-nums">{model.verifiedBy.date}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-right text-[10px] text-slate-600 pt-3">
          Page 1 of 2
        </div>
      </div>

      {/* ================= PAGE 2: ANNEX 1 ================= */}
      <div className="min-h-[960px] flex flex-col justify-between pt-4 border-t-2 border-dashed border-slate-200 print:border-none print:pt-0 break-before-page print:break-before-page">
        <div className="space-y-3">
          <div className="font-bold text-sm text-slate-950">
            Annex 1 (Photos of completed site)
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            {model.annexPhotos.map((slot) => (
              <div key={slot.key} className="space-y-1 text-center">
                <div className="text-[11px] font-medium text-slate-900">
                  {slot.label}
                </div>
                <div className="border-2 border-slate-900 h-[190px] p-1.5 flex items-center justify-center bg-white">
                  {slot.entry?.photoDataUrl ? (
                    <img
                      src={slot.entry.photoDataUrl}
                      alt={slot.label}
                      className="max-h-[174px] w-full object-contain"
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-right text-[10px] text-slate-600 pt-3">
          Page 2 of 2
        </div>
      </div>
    </div>
  );
}
