import { useMemo } from 'react';
import { resolveFoundationPourCardModel } from '@/entities/project/clientTemplates';
import type { FoundationRecord, MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact replica of the client's Foundation Checklist & Pour Card (Tower Footing)
 * template (`Foundation Checklist and Pour Card.pdf`).
 */
export function FoundationPourCardSheet({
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
        resolveFoundationPourCardModel(project, foundation),
        signoffOverrides
      ),
    [project, foundation, signoffOverrides]
  );

  const coordText =
    model.latitude || model.longitude
      ? `${model.latitude || '—'}, ${model.longitude || '—'}`
      : '(Latitude, Longitude)';

  const renderRows = (rows: typeof model.stage1Items) =>
    rows.map((item) => (
      <tr key={item.key} className="border-b border-slate-900 break-inside-avoid">
        <td className="border-r border-slate-900 px-2 py-1 text-[10px] text-slate-900 leading-snug">
          {item.description}
        </td>
        <td className="border-r border-slate-900 px-1 py-1 text-center font-bold text-emerald-700 text-xs">
          {item.status === 'OK' ? '✓' : ''}
        </td>
        <td className="border-r border-slate-900 px-1 py-1 text-center font-bold text-rose-700 text-xs">
          {item.status === 'NOK' ? '✓' : ''}
        </td>
        <td className="border-r border-slate-900 px-2 py-1 text-[9.5px] text-slate-800 leading-snug">
          <div>{item.correctiveAction || ''}</div>
          {item.key === 'pc_slump_test' && model.slumpPhotoDataUrl && (
            <img
              src={model.slumpPhotoDataUrl}
              alt="Slump test"
              className="mt-1 max-h-14 w-auto object-contain rounded border border-slate-200"
            />
          )}
        </td>
        <td className="border-r border-slate-900 px-1.5 py-1 text-center text-[9.5px] text-slate-800 tabular-nums">
          {item.dateCleared || ''}
        </td>
        <td className="px-1.5 py-1 text-center">
          {item.clearedSignatureUrl ? (
            <img
              src={item.clearedSignatureUrl}
              alt="Cleared signature"
              className="max-h-6 w-auto object-contain mx-auto"
            />
          ) : null}
        </td>
      </tr>
    ));

  const renderRepRow = (
    actionLabel: string,
    repRoleLabel: string,
    rep: typeof model.submittedBy
  ) => (
    <table className="w-full border-collapse border border-slate-900 text-[10px] table-fixed break-inside-avoid">
      <tbody>
        <tr className="border-b border-slate-900 bg-slate-50/70">
          <td className="w-[36%] border-r border-slate-900 px-2 py-1 font-bold italic text-slate-900">
            {actionLabel}
          </td>
          <td className="w-[18%] border-r border-slate-900 px-2 py-1 font-bold text-center">
            Name:
          </td>
          <td className="w-[18%] border-r border-slate-900 px-2 py-1 font-bold text-center">
            Position
          </td>
          <td className="w-[18%] border-r border-slate-900 px-2 py-1 font-bold text-center">
            Signature:
          </td>
          <td className="w-[10%] px-2 py-1 font-bold text-center">Date:</td>
        </tr>
        <tr>
          <td className="border-r border-slate-900 px-2 py-1.5 font-bold uppercase text-[9.5px] text-slate-900">
            {repRoleLabel}
          </td>
          <td className="border-r border-slate-900 px-2 py-1.5 text-center font-semibold text-slate-900">
            {rep.name || ''}
          </td>
          <td className="border-r border-slate-900 px-2 py-1.5 text-center text-slate-800">
            {rep.position || ''}
          </td>
          <td className="border-r border-slate-900 px-2 py-1 text-center align-middle h-8">
            {rep.signatureUrl ? (
              <img
                src={rep.signatureUrl}
                alt={`${repRoleLabel} signature`}
                className="max-h-7 w-auto object-contain mx-auto"
              />
            ) : null}
          </td>
          <td className="px-1.5 py-1.5 text-center text-[9.5px] text-slate-800 tabular-nums">
            {rep.date || ''}
          </td>
        </tr>
      </tbody>
    </table>
  );

  return (
    <div className="bg-white text-slate-900 p-4 sm:p-6 pdf-desktop:p-6 print:p-2 text-[10.5px] space-y-3">
      <ClientTemplateLogoBar
        logos={project.reportDetails?.logos}
        logoHeightPx={project.reportDetails?.logoHeightPx}
      />

      {/* Title */}
      <div className="text-center space-y-0.5">
        <h1 className="text-base sm:text-lg pdf-desktop:text-lg font-bold text-slate-900 tracking-tight">
          Foundation Checklist &amp; Pour Card (Tower Footing)
        </h1>
        <div className="text-[10.5px] font-bold text-slate-600">
          Footing ID: {foundation.id}
        </div>
      </div>

      {/* Boxed Metadata Header matching Foundation Checklist and Pour Card.pdf */}
      <div className="space-y-1.5 text-[10px]">
        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-2 font-semibold text-slate-800">
            Project Name
          </div>
          <div className="col-span-4 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px] font-semibold">
            {model.projectName || '\u00A0'}
          </div>
          <div className="col-span-2 text-right font-semibold text-slate-800 pr-1">
            Date:
          </div>
          <div className="col-span-4 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px] font-semibold tabular-nums">
            {model.date || '\u00A0'}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-2 font-semibold text-slate-800">Region:</div>
          <div className="col-span-4 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px]">
            {model.region || '\u00A0'}
          </div>
          <div className="col-span-2 text-right font-semibold text-slate-800 pr-1">
            Coordinates:
          </div>
          <div className="col-span-4 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px] text-slate-700 tabular-nums">
            {coordText}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-2 font-semibold text-slate-800">
            Site Address:
          </div>
          <div className="col-span-10 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[22px]">
            {model.siteAddress || '\u00A0'}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-2 font-semibold text-slate-800">
            Contractor:
          </div>
          <div className="col-span-8 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px]">
            {model.contractor || '\u00A0'}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-2 font-semibold text-slate-800">
            Tower Type:
          </div>
          <div className="col-span-5 border border-slate-900 bg-slate-100/80 px-2 py-0.5 min-h-[20px]">
            {model.towerType || '\u00A0'}
          </div>
        </div>
      </div>

      {/* Main Checklist Table */}
      <table className="w-full border-collapse border border-slate-900 text-left">
        <thead>
          <tr className="border-b border-slate-900 bg-white font-bold text-[10px] text-slate-900">
            <th className="border-r border-slate-900 px-2 py-2 text-center w-[42%]">
              Item / Description of work
            </th>
            <th className="border-r border-slate-900 px-1 py-2 text-center w-9">
              OK
            </th>
            <th className="border-r border-slate-900 px-1 py-2 text-center w-9">
              NOK
            </th>
            <th className="border-r border-slate-900 px-2 py-2 text-center w-[28%]">
              Corrective action (if required)
            </th>
            <th className="border-r border-slate-900 px-1.5 py-2 text-center w-20 leading-tight">
              Date Cleared
            </th>
            <th className="px-1.5 py-2 text-center w-24 leading-tight">
              Signature (when cleared)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-900 bg-white">
            <td colSpan={6} className="px-2 py-1.5 font-bold text-[10px] text-slate-950">
              1st Stage Inspection - Before Raft / Footing concreting
            </td>
          </tr>
          {renderRows(model.stage1Items)}
          <tr className="border-b border-slate-900 bg-white">
            <td colSpan={6} className="px-2 py-1.5 font-bold text-[10px] text-slate-950">
              Concreting Raft/Footing
            </td>
          </tr>
          {renderRows(model.concretingItems)}
        </tbody>
      </table>

      {/* QHSE Completion Statement */}
      <p className="text-center font-bold text-[10px] text-slate-900 pt-1">
        This document confirms the completion of the foundation in accordance with all the QHSE requirements.
      </p>

      {/* 3-Party Representative Tables */}
      <div className="space-y-3">
        {renderRepRow(
          'Submitted by:',
          'SUB-CONTRACTOR-REPRESENTATIVE',
          model.submittedBy
        )}
        {renderRepRow(
          'Checked by:',
          'GEDI-REPRESENTATIVE',
          model.checkedBy
        )}
        {renderRepRow(
          'Verified & Accepted by:',
          'PGPC-REPRESENTATIVE',
          model.verifiedBy
        )}
      </div>
    </div>
  );
}
