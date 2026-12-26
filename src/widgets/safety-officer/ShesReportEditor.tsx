import { useState } from 'react';
import { Eye, Plus, Printer, Trash2 } from 'lucide-react';
import {
  computePpeCompliancePct,
  computeShesSummary,
  createEmptyShesHazardRow,
  createEmptyShesPpeRow,
  createEmptyShesToolboxRow,
  createEmptyShesWairRow,
  formatPpeCompliancePct,
  getValidShesWairRows,
} from '@/entities/project/safetyReports';
import type {
  DoleErsFilingStatus,
  DoleWairClassification,
  HiracRiskLevel,
  MastProjectState,
  SafetyActionStatus,
  ShesHazardLogRow,
  ShesPpeRow,
  ShesReportEntry,
  ShesToolboxRow,
  ShesWairRow,
} from '@/entities/project/types';
import { SafetyPhotosEditor } from './SafetyPhotosEditor';
import { SafetyReportPrintSheet } from './SafetyReportPrintSheet';

type ShesSectionTab =
  | 'overview'
  | 'tbm'
  | 'ppe'
  | 'hazards'
  | 'wair'
  | 'photos'
  | 'preview';

export function ShesReportEditor({
  project,
  projectId,
  report,
  onChange,
  onDelete,
  onPrint,
}: {
  project: MastProjectState;
  projectId: string;
  report: ShesReportEntry;
  onChange: (next: ShesReportEntry) => void;
  onDelete: () => void;
  onPrint: () => void;
}) {
  const [section, setSection] = useState<ShesSectionTab>('overview');
  const summary = computeShesSummary(report);
  const validWairCount = getValidShesWairRows(report.wairSummary).length;
  const inheritedPreparedBy =
    project.reportDetails?.preparedBy !== undefined
      ? project.reportDetails.preparedBy.trim()
      : project.preparedBy?.trim() || '';
  const inheritedCheckedBy = project.reportDetails?.checkedBy?.trim() || '';
  const inheritedApprovedBy = project.reportDetails?.approvedBy?.trim() || '';
  const inheritedSafetyOfficer =
    project.reportDetails?.safetyOfficerBy?.trim() || '';

  const patch = (nextPatch: Partial<ShesReportEntry>) => {
    onChange({
      ...report,
      ...nextPatch,
      updatedAt: new Date().toISOString(),
    });
  };

  const tabs: Array<{ id: ShesSectionTab; label: string }> = [
    { id: 'overview', label: 'A. Man-Hours & Stats' },
    { id: 'tbm', label: `B. Toolbox (${summary.totalTbmSessions})` },
    {
      id: 'ppe',
      label: `C. PPE (${formatPpeCompliancePct(summary.overallPpeCompliancePct)})`,
    },
    { id: 'hazards', label: `D. Hazards (${summary.totalHazardsLogged})` },
    { id: 'wair', label: `E. DOLE WAIR (${validWairCount})` },
    { id: 'photos', label: `Photos (${report.photos.length})` },
    { id: 'preview', label: 'Table Sheet Preview' },
  ];

  return (
    <div className="space-y-4">
      {/* Mobile-friendly Section Tabs & Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                section === tab.id
                  ? tab.id === 'preview'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.id === 'preview' && <Eye className="w-3.5 h-3.5" />}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {section === 'preview' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <SafetyReportPrintSheet
            project={project}
            target={{ kind: 'shes', report }}
          />
        </div>
      )}

      {section === 'overview' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 shadow-2xs text-xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2">
            Section A — Reporting Period, Safe Man-Hours &amp; Incident Summary
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                SHES Report No.
              </span>
              <input
                type="text"
                value={report.reportNo}
                onChange={(e) => patch({ reportNo: e.target.value })}
                placeholder="Leave blank to omit"
                className="w-full h-8 px-2.5 rounded-md border border-slate-300"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Revision
              </span>
              <input
                type="text"
                value={report.revision ?? ''}
                onChange={(e) => patch({ revision: e.target.value })}
                placeholder="Leave blank to omit"
                className="w-full h-8 px-2.5 rounded-md border border-slate-300"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Period Frequency
              </span>
              <select
                value={report.reportingPeriodType}
                onChange={(e) =>
                  patch({
                    reportingPeriodType: e.target.value as
                      | 'Daily'
                      | 'Weekly'
                      | 'Monthly',
                  })
                }
                className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white"
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Period Start
              </span>
              <input
                type="date"
                value={report.periodStartDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  patch({
                    periodStartDate: nextStart,
                    ...(report.periodEndDate && nextStart > report.periodEndDate
                      ? { periodEndDate: nextStart }
                      : {}),
                  });
                }}
                className="w-full h-8 px-2 rounded-md border border-slate-300"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Period End
              </span>
              <input
                type="date"
                min={report.periodStartDate || undefined}
                value={report.periodEndDate}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  patch({
                    periodEndDate:
                      report.periodStartDate &&
                      nextEnd &&
                      nextEnd < report.periodStartDate
                        ? report.periodStartDate
                        : nextEnd,
                  });
                }}
                className="w-full h-8 px-2 rounded-md border border-slate-300"
              />
            </label>
            <label className="sm:col-span-2 lg:col-span-5 block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                Custom Report Title (Optional)
              </span>
              <input
                type="text"
                value={report.customTitle ?? ''}
                onChange={(e) => patch({ customTitle: e.target.value })}
                placeholder="Leave blank for default SHES title"
                className="w-full h-8 px-2.5 rounded-md border border-slate-300"
              />
            </label>
          </div>

          <div className="pt-2.5 border-t border-slate-100 space-y-2">
            <p className="text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">
                Optional Signatory Overrides
              </span>{' '}
              — leave blank to follow Project Info automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prepared By
                </span>
                <input
                  type="text"
                  value={report.preparedBy}
                  onChange={(e) => patch({ preparedBy: e.target.value })}
                  placeholder={
                    inheritedPreparedBy
                      ? `Inherits: ${inheritedPreparedBy}`
                      : 'Leave blank to omit'
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Checked / Reviewed By
                </span>
                <input
                  type="text"
                  value={report.reviewedBy ?? ''}
                  onChange={(e) => patch({ reviewedBy: e.target.value })}
                  placeholder={
                    inheritedCheckedBy
                      ? `Inherits: ${inheritedCheckedBy}`
                      : 'Leave blank to omit'
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Approved By
                </span>
                <input
                  type="text"
                  value={report.approvedBy ?? ''}
                  onChange={(e) => patch({ approvedBy: e.target.value })}
                  placeholder={
                    inheritedApprovedBy
                      ? `Inherits: ${inheritedApprovedBy}`
                      : 'Leave blank to omit'
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Safety Officer
                </span>
                <input
                  type="text"
                  value={report.safetyOfficerBy ?? ''}
                  onChange={(e) => patch({ safetyOfficerBy: e.target.value })}
                  placeholder={
                    inheritedSafetyOfficer
                      ? `Inherits: ${inheritedSafetyOfficer}`
                      : 'Leave blank to omit'
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {(
              [
                { key: 'manpowerCount', label: 'Total Site Manpower' },
                { key: 'manHoursPeriod', label: 'Man-Hours (This Period)' },
                {
                  key: 'cumulativeSafeManHours',
                  label: 'Cumulative Safe Man-Hours w/o LTI',
                },
                { key: 'ltiCount', label: 'Lost Time Injuries (LTI)' },
                { key: 'firstAidCount', label: 'First Aid Cases' },
                { key: 'medicalTreatmentCount', label: 'Medical Treatment Cases' },
                { key: 'nearMissCount', label: 'Near Miss Reports' },
                { key: 'propertyDamageCount', label: 'Property / Equip. Damage' },
              ] as const
            ).map((field) => (
              <label
                key={field.key}
                className="block rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                  {field.label}
                </span>
                <input
                  type="number"
                  min={0}
                  value={report[field.key]}
                  onChange={(e) =>
                    patch({
                      [field.key]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                />
              </label>
            ))}
          </div>

          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-600 mb-1">
              General OSH Summary Remarks
            </span>
            <textarea
              rows={2}
              value={report.remarks ?? ''}
              onChange={(e) => patch({ remarks: e.target.value })}
              placeholder="Optional summary remarks (leave blank to omit from print)..."
              className="w-full rounded-lg border border-slate-300 p-2 text-xs"
            />
          </label>
        </div>
      )}

      {section === 'tbm' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Section B — Toolbox Meeting (TBM) Summary Table
              </h4>
              <p className="text-[11px] text-slate-500">
                Total Attendees: <strong>{summary.totalTbmAttendees}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patch({
                  toolboxMeetings: [
                    ...report.toolboxMeetings,
                    createEmptyShesToolboxRow(
                      report.periodStartDate,
                      report.preparedBy || inheritedPreparedBy
                    ),
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add TBM Row
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full min-w-[780px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="px-2 py-2 text-left w-32">Date</th>
                  <th className="px-2 py-2 text-left w-24">Time</th>
                  <th className="px-2 py-2 text-left w-36">Trade / Crew</th>
                  <th className="px-2 py-2 text-left">Topic Discussed</th>
                  <th className="px-2 py-2 text-right w-24">Attendees</th>
                  <th className="px-2 py-2 text-left w-36">Conducted By</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.toolboxMeetings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      No toolbox meetings logged yet. Click{' '}
                      <strong>Add TBM Row</strong> to record briefings held during
                      this period.
                    </td>
                  </tr>
                ) : (
                  report.toolboxMeetings.map((row) => {
                  const updateTbm = (p: Partial<ShesToolboxRow>) =>
                    patch({
                      toolboxMeetings: report.toolboxMeetings.map((r) =>
                        r.id === row.id ? { ...r, ...p } : r
                      ),
                    });
                  return (
                    <tr key={row.id}>
                      <td className="p-1.5">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => updateTbm({ date: e.target.value })}
                          className="w-full h-8 px-1.5 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.time}
                          onChange={(e) => updateTbm({ time: e.target.value })}
                          placeholder="07:30"
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.tradeOrCrew}
                          onChange={(e) =>
                            updateTbm({ tradeOrCrew: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.topic}
                          onChange={(e) => updateTbm({ topic: e.target.value })}
                          placeholder="e.g. Safe Excavation & Trenching"
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          min={0}
                          value={row.attendeesCount}
                          onChange={(e) =>
                            updateTbm({
                              attendeesCount: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300 text-right font-semibold"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.conductedBy}
                          onChange={(e) =>
                            updateTbm({ conductedBy: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            patch({
                              toolboxMeetings: report.toolboxMeetings.filter(
                                (r) => r.id !== row.id
                              ),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'ppe' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Section C — PPE Inspection &amp; Compliance Table
              </h4>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Overall Compliance:{' '}
                <strong
                  className={
                    summary.overallPpeCompliancePct === null
                      ? 'text-slate-600'
                      : 'text-emerald-700'
                  }
                >
                  {formatPpeCompliancePct(summary.overallPpeCompliancePct)}
                </strong>{' '}
                {summary.totalPpeInspected > 0
                  ? `(${summary.totalPpeGood}/${summary.totalPpeInspected} passed)`
                  : '(no items inspected yet — uninspected rows are omitted on print)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patch({
                  ppeInspections: [
                    ...report.ppeInspections,
                    createEmptyShesPpeRow(),
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add PPE Item
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full min-w-[760px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="px-2 py-2 text-left">PPE Type</th>
                  <th className="px-2 py-2 text-right w-24">Inspected</th>
                  <th className="px-2 py-2 text-right w-24">Good</th>
                  <th className="px-2 py-2 text-right w-24">Damaged</th>
                  <th className="px-2 py-2 text-right w-24">Compliance</th>
                  <th className="px-2 py-2 text-left">Action Taken / Remarks</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.ppeInspections.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      No PPE inspection rows yet. Click <strong>Add PPE Item</strong>{' '}
                      to record inspected equipment.
                    </td>
                  </tr>
                ) : (
                  report.ppeInspections.map((row) => {
                    const updatePpe = (p: Partial<ShesPpeRow>) =>
                      patch({
                        ppeInspections: report.ppeInspections.map((r) =>
                          r.id === row.id ? { ...r, ...p } : r
                        ),
                      });
                    const pct = computePpeCompliancePct(
                      row.totalInspected,
                      row.goodCount
                    );
                    const hasCountMismatch =
                      row.goodCount + row.damagedCount > row.totalInspected;
                    return (
                      <tr
                        key={row.id}
                        className={hasCountMismatch ? 'bg-amber-50/70' : undefined}
                      >
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.ppeType}
                            onChange={(e) =>
                              updatePpe({ ppeType: e.target.value })
                            }
                            placeholder="PPE category..."
                            className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={0}
                            value={row.totalInspected}
                            onChange={(e) =>
                              updatePpe({
                                totalInspected: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-right tabular-nums"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={0}
                            value={row.goodCount}
                            onChange={(e) =>
                              updatePpe({
                                goodCount: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className={`w-full h-8 px-2 rounded border bg-white text-right text-emerald-700 font-semibold tabular-nums ${
                              hasCountMismatch
                                ? 'border-amber-400'
                                : 'border-slate-300'
                            }`}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={0}
                            value={row.damagedCount}
                            onChange={(e) =>
                              updatePpe({
                                damagedCount: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className={`w-full h-8 px-2 rounded border bg-white text-right text-rose-700 font-semibold tabular-nums ${
                              hasCountMismatch
                                ? 'border-amber-400'
                                : 'border-slate-300'
                            }`}
                          />
                        </td>
                        <td className="p-1.5 text-right font-bold text-slate-900 tabular-nums">
                          <div>{formatPpeCompliancePct(pct)}</div>
                          {hasCountMismatch && (
                            <div className="text-[10px] font-semibold text-amber-700 leading-tight mt-0.5">
                              Good + Damaged &gt; Inspected
                            </div>
                          )}
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.actionTaken}
                            onChange={(e) =>
                              updatePpe({ actionTaken: e.target.value })
                            }
                            placeholder="Optional remarks..."
                            className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              patch({
                                ppeInspections: report.ppeInspections.filter(
                                  (r) => r.id !== row.id
                                ),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'hazards' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Section D — EHS Hazards, Unsafe Acts &amp; Site Walkthrough Log
              </h4>
              <p className="text-[11px] text-slate-500">
                Open: <strong>{summary.openHazardsCount}</strong> · Closed:{' '}
                <strong>{summary.closedHazardsCount}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patch({
                  ehsHazards: [
                    ...report.ehsHazards,
                    createEmptyShesHazardRow(report.periodEndDate),
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Observation
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full min-w-[900px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="px-2 py-2 text-left w-36">Area / Location</th>
                  <th className="px-2 py-2 text-left w-36">Category</th>
                  <th className="px-2 py-2 text-left">Hazard / Observation</th>
                  <th className="px-2 py-2 text-left w-24">Risk</th>
                  <th className="px-2 py-2 text-left">Corrective Action</th>
                  <th className="px-2 py-2 text-left w-32">Responsible</th>
                  <th className="px-2 py-2 text-left w-24">Status</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.ehsHazards.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      No EHS hazards logged. Click <strong>Add Observation</strong> to record unsafe acts, unsafe conditions, or housekeeping actions.
                    </td>
                  </tr>
                ) : (
                  report.ehsHazards.map((row) => {
                    const updateHaz = (p: Partial<ShesHazardLogRow>) =>
                      patch({
                        ehsHazards: report.ehsHazards.map((r) =>
                          r.id === row.id ? { ...r, ...p } : r
                        ),
                      });
                    return (
                      <tr key={row.id}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.areaLocation}
                            onChange={(e) =>
                              updateHaz({ areaLocation: e.target.value })
                            }
                            placeholder="Area / zone"
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              updateHaz({
                                category: e.target
                                  .value as ShesHazardLogRow['category'],
                              })
                            }
                            className="w-full h-8 px-1.5 rounded border border-slate-300 bg-white"
                          >
                            <option value="Unsafe Condition">Unsafe Condition</option>
                            <option value="Unsafe Act">Unsafe Act</option>
                            <option value="Environmental">Environmental</option>
                            <option value="Housekeeping">Housekeeping</option>
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.observation}
                            onChange={(e) =>
                              updateHaz({ observation: e.target.value })
                            }
                            placeholder="Describe hazard..."
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={row.riskLevel}
                            onChange={(e) =>
                              updateHaz({
                                riskLevel: e.target.value as HiracRiskLevel,
                              })
                            }
                            className="w-full h-8 px-1.5 rounded border border-slate-300 bg-white font-semibold"
                          >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Extreme">Extreme</option>
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.correctiveAction}
                            onChange={(e) =>
                              updateHaz({ correctiveAction: e.target.value })
                            }
                            placeholder="Rectification action..."
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.personResponsible}
                            onChange={(e) =>
                              updateHaz({ personResponsible: e.target.value })
                            }
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={row.status}
                            onChange={(e) =>
                              updateHaz({
                                status: e.target.value as SafetyActionStatus,
                              })
                            }
                            className="w-full h-8 px-1.5 rounded border border-slate-300 bg-white font-semibold"
                          >
                            <option value="Open">Open</option>
                            <option value="Ongoing">Ongoing</option>
                            <option value="Closed">Closed</option>
                          </select>
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              patch({
                                ehsHazards: report.ehsHazards.filter(
                                  (r) => r.id !== row.id
                                ),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'wair' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Section E — DOLE Work Accident / Illness Report (WAIR) Summary
              </h4>
              <p className="text-[11px] text-slate-500">
                Log NIL for zero-incident periods or recordable cases for DOLE ERS filing.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patch({
                  wairSummary: [
                    ...report.wairSummary,
                    createEmptyShesWairRow(report.periodEndDate),
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add WAIR Entry
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full min-w-[920px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="px-2 py-2 text-left w-24">Incident ID</th>
                  <th className="px-2 py-2 text-left w-36">Date &amp; Time</th>
                  <th className="px-2 py-2 text-left w-40">Injured / Involved</th>
                  <th className="px-2 py-2 text-left">Nature of Injury</th>
                  <th className="px-2 py-2 text-left w-40">Classification</th>
                  <th className="px-2 py-2 text-left">Root Cause</th>
                  <th className="px-2 py-2 text-left w-32">DOLE ERS</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.wairSummary.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      No recordable incidents logged — prints as{' '}
                      <strong className="text-emerald-700">
                        NIL (Zero Incident)
                      </strong>
                      . Click <strong>Add WAIR Entry</strong> only when reporting
                      an incident or near miss.
                    </td>
                  </tr>
                ) : (
                  report.wairSummary.map((row) => {
                  const updateWair = (p: Partial<ShesWairRow>) =>
                    patch({
                      wairSummary: report.wairSummary.map((r) =>
                        r.id === row.id ? { ...r, ...p } : r
                      ),
                    });
                  return (
                    <tr key={row.id}>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.incidentNo}
                          onChange={(e) =>
                            updateWair({ incidentNo: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300 font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.dateTime}
                          onChange={(e) =>
                            updateWair({ dateTime: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.involvedPerson}
                          onChange={(e) =>
                            updateWair({ involvedPerson: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.natureOfInjury}
                          onChange={(e) =>
                            updateWair({ natureOfInjury: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <select
                          value={row.classification}
                          onChange={(e) =>
                            updateWair({
                              classification: e.target
                                .value as DoleWairClassification,
                            })
                          }
                          className="w-full h-8 px-1.5 rounded border border-slate-300 bg-white"
                        >
                          <option value="Nil / Zero Incident">Nil / Zero Incident</option>
                          <option value="Near Miss">Near Miss</option>
                          <option value="First Aid">First Aid</option>
                          <option value="Medical Treatment">Medical Treatment</option>
                          <option value="Temporary Disability">Temporary Disability</option>
                          <option value="Permanent Disability">Permanent Disability</option>
                          <option value="Fatal">Fatal</option>
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.rootCause}
                          onChange={(e) =>
                            updateWair({ rootCause: e.target.value })
                          }
                          className="w-full h-8 px-2 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-1.5">
                        <select
                          value={row.doleErsStatus}
                          onChange={(e) =>
                            updateWair({
                              doleErsStatus: e.target
                                .value as DoleErsFilingStatus,
                            })
                          }
                          className="w-full h-8 px-1.5 rounded border border-slate-300 bg-white"
                        >
                          <option value="Not Applicable">Not Applicable</option>
                          <option value="Pending Filing">Pending Filing</option>
                          <option value="Filed with DOLE">Filed with DOLE</option>
                        </select>
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            patch({
                              wairSummary: report.wairSummary.filter(
                                (r) => r.id !== row.id
                              ),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'photos' && (
        <SafetyPhotosEditor
          projectId={projectId}
          photos={report.photos}
          showPhotosOnPrint={report.showPhotosOnPrint !== false}
          onChangePhotos={(photos) => patch({ photos })}
          onToggleShowOnPrint={(showPhotosOnPrint) =>
            patch({ showPhotosOnPrint })
          }
          defaultDate={report.periodEndDate}
          hint="Optional SHES supporting photos (toolbox meeting attendance, PPE compliance check, safety signage, or rectified hazards)."
        />
      )}
    </div>
  );
}
