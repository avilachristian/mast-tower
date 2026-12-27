import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { MastProjectState } from '@/entities/project/types';
import {
  useUiStore,
  type ClientCloseoutDocType,
} from '@/shared/state/uiStore';
import {
  PrintModalHeader,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import { CivilCompletionCertificateSheet } from './CivilCompletionCertificateSheet';
import { CivilCompletionReportSheet } from './CivilCompletionReportSheet';
import { PatReportSheet } from './PatReportSheet';
import { PunchlistClearingSheet } from './PunchlistClearingSheet';
import { SelfCheckReportSheet } from './SelfCheckReportSheet';

const DOC_META: Record<
  ClientCloseoutDocType,
  { shortLabel: string; heading: string; filePrefix: string }
> = {
  self_check: {
    shortLabel: 'Self-Check',
    heading: 'Self-Check Report (Stages 1.0–1.6)',
    filePrefix: 'Self-Check Report',
  },
  punchlist: {
    shortLabel: 'Punchlist',
    heading: 'Punch List Clearing Form',
    filePrefix: 'Punchlist Clearing Form',
  },
  completion_report: {
    shortLabel: 'Completion Report',
    heading: 'Civil Work Completion Report',
    filePrefix: 'Civil Work Completion Report',
  },
  completion_certificate: {
    shortLabel: 'Certificate',
    heading: 'Civil Works Completion Certificate',
    filePrefix: 'Civil Works Completion Certificate',
  },
  pat: {
    shortLabel: 'PAT',
    heading: 'Preliminary Acceptance Test (PAT)',
    filePrefix: 'PAT Civil Work',
  },
};

export function ClientCloseoutPrintModal({
  project,
  docType,
  onChangeDocType,
  onClose,
}: {
  project: MastProjectState;
  docType: ClientCloseoutDocType;
  onChangeDocType: (next: ClientCloseoutDocType) => void;
  onClose: () => void;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(true);
  const sheetRef = useRef<HTMLDivElement>(null);
  const rd = project.reportDetails;

  useEffect(() => {
    document.body.classList.add('report-modal-open');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('report-modal-open');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const setActiveCloseoutDoc = useUiStore((s) => s.setActiveCloseoutDoc);
  const handleSelectDoc = (next: ClientCloseoutDocType) => {
    setActiveCloseoutDoc(next);
    onChangeDocType(next);
  };

  const projectTitle =
    rd?.projectName?.trim() || project.projectName || 'Project';
  const meta = DOC_META[docType];

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto p-2 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog ${dialogMaxWidthClass} mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-x-clip print:border-none print:shadow-none print:rounded-none print:max-w-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider
          project={project}
          defaults={{
            preparedBy:
              rd?.subContractorRep?.trim() ||
              rd?.preparedBy?.trim() ||
              project.preparedBy?.trim() ||
              '',
            preparedTitle:
              rd?.subContractorPosition?.trim() ||
              rd?.preparedTitle?.trim() ||
              '',
            preparedSignatureUrl:
              rd?.subContractorSignatureUrl?.trim() ||
              rd?.preparedSignatureUrl?.trim() ||
              undefined,
            checkedBy: rd?.gediRep?.trim() || rd?.checkedBy?.trim() || '',
            checkedTitle:
              rd?.gediPosition?.trim() || rd?.checkedTitle?.trim() || '',
            checkedSignatureUrl:
              rd?.gediSignatureUrl?.trim() ||
              rd?.checkedSignatureUrl?.trim() ||
              undefined,
            approvedBy: rd?.pgpcRep?.trim() || rd?.approvedBy?.trim() || '',
            approvedTitle:
              rd?.pgpcPosition?.trim() || rd?.approvedTitle?.trim() || '',
            approvedSignatureUrl:
              rd?.pgpcSignatureUrl?.trim() ||
              rd?.approvedSignatureUrl?.trim() ||
              undefined,
          }}
        >
          <PrintModalHeader
            title={meta.heading}
            subtitle={projectTitle}
            extraActions={
              <div
                role="group"
                aria-label="Client closeout report template"
                className="inline-flex flex-wrap items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-2xs"
              >
                {(
                  Object.keys(DOC_META) as ClientCloseoutDocType[]
                ).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectDoc(key)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      docType === key
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {DOC_META[key].shortLabel}
                  </button>
                ))}
              </div>
            }
            targetRef={sheetRef}
            documentTitle={`${meta.filePrefix} - ${projectTitle}`}
            onClose={onClose}
          />

          <div className="report-modal-preview-frame overflow-x-auto bg-slate-100/75 p-2 sm:p-4 print:p-0 print:bg-white print:overflow-visible">
            <div
              ref={sheetRef}
              style={{
                width: `${sheetWidthPx}px`,
                minWidth: `${sheetWidthPx}px`,
              }}
              className="report-modal-scroll-area report-printable-card pdf-desktop-layout mx-auto bg-white shadow-sm border border-slate-200 print:w-full print:min-w-0 print:border-none print:shadow-none"
            >
              {docType === 'self_check' ? (
                <SelfCheckReportSheet project={project} />
              ) : docType === 'punchlist' ? (
                <PunchlistClearingSheet project={project} />
              ) : docType === 'completion_report' ? (
                <CivilCompletionReportSheet project={project} />
              ) : docType === 'completion_certificate' ? (
                <CivilCompletionCertificateSheet project={project} />
              ) : (
                <PatReportSheet project={project} />
              )}
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
