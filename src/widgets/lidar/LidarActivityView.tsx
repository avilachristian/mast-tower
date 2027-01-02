import { useMemo, useState } from 'react';
import { Check, ClipboardCheck, ImagePlus, Printer, Trash2 } from 'lucide-react';
import {
  FOUNDATION_CHECKLIST_STEPS,
  STATUS_META,
} from '@/entities/project/mast2Baseline';
import {
  LIDAR_FOOTING_STATUS_ORDER,
  LIDAR_LAYOUT_VARIANTS,
  LIDAR_SUBSYSTEM_STAGE_ORDER,
  LIDAR_SUBSYSTEM_STATUS_META,
  getLidarSubsystemChecklistSteps,
  resolveLidarLayoutVariant,
} from '@/entities/project/lidarBaseline';
import { buildLidarOverviewData } from '@/entities/project/lidarCalculations';
import type {
  FoundationStatus,
  LidarSubsystemId,
  LidarSubsystemStatus,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { LidarPlan2D } from './LidarPlan2D';

export function LidarActivityView() {
  const project = useProjectStore((s) => s.project);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const setLidarLayoutVariant = useProjectStore(
    (s) => s.setLidarLayoutVariant
  );
  const updateLidarFootingStatus = useProjectStore(
    (s) => s.updateLidarFootingStatus
  );
  const toggleLidarFootingChecklistItem = useProjectStore(
    (s) => s.toggleLidarFootingChecklistItem
  );
  const updateLidarFootingDetails = useProjectStore(
    (s) => s.updateLidarFootingDetails
  );
  const updateLidarSubsystemStatus = useProjectStore(
    (s) => s.updateLidarSubsystemStatus
  );
  const toggleLidarSubsystemChecklistItem = useProjectStore(
    (s) => s.toggleLidarSubsystemChecklistItem
  );
  const updateLidarSubsystemDetails = useProjectStore(
    (s) => s.updateLidarSubsystemDetails
  );
  const addLidarPhoto = useProjectStore((s) => s.addLidarPhoto);
  const deleteLidarPhoto = useProjectStore((s) => s.deleteLidarPhoto);

  const selectedLidarTarget = useUiStore((s) => s.selectedLidarTarget);
  const setSelectedLidarTarget = useUiStore((s) => s.setSelectedLidarTarget);
  const setReportOpen = useUiStore((s) => s.setReportOpen);
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const { lidar } = useMemo(() => buildLidarOverviewData(project), [project]);

  const isFooting = selectedLidarTarget.kind === 'footing';
  const activeFooting = isFooting
    ? lidar.footings.find((f) => f.id === selectedLidarTarget.id) ?? lidar.footings[0]
    : undefined;
  const activeSubsystem = !isFooting
    ? lidar.subsystems.find((s) => s.id === selectedLidarTarget.id) ??
      lidar.subsystems[0]
    : undefined;

  const activeTarget = isFooting && activeFooting
    ? { kind: 'footing' as const, id: activeFooting.id }
    : { kind: 'subsystem' as const, id: activeSubsystem!.id };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadOrStageProjectImage({
        file,
        projectId: activeProjectId,
        category: 'inspection',
      });
      if (!uploaded) return;
      addLidarPhoto(activeTarget.kind, activeTarget.id, {
        id: `lidar-photo-${Date.now().toString(36)}`,
        photoDataUrl: uploaded.url,
        photoName: file.name,
        description: `${activeTarget.id} field progress photo`,
        date: project.lastUpdated,
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 lg:p-6 space-y-4">
      {/* Header Element Selector Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2D Station Plan &amp; Element Activity Logger
            </h2>
            <p className="text-xs text-slate-500">
              Select a concrete footing (PV-F1..F{lidar.footings.length - 1}, LDR-PAD) or station subsystem to log work progress and dates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
              {LIDAR_LAYOUT_VARIANTS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLidarLayoutVariant(opt.id)}
                  title={opt.description}
                  className={`px-2 py-1 rounded font-semibold transition cursor-pointer ${
                    resolveLidarLayoutVariant(lidar.layoutVariant) === opt.id
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setActiveAppTab('inspection')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>QA/QC Checklist</span>
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Activity Report</span>
            </button>
          </div>
        </div>

        {/* Selector Pills */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-500 mr-1">
              Footings ({lidar.footings.length}):
            </span>
            {lidar.footings.map((f) => {
              const active =
                activeTarget.kind === 'footing' && activeTarget.id === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    setSelectedLidarTarget({ kind: 'footing', id: f.id })
                  }
                  className={`px-2 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                    active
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
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-slate-500 mr-1">
              Systems (6):
            </span>
            {lidar.subsystems.map((sub) => {
              const active =
                activeTarget.kind === 'subsystem' && activeTarget.id === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() =>
                    setSelectedLidarTarget({ kind: 'subsystem', id: sub.id })
                  }
                  className={`px-2 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                    active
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
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split: 2D Compound Plan Diagram + Active Element Work Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <LidarPlan2D
            lidar={lidar}
            selectedTarget={activeTarget}
            onSelectTarget={setSelectedLidarTarget}
          />
        </div>

        <div className="lg:col-span-6 space-y-4">
          {activeFooting && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-bold uppercase text-sky-700">
                    Concrete Footing · {activeFooting.rowLabel}
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {activeFooting.id} — {activeFooting.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Size: {activeFooting.widthMm}×{activeFooting.lengthMm}×
                    {activeFooting.heightMm} mm ({activeFooting.concreteCuM} m³) ·{' '}
                    {activeFooting.anchorSpec}
                  </p>
                </div>
                <select
                  value={activeFooting.status}
                  onChange={(e) =>
                    updateLidarFootingStatus(
                      activeFooting.id,
                      e.target.value as FoundationStatus
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {LIDAR_FOOTING_STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stage Checklist */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700 uppercase">
                  Construction Checklist
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FOUNDATION_CHECKLIST_STEPS.map((step) => {
                    const checked = Boolean(activeFooting.checklist[step.key]);
                    const stageDate =
                      activeFooting.stageDates?.[step.key] ??
                      (step.key === 'concretePoured'
                        ? activeFooting.pourDate ?? ''
                        : step.key === 'curingAndBackfillDone'
                          ? activeFooting.completedDate ?? ''
                          : '');
                    return (
                      <div
                        key={step.key}
                        className={`rounded-lg border p-2 text-xs transition space-y-1.5 ${
                          checked
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleLidarFootingChecklistItem(
                              activeFooting.id,
                              step.key
                            )
                          }
                          className="w-full flex items-start gap-2 text-left cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span>
                            <span className="font-semibold block">{step.shortLabel}</span>
                            <span className="text-[11px] opacity-75">
                              {step.label}
                            </span>
                          </span>
                        </button>
                        {checked && (
                          <div className="pl-6 flex items-center justify-between gap-1.5">
                            {!stageDate ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-semibold shrink-0">
                                Set date
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-emerald-800 shrink-0">
                                Date:
                              </span>
                            )}
                            <input
                              type="date"
                              aria-label={`Date for ${step.shortLabel}`}
                              value={stageDate}
                              onChange={(e) =>
                                updateLidarFootingDetails(activeFooting.id, {
                                  stageDates: {
                                    ...(activeFooting.stageDates ?? {}),
                                    [step.key]: e.target.value || undefined,
                                  },
                                })
                              }
                              className={`flex-1 min-w-0 h-7 rounded border px-1.5 text-[11px] bg-white text-slate-800 focus:border-sky-500 focus:outline-none ${
                                !stageDate ? 'border-amber-400' : 'border-emerald-300'
                              }`}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Pour Date</span>
                  <input
                    type="date"
                    value={activeFooting.pourDate ?? ''}
                    onChange={(e) =>
                      updateLidarFootingDetails(activeFooting.id, {
                        pourDate: e.target.value || undefined,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">
                    Completed Date
                  </span>
                  <input
                    type="date"
                    value={activeFooting.completedDate ?? ''}
                    onChange={(e) =>
                      updateLidarFootingDetails(activeFooting.id, {
                        completedDate: e.target.value || undefined,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">
                  Field Notes &amp; Remarks
                </span>
                <textarea
                  rows={2}
                  value={activeFooting.notes}
                  onChange={(e) =>
                    updateLidarFootingDetails(activeFooting.id, {
                      notes: e.target.value,
                    })
                  }
                  placeholder="Concrete slump, Ø12 bolt template alignment, curing observations..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>
          )}

          {activeSubsystem && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-bold uppercase text-teal-700">
                    Station Subsystem · Weight {activeSubsystem.weightPct}%
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {activeSubsystem.id} — {activeSubsystem.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeSubsystem.dimensionsSummary} · {activeSubsystem.specSummary}
                  </p>
                </div>
                <select
                  value={activeSubsystem.status}
                  onChange={(e) =>
                    updateLidarSubsystemStatus(
                      activeSubsystem.id as LidarSubsystemId,
                      e.target.value as LidarSubsystemStatus
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {LIDAR_SUBSYSTEM_STAGE_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {LIDAR_SUBSYSTEM_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700 uppercase">
                  Installation &amp; Commissioning Steps
                </div>
                <div className="space-y-2">
                  {getLidarSubsystemChecklistSteps(
                    activeSubsystem.id as LidarSubsystemId
                  ).map((step) => {
                    const checked = Boolean(activeSubsystem.checklist[step.key]);
                    const stageDate =
                      activeSubsystem.stageDates?.[step.key] ??
                      (step.key === 'frameMounted'
                        ? activeSubsystem.installedDate ?? ''
                        : step.key === 'wiredCommissioned'
                          ? activeSubsystem.verifiedDate ?? ''
                          : '');
                    return (
                      <div
                        key={step.key}
                        className={`w-full flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs transition ${
                          checked
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleLidarSubsystemChecklistItem(
                              activeSubsystem.id as LidarSubsystemId,
                              step.key
                            )
                          }
                          className="flex-1 min-w-[200px] flex items-start gap-2.5 text-left cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span>
                            <span className="font-semibold block">{step.label}</span>
                            <span className="text-[11px] opacity-75">{step.desc}</span>
                          </span>
                        </button>
                        {checked && (
                          <div className="inline-flex items-center gap-1.5 shrink-0 ml-auto">
                            {!stageDate && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-semibold">
                                Set date
                              </span>
                            )}
                            <input
                              type="date"
                              aria-label={`Date for ${step.label}`}
                              value={stageDate}
                              onChange={(e) =>
                                updateLidarSubsystemDetails(
                                  activeSubsystem.id as LidarSubsystemId,
                                  {
                                    stageDates: {
                                      ...(activeSubsystem.stageDates ?? {}),
                                      [step.key]: e.target.value || undefined,
                                    },
                                  }
                                )
                              }
                              className={`h-7 rounded border px-1.5 text-[11px] bg-white text-slate-800 focus:border-sky-500 focus:outline-none ${
                                !stageDate ? 'border-amber-400' : 'border-emerald-300'
                              }`}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">
                    Mounted / Installed Date
                  </span>
                  <input
                    type="date"
                    value={activeSubsystem.installedDate ?? ''}
                    onChange={(e) =>
                      updateLidarSubsystemDetails(
                        activeSubsystem.id as LidarSubsystemId,
                        { installedDate: e.target.value || undefined }
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">
                    Verified / Commissioned Date
                  </span>
                  <input
                    type="date"
                    value={activeSubsystem.verifiedDate ?? ''}
                    onChange={(e) =>
                      updateLidarSubsystemDetails(
                        activeSubsystem.id as LidarSubsystemId,
                        { verifiedDate: e.target.value || undefined }
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">
                  Field Notes &amp; Remarks
                </span>
                <textarea
                  rows={2}
                  value={activeSubsystem.notes}
                  onChange={(e) =>
                    updateLidarSubsystemDetails(
                      activeSubsystem.id as LidarSubsystemId,
                      { notes: e.target.value }
                    )
                  }
                  placeholder="Torque measurements, voltage checks, gate lock / telemetry serials..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>
          )}

          {/* Field Photos for Selected Element */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase text-slate-700">
                Element Progress Photos ({(activeFooting?.photos ?? activeSubsystem?.photos ?? []).length})
              </h4>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploadingPhoto ? 'Uploading...' : 'Attach Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPhoto}
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
              </label>
            </div>

            {(activeFooting?.photos ?? activeSubsystem?.photos ?? []).length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                No photos attached to {activeTarget.id} yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(activeFooting?.photos ?? activeSubsystem?.photos ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="relative group rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                  >
                    <img
                      src={p.photoDataUrl}
                      alt={p.description}
                      className="w-full h-24 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        deleteLidarPhoto(activeTarget.kind, activeTarget.id, p.id)
                      }
                      className="absolute top-1 right-1 p-1 rounded bg-white/90 text-rose-600 shadow hover:bg-rose-50 cursor-pointer"
                      title="Delete photo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
