import { useMemo } from 'react';
import { resolveCompletionCertificateModel } from '@/entities/project/clientCloseout';
import type { MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact 1-page replica of `Civil Works Completion Cerificate.pdf`.
 */
export function CivilCompletionCertificateSheet({
  project,
}: {
  project: MastProjectState;
}) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(() => {
    const base = resolveCompletionCertificateModel(project);
    const mapped = applyRepresentativeSignoffOverrides(
      {
        submittedBy: base.submittedBy,
        checkedBy: base.checkedBy,
        verifiedBy: { name: '', position: '', signatureUrl: '', date: '' },
      },
      signoffOverrides
    );
    return {
      ...base,
      submittedBy: mapped.submittedBy,
      checkedBy: mapped.checkedBy,
    };
  }, [project, signoffOverrides]);

  const signoffCards = [
    {
      label: 'Submitted by Sub-Contractor Company authorised person:',
      rep: model.submittedBy,
    },
    {
      label: 'Checked by Gedi- Representative:',
      rep: model.checkedBy,
    },
  ];

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 text-[10.5px] space-y-4">
      <ClientTemplateLogoBar
        logos={project.reportDetails?.logos}
        logoHeightPx={project.reportDetails?.logoHeightPx}
      />

      {/* Centered Italic Bold Title */}
      <h1 className="text-center font-bold italic text-base sm:text-lg tracking-wide text-slate-950">
        CIVIL WORKS COMPLETION CERTIFICATE
      </h1>

      {/* 2-Column Metadata Section */}
      <div className="grid grid-cols-12 gap-y-1 text-[10.5px]">
        <div className="col-span-2 font-medium">Project Name</div>
        <div className="col-span-4 font-semibold">
          : <span className="ml-1">{model.projectName}</span>
        </div>
        <div className="col-span-2 font-medium">Date Issued</div>
        <div className="col-span-4 font-semibold tabular-nums">
          : <span className="ml-1">{model.dateIssued}</span>
        </div>

        <div className="col-span-2 font-medium">Tower Type</div>
        <div className="col-span-4">
          : <span className="ml-1">{model.towerType}</span>
        </div>
        <div className="col-span-2 font-medium">Latitude</div>
        <div className="col-span-4 tabular-nums">
          : <span className="ml-1">{model.latitude}</span>
        </div>

        <div className="col-span-2 font-medium">Tower Height</div>
        <div className="col-span-4">
          : <span className="ml-1">{model.towerHeight}</span>
        </div>
        <div className="col-span-2 font-medium">Longitude</div>
        <div className="col-span-4 tabular-nums">
          : <span className="ml-1">{model.longitude}</span>
        </div>
      </div>

      {/* Double Rule + Certification Paragraph */}
      <div className="border-t-4 border-double border-slate-900 pt-4 pb-2 text-center">
        <p className="font-bold italic text-sm leading-relaxed max-w-2xl mx-auto text-slate-950">
          &ldquo;This is to certify that the above Project Name{' '}
          <span className="underline underline-offset-4 px-2">
            {model.projectName || '_________________'}
          </span>{' '}
          have been constructed completely in accordance with the approved technical standard specification and that all site development works have been inspected and accepted by the client.&rdquo;
        </p>
      </div>

      {/* 2-Party Representative Signoff Tables */}
      <div className="grid grid-cols-2 gap-8 pt-2">
        {signoffCards.map((card) => (
          <div key={card.label} className="space-y-1.5">
            <div className="text-[10px] italic font-medium text-slate-900">
              {card.label}
            </div>
            <table className="w-full border-collapse border border-slate-900 table-fixed text-[10px]">
              <tbody>
                <tr className="border-b border-slate-900">
                  <td className="w-24 border-r border-slate-900 px-2 py-1 font-bold">
                    Name
                  </td>
                  <td className="px-2 py-1 font-semibold">{card.rep.name}</td>
                </tr>
                <tr className="border-b border-slate-900">
                  <td className="border-r border-slate-900 px-2 py-1 font-bold">
                    Position
                  </td>
                  <td className="px-2 py-1">{card.rep.position}</td>
                </tr>
                <tr className="border-b border-slate-900">
                  <td className="border-r border-slate-900 px-2 py-1.5 font-bold">
                    Signature
                  </td>
                  <td className="px-2 py-1 h-9 align-middle">
                    {card.rep.signatureUrl ? (
                      <img
                        src={card.rep.signatureUrl}
                        alt="Representative signature"
                        className="max-h-7 w-auto object-contain"
                      />
                    ) : null}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-900 px-2 py-1 font-bold">
                    Date
                  </td>
                  <td className="px-2 py-1 tabular-nums">{card.rep.date}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Attached Photos 2x2 */}
      <div className="space-y-2.5 pt-2">
        <div className="font-bold text-[11px] text-slate-950">Attached Photos:</div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-4">
          {model.photos.map((slot) => (
            <div key={slot.key} className="space-y-1 text-center">
              <div className="font-bold text-[10.5px] text-slate-900">
                {slot.label}
              </div>
              <div className="border border-slate-900 h-[195px] p-1.5 flex items-center justify-center bg-white">
                {slot.entry?.photoDataUrl ? (
                  <img
                    src={slot.entry.photoDataUrl}
                    alt={slot.label}
                    className="max-h-[180px] w-full object-contain"
                  />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
