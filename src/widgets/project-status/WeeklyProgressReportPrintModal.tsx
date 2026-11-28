import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type {
  MastProjectState,
  WeeklyProgressReportEntry,
} from '@/entities/project/types';
import {
  formatWeekRangeLabel,
  sortWeeklyReportsNewestFirst,
} from '@/entities/project/weeklyReport';
import {
  PrintModalHeader,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import { WeeklyProgressReportSheet } from './WeeklyProgressReportSheet';

export function WeeklyProgressReportPrintModal({
  open,
  onClose,
  project,
  report,
  onSelectReport,
  clientSafe = false,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  report: WeeklyProgressReportEntry;
  onSelectReport?: (id: string) => void;
  clientSafe?: boolean;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const sheetRef = useRef<HTMLDivElement>(null);

  const sortedReports = useMemo(
    () => sortWeeklyReportsNewestFirst(project.weeklyReports),
    [project.weeklyReports]
  );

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

  if (!open) return null;

  const projectTitle =
    project.reportDetails?.projectName?.trim() || project.projectName;
  const docTitle = `${projectTitle} - Week ${report.weekNumber} Progress Report`;
  const isVerticalMast = project.projectType === 'vertical_mast';

  const weekSwitcher =
    onSelectReport && sortedReports.length > 1 ? (
      <select
        aria-label="Select weekly progress report"
        value={report.id}
        onChange={(e) => onSelectReport(e.target.value)}
        className="w-full sm:w-auto max-w-xs h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none cursor-pointer"
      >
        {sortedReports.map((item) => (
          <option key={item.id} value={item.id}>
            Week #{item.weekNumber} · {item.weekStartDate} to {item.weekEndDate}
          </option>
        ))}
      </select>
    ) : null;

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog bg-white w-full ${dialogMaxWidthClass} rounded-xl shadow-2xl border border-slate-300 overflow-hidden my-2 print:my-0 print:max-w-none print:rounded-none print:shadow-none print:border-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider project={project} enabled={!clientSafe}>
          <PrintModalHeader
            title={`Weekly Progress Report (Week #${report.weekNumber}) — Print / Save PDF`}
            subtitle={`${formatWeekRangeLabel(report.weekStartDate, report.weekEndDate)} · Includes full ${isVerticalMast ? 'vertical mast erection' : 'overall foundation'} status, weekly activities, and documentation`}
            titleExtra={weekSwitcher}
            targetRef={sheetRef}
            documentTitle={docTitle}
            onClose={onClose}
          />

          <div className="report-modal-preview-frame overflow-x-auto bg-slate-100/75 p-2 sm:p-4 print:p-0 print:bg-white print:overflow-visible">
            <div
              ref={sheetRef}
              style={{ width: `${sheetWidthPx}px`, minWidth: `${sheetWidthPx}px` }}
              className="report-modal-scroll-area report-printable-card pdf-desktop-layout mx-auto bg-white shadow-sm border border-slate-200 print:w-full print:min-w-0 print:border-none print:shadow-none"
            >
              <WeeklyProgressReportSheet
                project={project}
                report={report}
                clientSafe={clientSafe}
              />
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
