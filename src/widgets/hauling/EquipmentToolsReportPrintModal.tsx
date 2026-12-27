import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CATEGORY_ORDER,
  EQUIPMENT_STATUS_META,
  EQUIPMENT_STATUS_ORDER,
} from '@/entities/project/equipmentTools';
import type {
  EquipmentToolCategory,
  EquipmentToolStatus,
  MastProjectState,
} from '@/entities/project/types';
import { ReportSignoffOverrideProvider } from '@/widgets/report/ReportSignoffOverrideContext';
import {
  PrintModalHeader,
  usePrintPageSetup,
} from '@/widgets/report/PrintPageControls';
import { EquipmentToolsReportSheet } from './EquipmentToolsReportSheet';

export function EquipmentToolsReportPrintModal({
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
  const [categoryFilter, setCategoryFilter] = useState<'all' | EquipmentToolCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentToolStatus>('all');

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
      aria-label="Equipment & Tools Inventory Report Print Preview"
    >
      <div
        className={`bg-white w-full ${dialogMaxWidthClass} rounded-xl shadow-2xl border border-slate-200 max-h-[95vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:border-0 print:rounded-none print:overflow-visible`}
      >
        <PrintModalHeader
          title="Equipment & Tools Inventory Report"
          subtitle="Filter by category or condition before printing or saving PDF"
          extraActions={
            <div className="flex flex-wrap items-center gap-1.5 mr-1">
              <select
                aria-label="Filter equipment category for report"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(
                    e.target.value as 'all' | EquipmentToolCategory
                  )
                }
                className="px-2 py-1 border border-stone-300 bg-white text-[11px] font-semibold text-neutral-800 rounded focus:outline-none"
              >
                <option value="all">All Categories</option>
                {EQUIPMENT_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {EQUIPMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter equipment condition for report"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | EquipmentToolStatus)
                }
                className="px-2 py-1 border border-stone-300 bg-white text-[11px] font-semibold text-neutral-800 rounded focus:outline-none"
              >
                <option value="all">All Conditions</option>
                {EQUIPMENT_STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {EQUIPMENT_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          }
          targetRef={sheetRef}
          documentTitle={`${safeName}_Equipment_Tools_Inventory_Report`}
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6 print:bg-white print:p-0 print:overflow-visible">
          <div
            ref={sheetRef}
            style={{ maxWidth: `${sheetWidthPx}px` }}
            className="mx-auto bg-white shadow-sm border border-slate-200 print:shadow-none print:border-0 print:max-w-none print:w-full"
          >
            <ReportSignoffOverrideProvider project={project}>
              <EquipmentToolsReportSheet
                project={project}
                categoryFilter={categoryFilter}
                statusFilter={statusFilter}
              />
            </ReportSignoffOverrideProvider>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
