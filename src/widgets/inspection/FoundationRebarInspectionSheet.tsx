import { useMemo } from 'react';
import { resolveFoundationRebarWorkControlModel } from '@/entities/project/clientTemplates';
import type {
  ClientRepresentativeSignoff,
  FoundationRecord,
  MastProjectState,
  RebarPhotoSlotEntry,
} from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

function RebarHeaderBand({ project }: { project: MastProjectState }) {
  return (
    <div className="space-y-1.5 pb-2">
      <ClientTemplateLogoBar
        logos={project.reportDetails?.logos}
        logoHeightPx={project.reportDetails?.logoHeightPx}
      />
      <div className="text-center">
        <h1 className="text-base sm:text-lg pdf-desktop:text-lg font-bold text-slate-900 leading-tight">
          Foundation Rebar Inspection and Anchor Rod Installation Report
        </h1>
        <div className="text-xs font-bold text-slate-900 mt-0.5">
          Work Control Record
        </div>
        <p className="text-[10.5px] font-medium text-[#c00000] mt-1.5 max-w-2xl mx-auto leading-snug">
          This is to certify that the reinforcement works has been supervised and conducted as per project standards and in accordance to local and international standards.
        </p>
      </div>
    </div>
  );
}

function RebarPhotoBox({
  label,
  entry,
}: {
  label: string;
  entry?: RebarPhotoSlotEntry;
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-slate-900 px-2 py-1 text-center text-[10.5px] font-medium text-[#c00000] bg-white">
        {label}
      </div>
      <div className="flex-1 min-h-[185px] p-2 flex items-center justify-center bg-white">
        {entry?.photoDataUrl ? (
          <img
            src={entry.photoDataUrl}
            alt={label}
            className="max-h-[175px] w-full object-contain"
          />
        ) : (
          <span className="text-[10px] text-slate-300 italic select-none">
            [Photo]
          </span>
        )}
      </div>
    </div>
  );
}

function RebarRepSignoffCard({
  roleTitle,
  repRoleLabel,
  rep,
}: {
  roleTitle: string;
  repRoleLabel: string;
  rep: Required<ClientRepresentativeSignoff>;
}) {
  return (
    <table className="w-full border-collapse border border-slate-900 text-[10.5px] break-inside-avoid">
      <thead>
        <tr className="border-b border-slate-900 bg-white text-center font-bold text-slate-900">
          <th colSpan={2} className="px-2 py-1.5 leading-snug">
            <div>{roleTitle}</div>
            <div>{repRoleLabel}</div>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-slate-900">
          <td className="w-24 border-r border-slate-900 px-2 py-1.5 font-medium">
            Name :
          </td>
          <td className="px-2 py-1.5 font-semibold text-slate-900">
            {rep.name || ''}
          </td>
        </tr>
        <tr className="border-b border-slate-900">
          <td className="border-r border-slate-900 px-2 py-1.5 font-medium">
            Position:
          </td>
          <td className="px-2 py-1.5 text-slate-800">{rep.position || ''}</td>
        </tr>
        <tr className="border-b border-slate-900">
          <td className="border-r border-slate-900 px-2 py-2 font-medium align-middle">
            Signature :
          </td>
          <td className="px-2 py-1 h-10 align-middle">
            {rep.signatureUrl ? (
              <img
                src={rep.signatureUrl}
                alt={`${repRoleLabel} signature`}
                className="max-h-8 w-auto object-contain"
              />
            ) : null}
          </td>
        </tr>
        <tr>
          <td className="border-r border-slate-900 px-2 py-1.5 font-medium">
            Date :
          </td>
          <td className="px-2 py-1.5 text-slate-800 tabular-nums">
            {rep.date || ''}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/**
 * Exact 3-page replica of the client's Foundation Rebar Inspection and Anchor
 * Rod Installation Report — Work Control Record (`Foundation Rebar Inspection Report.pdf`).
 */
export function FoundationRebarInspectionSheet({
  project,
  foundation,
}: {
  project: MastProjectState;
  foundation: FoundationRecord;
}) {
  const signoffOverrides = useReportSignoffOverrides();
  const model = useMemo(
    () =>
      applyRepresentativeSignoffOverrides(
        resolveFoundationRebarWorkControlModel(project, foundation),
        signoffOverrides
      ),
    [project, foundation, signoffOverrides]
  );

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 text-[10.5px] space-y-6 print:space-y-0">
      {/* ================= PAGE 1: WORK CONTROL SPEC + 2 PHOTOS ================= */}
      <div className="space-y-1.5 break-after-page print:break-after-page">
        <RebarHeaderBand project={project} />

        <table className="w-full border-collapse border border-slate-900 table-fixed text-[10.5px]">
          <tbody>
            <tr className="border-b border-slate-900">
              <td colSpan={2} className="px-2 py-1">
                <span className="font-medium">Date :</span>{' '}
                <span className="font-semibold ml-1 tabular-nums">
                  {model.date}
                </span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td colSpan={2} className="px-2 py-1">
                <span className="font-medium">Structure :</span>{' '}
                <span className="font-semibold ml-1">{model.structure}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="w-1/2 border-r border-slate-900 px-2 py-1">
                <span className="font-medium">Line and Grade :</span>{' '}
                <span className="font-semibold ml-1">{model.lineAndGrade}</span>
              </td>
              <td className="w-1/2 px-2 py-1">
                <span className="font-medium">Excavation (Depth) :</span>{' '}
                <span className="font-semibold ml-1">
                  {model.excavationDepth}
                </span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                <span className="font-medium">Grade :</span>{' '}
                <span className="font-semibold ml-1">{model.grade}</span>
              </td>
              <td className="px-2 py-1">
                <span className="font-medium">Tie Wire :</span>{' '}
                <span className="font-semibold ml-1">{model.tieWire}</span>
              </td>
            </tr>

            {/* Diameter | Installation */}
            <tr className="border-b border-slate-900 bg-white font-bold text-center">
              <td className="border-r border-slate-900 px-2 py-1">Diameter</td>
              <td className="px-2 py-1">Installation</td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Top Bar : <span className="font-semibold ml-1">{model.diameter.topBar}</span>
              </td>
              <td className="px-2 py-1">
                Top Bar : <span className="font-semibold ml-1">{model.installation.topBar}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Bottom Bar : <span className="font-semibold ml-1">{model.diameter.bottomBar}</span>
              </td>
              <td className="px-2 py-1">
                Bottom Bar : <span className="font-semibold ml-1">{model.installation.bottomBar}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Stirrups / Lateral Ties :{' '}
                <span className="font-semibold ml-1">{model.diameter.stirrups}</span>
              </td>
              <td className="px-2 py-1">
                Stirrups / Lateral Ties :{' '}
                <span className="font-semibold ml-1">{model.installation.stirrups}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900 h-4">
              <td className="border-r border-slate-900" />
              <td />
            </tr>

            {/* Quantity | Spacing */}
            <tr className="border-b border-slate-900 bg-white font-bold text-center">
              <td className="border-r border-slate-900 px-2 py-1">Quantity</td>
              <td className="px-2 py-1">Spacing</td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Top Bar : <span className="font-semibold ml-1">{model.quantity.topBar}</span>
              </td>
              <td className="px-2 py-1">
                Top Bar : <span className="font-semibold ml-1">{model.spacing.topBar}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Bottom Bar : <span className="font-semibold ml-1">{model.quantity.bottomBar}</span>
              </td>
              <td className="px-2 py-1">
                Bottom Bar : <span className="font-semibold ml-1">{model.spacing.bottomBar}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">
                Stirrups / Lateral Ties :{' '}
                <span className="font-semibold ml-1">{model.quantity.stirrups}</span>
              </td>
              <td className="px-2 py-1">
                Stirrups / Lateral Ties :{' '}
                <span className="font-semibold ml-1">{model.spacing.stirrups}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900 h-4">
              <td className="border-r border-slate-900" />
              <td />
            </tr>

            {/* Marking Legend | Chair Bar / Form Works / Anchor Bolt / Setting Plate */}
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1 font-medium">
                Marking Legend :
              </td>
              <td className="px-2 py-1">
                Chair Bar : <span className="font-semibold ml-1">{model.chairBar}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1" />
              <td className="px-2 py-1">
                Form Works : <span className="font-semibold ml-1">{model.formWorks}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">P - Passed</td>
              <td className="px-2 py-1">
                Anchor Bolt : <span className="font-semibold ml-1">{model.anchorBolt}</span>
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 px-2 py-1">NP – Not Passed</td>
              <td className="px-2 py-1">
                Setting Plate : <span className="font-semibold ml-1">{model.settingPlate}</span>
              </td>
            </tr>

            {/* Remarks Box */}
            <tr className="border-b border-slate-900">
              <td colSpan={2} className="px-2 py-1.5 align-top min-h-[68px] h-16">
                <div className="font-medium">Remarks :</div>
                {model.remarks && (
                  <div className="mt-1 text-slate-800 whitespace-pre-wrap">
                    {model.remarks}
                  </div>
                )}
              </td>
            </tr>

            {/* PHOTOS Page 1 (2 Reinforcement Setting slots) */}
            <tr className="border-b border-slate-900 bg-white">
              <td
                colSpan={2}
                className="px-2 py-1 text-center font-bold uppercase tracking-wide"
              >
                PHOTOS
              </td>
            </tr>
            <tr>
              <td className="border-r border-slate-900 p-0 align-top">
                <RebarPhotoBox
                  label="Reinforcement Setting (Foundation )"
                  entry={model.photos.reinfSetting1}
                />
              </td>
              <td className="p-0 align-top">
                <RebarPhotoBox
                  label="Reinforcement Setting (Foundation )"
                  entry={model.photos.reinfSetting2}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ================= PAGE 2: 6 CATEGORIZED PHOTOS ================= */}
      <div className="space-y-1.5 pt-4 border-t-2 border-dashed border-slate-200 print:border-none print:pt-0 break-before-page print:break-before-page break-after-page print:break-after-page">
        <RebarHeaderBand project={project} />

        <table className="w-full border-collapse border border-slate-900 table-fixed">
          <tbody>
            <tr className="border-b border-slate-900">
              <td className="w-1/2 border-r border-slate-900 p-0 align-top">
                <RebarPhotoBox
                  label="Formwork Setting"
                  entry={model.photos.formworkSetting}
                />
              </td>
              <td className="w-1/2 p-0 align-top">
                <RebarPhotoBox
                  label="Straightness of the foundation"
                  entry={model.photos.foundationStraightness}
                />
              </td>
            </tr>
            <tr className="border-b border-slate-900">
              <td className="border-r border-slate-900 p-0 align-top">
                <RebarPhotoBox
                  label="Concrete Cover Foundation"
                  entry={model.photos.concreteCover1}
                />
              </td>
              <td className="p-0 align-top">
                <RebarPhotoBox
                  label="Concrete Cover Foundation"
                  entry={model.photos.concreteCover2}
                />
              </td>
            </tr>
            <tr className="border-b border-slate-900 bg-white">
              <td
                colSpan={2}
                className="px-2 py-1 text-center font-bold uppercase tracking-wide"
              >
                PHOTOS
              </td>
            </tr>
            <tr>
              <td className="border-r border-slate-900 p-0 align-top">
                <RebarPhotoBox
                  label="Setting of Anchor Bolts/Rod"
                  entry={model.photos.anchorSetting1}
                />
              </td>
              <td className="p-0 align-top">
                <RebarPhotoBox
                  label="Setting of Anchor Bolts/Rod"
                  entry={model.photos.anchorSetting2}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ================= PAGE 3: COMMENTS & 3-PARTY SIGNATORIES ================= */}
      <div className="space-y-5 pt-4 border-t-2 border-dashed border-slate-200 print:border-none print:pt-0 break-before-page print:break-before-page">
        <RebarHeaderBand project={project} />

        <div className="border border-slate-900 p-2.5 min-h-[90px] bg-white">
          <div className="font-medium text-[#c00000] text-[10.5px]">
            Comments :
          </div>
          {model.comments && (
            <div className="mt-1.5 text-slate-900 whitespace-pre-wrap text-xs">
              {model.comments}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 pdf-desktop:grid-cols-2 print:grid-cols-2 gap-4">
          <RebarRepSignoffCard
            roleTitle="Submitted by:"
            repRoleLabel="Sub-Contractor- REPRESENTATIVE"
            rep={model.submittedBy}
          />
          <RebarRepSignoffCard
            roleTitle="Checked by:"
            repRoleLabel="GEDI - REPRESENTATIVE"
            rep={model.checkedBy}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 pdf-desktop:grid-cols-2 print:grid-cols-2 gap-4">
          <RebarRepSignoffCard
            roleTitle="Verified & Accepted by:"
            repRoleLabel="PGPC- REPRESENTATIVE"
            rep={model.verifiedBy}
          />
        </div>
      </div>
    </div>
  );
}
