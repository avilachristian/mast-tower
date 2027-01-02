import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Layers, Package, Trees } from 'lucide-react';
import type {
  MastProjectState,
  WeeklyProgressReportEntry,
} from '@/entities/project/types';
import {
  formatWeekRangeLabel,
  normalizeWeeklyLogHaulingItems,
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
  const [showMaterialDelivery, setShowMaterialDelivery] = useState<boolean>(
    () => report.showMaterialDeliveryOnPrint !== false
  );
  const [showLogHauling, setShowLogHauling] = useState<boolean>(
    () => report.showLogHaulingOnPrint !== false
  );
  const [showIndividualFoundationStatus, setShowIndividualFoundationStatus] =
    useState<boolean>(() => report.showIndividualFoundationStatusOnPrint !== false);
  const [diagramTraceDate, setDiagramTraceDate] = useState<string>(() =>
    report.disableDiagramDateTrace
      ? ''
      : report.diagramAsOfDate?.trim() || report.weekEndDate?.trim() || ''
  );

  useEffect(() => {
    setShowMaterialDelivery(report.showMaterialDeliveryOnPrint !== false);
    setShowLogHauling(report.showLogHaulingOnPrint !== false);
    setShowIndividualFoundationStatus(
      report.showIndividualFoundationStatusOnPrint !== false
    );
    setDiagramTraceDate(
      report.disableDiagramDateTrace
        ? ''
        : report.diagramAsOfDate?.trim() || report.weekEndDate?.trim() || ''
    );
  }, [
    report.id,
    report.showMaterialDeliveryOnPrint,
    report.showLogHaulingOnPrint,
    report.showIndividualFoundationStatusOnPrint,
    report.diagramAsOfDate,
    report.disableDiagramDateTrace,
    report.weekEndDate,
    open,
  ]);

  const hasLogHaulingData = useMemo(
    () =>
      normalizeWeeklyLogHaulingItems(report.logHaulingItems).length > 0 ||
      Boolean(report.logHaulingNotes?.trim()),
    [report.logHaulingItems, report.logHaulingNotes]
  );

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

  const headerControls = (
    <div className="flex flex-wrap items-center gap-2">
      {onSelectReport && sortedReports.length > 1 && (
        <select
          aria-label="Select weekly progress report"
          value={report.id}
          onChange={(e) => onSelectReport(e.target.value)}
          className="w-full sm:w-auto sm:max-w-[280px] h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none cursor-pointer"
        >
          {sortedReports.map((item) => (
            <option key={item.id} value={item.id}>
              Week #{item.weekNumber} · {item.weekStartDate} to {item.weekEndDate}
            </option>
          ))}
        </select>
      )}
      {!isVerticalMast && (
        <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showIndividualFoundationStatus}
            onChange={(e) => setShowIndividualFoundationStatus(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
          />
          <Layers className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>Individual Foundation Status</span>
        </label>
      )}
      <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={showMaterialDelivery}
          onChange={(e) => setShowMaterialDelivery(e.target.checked)}
          className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
        />
        <Package className="w-3.5 h-3.5 text-sky-600 shrink-0" />
        <span>Material Delivery</span>
      </label>
      {hasLogHaulingData && (
        <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showLogHauling}
            onChange={(e) => setShowLogHauling(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
          />
          <Trees className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>Log Hauling</span>
        </label>
      )}
      <div className="inline-flex items-center gap-1.5 h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs">
        <CalendarClock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
        <span className="font-semibold text-slate-600 hidden sm:inline">Diagram:</span>
        <input
          type="date"
          aria-label="Diagram as-of date"
          value={diagramTraceDate}
          onChange={(e) => setDiagramTraceDate(e.target.value)}
          className="h-7 rounded border border-slate-200 px-1.5 text-[11px] font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() =>
            setDiagramTraceDate(
              diagramTraceDate ? '' : report.weekEndDate || ''
            )
          }
          className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition ${
            diagramTraceDate
              ? 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
          }`}
          title={
            diagramTraceDate
              ? 'Switch to Live Current project diagram'
              : `Trace diagram as of Week End (${report.weekEndDate})`
          }
        >
          {diagramTraceDate ? 'Live' : 'Week End'}
        </button>
      </div>
    </div>
  );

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
          defaults={
            report.preparedBy?.trim()
              ? { preparedBy: report.preparedBy.trim() }
              : undefined
          }
          enabled={!clientSafe}
        >
          <PrintModalHeader
            title={`Weekly Progress Report (Week #${report.weekNumber}) — Print / Save PDF`}
            subtitle={`${formatWeekRangeLabel(report.weekStartDate, report.weekEndDate)} · Includes ${isVerticalMast ? 'vertical mast erection status' : showIndividualFoundationStatus ? 'overall & individual foundation status' : 'overall foundation summary'}, weekly activities${showMaterialDelivery ? ', material delivery progress' : ''}, and documentation`}
            titleExtra={headerControls}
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
                showMaterialDelivery={showMaterialDelivery}
                showLogHauling={showLogHauling}
                showIndividualFoundationStatus={showIndividualFoundationStatus}
                diagramTraceDateOverride={diagramTraceDate}
              />
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
