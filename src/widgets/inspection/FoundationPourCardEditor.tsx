import { CheckCheck, ClipboardCheck, ImagePlus, Trash2 } from 'lucide-react';
import {
  ALL_POUR_CARD_ITEMS,
  POUR_CARD_CONCRETING_ITEMS,
  POUR_CARD_STAGE1_ITEMS,
  resolveFoundationPourCardModel,
  type PourCardChecklistDefinition,
} from '@/entities/project/clientTemplates';
import type {
  FoundationPourCardData,
  FoundationRecord,
  MastProjectState,
  PourCardChecklistItemEntry,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import { ClientRepresentativeSignoffsEditor } from './ClientRepresentativeSignoffsEditor';

export function FoundationPourCardEditor({
  project,
  foundation,
}: {
  project: MastProjectState;
  foundation: FoundationRecord;
}) {
  const updateFoundationPourCard = useProjectStore(
    (s) => s.updateFoundationPourCard
  );
  const activeProjectId = useProjectStore((s) => s.activeProjectId);

  const pc: FoundationPourCardData = foundation.pourCard ?? {};
  const model = resolveFoundationPourCardModel(project, foundation);
  const itemsMap = pc.items ?? {};

  const updateItem = (
    key: string,
    patch: Partial<PourCardChecklistItemEntry>
  ) => {
    const prev = itemsMap[key] ?? {};
    updateFoundationPourCard(foundation.id, {
      items: {
        ...itemsMap,
        [key]: { ...prev, ...patch },
      },
    });
  };

  const handleMarkGroupOk = (defs: readonly PourCardChecklistDefinition[]) => {
    const nextItems = { ...itemsMap };
    for (const def of defs) {
      nextItems[def.key] = {
        ...(nextItems[def.key] ?? {}),
        status: 'OK',
      };
    }
    updateFoundationPourCard(foundation.id, { items: nextItems });
  };

  const okCount = ALL_POUR_CARD_ITEMS.filter(
    (d) => itemsMap[d.key]?.status === 'OK'
  ).length;

  const renderSection = (
    title: string,
    defs: readonly PourCardChecklistDefinition[]
  ) => (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-sky-600" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            {title}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => handleMarkGroupOk(defs)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          <span>Mark Section OK</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold text-slate-600">
            <tr>
              <th className="py-2 px-3 min-w-[230px]">
                Item / Description of work
              </th>
              <th className="py-2 px-2 w-28 text-center">Status</th>
              <th className="py-2 px-2 min-w-[180px]">
                Corrective action / Note
              </th>
              <th className="py-2 px-2 w-32">Date Cleared</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {defs.map((def) => {
              const entry = itemsMap[def.key] ?? {};
              return (
                <tr key={def.key} className="hover:bg-slate-50/60 align-top">
                  <td className="py-2 px-3 font-medium text-slate-800 leading-snug">
                    <div>{def.description}</div>
                    {def.key === 'pc_slump_test' && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {pc.slumpPhotoDataUrl ? (
                          <div className="inline-flex items-center gap-2 rounded border border-slate-200 bg-slate-50 p-1">
                            <img
                              src={pc.slumpPhotoDataUrl}
                              alt="Slump test"
                              className="h-10 w-10 object-cover rounded"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateFoundationPourCard(foundation.id, {
                                  slumpPhotoDataUrl: undefined,
                                  slumpPhotoName: undefined,
                                })
                              }
                              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                              aria-label="Remove slump photo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : null}
                        <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[10.5px] font-semibold text-sky-800 cursor-pointer">
                          <ImagePlus className="w-3 h-3" />
                          <span>
                            {pc.slumpPhotoDataUrl
                              ? 'Replace Slump Photo'
                              : 'Attach Slump Photo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const uploaded = await uploadOrStageProjectImage({
                                file,
                                projectId: activeProjectId,
                                category: 'inspection',
                              });
                              if (uploaded) {
                                updateFoundationPourCard(foundation.id, {
                                  slumpPhotoDataUrl: uploaded.url,
                                  slumpPhotoName: uploaded.name,
                                });
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10.5px] font-bold">
                      <button
                        type="button"
                        onClick={() =>
                          updateItem(def.key, {
                            status: entry.status === 'OK' ? '' : 'OK',
                          })
                        }
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          entry.status === 'OK'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateItem(def.key, {
                            status: entry.status === 'NOK' ? '' : 'NOK',
                          })
                        }
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          entry.status === 'NOK'
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        NOK
                      </button>
                    </div>
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      value={entry.correctiveAction ?? ''}
                      onChange={(e) =>
                        updateItem(def.key, { correctiveAction: e.target.value })
                      }
                      placeholder={
                        def.key === 'pc_cement_bags'
                          ? `${foundation.actualCementBagsUsed || ''} bags`
                          : 'Action / grade / note'
                      }
                      className="w-full h-8 rounded border border-slate-200 px-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="date"
                      value={entry.dateCleared ?? ''}
                      onChange={(e) =>
                        updateItem(def.key, { dateCleared: e.target.value })
                      }
                      className="w-full h-8 rounded border border-slate-200 px-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="p-3 sm:p-4 max-w-6xl w-full mx-auto space-y-4">
      {/* Header Metadata Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Foundation Checklist &amp; Pour Card — {foundation.id}
            </h2>
            <p className="text-[11px] text-slate-500">
              {okCount}/18 checklist items marked OK · Fields default from Project Details &amp; Footing Data unless overridden
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
            {okCount}/18 OK
          </span>
        </div>

        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Pour / Inspection Date
            </span>
            <input
              type="date"
              value={pc.date ?? model.date}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, { date: e.target.value })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Region
            </span>
            <input
              type="text"
              value={pc.region ?? ''}
              placeholder={model.region || 'Project region'}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  region: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Latitude
            </span>
            <input
              type="text"
              value={pc.latitude ?? ''}
              placeholder={model.latitude || '13.0954'}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  latitude: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Longitude
            </span>
            <input
              type="text"
              value={pc.longitude ?? ''}
              placeholder={model.longitude || '123.9182'}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  longitude: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="sm:col-span-2 block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Site Address Override
            </span>
            <input
              type="text"
              value={pc.siteAddress ?? ''}
              placeholder={model.siteAddress}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  siteAddress: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Contractor Override
            </span>
            <input
              type="text"
              value={pc.contractor ?? ''}
              placeholder={model.contractor}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  contractor: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
              Tower Type Override
            </span>
            <input
              type="text"
              value={pc.towerType ?? ''}
              placeholder={model.towerType || 'Guyed Mast'}
              onChange={(e) =>
                updateFoundationPourCard(foundation.id, {
                  towerType: e.target.value,
                })
              }
              className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs"
            />
          </label>
        </div>
      </div>

      {renderSection(
        '1st Stage Inspection - Before Raft / Footing Concreting',
        POUR_CARD_STAGE1_ITEMS
      )}
      {renderSection('Concreting Raft / Footing', POUR_CARD_CONCRETING_ITEMS)}

      <ClientRepresentativeSignoffsEditor
        project={project}
        submittedBy={pc.submittedBy}
        checkedBy={pc.checkedBy}
        verifiedBy={pc.verifiedBy}
        resolvedDefaults={{
          submittedBy: model.submittedBy,
          checkedBy: model.checkedBy,
          verifiedBy: model.verifiedBy,
        }}
        onChangeRole={(role, patch) =>
          updateFoundationPourCard(foundation.id, { [role]: patch })
        }
      />
    </div>
  );
}
