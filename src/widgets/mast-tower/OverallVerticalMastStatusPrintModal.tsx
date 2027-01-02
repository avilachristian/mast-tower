import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, RotateCcw } from 'lucide-react';
import { projectStateAsOfDate } from '@/entities/project/diagramDateTrace';
import type { MastProjectState } from '@/entities/project/types';
import { PrintModalHeader, usePrintPageSetup } from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import { OverallVerticalMastStatusSheet } from './OverallVerticalMastStatusSheet';

export function OverallVerticalMastStatusPrintModal({
  open,
  onClose,
  project,
  clientSafe = false,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  clientSafe?: boolean;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [diagramAsOfDate, setDiagramAsOfDate] = useState('');

  const tracedProject = useMemo(
    () => (diagramAsOfDate ? projectStateAsOfDate(project, diagramAsOfDate) : project),
    [project, diagramAsOfDate]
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

  const docTitle = `${project.reportDetails?.projectName?.trim() || project.projectName} - Overall Vertical Mast Erection Status Report`;

  return createPortal(
    <div
      className="report-modal-portal fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className={`report-modal-dialog ${dialogMaxWidthClass} mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-x-clip print:max-w-none print:rounded-none print:shadow-none print:border-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <ReportSignoffOverrideProvider project={project} enabled={!clientSafe}>
          <PrintModalHeader
            title="Overall Vertical Mast Erection Status Report"
            subtitle={`${project.reportDetails?.projectName?.trim() || project.projectName} · Vertical Elevation, Anchor Layout, Sections (S01–S41) & Guy Layers (L01–L16)${diagramAsOfDate ? ` · Diagram As of ${diagramAsOfDate}` : ''}`}
            titleExtra={
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <label
                  htmlFor="overall-mast-as-of-date"
                  className="font-semibold text-slate-600 whitespace-nowrap"
                >
                  As-Of:
                </label>
                <input
                  id="overall-mast-as-of-date"
                  type="date"
                  value={diagramAsOfDate}
                  onChange={(e) => setDiagramAsOfDate(e.target.value)}
                  className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none"
                  title="Optional historical snapshot date for diagrams and progress"
                />
                {diagramAsOfDate && (
                  <button
                    type="button"
                    onClick={() => setDiagramAsOfDate('')}
                    className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 cursor-pointer"
                    title="Reset to live current status"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Live</span>
                  </button>
                )}
              </div>
            }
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
              <OverallVerticalMastStatusSheet project={tracedProject} clientSafe={clientSafe} />
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}

