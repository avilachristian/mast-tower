import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera } from 'lucide-react';
import {
  formatSiteSurveyPrintLabel,
  resolveSiteSurveyPrintDetails,
} from '@/entities/project/siteSurvey';
import type {
  MastProjectState,
  SiteSurveyReportEntry,
} from '@/entities/project/types';
import {
  PrintModalHeader,
  releaseReportModalBodyClass,
  retainReportModalBodyClass,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import { SiteSurveyPrintSheet } from './SiteSurveyPrintSheet';

export function SiteSurveyPrintModal({
  open,
  onClose,
  project,
  report,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  report: SiteSurveyReportEntry | null;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [includePhotos, setIncludePhotos] = useState(true);

  const reportId = report?.id ?? null;
  const reportDefaultShowPhotos = report?.showPhotosOnPrint !== false;

  useEffect(() => {
    if (!open || !reportId) return;
    setIncludePhotos(reportDefaultShowPhotos);
  }, [reportId, open, reportDefaultShowPhotos]);

  useEffect(() => {
    if (!open) return;
    retainReportModalBodyClass();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      releaseReportModalBodyClass();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !report) return null;

  const resolved = resolveSiteSurveyPrintDetails(project, report);
  const projectTitle = resolved.reportDetails.projectName?.trim() || '';
  const reportLabel = formatSiteSurveyPrintLabel(project, report);
  const docTitle = projectTitle ? `${projectTitle} - ${reportLabel}` : reportLabel;

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog bg-white w-full ${dialogMaxWidthClass} rounded-xl shadow-2xl border border-slate-300 overflow-x-clip my-2 print:my-0 print:max-w-none print:rounded-none print:shadow-none print:border-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider
          key={report.id}
          project={project}
          enabled
          defaults={resolved.signoffDefaults}
          defaultIncludeSafetyOfficer={false}
        >
          <PrintModalHeader
            title={`${reportLabel} — Print / Save PDF`}
            subtitle="Site Investigation Engineering Submittal · Choose Portrait or Landscape in your browser print dialog"
            titleExtra={
              <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePhotos}
                  onChange={(e) => setIncludePhotos(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <Camera className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Site Photos &amp; Sketch</span>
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
              <SiteSurveyPrintSheet
                project={project}
                report={report}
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
