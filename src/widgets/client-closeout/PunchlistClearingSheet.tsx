import { Fragment, useMemo } from 'react';
import { resolvePunchlistReportModel } from '@/entities/project/clientCloseout';
import type { MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact replica of `Punchlist clearing form.pdf` — 4 Before/After defect rectification
 * photo pairs per page with 3-party signoff table.
 */
export function PunchlistClearingSheet({
  project,
}: {
  project: MastProjectState;
}) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(
    () =>
      applyRepresentativeSignoffOverrides(
        resolvePunchlistReportModel(project),
        signoffOverrides
      ),
    [project, signoffOverrides]
  );

  const repRows = [
    {
      action: 'Submitted by:',
      role: 'Sub-Contractor (Representative)',
      rep: model.submittedBy,
    },
    {
      action: 'Checked by:',
      role: 'GEDI (Representative)',
      rep: model.checkedBy,
    },
    {
      action: 'Verified & Accepted by:',
      role: 'PGPC (Representative)',
      rep: model.verifiedBy,
    },
  ];

  return (
    <div className="bg-white text-slate-900 p-3 sm:p-5 pdf-desktop:p-5 print:p-1.5 space-y-6 print:space-y-0">
      {model.pages.map((pageItems, pageIdx) => (
        <div
          key={pageIdx}
          className={`space-y-2.5 text-[10px] ${
            pageIdx < model.pages.length - 1
              ? 'break-after-page print:break-after-page'
              : ''
          }`}
        >
          <ClientTemplateLogoBar
            logos={project.reportDetails?.logos}
            logoHeightPx={project.reportDetails?.logoHeightPx}
          />

          {/* Top Metadata Table */}
          <table className="w-full border-collapse border border-slate-900 table-fixed text-[10px]">
            <tbody>
              <tr className="border-b border-slate-900">
                <td className="w-[22%] border-r border-slate-900 px-2 py-1 font-bold">
                  Project Name
                </td>
                <td colSpan={4} className="px-2 py-1 font-semibold">
                  {model.projectName}
                </td>
              </tr>
              <tr className="border-b border-slate-900">
                <td className="border-r border-slate-900 px-2 py-1 font-bold">
                  Region
                </td>
                <td colSpan={4} className="px-2 py-1">
                  {model.region}
                </td>
              </tr>
              <tr className="border-b border-slate-900">
                <td className="border-r border-slate-900 px-2 py-1 font-bold">
                  Site Address
                </td>
                <td colSpan={4} className="px-2 py-1">
                  {model.siteAddress}
                </td>
              </tr>
              <tr>
                <td className="border-r border-slate-900 px-2 py-1 font-bold">
                  Site Coordinates
                </td>
                <td className="w-[15%] border-r border-slate-900 px-2 py-1 font-bold">
                  Latitude:
                </td>
                <td className="w-[23%] border-r border-slate-900 px-2 py-1 text-center font-semibold tabular-nums">
                  {model.latitude}
                </td>
                <td className="w-[17%] border-r border-slate-900 px-2 py-1 font-bold">
                  Longitude:
                </td>
                <td className="w-[23%] px-2 py-1 text-center font-semibold tabular-nums">
                  {model.longitude}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Centered Title */}
          <div className="text-center font-bold text-sm tracking-wide text-slate-950 pt-0.5">
            PUNCH LIST PHOTOs
          </div>

          {/* 4 Before / After Photo Rows */}
          <div className="space-y-2.5">
            {pageItems.map((item, idx) => (
              <div
                key={item?.id ?? `slot-${pageIdx}-${idx}`}
                className="grid grid-cols-2 gap-6 break-inside-avoid"
              >
                {/* BEFORE Card */}
                <table className="w-full border-collapse border border-slate-900 table-fixed text-[9.5px]">
                  <tbody>
                    <tr className="border-b border-slate-900">
                      <td
                        colSpan={2}
                        className="py-0.5 text-center font-bold text-[#c00000]"
                      >
                        BEFORE
                      </td>
                    </tr>
                    <tr className="border-b border-slate-900">
                      <td colSpan={2} className="p-1.5 h-[126px] align-middle text-center">
                        {item?.beforePhotoDataUrl ? (
                          <img
                            src={item.beforePhotoDataUrl}
                            alt="Defect before rectification"
                            className="max-h-[116px] w-full object-contain mx-auto"
                          />
                        ) : (
                          <span className="text-[10px] font-medium text-[#c00000]">
                            Insert DEFECT PHOTO only
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="w-16 border-r border-slate-900 px-1.5 py-1 text-center font-semibold">
                        Comment
                      </td>
                      <td className="px-2 py-1 text-slate-800">
                        {item?.beforeComment || ''}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* AFTER Card */}
                <table className="w-full border-collapse border border-slate-900 table-fixed text-[9.5px]">
                  <tbody>
                    <tr className="border-b border-slate-900">
                      <td
                        colSpan={2}
                        className="py-0.5 text-center font-bold text-[#0070c0]"
                      >
                        AFTER
                      </td>
                    </tr>
                    <tr className="border-b border-slate-900">
                      <td colSpan={2} className="p-1.5 h-[126px] align-middle text-center">
                        {item?.afterPhotoDataUrl ? (
                          <img
                            src={item.afterPhotoDataUrl}
                            alt="Photo after rectification"
                            className="max-h-[116px] w-full object-contain mx-auto"
                          />
                        ) : (
                          <span className="text-[10px] font-medium text-slate-600">
                            Insert PHOTO AFTER Rectification
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="w-16 border-r border-slate-900 px-1.5 py-1 text-center font-semibold">
                        Comment
                      </td>
                      <td className="px-2 py-1 text-slate-800">
                        {item?.afterComment || ''}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          {/* Bottom 3-Party Signoff Table */}
          <table className="w-full border-collapse border border-slate-900 table-fixed text-[9.5px] break-inside-avoid">
            <tbody>
              {repRows.map((row) => (
                <Fragment key={row.action}>
                  <tr className="border-b border-slate-900 bg-slate-50/70">
                    <td className="w-[22%] border-r border-slate-900 px-2 py-1 font-bold text-center">
                      {row.action}
                    </td>
                    <td className="w-[20%] border-r border-slate-900 px-2 py-1 font-bold text-center">
                      Name
                    </td>
                    <td className="w-[18%] border-r border-slate-900 px-2 py-1 font-bold text-center">
                      Position
                    </td>
                    <td className="w-[22%] border-r border-slate-900 px-2 py-1 font-bold text-center">
                      Signature
                    </td>
                    <td className="w-[18%] px-2 py-1 font-bold text-center">
                      Date
                    </td>
                  </tr>
                  <tr className="border-b last:border-b-0 border-slate-900">
                    <td className="border-r border-slate-900 px-2 py-1.5 text-center font-medium leading-tight">
                      {row.role}
                    </td>
                    <td className="border-r border-slate-900 px-2 py-1.5 text-center font-semibold">
                      {row.rep.name}
                    </td>
                    <td className="border-r border-slate-900 px-2 py-1.5 text-center">
                      {row.rep.position}
                    </td>
                    <td className="border-r border-slate-900 px-2 py-1 text-center h-8 align-middle">
                      {row.rep.signatureUrl ? (
                        <img
                          src={row.rep.signatureUrl}
                          alt={`${row.role} signature`}
                          className="max-h-7 w-auto object-contain mx-auto"
                        />
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5 text-center tabular-nums">
                      {row.rep.date}
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
