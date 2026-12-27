import { useMemo } from 'react';
import { resolvePatReportModel } from '@/entities/project/clientCloseout';
import type { MastProjectState } from '@/entities/project/types';
import { ClientTemplateLogoBar } from '@/widgets/report/ClientTemplateLogoBar';
import {
  applyRepresentativeSignoffOverrides,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

/**
 * Exact 1-page replica of `PRELIMINARY ACCEPTANCE TEST CIVIL WORK.pdf` (PAT).
 */
export function PatReportSheet({ project }: { project: MastProjectState }) {
  const signoffOverrides = useReportSignoffOverrides();

  const model = useMemo(
    () =>
      applyRepresentativeSignoffOverrides(
        resolvePatReportModel(project),
        signoffOverrides
      ),
    [project, signoffOverrides]
  );

  const outcomeRows = [
    {
      active: model.outcome === 'accepted_no_defects',
      line1: (
        <>
          Work is <span className="underline">ACCEPTED</span> with no punch list problems or defects.
        </>
      ),
      line2: null,
    },
    {
      active: model.outcome === 'accepted_with_punchlist',
      line1: (
        <>
          Work is <span className="underline">ACCEPTED</span> with non-service affecting defects
        </>
      ),
      line2: (
        <>
          Punch List items is attached No. of Pages ({model.punchListPages || '..........'})
        </>
      ),
    },
    {
      active: model.outcome === 'rejected',
      line1: (
        <>
          Work is <span className="underline">REJECTED</span>, due to service affecting defects
        </>
      ),
      line2: (
        <>
          See attached deficiency list: No. of Pages ({model.deficiencyListPages || '..........'})
        </>
      ),
    },
  ];

  const renderRepBlock = (
    heading: string,
    rep: typeof model.submittedBy
  ) => (
    <div className="space-y-2.5 text-[11px]">
      <div className="font-bold underline underline-offset-2 text-slate-950">
        {heading}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="w-16">Date:</span>
        <span className="font-semibold tabular-nums">{rep.date}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="w-16">Name:</span>
        <span className="font-semibold">{rep.name}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="w-16">Position:</span>
        <span>{rep.position}</span>
      </div>
      <div className="flex items-center gap-2 min-h-[34px]">
        <span className="w-16">Signature:</span>
        {rep.signatureUrl ? (
          <img
            src={rep.signatureUrl}
            alt={`${heading} signature`}
            className="max-h-9 w-auto object-contain"
          />
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="bg-white text-slate-900 p-5 sm:p-8 pdf-desktop:p-8 print:p-3 text-[11px] space-y-6">
      <ClientTemplateLogoBar
        logos={project.reportDetails?.logos}
        logoHeightPx={project.reportDetails?.logoHeightPx}
      />

      <div className="text-center font-bold text-base text-slate-950 leading-snug">
        <div>PRELIMINARY ACCEPTANCE TEST CIVIL WORK</div>
        <div>(PAT)</div>
      </div>

      {/* Metadata Lines */}
      <div className="space-y-2.5 text-[11.5px]">
        <div className="flex items-baseline gap-3">
          <span className="w-32 shrink-0">Project Name</span>
          <span>:</span>
          <span className="font-semibold">{model.projectName}</span>
        </div>
        <div className="flex items-baseline gap-3">
          <span className="w-32 shrink-0">Site Address</span>
          <span>:</span>
          <span>{model.siteAddress}</span>
        </div>
        <div className="flex items-baseline gap-3">
          <span className="w-32 shrink-0">PAT Date</span>
          <span>:</span>
          <span className="font-semibold tabular-nums">{model.patDate}</span>
        </div>
        <div className="pt-1 space-y-1">
          <div className="font-bold">Work Description :</div>
          {model.workDescription && (
            <div className="pl-2 text-slate-800 whitespace-pre-wrap">
              {model.workDescription}
            </div>
          )}
        </div>
      </div>

      {/* 3 PAT Outcome Checkbox Rows */}
      <div className="pl-12 sm:pl-20 pr-2 space-y-5 pt-2">
        {outcomeRows.map((row, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-6"
          >
            <div className="text-[12px] leading-snug">
              <div>{row.line1}</div>
              {row.line2 && <div>{row.line2}</div>}
            </div>
            <div className="w-16 h-11 border border-slate-900 shrink-0 flex items-center justify-center text-lg font-bold text-slate-950">
              {row.active ? '✓' : ''}
            </div>
          </div>
        ))}
      </div>

      {/* Attestation Text */}
      <div className="space-y-4 text-[11.5px] leading-relaxed pt-2">
        <p>
          The above civil works construction has been tested and has been found to be in accordance with the Contract.
        </p>
        <p>
          Any outstanding items will be rectified without any unnecessary delay and prior to issuance of FAC.
        </p>
      </div>

      {/* 3-Party Signoff Blocks */}
      <div className="grid grid-cols-2 gap-x-10 gap-y-8 pt-4">
        {renderRepBlock('Sub-Contractor Representative', model.submittedBy)}
        {renderRepBlock('GEDI-Representative', model.checkedBy)}
        {renderRepBlock('PGPC-Representative', model.verifiedBy)}
      </div>
    </div>
  );
}
