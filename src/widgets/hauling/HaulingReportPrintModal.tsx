import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildHaulingReportProjection,
  getDefaultHaulingReportAnchorDate,
} from '@/entities/project/haulingReport';
import { stepPayrollAnchorDate } from '@/entities/project/manpowerPayroll';
import type {
  MastProjectState,
  PayrollPeriodType,
} from '@/entities/project/types';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import {
  PrintModalHeader,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { HaulingReportSheet } from './HaulingReportSheet';

const PERIOD_TABS: ReadonlyArray<{ id: PayrollPeriodType; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'overall', label: 'All Time' },
];

export function HaulingReportPrintModal({
  open,
  project,
  onClose,
}: {
  open: boolean;
  project: MastProjectState;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { dialogMaxWidthClass, sheetWidthPx } = usePrintPageSetup(open);
  const [periodType, setPeriodType] = useState<PayrollPeriodType>('weekly');
  const [anchorDate, setAnchorDate] = useState<string>(() =>
    getDefaultHaulingReportAnchorDate(project)
  );
  const [haulerFilter, setHaulerFilter] = useState<string>('__all__');

  const projection = useMemo(
    () =>
      buildHaulingReportProjection(project, {
        periodType,
        anchorDate,
        haulerFilter,
      }),
    [project, periodType, anchorDate, haulerFilter]
  );

  if (!open) return null;

  const projectTitle =
    project.reportDetails?.projectName?.trim() ||
    project.projectName ||
    'Project';
  const safeName = projectTitle
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 60);

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:z-auto print:bg-white print:p-0 print:block print:overflow-visible report-modal-portal"
      role="dialog"
      aria-modal="true"
      aria-label="Hauling Report Print Preview"
    >
      <div
        className={`bg-white w-full ${dialogMaxWidthClass} rounded-xl shadow-2xl border border-slate-200 max-h-[95vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:border-0 print:rounded-none print:overflow-visible`}
      >
        <PrintModalHeader
          title="Material Hauling Report"
          subtitle="Select Daily, Weekly, Monthly, or All-Time range before printing or saving PDF"
          extraActions={
            <div className="flex flex-wrap items-center gap-1.5 mr-1">
              <div className="inline-flex border border-stone-300 bg-white p-0.5 rounded">
                {PERIOD_TABS.map((tab) => {
                  const active = periodType === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPeriodType(tab.id)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-sm transition cursor-pointer ${
                        active
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-700 hover:bg-stone-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {periodType !== 'overall' && (
                <div className="inline-flex items-center border border-stone-300 bg-white rounded">
                  <button
                    type="button"
                    aria-label="Previous period"
                    onClick={() =>
                      setAnchorDate((prev) =>
                        stepPayrollAnchorDate(periodType, prev, -1)
                      )
                    }
                    className="p-1 text-neutral-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    aria-label="Hauling report anchor date"
                    value={anchorDate}
                    onChange={(e) => {
                      if (e.target.value) setAnchorDate(e.target.value);
                    }}
                    className="px-1.5 py-0.5 text-[11px] font-mono text-neutral-900 bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Next period"
                    onClick={() =>
                      setAnchorDate((prev) =>
                        stepPayrollAnchorDate(periodType, prev, 1)
                      )
                    }
                    className="p-1 text-neutral-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <select
                aria-label="Filter hauler for report"
                value={haulerFilter}
                onChange={(e) => setHaulerFilter(e.target.value)}
                className="px-2 py-1 border border-stone-300 bg-white text-[11px] font-semibold text-neutral-800 rounded focus:outline-none"
              >
                <option value="__all__">All Haulers</option>
                {projection.distinctHaulers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          }
          targetRef={sheetRef}
          documentTitle={`${safeName}_Hauling_Report_${periodType}`}
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6 print:bg-white print:p-0 print:overflow-visible">
          <div
            ref={sheetRef}
            style={{ maxWidth: `${sheetWidthPx}px` }}
            className="mx-auto bg-white shadow-sm border border-slate-200 print:shadow-none print:border-0 print:max-w-none print:w-full"
          >
            <ReportSignoffOverrideProvider project={project}>
              <HaulingReportSheet
                project={project}
                periodType={periodType}
                anchorDate={anchorDate}
                haulerFilter={haulerFilter}
              />
            </ReportSignoffOverrideProvider>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
