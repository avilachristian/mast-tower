import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FOUNDATION_SPECS } from '@/entities/project/mast2Baseline';
import type { MastProjectState } from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore, type InspectionReportFormat } from '@/shared/state/uiStore';
import { PrintModalHeader, usePrintPageSetup } from '@/widgets/report/PrintPageControls';
import { resolveMatchingPreparedSignature } from '@/widgets/report/ReportLetterhead';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import { FoundationPourCardSheet } from './FoundationPourCardSheet';
import { FoundationRebarInspectionSheet } from './FoundationRebarInspectionSheet';
import { InspectionReportSheet } from './InspectionReportSheet';

export function InspectionPrintModal({
  project,
  onClose,
}: {
  project: MastProjectState;
  onClose: () => void;
}) {
  const selectedFoundationId = useProjectStore((s) => s.selectedFoundationId);
  const selectFoundation = useProjectStore((s) => s.selectFoundation);
  const updateFoundationInspectionItem = useProjectStore(
    (s) => s.updateFoundationInspectionItem
  );
  const format = useUiStore((s) => s.inspectionReportFormat);
  const setFormat = useUiStore((s) => s.setInspectionReportFormat);

  const selectedFoundation =
    project.foundations.find((f) => f.id === selectedFoundationId) ??
    project.foundations[0];

  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(true);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.classList.add('report-modal-open');
    return () => {
      document.body.classList.remove('report-modal-open');
    };
  }, []);

  const projectTitle =
    project.reportDetails?.projectName?.trim() || project.projectName;
  const reportTitle =
    format === 'pour_card'
      ? `Foundation Checklist & Pour Card - ${selectedFoundation?.id ?? 'PF-0'} - ${projectTitle}`
      : format === 'rebar_work_control'
        ? `Foundation Rebar Inspection & Anchor Rod Report - ${selectedFoundation?.id ?? 'PF-0'} - ${projectTitle}`
        : `Foundation Inspection Report - ${selectedFoundation?.id ?? 'PF-0'} - ${projectTitle}`;

  const modalHeading =
    format === 'pour_card'
      ? 'Foundation Checklist & Pour Card (Tower Footing)'
      : format === 'rebar_work_control'
        ? 'Foundation Rebar Inspection & Anchor Rod Installation Report'
        : 'Foundation Inspection Report';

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
          includeVerified
          defaults={{
            preparedBy:
              selectedFoundation?.inspectionMeta?.inspectorName?.trim() ||
              project.reportDetails?.preparedBy?.trim() ||
              project.preparedBy?.trim() ||
              '',
            preparedSignatureUrl:
              selectedFoundation?.inspectionMeta?.inspectorSignatureUrl?.trim() ||
              resolveMatchingPreparedSignature(
                project,
                selectedFoundation?.inspectionMeta?.inspectorName
              ),
            verifiedBy:
              selectedFoundation?.inspectionMeta?.contractorRep?.trim() || '',
            verifiedSignatureUrl:
              selectedFoundation?.inspectionMeta?.verifiedSignatureUrl?.trim() ||
              undefined,
          }}
        >
          {/* Toolbar (hidden when printing) */}
          <PrintModalHeader
            title={modalHeading}
            titleExtra={
              selectedFoundation ? (
                <select
                  value={selectedFoundation.id}
                  onChange={(e) => selectFoundation(e.target.value)}
                  className="w-full sm:w-auto max-w-full min-w-0 min-h-10 sm:min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                >
                  {project.foundations.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.id} — {FOUNDATION_SPECS[f.type].label}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
            extraActions={
              <div
                role="group"
                aria-label="Inspection report template"
                className="inline-flex flex-wrap max-w-full items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-2xs"
              >
                {(
                  [
                    { id: 'checklist', label: 'Checklist' },
                    { id: 'pour_card', label: 'Pour Card' },
                    { id: 'rebar_work_control', label: 'Rebar Work Control' },
                  ] as const satisfies readonly { id: InspectionReportFormat; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      format === opt.id
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            }
            targetRef={sheetRef}
            documentTitle={reportTitle}
            onClose={onClose}
          />

          <div className="report-modal-preview-frame overflow-x-auto bg-slate-100/75 p-2 sm:p-4 print:p-0 print:bg-white print:overflow-visible">
            <div
              ref={sheetRef}
              style={{ width: `${sheetWidthPx}px`, minWidth: `${sheetWidthPx}px` }}
              className="report-modal-scroll-area report-printable-card pdf-desktop-layout mx-auto bg-white shadow-sm border border-slate-200 print:w-full print:min-w-0 print:border-none print:shadow-none"
            >
              {selectedFoundation &&
                (format === 'pour_card' ? (
                  <FoundationPourCardSheet
                    project={project}
                    foundation={selectedFoundation}
                  />
                ) : format === 'rebar_work_control' ? (
                  <FoundationRebarInspectionSheet
                    project={project}
                    foundation={selectedFoundation}
                  />
                ) : (
                  <InspectionReportSheet
                    project={project}
                    foundation={selectedFoundation}
                    onSelectFoundation={selectFoundation}
                    onUploadInspectionPhoto={(key, photoDataUrl, photoName) =>
                      updateFoundationInspectionItem(selectedFoundation.id, key, {
                        photoDataUrl,
                        photoName,
                      })
                    }
                  />
                ))}
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}

