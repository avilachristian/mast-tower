import { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  PencilLine,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeHiracRiskScore,
  computeHiracSummary,
  createEmptyHiracRow,
  HIRAC_CONTROL_HIERARCHIES,
  HIRAC_HAZARD_CATEGORIES,
  HIRAC_STARTER_PRESETS,
} from '@/entities/project/safetyReports';
import type {
  HiracControlHierarchy,
  HiracHazardCategory,
  HiracHazardRow,
  HiracReportEntry,
  HiracRiskLevel,
  MastProjectState,
  SafetyActionStatus,
} from '@/entities/project/types';
import { SafetyPhotosEditor } from './SafetyPhotosEditor';
import { SafetyReportPrintSheet } from './SafetyReportPrintSheet';

const RISK_PILL: Record<HiracRiskLevel, string> = {
  Low: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Medium: 'bg-amber-100 text-amber-800 border-amber-300',
  High: 'bg-orange-100 text-orange-800 border-orange-300',
  Extreme: 'bg-rose-100 text-rose-800 border-rose-300',
};

export function HiracReportEditor({
  project,
  projectId,
  report,
  onChange,
  onDelete,
  onPrint,
}: {
  project: MastProjectState;
  projectId: string;
  report: HiracReportEntry;
  onChange: (next: HiracReportEntry) => void;
  onDelete: () => void;
  onPrint: () => void;
}) {
  const [subTab, setSubTab] = useState<'register' | 'photos' | 'preview'>('register');
  const summary = computeHiracSummary(report.rows);
  const inheritedPreparedBy =
    project.reportDetails?.preparedBy !== undefined
      ? project.reportDetails.preparedBy.trim()
      : project.preparedBy?.trim() || '';
  const inheritedCheckedBy = project.reportDetails?.checkedBy?.trim() || '';
  const inheritedApprovedBy = project.reportDetails?.approvedBy?.trim() || '';
  const inheritedSafetyOfficer =
    project.reportDetails?.safetyOfficerBy?.trim() || '';

  const patchReport = (patch: Partial<HiracReportEntry>) => {
    onChange({
      ...report,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateRow = (rowId: string, patch: Partial<HiracHazardRow>) => {
    patchReport({
      rows: report.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    });
  };

  const addRow = (preset?: (typeof HIRAC_STARTER_PRESETS)[number]) => {
    const newRow = preset
      ? createEmptyHiracRow({
          ...preset.row,
          targetDate: report.assessmentDate,
        })
      : createEmptyHiracRow({ targetDate: report.assessmentDate });
    patchReport({ rows: [...report.rows, newRow] });
  };

  const removeRow = (rowId: string) => {
    patchReport({ rows: report.rows.filter((r) => r.id !== rowId) });
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar & Sub-tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('register')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              subTab === 'register'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <PencilLine className="w-3.5 h-3.5" />
            HIRAC Table ({summary.totalHazards})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('photos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              subTab === 'photos'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Optional Photos ({report.photos.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              subTab === 'preview'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Table Sheet Preview
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {subTab === 'preview' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <SafetyReportPrintSheet
            project={project}
            target={{ kind: 'hirac', report }}
          />
        </div>
      ) : subTab === 'photos' ? (
        <SafetyPhotosEditor
          projectId={projectId}
          photos={report.photos}
          showPhotosOnPrint={report.showPhotosOnPrint !== false}
          onChangePhotos={(photos) => patchReport({ photos })}
          onToggleShowOnPrint={(showPhotosOnPrint) =>
            patchReport({ showPhotosOnPrint })
          }
          defaultDate={report.assessmentDate}
          hint="Attach optional hazard photos, barricade checks, or site walkthrough images for this HIRAC."
        />
      ) : (
        <>
          {/* HIRAC Metadata */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                HIRAC Document Details
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  Extreme: {summary.extremeCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-700 font-bold">
                  High: {summary.highCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 font-bold">
                  Med: {summary.mediumCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                  Low: {summary.lowCount}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Document No.
                </span>
                <input
                  type="text"
                  value={report.documentNo}
                  onChange={(e) => patchReport({ documentNo: e.target.value })}
                  placeholder="Leave blank to omit"
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Revision
                </span>
                <input
                  type="text"
                  value={report.revision}
                  onChange={(e) => patchReport({ revision: e.target.value })}
                  placeholder="Leave blank to omit"
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Assessment Date
                </span>
                <input
                  type="date"
                  value={report.assessmentDate}
                  onChange={(e) =>
                    patchReport({ assessmentDate: e.target.value })
                  }
                  className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Location / Area
                </span>
                <input
                  type="text"
                  value={report.locationArea}
                  onChange={(e) =>
                    patchReport({ locationArea: e.target.value })
                  }
                  placeholder="Leave blank to omit"
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Work Scope / Activity Coverage
                </span>
                <input
                  type="text"
                  value={report.workScope}
                  onChange={(e) => patchReport({ workScope: e.target.value })}
                  placeholder="Leave blank to omit"
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Custom Report Title (Optional)
                </span>
                <input
                  type="text"
                  value={report.customTitle ?? ''}
                  onChange={(e) => patchReport({ customTitle: e.target.value })}
                  placeholder="Leave blank for default HIRAC title"
                  className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Assessed / Prepared By
                  </span>
                  <input
                    type="text"
                    value={report.assessedBy}
                    onChange={(e) =>
                      patchReport({ assessedBy: e.target.value })
                    }
                    placeholder={
                      inheritedPreparedBy
                        ? `Inherits: ${inheritedPreparedBy}`
                        : 'Leave blank to omit'
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Checked / Reviewed By
                  </span>
                  <input
                    type="text"
                    value={report.reviewedBy}
                    onChange={(e) =>
                      patchReport({ reviewedBy: e.target.value })
                    }
                    placeholder={
                      inheritedCheckedBy
                        ? `Inherits: ${inheritedCheckedBy}`
                        : 'Leave blank to omit'
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Approved By
                  </span>
                  <input
                    type="text"
                    value={report.approvedBy ?? ''}
                    onChange={(e) =>
                      patchReport({ approvedBy: e.target.value })
                    }
                    placeholder={
                      inheritedApprovedBy
                        ? `Inherits: ${inheritedApprovedBy}`
                        : 'Leave blank to omit'
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Safety Officer
                  </span>
                  <input
                    type="text"
                    value={report.safetyOfficerBy ?? ''}
                    onChange={(e) =>
                      patchReport({ safetyOfficerBy: e.target.value })
                    }
                    placeholder={
                      inheritedSafetyOfficer
                        ? `Inherits: ${inheritedSafetyOfficer}`
                        : 'Leave blank to omit'
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Quick Construction Hazard Presets + Add Row */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 mr-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Quick Add Construction Hazard:
                </span>
                {HIRAC_STARTER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => addRow(preset)}
                    className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-[11px] font-medium text-slate-700 cursor-pointer transition"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={report.showResidualRiskOnPrint !== false}
                    onChange={(e) =>
                      patchReport({ showResidualRiskOnPrint: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Show Residual Risk on Print
                </label>
                <button
                  type="button"
                  onClick={() => addRow()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Hazard Row
                </button>
              </div>
            </div>

            {/* Mobile HIRAC Hazard Cards */}
            <div className="md:hidden space-y-3">
              {report.rows.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                  No hazards added yet. Tap <strong>Add Hazard Row</strong> or pick a quick preset above.
                </div>
              ) : (
                report.rows.map((row, idx) => {
                  const initial = computeHiracRiskScore(row.likelihood, row.severity);
                  const residual = computeHiracRiskScore(
                    row.residualLikelihood,
                    row.residualSeverity
                  );
                  return (
                    <div
                      key={row.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                        <span className="font-bold text-slate-900">
                          Hazard #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${RISK_PILL[initial.level]}`}
                          >
                            Init {initial.score} ({initial.level})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${RISK_PILL[residual.level]}`}
                          >
                            Res {residual.score} ({residual.level})
                          </span>
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            aria-label={`Remove hazard ${idx + 1}`}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="block">
                          <span className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                            Work Activity
                          </span>
                          <textarea
                            rows={2}
                            value={row.workActivity}
                            onChange={(e) =>
                              updateRow(row.id, { workActivity: e.target.value })
                            }
                            placeholder="e.g. Excavation & Trenching"
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                          />
                        </label>
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase text-slate-500">
                            Hazard Identification
                          </span>
                          <select
                            value={row.hazardCategory}
                            onChange={(e) =>
                              updateRow(row.id, {
                                hazardCategory: e.target.value as HiracHazardCategory,
                              })
                            }
                            className="w-full h-9 rounded border border-slate-300 bg-slate-50 px-2 text-xs font-semibold"
                          >
                            {HIRAC_HAZARD_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          <textarea
                            rows={2}
                            value={row.hazardDescription}
                            onChange={(e) =>
                              updateRow(row.id, { hazardDescription: e.target.value })
                            }
                            placeholder="Describe hazard..."
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                          />
                        </div>
                        <label className="block">
                          <span className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                            Possible Effects
                          </span>
                          <textarea
                            rows={2}
                            value={row.possibleEffects}
                            onChange={(e) =>
                              updateRow(row.id, { possibleEffects: e.target.value })
                            }
                            placeholder="Injury / illness / damage..."
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                            Existing Controls
                          </span>
                          <textarea
                            rows={2}
                            value={row.existingControls}
                            onChange={(e) =>
                              updateRow(row.id, { existingControls: e.target.value })
                            }
                            placeholder="Current site controls..."
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <label className="block">
                          <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Init L
                          </span>
                          <select
                            value={row.likelihood}
                            onChange={(e) =>
                              updateRow(row.id, {
                                likelihood: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                              })
                            }
                            className="w-full h-9 rounded border border-slate-300 text-center font-mono"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Init S
                          </span>
                          <select
                            value={row.severity}
                            onChange={(e) =>
                              updateRow(row.id, {
                                severity: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                              })
                            }
                            className="w-full h-9 rounded border border-slate-300 text-center font-mono"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Res L
                          </span>
                          <select
                            value={row.residualLikelihood}
                            onChange={(e) =>
                              updateRow(row.id, {
                                residualLikelihood: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                              })
                            }
                            className="w-full h-9 rounded border border-slate-300 text-center font-mono"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            Res S
                          </span>
                          <select
                            value={row.residualSeverity}
                            onChange={(e) =>
                              updateRow(row.id, {
                                residualSeverity: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                              })
                            }
                            className="w-full h-9 rounded border border-slate-300 text-center font-mono"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase text-slate-500">
                          Proposed Controls
                        </span>
                        <select
                          value={row.controlHierarchy}
                          onChange={(e) =>
                            updateRow(row.id, {
                              controlHierarchy: e.target.value as HiracControlHierarchy,
                            })
                          }
                          className="w-full h-9 rounded border border-slate-300 bg-emerald-50/70 px-2 text-xs font-semibold text-emerald-900"
                        >
                          {HIRAC_CONTROL_HIERARCHIES.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={row.proposedControls}
                          onChange={(e) =>
                            updateRow(row.id, { proposedControls: e.target.value })
                          }
                          placeholder="Additional control measures..."
                          className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={row.personInCharge}
                          onChange={(e) =>
                            updateRow(row.id, { personInCharge: e.target.value })
                          }
                          placeholder="Person-in-charge"
                          className="w-full h-9 rounded border border-slate-300 px-2 text-xs"
                        />
                        <input
                          type="date"
                          value={row.targetDate}
                          onChange={(e) =>
                            updateRow(row.id, { targetDate: e.target.value })
                          }
                          className="w-full h-9 rounded border border-slate-300 px-2 text-xs"
                        />
                        <select
                          value={row.status}
                          onChange={(e) =>
                            updateRow(row.id, {
                              status: e.target.value as SafetyActionStatus,
                            })
                          }
                          className="w-full h-9 rounded border border-slate-300 bg-white px-2 text-xs font-semibold"
                        >
                          <option value="Open">Open</option>
                          <option value="Ongoing">Ongoing</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Responsive HIRAC Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[1160px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                    <th className="px-2 py-2 text-center w-8">#</th>
                    <th className="px-2 py-2 text-left w-44">Work Activity</th>
                    <th className="px-2 py-2 text-left w-52">Hazard Identification</th>
                    <th className="px-2 py-2 text-left w-40">Possible Effects</th>
                    <th className="px-2 py-2 text-left w-40">Existing Controls</th>
                    <th className="px-2 py-2 text-center w-28">Initial (L×S)</th>
                    <th className="px-2 py-2 text-left w-56">Proposed Controls</th>
                    <th className="px-2 py-2 text-center w-28">Residual (L×S)</th>
                    <th className="px-2 py-2 text-left w-40">PIC / Target / Status</th>
                    <th className="px-2 py-2 text-center w-10">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No hazards added yet. Click <strong>Add Hazard Row</strong> or pick a quick preset above.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row, idx) => {
                      const initial = computeHiracRiskScore(
                        row.likelihood,
                        row.severity
                      );
                      const residual = computeHiracRiskScore(
                        row.residualLikelihood,
                        row.residualSeverity
                      );
                      return (
                        <tr key={row.id} className="align-top hover:bg-slate-50/60">
                          <td className="px-2 py-2 text-center font-bold text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="p-1.5">
                            <textarea
                              rows={3}
                              value={row.workActivity}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  workActivity: e.target.value,
                                })
                              }
                              placeholder="e.g. Excavation & Trenching"
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 space-y-1">
                            <select
                              value={row.hazardCategory}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  hazardCategory: e.target
                                    .value as HiracHazardCategory,
                                })
                              }
                              className="w-full h-7 rounded border border-slate-300 bg-slate-50 px-1.5 text-[11px] font-semibold"
                            >
                              {HIRAC_HAZARD_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <textarea
                              rows={2}
                              value={row.hazardDescription}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  hazardDescription: e.target.value,
                                })
                              }
                              placeholder="Describe hazard..."
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5">
                            <textarea
                              rows={3}
                              value={row.possibleEffects}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  possibleEffects: e.target.value,
                                })
                              }
                              placeholder="Injury / illness / damage..."
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5">
                            <textarea
                              rows={3}
                              value={row.existingControls}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  existingControls: e.target.value,
                                })
                              }
                              placeholder="Current site controls..."
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 space-y-1.5 text-center">
                            <div className="grid grid-cols-2 gap-1">
                              <label className="block">
                                <span className="text-[9px] font-bold text-slate-400">L</span>
                                <select
                                  value={row.likelihood}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      likelihood: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                                    })
                                  }
                                  className="w-full h-7 rounded border border-slate-300 text-center font-mono text-xs"
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>{n}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="block">
                                <span className="text-[9px] font-bold text-slate-400">S</span>
                                <select
                                  value={row.severity}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      severity: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                                    })
                                  }
                                  className="w-full h-7 rounded border border-slate-300 text-center font-mono text-xs"
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>{n}</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <div
                              className={`inline-block w-full px-1.5 py-1 rounded border text-[10px] font-bold ${RISK_PILL[initial.level]}`}
                            >
                              {initial.score} · {initial.level}
                            </div>
                          </td>
                          <td className="p-1.5 space-y-1">
                            <select
                              value={row.controlHierarchy}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  controlHierarchy: e.target
                                    .value as HiracControlHierarchy,
                                })
                              }
                              className="w-full h-7 rounded border border-slate-300 bg-emerald-50/70 px-1.5 text-[11px] font-semibold text-emerald-900"
                            >
                              {HIRAC_CONTROL_HIERARCHIES.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                            <textarea
                              rows={2}
                              value={row.proposedControls}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  proposedControls: e.target.value,
                                })
                              }
                              placeholder="Additional control measures..."
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 space-y-1.5 text-center">
                            <div className="grid grid-cols-2 gap-1">
                              <label className="block">
                                <span className="text-[9px] font-bold text-slate-400">L</span>
                                <select
                                  value={row.residualLikelihood}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      residualLikelihood: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                                    })
                                  }
                                  className="w-full h-7 rounded border border-slate-300 text-center font-mono text-xs"
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>{n}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="block">
                                <span className="text-[9px] font-bold text-slate-400">S</span>
                                <select
                                  value={row.residualSeverity}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      residualSeverity: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                                    })
                                  }
                                  className="w-full h-7 rounded border border-slate-300 text-center font-mono text-xs"
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>{n}</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <div
                              className={`inline-block w-full px-1.5 py-1 rounded border text-[10px] font-bold ${RISK_PILL[residual.level]}`}
                            >
                              {residual.score} · {residual.level}
                            </div>
                          </td>
                          <td className="p-1.5 space-y-1">
                            <input
                              type="text"
                              value={row.personInCharge}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  personInCharge: e.target.value,
                                })
                              }
                              placeholder="Person-in-charge"
                              className="w-full h-7 rounded border border-slate-300 px-2 text-[11px]"
                            />
                            <input
                              type="date"
                              value={row.targetDate}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  targetDate: e.target.value,
                                })
                              }
                              className="w-full h-7 rounded border border-slate-300 px-1.5 text-[11px]"
                            />
                            <select
                              value={row.status}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  status: e.target.value as SafetyActionStatus,
                                })
                              }
                              className="w-full h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] font-semibold"
                            >
                              <option value="Open">Open</option>
                              <option value="Ongoing">Ongoing</option>
                              <option value="Closed">Closed</option>
                            </select>
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              title="Remove hazard row"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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

            <label className="block pt-1">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                HIRAC General Notes / Compliance Remarks
              </span>
              <textarea
                rows={2}
                value={report.notes ?? ''}
                onChange={(e) => patchReport({ notes: e.target.value })}
                placeholder="Optional notes or compliance remarks (leave blank to omit from print)..."
                className="w-full rounded-lg border border-slate-300 p-2 text-xs"
              />
            </label>
          </div>
        </>
      )}
    </div>
  );
}
