import { useState } from 'react';
import { Eye, Plus, Printer, Trash2 } from 'lucide-react';
import {
  createEmptyCorrectiveAction,
  createEmptyInvolvedPerson,
  createEmptyToolboxAttendee,
} from '@/entities/project/safetyReports';
import type {
  DoleErsFilingStatus,
  HiracRiskLevel,
  MastProjectState,
  SafetyActionStatus,
  SafetyCorrectiveActionRow,
  SafetyIncidentRecordType,
  SafetyIncidentWairEntry,
  SafetyInvolvedPersonRow,
  ToolboxAttendeeRow,
  ToolboxMeetingReportEntry,
} from '@/entities/project/types';
import { SafetyPhotosEditor } from './SafetyPhotosEditor';
import { SafetyReportPrintSheet } from './SafetyReportPrintSheet';

export function ToolboxReportEditor({
  project,
  projectId,
  report,
  onChange,
  onDelete,
  onPrint,
}: {
  project: MastProjectState;
  projectId: string;
  report: ToolboxMeetingReportEntry;
  onChange: (next: ToolboxMeetingReportEntry) => void;
  onDelete: () => void;
  onPrint: () => void;
}) {
  const [subTab, setSubTab] = useState<'form' | 'photos' | 'preview'>('form');

  const patch = (p: Partial<ToolboxMeetingReportEntry>) =>
    onChange({ ...report, ...p, updatedAt: new Date().toISOString() });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('form')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'form'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            TBM Record ({report.attendees.filter((a) => a.name.trim()).length} Attendees)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('photos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'photos'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Optional Photos ({report.photos.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('preview')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'preview'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Table Sheet Preview
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {subTab === 'preview' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <SafetyReportPrintSheet
            project={project}
            target={{ kind: 'tbm', report }}
          />
        </div>
      ) : subTab === 'photos' ? (
        <SafetyPhotosEditor
          projectId={projectId}
          photos={report.photos}
          showPhotosOnPrint={report.showPhotosOnPrint !== false}
          onChangePhotos={(photos) => patch({ photos })}
          onToggleShowOnPrint={(showPhotosOnPrint) =>
            patch({ showPhotosOnPrint })
          }
          defaultDate={report.date}
          hint="Optional Toolbox Meeting group photo or signed attendance sheet photo."
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  TBM Record No.
                </span>
                <input
                  type="text"
                  value={report.tbmNo}
                  onChange={(e) => patch({ tbmNo: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Date
                </span>
                <input
                  type="date"
                  value={report.date}
                  onChange={(e) => patch({ date: e.target.value })}
                  className="w-full h-8 px-2 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Time Start – End
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={report.timeStart}
                    onChange={(e) => patch({ timeStart: e.target.value })}
                    className="h-8 px-2 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={report.timeEnd}
                    onChange={(e) => patch({ timeEnd: e.target.value })}
                    className="h-8 px-2 rounded border border-slate-300"
                  />
                </div>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Conducted By
                </span>
                <input
                  type="text"
                  value={report.conductedBy}
                  onChange={(e) => patch({ conductedBy: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Location
                </span>
                <input
                  type="text"
                  value={report.location}
                  onChange={(e) => patch({ location: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Trade / Crew
                </span>
                <input
                  type="text"
                  value={report.tradeOrCrew}
                  onChange={(e) => patch({ tradeOrCrew: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Main Safety Topic
                </span>
                <input
                  type="text"
                  value={report.topic}
                  onChange={(e) => patch({ topic: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-slate-600">
                  Key Safety Reminders Discussed
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patch({ safetyReminders: [...report.safetyReminders, ''] })
                  }
                  className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  + Add Bullet
                </button>
              </div>
              <div className="space-y-1.5">
                {report.safetyReminders.map((rem, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={rem}
                      onChange={(e) =>
                        patch({
                          safetyReminders: report.safetyReminders.map((s, i) =>
                            i === idx ? e.target.value : s
                          ),
                        })
                      }
                      className="flex-1 h-8 px-2.5 rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          safetyReminders: report.safetyReminders.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Attendance &amp; PPE Verification Table
              </h4>
              <button
                type="button"
                onClick={() =>
                  patch({
                    attendees: [
                      ...report.attendees,
                      createEmptyToolboxAttendee(),
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Attendee
              </button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[680px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase">
                    <th className="px-2 py-2 text-left">Full Name</th>
                    <th className="px-2 py-2 text-left">Designation</th>
                    <th className="px-2 py-2 text-left">Company</th>
                    <th className="px-2 py-2 text-center w-24">PPE OK</th>
                    <th className="px-2 py-2 text-left">Remarks</th>
                    <th className="px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.attendees.map((att) => {
                    const updateAtt = (p: Partial<ToolboxAttendeeRow>) =>
                      patch({
                        attendees: report.attendees.map((a) =>
                          a.id === att.id ? { ...a, ...p } : a
                        ),
                      });
                    return (
                      <tr key={att.id}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={att.name}
                            onChange={(e) =>
                              updateAtt({ name: e.target.value })
                            }
                            placeholder="Worker full name"
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={att.designation}
                            onChange={(e) =>
                              updateAtt({ designation: e.target.value })
                            }
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={att.company}
                            onChange={(e) =>
                              updateAtt({ company: e.target.value })
                            }
                            placeholder={project.contractor}
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={att.ppeVerified}
                            onChange={(e) =>
                              updateAtt({ ppeVerified: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={att.remarks ?? ''}
                            onChange={(e) =>
                              updateAtt({ remarks: e.target.value })
                            }
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              patch({
                                attendees: report.attendees.filter(
                                  (a) => a.id !== att.id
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
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function IncidentWairReportEditor({
  project,
  projectId,
  report,
  onChange,
  onDelete,
  onPrint,
}: {
  project: MastProjectState;
  projectId: string;
  report: SafetyIncidentWairEntry;
  onChange: (next: SafetyIncidentWairEntry) => void;
  onDelete: () => void;
  onPrint: () => void;
}) {
  const [subTab, setSubTab] = useState<'form' | 'photos' | 'preview'>('form');

  const patch = (p: Partial<SafetyIncidentWairEntry>) =>
    onChange({ ...report, ...p, updatedAt: new Date().toISOString() });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('form')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'form'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {report.recordType} Details
          </button>
          <button
            type="button"
            onClick={() => setSubTab('photos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'photos'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Optional Photos ({report.photos.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('preview')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'preview'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Table Sheet Preview
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {subTab === 'preview' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <SafetyReportPrintSheet
            project={project}
            target={{ kind: 'incident', report }}
          />
        </div>
      ) : subTab === 'photos' ? (
        <SafetyPhotosEditor
          projectId={projectId}
          photos={report.photos}
          showPhotosOnPrint={report.showPhotosOnPrint !== false}
          onChangePhotos={(photos) => patch({ photos })}
          onToggleShowOnPrint={(showPhotosOnPrint) =>
            patch({ showPhotosOnPrint })
          }
          defaultDate={report.date}
          hint="Optional evidence photos (incident scene, site safety inspection finding, permit posting, or rectified condition)."
        />
      ) : (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Report Type
                </span>
                <select
                  value={report.recordType}
                  onChange={(e) =>
                    patch({
                      recordType: e.target.value as SafetyIncidentRecordType,
                    })
                  }
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white font-semibold"
                >
                  <option value="Incident / WAIR">Incident / WAIR</option>
                  <option value="Near Miss">Near Miss</option>
                  <option value="Site Safety Inspection">
                    Site Safety Inspection
                  </option>
                  <option value="Permit to Work (PTW)">
                    Permit to Work (PTW)
                  </option>
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Report No.
                </span>
                <input
                  type="text"
                  value={report.reportNo}
                  onChange={(e) => patch({ reportNo: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Severity / Risk Level
                </span>
                <select
                  value={report.severity}
                  onChange={(e) =>
                    patch({ severity: e.target.value as HiracRiskLevel })
                  }
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white font-semibold"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Extreme">Extreme</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  DOLE ERS Filing Status
                </span>
                <select
                  value={report.doleErsStatus}
                  onChange={(e) =>
                    patch({
                      doleErsStatus: e.target.value as DoleErsFilingStatus,
                    })
                  }
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                >
                  <option value="Not Applicable">Not Applicable</option>
                  <option value="Pending Filing">Pending Filing</option>
                  <option value="Filed with DOLE">Filed with DOLE</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Date
                </span>
                <input
                  type="date"
                  value={report.date}
                  onChange={(e) => patch({ date: e.target.value })}
                  className="w-full h-8 px-2 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Time
                </span>
                <input
                  type="text"
                  value={report.time}
                  onChange={(e) => patch({ time: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Location
                </span>
                <input
                  type="text"
                  value={report.location}
                  onChange={(e) => patch({ location: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Reported By
                </span>
                <input
                  type="text"
                  value={report.reportedBy}
                  onChange={(e) => patch({ reportedBy: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="sm:col-span-2 lg:col-span-4 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Title / Subject
                </span>
                <input
                  type="text"
                  value={report.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="e.g. Weekly Site Excavation & Electrical Safety Walkthrough"
                  className="w-full h-8 px-2.5 rounded border border-slate-300"
                />
              </label>
              <label className="sm:col-span-2 lg:col-span-4 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Description / Observations
                </span>
                <textarea
                  rows={3}
                  value={report.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  className="w-full p-2 rounded border border-slate-300"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Root Cause Analysis
                </span>
                <textarea
                  rows={2}
                  value={report.rootCause}
                  onChange={(e) => patch({ rootCause: e.target.value })}
                  className="w-full p-2 rounded border border-slate-300"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Immediate Containment Action
                </span>
                <textarea
                  rows={2}
                  value={report.immediateAction}
                  onChange={(e) => patch({ immediateAction: e.target.value })}
                  className="w-full p-2 rounded border border-slate-300"
                />
              </label>
            </div>
          </div>

          {/* Involved Persons Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Involved Persons / Witnesses (Optional)
              </h4>
              <button
                type="button"
                onClick={() =>
                  patch({
                    involvedPersons: [
                      ...report.involvedPersons,
                      createEmptyInvolvedPerson(),
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Person
              </button>
            </div>
            {report.involvedPersons.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full min-w-[660px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] uppercase">
                      <th className="px-2 py-2 text-left">Name</th>
                      <th className="px-2 py-2 text-left">Role / Trade</th>
                      <th className="px-2 py-2 text-left">Injury / Involvement</th>
                      <th className="px-2 py-2 text-left">Medical Action</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.involvedPersons.map((p) => {
                      const updatePerson = (
                        upd: Partial<SafetyInvolvedPersonRow>
                      ) =>
                        patch({
                          involvedPersons: report.involvedPersons.map((row) =>
                            row.id === p.id ? { ...row, ...upd } : row
                          ),
                        });
                      return (
                        <tr key={p.id}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={p.name}
                              onChange={(e) =>
                                updatePerson({ name: e.target.value })
                              }
                              className="w-full h-8 px-2 rounded border border-slate-300"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={p.role}
                              onChange={(e) =>
                                updatePerson({ role: e.target.value })
                              }
                              className="w-full h-8 px-2 rounded border border-slate-300"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={p.injuryOrInvolvement}
                              onChange={(e) =>
                                updatePerson({
                                  injuryOrInvolvement: e.target.value,
                                })
                              }
                              className="w-full h-8 px-2 rounded border border-slate-300"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={p.medicalAction}
                              onChange={(e) =>
                                updatePerson({ medicalAction: e.target.value })
                              }
                              className="w-full h-8 px-2 rounded border border-slate-300"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                patch({
                                  involvedPersons: report.involvedPersons.filter(
                                    (row) => row.id !== p.id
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
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Corrective Action Plan Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Corrective &amp; Preventive Action Plan (CAPA)
              </h4>
              <button
                type="button"
                onClick={() =>
                  patch({
                    correctiveActions: [
                      ...report.correctiveActions,
                      createEmptyCorrectiveAction(report.date),
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Action
              </button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[660px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase">
                    <th className="px-2 py-2 text-left">Corrective Action</th>
                    <th className="px-2 py-2 text-left w-40">Responsible</th>
                    <th className="px-2 py-2 text-left w-32">Target Date</th>
                    <th className="px-2 py-2 text-left w-28">Status</th>
                    <th className="px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.correctiveActions.map((act) => {
                    const updateAct = (
                      upd: Partial<SafetyCorrectiveActionRow>
                    ) =>
                      patch({
                        correctiveActions: report.correctiveActions.map((row) =>
                          row.id === act.id ? { ...row, ...upd } : row
                        ),
                      });
                    return (
                      <tr key={act.id}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={act.action}
                            onChange={(e) =>
                              updateAct({ action: e.target.value })
                            }
                            placeholder="Action to prevent recurrence..."
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={act.responsible}
                            onChange={(e) =>
                              updateAct({ responsible: e.target.value })
                            }
                            className="w-full h-8 px-2 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="date"
                            value={act.targetDate}
                            onChange={(e) =>
                              updateAct({ targetDate: e.target.value })
                            }
                            className="w-full h-8 px-1.5 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={act.status}
                            onChange={(e) =>
                              updateAct({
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
                                correctiveActions:
                                  report.correctiveActions.filter(
                                    (row) => row.id !== act.id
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
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
