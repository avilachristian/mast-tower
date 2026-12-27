import { Camera, ImagePlus, RotateCcw, Trash2, Wrench } from 'lucide-react';
import {
  REBAR_WORK_CONTROL_PHOTO_SLOTS,
  resolveFoundationRebarWorkControlModel,
} from '@/entities/project/clientTemplates';
import type {
  FoundationRebarMatrixRow,
  FoundationRebarWorkControlData,
  FoundationRecord,
  MastProjectState,
  RebarWorkControlPhotoSlotKey,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import { ClientRepresentativeSignoffsEditor } from './ClientRepresentativeSignoffsEditor';

const PASS_STATUS_OPTIONS = ['', 'P', 'NP'] as const;

export function FoundationRebarWorkControlEditor({
  project,
  foundation,
}: {
  project: MastProjectState;
  foundation: FoundationRecord;
}) {
  const updateFoundationRebarWorkControl = useProjectStore(
    (s) => s.updateFoundationRebarWorkControl
  );
  const activeProjectId = useProjectStore((s) => s.activeProjectId);

  const rw: FoundationRebarWorkControlData = foundation.rebarWorkControl ?? {};
  const model = resolveFoundationRebarWorkControlModel(project, foundation);

  const updateMatrix = (
    group: 'diameter' | 'installation' | 'quantity' | 'spacing',
    field: keyof FoundationRebarMatrixRow,
    val: string
  ) => {
    updateFoundationRebarWorkControl(foundation.id, {
      [group]: {
        ...(rw[group] ?? {}),
        [field]: val,
      },
    });
  };

  const handlePhotoUpload = async (
    slotKey: RebarWorkControlPhotoSlotKey,
    file?: File | null
  ) => {
    if (!file) return;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: activeProjectId,
      category: 'inspection',
    });
    if (uploaded) {
      updateFoundationRebarWorkControl(foundation.id, {
        photos: {
          ...(rw.photos ?? {}),
          [slotKey]: {
            photoDataUrl: uploaded.url,
            photoName: uploaded.name,
          },
        },
      });
    }
  };

  const handleRemovePhoto = (slotKey: RebarWorkControlPhotoSlotKey) => {
    updateFoundationRebarWorkControl(foundation.id, {
      photos: {
        ...(rw.photos ?? {}),
        [slotKey]: undefined,
      },
    });
  };

  const uploadedPhotoCount = REBAR_WORK_CONTROL_PHOTO_SLOTS.filter((s) =>
    Boolean(model.photos[s.key]?.photoDataUrl)
  ).length;

  return (
    <div className="p-3 sm:p-4 max-w-6xl w-full mx-auto space-y-4">
      {/* Header Metadata */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-sky-600" />
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Foundation Rebar &amp; Anchor Rod Work Control — {foundation.id}
              </h2>
              <p className="text-[11px] text-slate-500">
                Prints as 3-page Client Work Control Record · {uploadedPhotoCount}/8 inspection photos uploaded
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateFoundationRebarWorkControl(foundation.id, {
                installation: { topBar: 'P', bottomBar: 'P', stirrups: 'P' },
                chairBar: 'P',
                formWorks: 'P',
                anchorBolt: 'P',
                settingPlate: 'P',
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Mark All Items P (Passed)</span>
          </button>
        </div>

        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Inspection Date
            </span>
            <input
              type="date"
              value={rw.date ?? model.date}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  date: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="sm:col-span-2 block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Structure
            </span>
            <input
              type="text"
              value={rw.structure ?? ''}
              placeholder={model.structure}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  structure: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Line and Grade
            </span>
            <input
              type="text"
              value={rw.lineAndGrade ?? ''}
              placeholder={model.lineAndGrade}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  lineAndGrade: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Excavation (Depth)
            </span>
            <input
              type="text"
              value={rw.excavationDepth ?? ''}
              placeholder={model.excavationDepth}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  excavationDepth: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Rebar Grade
            </span>
            <input
              type="text"
              value={rw.grade ?? ''}
              placeholder={model.grade}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  grade: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Tie Wire
            </span>
            <input
              type="text"
              value={rw.tieWire ?? ''}
              placeholder={model.tieWire}
              onChange={(e) =>
                updateFoundationRebarWorkControl(foundation.id, {
                  tieWire: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
        </div>
      </div>

      {/* Diameter / Installation / Quantity / Spacing Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Rebar Dimensions, Quantity, Spacing &amp; Accessories (P = Passed · NP = Not Passed)
          </h3>
        </div>
        <div className="p-3.5 space-y-4 text-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold text-slate-600">
                <tr>
                  <th className="py-1.5 px-2 w-40">Bar Layer</th>
                  <th className="py-1.5 px-2">Diameter</th>
                  <th className="py-1.5 px-2">Installation (P / NP / Note)</th>
                  <th className="py-1.5 px-2">Quantity</th>
                  <th className="py-1.5 px-2">Spacing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(
                  [
                    { key: 'topBar', label: 'Top Bar' },
                    { key: 'bottomBar', label: 'Bottom Bar' },
                    { key: 'stirrups', label: 'Stirrups / Lateral Ties' },
                  ] as const
                ).map((row) => (
                  <tr key={row.key}>
                    <td className="py-1.5 px-2 font-semibold text-slate-800">
                      {row.label}
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rw.diameter?.[row.key] ?? ''}
                        placeholder={model.diameter[row.key]}
                        onChange={(e) =>
                          updateMatrix('diameter', row.key, e.target.value)
                        }
                        className="w-full h-8 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rw.installation?.[row.key] ?? ''}
                        placeholder="P or note"
                        onChange={(e) =>
                          updateMatrix('installation', row.key, e.target.value)
                        }
                        className="w-full h-8 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rw.quantity?.[row.key] ?? ''}
                        placeholder={model.quantity[row.key]}
                        onChange={(e) =>
                          updateMatrix('quantity', row.key, e.target.value)
                        }
                        className="w-full h-8 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rw.spacing?.[row.key] ?? ''}
                        placeholder={model.spacing[row.key]}
                        onChange={(e) =>
                          updateMatrix('spacing', row.key, e.target.value)
                        }
                        className="w-full h-8 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
            {(
              [
                { key: 'chairBar', label: 'Chair Bar' },
                { key: 'formWorks', label: 'Form Works' },
                { key: 'anchorBolt', label: 'Anchor Bolt' },
                { key: 'settingPlate', label: 'Setting Plate' },
              ] as const
            ).map((acc) => (
              <label key={acc.key} className="block">
                <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                  {acc.label}
                </span>
                <select
                  value={rw[acc.key] ?? ''}
                  onChange={(e) =>
                    updateFoundationRebarWorkControl(foundation.id, {
                      [acc.key]: e.target.value,
                    })
                  }
                  className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900"
                >
                  {PASS_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === ''
                        ? 'Not set'
                        : opt === 'P'
                          ? 'P - Passed'
                          : 'NP - Not Passed'}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Page 1 Remarks
              </span>
              <textarea
                rows={2}
                value={rw.remarks ?? ''}
                placeholder={model.remarks || 'Rebar work control remarks...'}
                onChange={(e) =>
                  updateFoundationRebarWorkControl(foundation.id, {
                    remarks: e.target.value,
                  })
                }
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                Page 3 Comments
              </span>
              <textarea
                rows={2}
                value={rw.comments ?? ''}
                placeholder={model.comments || 'Overall verification comments...'}
                onChange={(e) =>
                  updateFoundationRebarWorkControl(foundation.id, {
                    comments: e.target.value,
                  })
                }
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
        </div>
      </div>

      {/* 8 Categorized Photo Slots */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center gap-2">
          <Camera className="w-4 h-4 text-sky-600" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Inspection Photos (Page 1 &amp; Page 2 Photo Slots — {uploadedPhotoCount}/8)
          </h3>
        </div>
        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {REBAR_WORK_CONTROL_PHOTO_SLOTS.map((slot, idx) => {
            const entry = model.photos[slot.key];
            return (
              <div
                key={slot.key}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-[#c00000] leading-tight">
                    #{idx + 1} · {slot.label}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9.5px] font-semibold text-slate-500 shrink-0">
                    P.{slot.page}
                  </span>
                </div>
                {entry?.photoDataUrl ? (
                  <div className="space-y-1.5">
                    <img
                      src={entry.photoDataUrl}
                      alt={slot.label}
                      className="w-full h-32 object-contain rounded bg-white border border-slate-200"
                    />
                    <div className="flex items-center justify-between gap-1">
                      <label className="flex-1 text-center py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[10.5px] font-semibold cursor-pointer">
                        Replace
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handlePhotoUpload(
                              slot.key,
                              e.target.files?.[0]
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(slot.key)}
                        aria-label={`Remove ${slot.label} photo`}
                        className="p-1.5 rounded border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-32 rounded-lg border border-dashed border-slate-300 bg-white hover:border-sky-500 hover:bg-sky-50/40 text-slate-500 cursor-pointer">
                    <ImagePlus className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-[11px] font-semibold text-sky-700">
                      Upload Photo
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handlePhotoUpload(slot.key, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={rw.submittedBy}
        checkedBy={rw.checkedBy}
        verifiedBy={rw.verifiedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: model.verifiedBy,
        }}
        onChangeRole={(role, patch) =>
          updateFoundationRebarWorkControl(foundation.id, { [role]: patch })
        }
      />
    </div>
  );
}
