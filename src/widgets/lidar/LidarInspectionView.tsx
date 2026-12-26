import { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  ImagePlus,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { buildLidarInspectionRows, buildLidarOverviewData } from '@/entities/project/lidarCalculations';
import { STATUS_META } from '@/entities/project/mast2Baseline';
import { LIDAR_SUBSYSTEM_STATUS_META } from '@/entities/project/lidarBaseline';
import type { FoundationInspectionStatus } from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { resolveMatchingPreparedSignature } from '@/widgets/report/ReportLetterhead';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';
import { LidarInspectionSheet } from './LidarInspectionSheet';
import { LidarPlan2D } from './LidarPlan2D';

const INSPECTION_STATUS_OPTIONS: FoundationInspectionStatus[] = [
  'Pending',
  'Passed',
  'For Rectification',
  'N/A',
];

export function LidarInspectionView() {
  const project = useProjectStore((s) => s.project);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const updateLidarInspectionItem = useProjectStore(
    (s) => s.updateLidarInspectionItem
  );
  const addLidarInspectionItem = useProjectStore(
    (s) => s.addLidarInspectionItem
  );
  const removeLidarInspectionItem = useProjectStore(
    (s) => s.removeLidarInspectionItem
  );
  const resetLidarInspectionChecklist = useProjectStore(
    (s) => s.resetLidarInspectionChecklist
  );
  const updateLidarInspectionMeta = useProjectStore(
    (s) => s.updateLidarInspectionMeta
  );

  const selectedLidarTarget = useUiStore((s) => s.selectedLidarTarget);
  const setSelectedLidarTarget = useUiStore((s) => s.setSelectedLidarTarget);
  const setInspectionReportOpen = useUiStore((s) => s.setInspectionReportOpen);

  const [viewMode, setViewMode] = useState<'workspace' | 'report'>('workspace');
  const [addingItem, setAddingItem] = useState(false);
  const [newDescription, setNewDescription] = useState('');
  const [newPlanMeasurement, setNewPlanMeasurement] = useState('');

  const { lidar } = useMemo(() => buildLidarOverviewData(project), [project]);

  const isFooting = selectedLidarTarget.kind === 'footing';
  const activeFooting = isFooting
    ? lidar.footings.find((f) => f.id === selectedLidarTarget.id) ?? lidar.footings[0]
    : undefined;
  const activeSubsystem = !isFooting
    ? lidar.subsystems.find((s) => s.id === selectedLidarTarget.id) ??
      lidar.subsystems[0]
    : undefined;
  const holder = activeFooting ?? activeSubsystem;
  const activeTarget = activeFooting
    ? { kind: 'footing' as const, id: activeFooting.id }
    : { kind: 'subsystem' as const, id: activeSubsystem!.id };

  const meta = holder?.inspectionMeta ?? {};
  const rows = useMemo(
    () => buildLidarInspectionRows(activeTarget.kind, activeTarget.id, holder),
    [activeTarget.kind, activeTarget.id, holder]
  );

  const defaultInspectorName =
    meta.inspectorName ??
    (project.reportDetails?.preparedBy || project.preparedBy || '');
  const matchedSignature = resolveMatchingPreparedSignature(
    project,
    defaultInspectorName
  );

  useEffect(() => {
    setAddingItem(false);
  }, [activeTarget.id]);

  const handleMarkAllPassed = () => {
    for (const row of rows) {
      updateLidarInspectionItem(activeTarget.kind, activeTarget.id, row.key, {
        status: 'Passed',
      });
    }
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDescription.trim()) return;
    addLidarInspectionItem(activeTarget.kind, activeTarget.id, {
      description: newDescription.trim(),
      planMeasurement: newPlanMeasurement.trim() || 'Per CAD Spec',
      status: 'Pending',
    });
    setNewDescription('');
    setNewPlanMeasurement('');
    setAddingItem(false);
  };

  const handleUploadItemPhoto = async (
    key: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: activeProjectId,
      category: 'inspection',
    });
    if (!uploaded) return;
    updateLidarInspectionItem(activeTarget.kind, activeTarget.id, key, {
      photoDataUrl: uploaded.url,
      photoName: file.name,
    });
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 lg:p-6 space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              PV LiDAR Station QA/QC Inspection
            </h2>
            <p className="text-xs text-slate-500">
              Verify concrete pads, Ø12 anchors, fence/pole embedment, PV rack torque &amp; LiDAR commissioning.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('workspace')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  viewMode === 'workspace'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Checklist Editor
              </button>
              <button
                type="button"
                onClick={() => setViewMode('report')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  viewMode === 'report'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Report Preview
              </button>
            </div>

            <button
              type="button"
              onClick={() => setInspectionReportOpen(true, 'checklist')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Inspection Sheet</span>
            </button>
          </div>
        </div>

        {/* Target Pills */}
        <div className="flex flex-wrap gap-1.5">
          {lidar.footings.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedLidarTarget({ kind: 'footing', id: f.id })}
              className={`px-2 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                activeTarget.kind === 'footing' && activeTarget.id === f.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className="inline-block w-2 h-2 rounded-full mr-1"
                style={{ backgroundColor: STATUS_META[f.status].color }}
              />
              {f.id}
            </button>
          ))}
          {lidar.subsystems.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() =>
                setSelectedLidarTarget({ kind: 'subsystem', id: sub.id })
              }
              className={`px-2 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                activeTarget.kind === 'subsystem' && activeTarget.id === sub.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className="inline-block w-2 h-2 rounded-full mr-1"
                style={{
                  backgroundColor: LIDAR_SUBSYSTEM_STATUS_META[sub.status].color,
                }}
              />
              {sub.id}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'report' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <LidarInspectionSheet project={project} target={activeTarget} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
              <LidarPlan2D
                lidar={lidar}
                selectedTarget={activeTarget}
                onSelectTarget={setSelectedLidarTarget}
                compact
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 text-xs">
              <h3 className="font-bold text-slate-900">
                Inspection Metadata &amp; Sign-Off
              </h3>
              <label className="block">
                <span className="font-semibold text-slate-700">
                  Inspection Date
                </span>
                <input
                  type="date"
                  value={meta.inspectionDate ?? project.lastUpdated}
                  onChange={(e) =>
                    updateLidarInspectionMeta(activeTarget.kind, activeTarget.id, {
                      inspectionDate: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">
                  QA/QC Inspector
                </span>
                <input
                  type="text"
                  value={meta.inspectorName ?? defaultInspectorName}
                  onChange={(e) =>
                    updateLidarInspectionMeta(activeTarget.kind, activeTarget.id, {
                      inspectorName: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <SignatureUploadControl
                label="Inspector Signature"
                value={meta.inspectorSignatureUrl || matchedSignature}
                onChange={(url) =>
                  updateLidarInspectionMeta(activeTarget.kind, activeTarget.id, {
                    inspectorSignatureUrl: url,
                  })
                }
              />
              <label className="block">
                <span className="font-semibold text-slate-700">Verified By</span>
                <input
                  type="text"
                  value={
                    meta.contractorRep ??
                    (project.reportDetails?.checkedBy || 'QA/QC Project Manager')
                  }
                  onChange={(e) =>
                    updateLidarInspectionMeta(activeTarget.kind, activeTarget.id, {
                      contractorRep: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeTarget.id} — {holder?.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {rows.filter((r) => r.status === 'Passed').length}/{rows.length} items passed
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleMarkAllPassed}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark All Passed
                </button>
                <button
                  type="button"
                  onClick={() => setAddingItem((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Check Item
                </button>
                <button
                  type="button"
                  onClick={() =>
                    resetLidarInspectionChecklist(
                      activeTarget.kind,
                      activeTarget.id
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            {addingItem && (
              <form
                onSubmit={handleAddCustomItem}
                className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Inspection criteria..."
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={newPlanMeasurement}
                  onChange={(e) => setNewPlanMeasurement(e.target.value)}
                  placeholder="Design requirement / spec..."
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-sky-600 text-white font-semibold px-3 py-1.5 cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingItem(false)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {rows.map((row, idx) => (
                <div
                  key={row.key}
                  className="rounded-lg border border-slate-200 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        {idx + 1}. {row.description}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Requirement: {row.planMeasurement}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={row.status}
                        onChange={(e) =>
                          updateLidarInspectionItem(
                            activeTarget.kind,
                            activeTarget.id,
                            row.key,
                            {
                              status: e.target.value as FoundationInspectionStatus,
                            }
                          )
                        }
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-800"
                      >
                        {INSPECTION_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          removeLidarInspectionItem(
                            activeTarget.kind,
                            activeTarget.id,
                            row.key
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove check item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={row.actualMeasurement}
                      onChange={(e) =>
                        updateLidarInspectionItem(
                          activeTarget.kind,
                          activeTarget.id,
                          row.key,
                          { actualMeasurement: e.target.value }
                        )
                      }
                      placeholder="Actual reading (e.g. 400×400×300 mm, 4.2 Ω, 24.8 V)..."
                      className="rounded-md border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={row.remarks}
                      onChange={(e) =>
                        updateLidarInspectionItem(
                          activeTarget.kind,
                          activeTarget.id,
                          row.key,
                          { remarks: e.target.value }
                        )
                      }
                      placeholder="Remarks / corrective notes..."
                      className="rounded-md border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {row.photoDataUrl ? (
                      <div className="flex items-center gap-2">
                        <img
                          src={row.photoDataUrl}
                          alt={row.description}
                          className="h-12 w-16 object-cover rounded border border-slate-300"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateLidarInspectionItem(
                              activeTarget.kind,
                              activeTarget.id,
                              row.key,
                              { photoDataUrl: undefined, photoName: undefined }
                            )
                          }
                          className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      </div>
                    ) : (
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Attach Photo Evidence</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadItemPhoto(row.key, e)}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
