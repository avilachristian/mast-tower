import { Plus, Trash2 } from 'lucide-react';
import {
  COMPLETION_ANNEX_SLOTS,
  COMPLETION_REPORT_ITEMS,
  resolveCompletionCertificateModel,
  resolveCompletionReportModel,
  resolvePatReportModel,
  resolvePunchlistReportModel,
} from '@/entities/project/clientCloseout';
import type {
  CertificatePhotoKey,
  ClientCloseoutReportsData,
  CompletionAnnexPhotoKey,
  CompletionChecklistEntry,
  MastProjectState,
  PatOutcome,
  PunchlistPhotoItem,
  RebarPhotoSlotEntry,
} from '@/entities/project/types';
import { ClientRepresentativeSignoffsEditor } from '@/widgets/inspection/ClientRepresentativeSignoffsEditor';
import { CloseoutPhotoSlotCard } from './CloseoutPhotoSlotCard';

type PickPhotoFn = (
  title: string,
  apply: (picked: {
    photoDataUrl?: string;
    photoName?: string;
    description?: string;
  }) => void
) => void;

export function PunchlistEditor({
  project,
  onPatch,
  onPickPhoto,
}: {
  project: MastProjectState;
  onPatch: (
    updater: (
      prev: NonNullable<ClientCloseoutReportsData['punchlist']>
    ) => NonNullable<ClientCloseoutReportsData['punchlist']>
  ) => void;
  onPickPhoto: PickPhotoFn;
}) {
  const pl = project.clientCloseout?.punchlist ?? {};
  const model = resolvePunchlistReportModel(project);
  const items = pl.items ?? [];

  const handleAddItem = () => {
    const newItem: PunchlistPhotoItem = {
      id: `punch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      beforeComment: '',
      afterComment: '',
    };
    onPatch((prev) => ({ ...prev, items: [...(prev.items ?? []), newItem] }));
  };

  const updateItem = (id: string, patch: Partial<PunchlistPhotoItem>) => {
    onPatch((prev) => ({
      ...prev,
      items: (prev.items ?? []).map((it) =>
        it.id === id ? { ...it, ...patch } : it
      ),
    }));
  };

  const removeItem = (id: string) => {
    onPatch((prev) => ({
      ...prev,
      items: (prev.items ?? []).filter((it) => it.id !== id),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5 text-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Site Header Metadata (Inherits Project Details Unless Overridden)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Region
            </span>
            <input
              type="text"
              value={pl.region ?? ''}
              placeholder={model.region || 'Region V'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, region: e.target.value }))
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
              value={pl.siteAddress ?? ''}
              placeholder={model.siteAddress || 'Site Address'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, siteAddress: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Latitude
            </span>
            <input
              type="text"
              value={pl.latitude ?? ''}
              placeholder={model.latitude || '13.99'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, latitude: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Longitude
            </span>
            <input
              type="text"
              value={pl.longitude ?? ''}
              placeholder={model.longitude || '122.68'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, longitude: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Punch List Before / After Photo Pairs ({items.length} item{items.length === 1 ? '' : 's'} · {model.pages.length} print page{model.pages.length === 1 ? '' : 's'})
            </h3>
            <p className="text-[11px] text-slate-500">
              Each page displays 4 Before / After pairs matching Punchlist clearing form.pdf
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddItem}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Punchlist Item</span>
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
              No punchlist items added yet. Click <strong>Add Punchlist Item</strong> above to record a defect photo and rectified photo pair.
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    Punchlist Item #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove punchlist item ${idx + 1}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <CloseoutPhotoSlotCard
                      label="BEFORE (Defect Photo)"
                      accentClass="text-[#c00000]"
                      photoDataUrl={item.beforePhotoDataUrl}
                      emptyLabel="Insert DEFECT PHOTO only"
                      onUpload={(next) =>
                        updateItem(item.id, {
                          beforePhotoDataUrl: next.photoDataUrl,
                          beforePhotoName: next.photoName,
                        })
                      }
                      onClear={() =>
                        updateItem(item.id, {
                          beforePhotoDataUrl: undefined,
                          beforePhotoName: undefined,
                        })
                      }
                      onPickExisting={() =>
                        onPickPhoto(`Pick BEFORE photo for Item #${idx + 1}`, (p) =>
                          updateItem(item.id, {
                            beforePhotoDataUrl: p.photoDataUrl,
                            beforePhotoName: p.photoName,
                            beforeComment:
                              item.beforeComment || p.description || '',
                          })
                        )
                      }
                    />
                    <input
                      type="text"
                      value={item.beforeComment ?? ''}
                      onChange={(e) =>
                        updateItem(item.id, { beforeComment: e.target.value })
                      }
                      placeholder="Defect comment (e.g. Insufficient drainage canal)"
                      className="w-full h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <CloseoutPhotoSlotCard
                      label="AFTER (After Rectification)"
                      accentClass="text-sky-700"
                      photoDataUrl={item.afterPhotoDataUrl}
                      emptyLabel="Insert PHOTO AFTER Rectification"
                      onUpload={(next) =>
                        updateItem(item.id, {
                          afterPhotoDataUrl: next.photoDataUrl,
                          afterPhotoName: next.photoName,
                        })
                      }
                      onClear={() =>
                        updateItem(item.id, {
                          afterPhotoDataUrl: undefined,
                          afterPhotoName: undefined,
                        })
                      }
                      onPickExisting={() =>
                        onPickPhoto(`Pick AFTER photo for Item #${idx + 1}`, (p) =>
                          updateItem(item.id, {
                            afterPhotoDataUrl: p.photoDataUrl,
                            afterPhotoName: p.photoName,
                            afterComment:
                              item.afterComment || p.description || '',
                          })
                        )
                      }
                    />
                    <input
                      type="text"
                      value={item.afterComment ?? ''}
                      onChange={(e) =>
                        updateItem(item.id, { afterComment: e.target.value })
                      }
                      placeholder="Rectification comment (e.g. Added 2 canals & improved existing)"
                      className="w-full h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={pl.submittedBy}
        checkedBy={pl.checkedBy}
        verifiedBy={pl.verifiedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: model.verifiedBy,
        }}
        onChangeRole={(role, patch) =>
          onPatch((prev) => ({ ...prev, [role]: patch }))
        }
      />
    </div>
  );
}

export function CompletionReportEditor({
  project,
  onPatch,
  onPickPhoto,
}: {
  project: MastProjectState;
  onPatch: (
    updater: (
      prev: NonNullable<ClientCloseoutReportsData['completionReport']>
    ) => NonNullable<ClientCloseoutReportsData['completionReport']>
  ) => void;
  onPickPhoto: PickPhotoFn;
}) {
  const cr = project.clientCloseout?.completionReport ?? {};
  const model = resolveCompletionReportModel(project);

  const updateItem = (
    key: string,
    patch: Partial<CompletionChecklistEntry>
  ) => {
    onPatch((prev) => {
      const items = { ...(prev.items ?? {}) };
      items[key] = { ...(items[key] ?? {}), ...patch };
      return { ...prev, items };
    });
  };

  const setAnnexPhoto = (
    slotKey: CompletionAnnexPhotoKey,
    entry: RebarPhotoSlotEntry | undefined
  ) => {
    onPatch((prev) => ({
      ...prev,
      annexPhotos: { ...(prev.annexPhotos ?? {}), [slotKey]: entry },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Project Name Override
            </span>
            <input
              type="text"
              value={cr.projectName ?? ''}
              placeholder={model.projectName}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, projectName: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Region
            </span>
            <input
              type="text"
              value={cr.region ?? ''}
              placeholder={model.region || 'Project region'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, region: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Report Date
            </span>
            <input
              type="date"
              value={cr.date ?? model.date}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, date: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Completion Documentation Checklist (5 Items)
          </h3>
          <button
            type="button"
            onClick={() => {
              const nextItems: Record<string, CompletionChecklistEntry> = {
                ...(cr.items ?? {}),
              };
              for (const def of COMPLETION_REPORT_ITEMS) {
                nextItems[def.key] = {
                  ...(nextItems[def.key] ?? {}),
                  status: 'done',
                };
              }
              onPatch((prev) => ({ ...prev, items: nextItems }));
            }}
            className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 cursor-pointer"
          >
            Mark All Done
          </button>
        </div>

        <div className="divide-y divide-slate-100 p-3 space-y-2 text-xs">
          {model.items.map((item) => (
            <div
              key={item.key}
              className="pt-2 first:pt-0 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center"
            >
              <div className="lg:col-span-5 font-semibold text-slate-800">
                <span className="text-slate-400 mr-1.5 tabular-nums">
                  {item.number}.
                </span>
                {item.description}
              </div>
              <div className="lg:col-span-4 flex flex-wrap gap-1">
                {(
                  [
                    { id: 'done' as const, label: 'Done', cls: 'bg-emerald-600 text-white border-emerald-600' },
                    { id: 'ongoing' as const, label: 'Ongoing', cls: 'bg-sky-600 text-white border-sky-600' },
                    { id: 'uninvolved' as const, label: 'Uninvolved', cls: 'bg-slate-700 text-white border-slate-700' },
                  ] as const
                ).map((opt) => {
                  const active = item.status === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateItem(item.key, {
                          status: active ? '' : opt.id,
                        })
                      }
                      className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? opt.cls
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <div className="lg:col-span-3">
                <input
                  type="text"
                  value={item.remark}
                  onChange={(e) =>
                    updateItem(item.key, { remark: e.target.value })
                  }
                  placeholder="Remark..."
                  className="w-full h-8 rounded border border-slate-300 px-2 text-xs"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100">
          <label className="block text-xs">
            <span className="block text-[10.5px] font-bold uppercase text-slate-600 mb-1">
              Issue Records
            </span>
            <textarea
              rows={3}
              value={cr.issueRecords ?? ''}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, issueRecords: e.target.value }))
              }
              placeholder="Document any open issues, deviations, or closeout notes (or leave blank if none)..."
              className="w-full rounded-lg border border-slate-300 p-2 text-xs"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
          Annex 1 (Photos of Completed Site — 8 Stages)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {COMPLETION_ANNEX_SLOTS.map((slot) => {
            const entry = cr.annexPhotos?.[slot.key];
            return (
              <CloseoutPhotoSlotCard
                key={slot.key}
                label={slot.label}
                badge="Annex 1"
                photoDataUrl={entry?.photoDataUrl}
                onUpload={(next) => setAnnexPhoto(slot.key, next)}
                onClear={() => setAnnexPhoto(slot.key, undefined)}
                onPickExisting={() =>
                  onPickPhoto(`Pick Photo for ${slot.label}`, (p) =>
                    setAnnexPhoto(slot.key, p)
                  )
                }
              />
            );
          })}
        </div>
      </div>

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={cr.submittedBy}
        checkedBy={cr.checkedBy}
        verifiedBy={cr.verifiedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: model.verifiedBy,
        }}
        onChangeRole={(role, patch) =>
          onPatch((prev) => ({ ...prev, [role]: patch }))
        }
      />
    </div>
  );
}

export function CompletionCertificateEditor({
  project,
  onPatch,
  onPickPhoto,
}: {
  project: MastProjectState;
  onPatch: (
    updater: (
      prev: NonNullable<ClientCloseoutReportsData['completionCertificate']>
    ) => NonNullable<ClientCloseoutReportsData['completionCertificate']>
  ) => void;
  onPickPhoto: PickPhotoFn;
}) {
  const cert = project.clientCloseout?.completionCertificate ?? {};
  const model = resolveCompletionCertificateModel(project);

  const setPhoto = (
    key: CertificatePhotoKey,
    entry: RebarPhotoSlotEntry | undefined
  ) => {
    onPatch((prev) => ({
      ...prev,
      photos: { ...(prev.photos ?? {}), [key]: entry },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5 text-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Certificate Metadata (Auto-Filled from Project Details)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Project Name
            </span>
            <input
              type="text"
              value={cert.projectName ?? ''}
              placeholder={model.projectName}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, projectName: e.target.value }))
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
              value={cert.towerType ?? ''}
              placeholder={model.towerType || 'Guyed Mast'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, towerType: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Tower Height
            </span>
            <input
              type="text"
              value={cert.towerHeight ?? ''}
              placeholder={model.towerHeight || '120 m'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, towerHeight: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Date Issued
            </span>
            <input
              type="date"
              value={cert.dateIssued ?? model.dateIssued}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, dateIssued: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Latitude
            </span>
            <input
              type="text"
              value={cert.latitude ?? ''}
              placeholder={model.latitude || '13.0954'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, latitude: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Longitude
            </span>
            <input
              type="text"
              value={cert.longitude ?? ''}
              placeholder={model.longitude || '123.9182'}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, longitude: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
          Attached Site Photos (4 Views)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {model.photos.map((slot) => (
            <div key={slot.key} className="space-y-1.5">
              <input
                type="text"
                aria-label={`Label for ${slot.key}`}
                value={cert.photoLabels?.[slot.key] ?? ''}
                placeholder={slot.label}
                onChange={(e) =>
                  onPatch((prev) => ({
                    ...prev,
                    photoLabels: {
                      ...(prev.photoLabels ?? {}),
                      [slot.key]: e.target.value,
                    },
                  }))
                }
                className="w-full h-7 rounded border border-slate-300 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700"
              />
              <CloseoutPhotoSlotCard
                label={slot.label}
                photoDataUrl={slot.entry?.photoDataUrl}
                onUpload={(next) => setPhoto(slot.key, next)}
                onClear={() => setPhoto(slot.key, undefined)}
                onPickExisting={() =>
                  onPickPhoto(`Pick Photo for ${slot.label}`, (p) =>
                    setPhoto(slot.key, p)
                  )
                }
              />
            </div>
          ))}
        </div>
      </div>

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={cert.submittedBy}
        checkedBy={cert.checkedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: { name: '', position: '', signatureUrl: '', date: '' },
        }}
        showVerified={false}
        onChangeRole={(role, patch) =>
          onPatch((prev) => ({ ...prev, [role]: patch }))
        }
      />
    </div>
  );
}

export function PatEditor({
  project,
  onPatch,
}: {
  project: MastProjectState;
  onPatch: (
    updater: (
      prev: NonNullable<ClientCloseoutReportsData['pat']>
    ) => NonNullable<ClientCloseoutReportsData['pat']>
  ) => void;
}) {
  const pat = project.clientCloseout?.pat ?? {};
  const model = resolvePatReportModel(project);

  const outcomes: Array<{ id: PatOutcome; title: string; subtitle: string }> = [
    {
      id: 'accepted_no_defects',
      title: 'Work is ACCEPTED with no punch list problems or defects.',
      subtitle: 'All civil works completed cleanly with zero open items.',
    },
    {
      id: 'accepted_with_punchlist',
      title: 'Work is ACCEPTED with non-service affecting defects',
      subtitle: 'Punch List items attached (enter number of pages below).',
    },
    {
      id: 'rejected',
      title: 'Work is REJECTED, due to service affecting defects',
      subtitle: 'See attached deficiency list (enter number of pages below).',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Project Name
            </span>
            <input
              type="text"
              value={pat.projectName ?? ''}
              placeholder={model.projectName}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, projectName: e.target.value }))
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
              value={pat.siteAddress ?? ''}
              placeholder={model.siteAddress}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, siteAddress: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              PAT Date
            </span>
            <input
              type="date"
              value={pat.patDate ?? model.patDate}
              onChange={(e) =>
                onPatch((prev) => ({ ...prev, patDate: e.target.value }))
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
            />
          </label>
        </div>

        <label className="block">
          <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
            Work Description
          </span>
          <textarea
            rows={2}
            value={pat.workDescription ?? ''}
            onChange={(e) =>
              onPatch((prev) => ({ ...prev, workDescription: e.target.value }))
            }
            placeholder="e.g. Site preparation, tower foundation excavation, concreting, backfill & perimeter fencing works"
            className="w-full rounded-md border border-slate-300 p-2 text-xs"
          />
        </label>

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Preliminary Acceptance Test Outcome
          </div>
          <div className="space-y-2">
            {outcomes.map((opt) => {
              const active = pat.outcome === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onPatch((prev) => ({
                      ...prev,
                      outcome: active ? '' : opt.id,
                    }))
                  }
                  className={`w-full text-left rounded-lg border p-3 transition cursor-pointer flex items-start justify-between gap-3 ${
                    active
                      ? 'border-sky-600 bg-sky-50/70 ring-1 ring-sky-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900 text-xs">
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {opt.subtitle}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded border flex items-center justify-center text-xs font-bold shrink-0 ${
                      active
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-white border-slate-400 text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Punch List Attached (No. of Pages)
              </span>
              <input
                type="text"
                value={pat.punchListPages ?? ''}
                placeholder={model.punchListPages || 'e.g. 1'}
                onChange={(e) =>
                  onPatch((prev) => ({
                    ...prev,
                    punchListPages: e.target.value,
                  }))
                }
                className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Deficiency List (No. of Pages)
              </span>
              <input
                type="text"
                value={pat.deficiencyListPages ?? ''}
                placeholder="e.g. 1"
                onChange={(e) =>
                  onPatch((prev) => ({
                    ...prev,
                    deficiencyListPages: e.target.value,
                  }))
                }
                className="w-full h-8 rounded-md border border-slate-300 px-2.5 text-xs"
              />
            </label>
          </div>
        </div>
      </div>

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={pat.submittedBy}
        checkedBy={pat.checkedBy}
        verifiedBy={pat.verifiedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: model.verifiedBy,
        }}
        onChangeRole={(role, patch) =>
          onPatch((prev) => ({ ...prev, [role]: patch }))
        }
      />
    </div>
  );
}
