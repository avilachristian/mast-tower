import { useMemo } from 'react';
import { resolveDailySiteReportModel } from '@/entities/project/clientTemplates';
import type { DailyActivityLogEntry, MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import { resolveMatchingPreparedSignature } from '@/widgets/report/ReportLetterhead';
import {
  resolveOverriddenSignatureUrl,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact replica of the client's 1-page Daily Site Report (`DSR.pdf`) layout:
 * - Cyan title banner "Daily Site Report (DSR)"
 * - Metadata grid (Project Name, Site Address, Latitude/Longitude, Date, Weather, Site/Tower Type, Tower Height)
 * - Side-by-side 25-row Activity Table + 6 Site Photos (2x3)
 * - 8-row HSSE Compliance table (OK / Not OK / Remark) + red Comments section
 * - Bottom Prepared by bar (Name / Mobile / Position / Date / Signature)
 */
export function DailySiteReportSheet({
  project,
  log,
}: {
  project: MastProjectState;
  log: DailyActivityLogEntry;
}) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(() => {
    const base = resolveDailySiteReportModel(project, log);
    const matchedBaseSig =
      base.preparedBySignatureUrl ||
      resolveMatchingPreparedSignature(project, base.preparedByName);
    const preparedByName =
      signoffOverrides?.prepared?.name !== undefined
        ? signoffOverrides.prepared.name.trim()
        : base.preparedByName;
    const preparedByPosition =
      signoffOverrides?.prepared?.title !== undefined
        ? signoffOverrides.prepared.title.trim()
        : base.preparedByPosition;
    const preparedBySignatureUrl = resolveOverriddenSignatureUrl({
      overrideName: signoffOverrides?.prepared?.name,
      overrideSignature: signoffOverrides?.prepared?.signatureUrl,
      baseName: base.preparedByName,
      baseSignature: matchedBaseSig,
    });
    return {
      ...base,
      preparedByName,
      preparedByPosition,
      preparedBySignatureUrl,
    };
  }, [project, log, signoffOverrides]);

  return (
    <div className="bg-white text-slate-900 p-3 sm:p-5 pdf-desktop:p-5 print:p-1.5 text-[10.5px]">
      <ClientTemplateLogoBar
        logos={project.reportDetails?.logos}
        logoHeightPx={project.reportDetails?.logoHeightPx}
      />

      {/* Main Frame matching DSR.pdf */}
      <div className="border border-slate-900 bg-white">
        {/* Cyan Title Banner */}
        <div className="bg-[#0099cc] border-b border-slate-900 px-3 py-1.5 text-center font-bold text-sm text-slate-950 tracking-wide">
          Daily Site Report (DSR)
        </div>

        {/* Metadata Block */}
        <table className="w-full border-collapse table-fixed text-[10px]">
          <tbody>
            <tr className="border-b border-slate-900">
              <td className="w-[12%] border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/70">
                Project Name
              </td>
              <td
                colSpan={3}
                className="w-[48%] border-r border-slate-900 px-2 py-1 font-semibold text-slate-900"
              >
                {model.projectName || '—'}
              </td>
              <td className="w-[24%] border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/70">
                Date:
              </td>
              <td className="w-[16%] px-2 py-1 font-semibold text-slate-900 tabular-nums">
                {model.date || '—'}
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/70">
                Site Address:
              </td>
              <td
                colSpan={3}
                className="border-r border-slate-900 px-2 py-1 text-slate-900"
              >
                {model.siteAddress || '—'}
              </td>
              <td className="border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/70">
                Weather:
              </td>
              <td className="px-2 py-1 font-semibold text-slate-900">
                {model.weather || '—'}
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td
                rowSpan={2}
                className="border-r border-slate-900 px-1.5 py-1 font-bold text-right align-bottom bg-slate-50/70"
              >
                Latitude:
              </td>
              <td
                rowSpan={2}
                className="w-[16%] border-r border-slate-900 px-2 py-1 align-bottom text-slate-900 tabular-nums"
              >
                {model.latitude || '—'}
              </td>
              <td
                rowSpan={2}
                className="w-[11%] border-r border-slate-900 px-1.5 py-1 font-bold text-right align-bottom bg-slate-50/70"
              >
                Longitude:
              </td>
              <td
                rowSpan={2}
                className="w-[21%] border-r border-slate-900 px-2 py-1 align-bottom text-slate-900 tabular-nums"
              >
                {model.longitude || '—'}
              </td>
              <td
                colSpan={2}
                className="p-0 align-top"
              >
                <div className="grid grid-cols-3 border-b border-slate-900 bg-slate-50/70 font-bold text-center">
                  <div className="border-r border-slate-900 px-1 py-0.5">
                    Site Type
                  </div>
                  <div className="border-r border-slate-900 px-1 py-0.5">
                    Tower Type
                  </div>
                  <div className="px-1 py-0.5">Tower Height</div>
                </div>
                <div className="grid grid-cols-3 text-center">
                  <div className="border-r border-slate-900 px-1 py-1 font-medium">
                    {model.siteType || 'Greenfield'}
                  </div>
                  <div className="border-r border-slate-900 px-1 py-1 font-medium">
                    {model.towerType || '—'}
                  </div>
                  <div className="px-1 py-1 font-medium">
                    {model.towerHeight || '—'}
                  </div>
                </div>
              </td>
            </tr>
            <tr />
          </tbody>
        </table>

        {/* Middle Side-by-Side Grid: 25 Activities Left | 6 Site Photos Right */}
        <div className="grid grid-cols-12 border-t border-slate-900">
          {/* Left: 25-row Activities Table */}
          <div className="col-span-12 md:col-span-6 pdf-desktop:col-span-6 print:col-span-6 border-b md:border-b-0 md:border-r pdf-desktop:border-b-0 pdf-desktop:border-r print:border-b-0 print:border-r border-slate-900">
            <table className="w-full border-collapse text-[9.5px]">
              <thead>
                <tr className="border-b border-slate-900 bg-white font-bold text-slate-900 text-center">
                  <th className="w-6 border-r border-slate-900 py-1 px-0.5" />
                  <th className="border-r border-slate-900 py-1 px-1.5 text-center">
                    Activities
                  </th>
                  <th className="w-16 border-r border-slate-900 py-1 px-1">
                    Plan Date
                  </th>
                  <th className="w-16 border-r border-slate-900 py-1 px-1">
                    Actual Date
                  </th>
                  <th className="w-16 border-r border-slate-900 py-1 px-1 leading-tight">
                    Percentage Complete
                  </th>
                  <th className="w-10 py-1 px-1">Delay</th>
                </tr>
              </thead>
              <tbody>
                {model.activities.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className="border-b last:border-b-0 border-slate-400"
                  >
                    <td className="border-r border-slate-900 px-1 py-0.5 text-center font-semibold text-slate-700 tabular-nums">
                      {row.rowNumber}
                    </td>
                    <td className="border-r border-slate-900 px-1.5 py-0.5 text-slate-900 leading-tight">
                      {row.activity}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-0.5 text-center text-slate-700 tabular-nums">
                      {row.planDate}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-0.5 text-center text-slate-700 tabular-nums">
                      {row.actualDate}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-0.5 text-center font-semibold text-slate-900 tabular-nums">
                      {row.percentageComplete}
                    </td>
                    <td className="px-1 py-0.5 text-center font-bold text-rose-600 tabular-nums">
                      {row.delay}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Right: 6 Site Photos (2 cols x 3 rows) */}
          <div className="col-span-12 md:col-span-6 pdf-desktop:col-span-6 print:col-span-6 flex flex-col">
            <div className="bg-[#0099cc] border-b border-slate-900 px-2 py-1.5 text-center font-bold text-[10.5px] uppercase tracking-wider text-slate-950">
              SITE PHOTOS
            </div>
            <div className="grid grid-cols-2 grid-rows-3 flex-1 divide-x divide-y divide-slate-900 min-h-[420px]">
              {model.photos.map((photo, idx) => (
                <div
                  key={idx}
                  className="p-1.5 flex flex-col items-center justify-center bg-white min-h-[138px]"
                >
                  {photo?.photoDataUrl ? (
                    <div className="flex flex-col items-center justify-center w-full h-full">
                      <img
                        src={photo.photoDataUrl}
                        alt={
                          photo.description ||
                          photo.photoName ||
                          `Site Photo ${idx + 1}`
                        }
                        className="max-h-[118px] w-full object-contain"
                      />
                      {photo.description?.trim() && (
                        <span className="text-[8.5px] text-slate-600 mt-0.5 truncate max-w-full">
                          {photo.description.trim()}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-300 select-none">
                      ATTACH PHOTO HERE
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Compliance + Comments Table */}
        <div className="grid grid-cols-12 border-t border-slate-900">
          {/* Left: 8-row HSSE checklist */}
          <div className="col-span-12 md:col-span-6 pdf-desktop:col-span-6 print:col-span-6 border-b md:border-b-0 md:border-r pdf-desktop:border-b-0 pdf-desktop:border-r print:border-b-0 print:border-r border-slate-900">
            <table className="w-full border-collapse text-[9.5px]">
              <thead>
                <tr className="bg-[#0099cc] border-b border-slate-900 text-slate-950 font-bold text-center">
                  <th className="w-6 border-r border-slate-900 py-1 px-0.5">#</th>
                  <th className="border-r border-slate-900 py-1 px-1.5 text-left">
                    Description
                  </th>
                  <th className="w-10 border-r border-slate-900 py-1 px-1">
                    OK
                  </th>
                  <th className="w-12 border-r border-slate-900 py-1 px-1">
                    Not OK
                  </th>
                  <th className="w-24 py-1 px-1">Remark</th>
                </tr>
              </thead>
              <tbody>
                {model.hsseRows.map((row) => (
                  <tr
                    key={row.key}
                    className="border-b last:border-b-0 border-slate-400"
                  >
                    <td className="border-r border-slate-900 px-1 py-1 text-center font-bold tabular-nums">
                      {row.number}
                    </td>
                    <td className="border-r border-slate-900 px-1.5 py-1 font-medium text-slate-900 leading-tight">
                      {row.description}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-1 text-center font-bold text-emerald-700">
                      {row.status === 'OK' ? '✓' : ''}
                    </td>
                    <td className="border-r border-slate-900 px-1 py-1 text-center font-bold text-rose-700">
                      {row.status === 'Not OK' ? '✓' : ''}
                    </td>
                    <td className="px-1 py-1 text-slate-700 leading-tight">
                      {row.remark}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Right: Red Comments Box */}
          <div className="col-span-12 md:col-span-6 pdf-desktop:col-span-6 print:col-span-6 flex flex-col">
            <div className="bg-[#ff0000] border-b border-slate-900 px-2 py-1 text-center font-bold text-[10.5px] text-slate-950">
              Comments
            </div>
            <div className="flex-1 p-2.5 bg-white text-[10px] text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[140px]">
              {model.comments || (
                <div className="space-y-3 pt-1">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="border-b border-dotted border-slate-400 h-3"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Prepared By Box */}
      <div className="mt-2.5 border border-slate-900 bg-white">
        <div className="bg-[#00b0f0] border-b border-slate-900 px-2.5 py-1 font-bold text-[10.5px] text-slate-950">
          Prepared by:
        </div>
        <div className="grid grid-cols-12 text-[10px]">
          <div className="col-span-5 border-r border-slate-900 divide-y divide-slate-900">
            <div className="grid grid-cols-12">
              <div className="col-span-3 border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/60">
                Name:
              </div>
              <div className="col-span-9 px-2 py-1 font-semibold text-slate-900">
                {model.preparedByName || '—'}
              </div>
            </div>
            <div className="grid grid-cols-12">
              <div className="col-span-3 border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/60">
                Mobile:
              </div>
              <div className="col-span-9 px-2 py-1 text-slate-800">
                {model.preparedByMobile || '—'}
              </div>
            </div>
          </div>

          <div className="col-span-3 border-r border-slate-900 divide-y divide-slate-900">
            <div className="grid grid-cols-12">
              <div className="col-span-5 border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/60">
                Position:
              </div>
              <div className="col-span-7 px-1.5 py-1 font-medium text-slate-900">
                {model.preparedByPosition || '—'}
              </div>
            </div>
            <div className="grid grid-cols-12">
              <div className="col-span-5 border-r border-slate-900 px-1.5 py-1 font-bold text-right bg-slate-50/60">
                Date:
              </div>
              <div className="col-span-7 px-1.5 py-1 text-slate-800 tabular-nums">
                {model.preparedByDate || '—'}
              </div>
            </div>
          </div>

          <div className="col-span-4 px-2 py-1 flex items-center gap-2">
            <span className="font-bold text-slate-800 self-start">
              Signature:
            </span>
            {model.preparedBySignatureUrl ? (
              <img
                src={model.preparedBySignatureUrl}
                alt="Prepared by signature"
                className="max-h-9 w-auto object-contain mx-auto"
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
