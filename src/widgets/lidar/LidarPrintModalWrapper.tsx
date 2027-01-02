import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { MastProjectState } from '@/entities/project/types';
import {
  PrintModalHeader,
  releaseReportModalBodyClass,
  retainReportModalBodyClass,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';

export function LidarPrintModalWrapper({
  open,
  onClose,
  project,
  title,
  subtitle,
  titleExtra,
  documentTitle,
  clientSafe = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  title: string;
  subtitle: string;
  titleExtra?: ReactNode;
  documentTitle: string;
  clientSafe?: boolean;
  children: ReactNode;
}) {
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const sheetRef = useRef<HTMLDivElement>(null);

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

  if (!open) return null;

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
            title={title}
            subtitle={subtitle}
            titleExtra={titleExtra}
            targetRef={sheetRef}
            documentTitle={documentTitle}
            onClose={onClose}
          />

          <div className="report-modal-preview-frame overflow-x-auto bg-slate-100/75 p-2 sm:p-4 print:p-0 print:bg-white print:overflow-visible">
            <div
              ref={sheetRef}
              style={{ width: `${sheetWidthPx}px`, minWidth: `${sheetWidthPx}px` }}
              className="report-print-sheet mx-auto bg-white shadow-sm rounded-lg print:shadow-none print:rounded-none"
            >
              {children}
            </div>
          </div>
        </ReportSignoffOverrideProvider>
      </div>
    </div>,
    document.body
  );
}
