import { useState } from 'react';
import { CheckCircle2, ImagePlus } from 'lucide-react';
import {
  resolveSelfCheckReportModel,
  SELF_CHECK_STAGES,
} from '@/entities/project/clientCloseout';
import type {
  ClientCloseoutReportsData,
  ClientRepresentativeSignoff,
  MastProjectState,
  RebarPhotoSlotEntry,
  SelfCheckStageEntry,
  SelfCheckStageKey,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';
import { CloseoutPhotoSlotCard } from './CloseoutPhotoSlotCard';

export function SelfCheckEditor({
  project,
  onPatch,
  onPickPhoto,
}: {
  project: MastProjectState;
  onPatch: (
    updater: (prev: NonNullable<ClientCloseoutReportsData['selfCheck']>) => NonNullable<ClientCloseoutReportsData['selfCheck']>
  ) => void;
  onPickPhoto: (
    title: string,
    apply: (picked: RebarPhotoSlotEntry) => void
  ) => void;
}) {
  const [activeStageKey, setActiveStageKey] = useState<SelfCheckStageKey>('1.0');
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const model = resolveSelfCheckReportModel(project);
  const sc = project.clientCloseout?.selfCheck ?? {};

  const activeStageModel =
    model.stages.find((s) => s.key === activeStageKey) ?? model.stages[0];
  const savedStage: SelfCheckStageEntry = sc.stages?.[activeStageKey] ?? {};

  const patchStage = (patch: Partial<SelfCheckStageEntry>) => {
    onPatch((prev) => {
      const stages = { ...(prev.stages ?? {}) };
      stages[activeStageKey] = {
        ...(stages[activeStageKey] ?? {}),
        ...patch,
      };
      return { ...prev, stages };
    });
  };

  const setStagePhoto = (slotIdx: number, entry: RebarPhotoSlotEntry | undefined) => {
    const nextPhotos: Array<RebarPhotoSlotEntry | undefined> = Array.from(
      { length: 6 },
      (_, idx) => (idx === slotIdx ? entry : savedStage.photos?.[idx])
    );
    patchStage({ photos: nextPhotos });
  };

  const handleBatchUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const nextPhotos: Array<RebarPhotoSlotEntry | undefined> = Array.from(
      { length: 6 },
      (_, idx) => savedStage.photos?.[idx]
    );
    let cursor = 0;
    for (const file of Array.from(files)) {
      while (cursor < 6 && nextPhotos[cursor]?.photoDataUrl) {
        cursor += 1;
      }
      if (cursor >= 6) break;
      const uploaded = await uploadOrStageProjectImage({
        file,
        projectId: activeProjectId,
        category: 'inspection',
      });
      if (uploaded) {
        nextPhotos[cursor] = {
          photoDataUrl: uploaded.url,
          photoName: uploaded.name,
        };
        cursor += 1;
      }
    }
    patchStage({ photos: nextPhotos });
  };

  const rd = project.reportDetails;

  return (
    <div className="space-y-4">
      {/* Shared Header Metadata */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5 text-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Self-Check Header Defaults (Applied Across All 7 Stage Pages)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Region
            </span>
            <input
              type="text"
              value={sc.region ?? ''}
              placeholder={model.region || 'Project region'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, region: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Tower Type
            </span>
            <input
              type="text"
              value={sc.towerType ?? ''}
              placeholder={model.towerType || 'Tower type'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, towerType: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Site Address
            </span>
            <input
              type="text"
              value={sc.siteAddress ?? ''}
              placeholder={model.siteAddress || 'Site address'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, siteAddress: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
        </div>
      </div>

      {/* Stage 1.0 - 1.6 Pills */}
      <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-1 sm:pb-0">
        {SELF_CHECK_STAGES.map((stage) => {
          const stModel = model.stages.find((s) => s.key === stage.key)!;
          const count = stModel.photos.filter(Boolean).length;
          const active = activeStageKey === stage.key;
          return (
            <button
              key={stage.key}
              type="button"
              onClick={() => setActiveStageKey(stage.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {count > 0 && (
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${active ? 'text-emerald-300' : 'text-emerald-600'}`}
                />
              )}
              <span>{stage.heading}</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : count > 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {count}/6
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Stage Photo Slots & Stage Signoffs */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-xs sm:text-sm font-bold text-[#c00000]">
              {activeStageModel.heading}
            </h3>
            <p className="text-[11px] italic text-slate-600">
              {activeStageModel.criteriaLines.join(' ')}
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-2xs cursor-pointer shrink-0">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Batch Upload Photos (up to 6)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleBatchUpload(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="p-3.5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeStageModel.photos.map((entry, idx) => (
              <CloseoutPhotoSlotCard
                key={`${activeStageKey}-slot-${idx}`}
                label={`Photo Slot ${idx + 1}`}
                badge={`P.${SELF_CHECK_STAGES.findIndex((s) => s.key === activeStageKey) + 1}`}
                photoDataUrl={entry?.photoDataUrl}
                emptyLabel="Empty grid cell"
                onUpload={(next) => setStagePhoto(idx, next)}
                onClear={() => setStagePhoto(idx, undefined)}
                onPickExisting={() =>
                  onPickPhoto(
                    `Pick Photo for ${activeStageModel.heading} — Slot ${idx + 1}`,
                    (picked) => setStagePhoto(idx, picked)
                  )
                }
              />
            ))}
          </div>

          {/* Per-stage 2-party signoffs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
            {(
              [
                {
                  role: 'subcon' as const,
                  heading: 'SUBCON REPRESENTATIVE',
                  saved: savedStage.subcon,
                  resolved: activeStageModel.subcon,
                  fallbackSig:
                    rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
                },
                {
                  role: 'gedi' as const,
                  heading: activeStageModel.secondRepLabel,
                  saved: savedStage.gedi,
                  resolved: activeStageModel.gedi,
                  fallbackSig: rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
                },
              ] as const
            ).map(({ role, heading, saved, resolved, fallbackSig }) => {
              const updateSlot = (patch: Partial<ClientRepresentativeSignoff>) =>
                patchStage({ [role]: { ...(saved ?? {}), ...patch } });
              return (
                <div
                  key={role}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase text-slate-800">
                      {heading}
                    </span>
                    {role === 'gedi' && (
                      <input
                        type="text"
                        aria-label="Second representative header label"
                        value={savedStage.secondRepLabel ?? ''}
                        placeholder={activeStageModel.defaultSecondRepLabel}
                        onChange={(e) =>
                          patchStage({ secondRepLabel: e.target.value })
                        }
                        className="h-6 w-44 rounded border border-slate-300 bg-white px-1.5 text-[10px] font-semibold text-slate-700"
                        title="Optional header label override (e.g. GEDI - REPRESENTATIVE or UDENNA REPRESENTATIVE)"
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={saved?.name ?? ''}
                      placeholder={resolved.name || 'Representative name'}
                      onChange={(e) => updateSlot({ name: e.target.value })}
                      className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                    />
                    <input
                      type="date"
                      value={saved?.date ?? ''}
                      onChange={(e) => updateSlot({ date: e.target.value })}
                      className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                    />
                  </div>
                  <SignatureUploadControl
                    label="Signature"
                    value={saved?.signatureUrl}
                    inheritedValue={fallbackSig}
                    emptyHint="Inherits Project Details if unset"
                    defaultSignerName={saved?.name || resolved.name}
                    onChange={(nextUrl) =>
                      updateSlot({ signatureUrl: nextUrl })
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
