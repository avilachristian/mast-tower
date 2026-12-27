import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { AlertCircle, CheckCircle2, PenLine, Printer, X } from 'lucide-react';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import {
  applyPrintPageStyle,
  triggerReportPrint,
  type ReportPrintResult,
} from './ReportLetterhead';
import {
  SignatoriesOverridePanel,
  useReportSignoffOverrideControls,
} from './ReportSignoffOverrideContext';

const DEFAULT_PREVIEW_WIDTH_PX = 900;

/**
 * Provides consistent desktop preview sheet sizing for print preview modals
 * while clearing any stale dynamic `@page` orientation overrides so the
 * browser print dialog controls Portrait / Landscape layout natively.
 */
let reportModalOpenCount = 0;

export function retainReportModalBodyClass(): void {
  if (typeof document === 'undefined') return;
  reportModalOpenCount += 1;
  document.body.classList.add('report-modal-open');
}

export function releaseReportModalBodyClass(): void {
  if (typeof document === 'undefined') return;
  reportModalOpenCount = Math.max(0, reportModalOpenCount - 1);
  if (reportModalOpenCount === 0) {
    document.body.classList.remove('report-modal-open');
  }
}

export function usePrintPageSetup(active = true) {
  useEffect(() => {
    if (!active) return;
    applyPrintPageStyle();
  }, [active]);

  return {
    dialogMaxWidthClass: 'max-w-5xl',
    sheetWidthPx: DEFAULT_PREVIEW_WIDTH_PX,
  };
}

function useReportPrintFeedback(documentTitle: string) {
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const showAlert = useFeedbackStore((s) => s.showAlert);
  const [statusResult, setStatusResult] = useState<ReportPrintResult | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const mountedRef = useState(() => ({ current: true }))[0];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, [mountedRef]);

  const handlePrint = () => {
    setIsPrinting(true);
    setStatusResult(null);
    triggerReportPrint(documentTitle, (result) => {
      if (!mountedRef.current) return;
      setIsPrinting(false);
      setStatusResult(result);
      if (result.status === 'completed') {
        pushToast({
          tone: 'success',
          title: 'Print Dialog Completed',
          message: result.message,
          durationMs: 5500,
        });
      } else {
        void showAlert({
          tone: 'danger',
          title: 'Print Failed',
          message: result.message,
          detail: result.detail,
          confirmLabel: 'OK',
        });
      }
    });
  };

  return { handlePrint, statusResult, isPrinting };
}

/**
 * Shared report modal action bar exposing native browser Print / Save as PDF.
 */
export function ReportToolbarActions({
  documentTitle,
}: {
  targetRef?: RefObject<HTMLElement | null>;
  documentTitle: string;
}) {
  const { handlePrint, statusResult, isPrinting } =
    useReportPrintFeedback(documentTitle);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {statusResult && (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
            statusResult.status === 'completed'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusResult.status === 'completed' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {statusResult.status === 'completed'
              ? 'Print dialog closed'
              : 'Print failed'}
          </span>
        </span>
      )}
      <button
        type="button"
        onClick={handlePrint}
        disabled={isPrinting}
        className="inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-70 text-white text-xs font-semibold cursor-pointer shadow-2xs transition"
        title="Open browser Print / Save as PDF dialog"
      >
        <Printer className="w-3.5 h-3.5 shrink-0" />
        <span>{isPrinting ? 'Opening Print...' : 'Print'}</span>
      </button>
    </div>
  );
}

export interface PrintModalHeaderProps {
  title: string;
  subtitle?: string;
  titleExtra?: ReactNode;
  extraActions?: ReactNode;
  targetRef?: RefObject<HTMLElement | null>;
  documentTitle: string;
  onClose: () => void;
}

export function PrintModalHeader({
  title,
  subtitle,
  titleExtra,
  extraActions,
  documentTitle,
  onClose,
}: PrintModalHeaderProps) {
  const { handlePrint, statusResult, isPrinting } =
    useReportPrintFeedback(documentTitle);
  const signoffCtrl = useReportSignoffOverrideControls();
  const [signatoriesOpen, setSignatoriesOpen] = useState(false);

  const statusPill = statusResult ? (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
        statusResult.status === 'completed'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : 'bg-rose-50 border-rose-200 text-rose-800'
      }`}
      title={statusResult.message}
    >
      {statusResult.status === 'completed' ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>
        {statusResult.status === 'completed'
          ? 'Print dialog closed'
          : 'Print failed'}
      </span>
    </span>
  ) : null;

  const signatoriesButton = signoffCtrl ? (
    <button
      type="button"
      onClick={() => setSignatoriesOpen((v) => !v)}
      className={`inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer shadow-2xs transition ${
        signatoriesOpen || signoffCtrl.hasActiveOverrides
          ? 'border-sky-500 bg-sky-50 text-sky-800 hover:bg-sky-100'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
      title="Override Prepared By, Verified By, Checked By, or Approved By for this printout"
    >
      <PenLine className="w-3.5 h-3.5 shrink-0" />
      <span>Signatories</span>
      {signoffCtrl.hasActiveOverrides && (
        <span className="px-1.5 py-0.5 rounded-full bg-sky-600 text-white text-[9px] font-bold leading-none uppercase">
          Edited
        </span>
      )}
    </button>
  ) : null;

  const coreActions = (
    <>
      {statusPill}
      {signatoriesButton}
      <button
        type="button"
        onClick={handlePrint}
        disabled={isPrinting}
        className="inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 shadow-2xs transition-colors cursor-pointer"
        title="Open browser Print / Save as PDF dialog"
      >
        <Printer className="w-3.5 h-3.5 shrink-0" />
        <span>{isPrinting ? 'Opening Print...' : 'Print'}</span>
      </button>
    </>
  );

  const hasSecondaryToolbar = Boolean(titleExtra || extraActions);

  return (
    <div className="sticky top-0 z-20 px-3.5 py-2.5 sm:px-5 sm:py-3.5 bg-slate-100/95 backdrop-blur-sm border-b border-slate-200 text-slate-900 shrink-0 no-print print:hidden">
      {/* Row 1: Title + Subtitle (left) and Core Actions + Pinned Close Button (right) */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-slate-900 text-sm sm:text-base leading-snug break-words">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug break-words">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-2">{coreActions}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            title="Close"
            className="shrink-0 h-10 w-10 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-200/80 shadow-2xs transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Row 2: Secondary Filter/Template Controls + Mobile Core Actions */}
      {hasSecondaryToolbar ? (
        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {titleExtra}
            {extraActions}
          </div>
          <div className="flex sm:hidden flex-wrap items-center justify-end gap-2 ml-auto">
            {coreActions}
          </div>
        </div>
      ) : (
        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex sm:hidden flex-wrap items-center justify-end gap-2">
          {coreActions}
        </div>
      )}

      {signoffCtrl && signatoriesOpen && (
        <SignatoriesOverridePanel onClose={() => setSignatoriesOpen(false)} />
      )}
    </div>
  );
}
