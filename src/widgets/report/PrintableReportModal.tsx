import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FOUNDATION_SPECS } from '@/entities/project/mast2Baseline';
import type { MastProjectState } from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';
import { ActivityReportSheet } from './ActivityReportSheet';
import {
  PrintModalHeader,
  releaseReportModalBodyClass,
  retainReportModalBodyClass,
  usePrintPageSetup,
} from './PrintPageControls';
import { ReportSignoffOverrideProvider } from './ReportSignoffOverrideContext';

export function PrintableReportModal({
  project,
  onClose,
}: {
  project: MastProjectState;
  onClose: () => void;
}) {
  const selectedFoundationId = useProjectStore((s) => s.selectedFoundationId);
  const selectFoundation = useProjectStore((s) => s.selectFoundation);

  const selectedFoundation =
    project.foundations.find((f) => f.id === selectedFoundationId) ??
    project.foundations[0];

  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(true);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    retainReportModalBodyClass();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      releaseReportModalBodyClass();
    };
  }, [onClose]);

  const reportTitle =
    project.reportDetails?.documentTitle?.trim() ||
    `Foundation Activity Report - ${selectedFoundation?.id ?? 'PF-0'} - ${
      project.reportDetails?.projectName?.trim() || project.projectName
    }`;

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto p-2 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog ${dialogMaxWidthClass} mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-x-clip print:border-none print:shadow-none print:rounded-none print:max-w-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider project={project}>
          {/* Toolbar (hidden when printing) */}
          <PrintModalHeader
            title="Current Foundation Activity Report"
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
              {selectedFoundation && (
                <ActivityReportSheet
                  project={project}
                  foundation={selectedFoundation}
                  onSelectFoundation={selectFoundation}
                />
              )}
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
