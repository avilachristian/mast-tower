import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera } from 'lucide-react';
import type { MastProjectState } from '@/entities/project/types';
import {
  PrintModalHeader,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import {
  SafetyReportPrintSheet,
  type SafetyPrintReportTarget,
} from './SafetyReportPrintSheet';

export function SafetyReportPrintModal({
  open,
  onClose,
  project,
  target,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  target: SafetyPrintReportTarget | null;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [includePhotos, setIncludePhotos] = useState(true);

  useEffect(() => {
    if (!target) return;
    setIncludePhotos(target.report.showPhotosOnPrint !== false);
  }, [target, open]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('report-modal-open');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('report-modal-open');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !target) return null;

  const projectTitle =
    project.reportDetails?.projectName?.trim() || project.projectName;
  const labelMap: Record<SafetyPrintReportTarget['kind'], string> = {
    hirac: `HIRAC (${target.kind === 'hirac' ? target.report.documentNo : ''})`,
    shes: `SHES Report (${target.kind === 'shes' ? target.report.reportNo : ''})`,
    tbm: `Toolbox Meeting (${target.kind === 'tbm' ? target.report.tbmNo : ''})`,
    incident: `${target.kind === 'incident' ? target.report.recordType : 'Incident'} (${target.kind === 'incident' ? target.report.reportNo : ''})`,
  };
  const docTitle = `${projectTitle} - ${labelMap[target.kind]}`;

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog bg-white w-full ${dialogMaxWidthClass} rounded-xl shadow-2xl border border-slate-300 overflow-hidden my-2 print:my-0 print:max-w-none print:rounded-none print:shadow-none print:border-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider project={project} enabled>
          <PrintModalHeader
            title={`${labelMap[target.kind]} — Print / Save PDF`}
            subtitle="DOLE OSH Table Format · Adjust Landscape or Portrait in your browser print dialog"
            titleExtra={
              <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePhotos}
                  onChange={(e) => setIncludePhotos(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <Camera className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Photo Appendix</span>
              </label>
            }
            targetRef={sheetRef}
            documentTitle={docTitle}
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
              <SafetyReportPrintSheet
                project={project}
                target={target}
                includePhotosOverride={includePhotos}
              />
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
