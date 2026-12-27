import { useState } from 'react';
import { Camera, CheckCheck, ChevronDown, ChevronRight, ShieldCheck } from 'lucide-react';
import { DSR_HSSE_ITEMS } from '@/entities/project/clientTemplates';
import type {
  DailyLogDocumentationItem,
  DailySiteReportData,
} from '@/entities/project/types';

export function DailyLogDsrSection({
  dsrData,
  onChange,
  documentationItems = [],
  defaultSiteType = 'Greenfield',
  defaultTowerType = '',
  defaultTowerHeight = '',
  defaultLatitude = '',
  defaultLongitude = '',
  defaultPreparedMobile = '',
  defaultPreparedPosition = 'Project Engineer',
}: {
  dsrData: DailySiteReportData;
  onChange: (next: DailySiteReportData) => void;
  documentationItems?: DailyLogDocumentationItem[];
  defaultSiteType?: string;
  defaultTowerType?: string;
  defaultTowerHeight?: string;
  defaultLatitude?: string;
  defaultLongitude?: string;
  defaultPreparedMobile?: string;
  defaultPreparedPosition?: string;
}) {
  const [expanded, setExpanded] = useState(() =>
    Boolean(
      dsrData.comments?.trim() ||
        Object.keys(dsrData.hsseItems ?? {}).length > 0
    )
  );

  const hsseMap = dsrData.hsseItems ?? {};
  const completedCount = DSR_HSSE_ITEMS.filter(
    (d) => hsseMap[d.key]?.status === 'OK' || hsseMap[d.key]?.status === 'Not OK'
  ).length;

  const setHsseItem = (
    key: string,
    patch: { status?: 'OK' | 'Not OK' | ''; remark?: string }
  ) => {
    const prev = hsseMap[key] ?? { status: '', remark: '' };
    onChange({
      ...dsrData,
      hsseItems: {
        ...hsseMap,
        [key]: { ...prev, ...patch },
      },
    });
  };

  const handleMarkAllOk = () => {
    const nextHsse = { ...hsseMap };
    for (const def of DSR_HSSE_ITEMS) {
      nextHsse[def.key] = {
        status: 'OK',
        remark: nextHsse[def.key]?.remark ?? '',
      };
    }
    onChange({ ...dsrData, hsseItems: nextHsse });
  };

  const uploadedPhotos = documentationItems.filter((d) => Boolean(d.photoDataUrl));
  const activeSelectedIds = (dsrData.selectedPhotoIds ?? []).filter((id) =>
    uploadedPhotos.some((p) => p.id === id)
  );
  const usingAutoPhotos = activeSelectedIds.length === 0;

  const toggleDsrPhoto = (photoId: string) => {
    const current = usingAutoPhotos
      ? uploadedPhotos.slice(0, 6).map((p) => p.id)
      : activeSelectedIds;
    const exists = current.includes(photoId);
    let next: string[];
    if (exists) {
      next = current.filter((id) => id !== photoId);
    } else if (current.length < 6) {
      next = [...current, photoId];
    } else {
      next = [...current.slice(0, 5), photoId];
    }
    onChange({
      ...dsrData,
      selectedPhotoIds: next.length > 0 ? next : undefined,
    });
  };

  return (
    <section className="rounded-xl border border-sky-200/90 bg-sky-50/25 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 bg-sky-50/80 hover:bg-sky-100/60 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-sky-700 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-sky-700 shrink-0" />
          )}
          <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Client DSR Fields (8-Item HSSE Compliance, GPS &amp; Comments)
            </div>
            <p className="text-[11px] text-slate-600 truncate">
              Used when printing &ldquo;Client DSR&rdquo; format — {completedCount}/8 HSSE checks filled
            </p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full border border-sky-200 bg-white text-[10.5px] font-bold text-sky-800 tabular-nums shrink-0">
          {completedCount}/8
        </span>
      </button>

      {expanded && (
        <div className="p-3.5 space-y-3 border-t border-sky-200/70 bg-white text-xs">
          {/* Site / GPS / Preparer overrides */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Site Type
              </span>
              <input
                type="text"
                value={dsrData.siteType ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, siteType: e.target.value })
                }
                placeholder={defaultSiteType || 'Greenfield'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Tower Type
              </span>
              <input
                type="text"
                value={dsrData.towerType ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, towerType: e.target.value })
                }
                placeholder={defaultTowerType || 'Guyed Mast'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Tower Height
              </span>
              <input
                type="text"
                value={dsrData.towerHeight ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, towerHeight: e.target.value })
                }
                placeholder={defaultTowerHeight || '60 m'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Latitude
              </span>
              <input
                type="text"
                value={dsrData.latitude ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, latitude: e.target.value })
                }
                placeholder={defaultLatitude || '13.0954'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Longitude
              </span>
              <input
                type="text"
                value={dsrData.longitude ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, longitude: e.target.value })
                }
                placeholder={defaultLongitude || '123.9182'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Mobile No.
              </span>
              <input
                type="text"
                value={dsrData.preparedMobile ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, preparedMobile: e.target.value })
                }
                placeholder={defaultPreparedMobile || '+63 ...'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Preparer Position (DSR Footer)
              </span>
              <input
                type="text"
                value={dsrData.preparedPosition ?? ''}
                onChange={(e) =>
                  onChange({ ...dsrData, preparedPosition: e.target.value })
                }
                placeholder={defaultPreparedPosition || 'Project Engineer'}
                className="w-full h-8 rounded-md border border-slate-300 px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          {/* 8-item HSSE Table */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                DSR HSSE Safety Checklist (8 Client Items)
              </span>
              <button
                type="button"
                onClick={handleMarkAllOk}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark All OK</span>
              </button>
            </div>

            <div className="md:hidden space-y-2">
              {DSR_HSSE_ITEMS.map((def) => {
                const entry = hsseMap[def.key] ?? { status: '', remark: '' };
                return (
                  <div
                    key={def.key}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-slate-800 leading-snug">
                        <span className="font-bold text-slate-400 mr-1.5 tabular-nums">
                          {def.number}.
                        </span>
                        {def.description}
                      </div>
                      <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[10.5px] font-bold shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setHsseItem(def.key, {
                              status: entry.status === 'OK' ? '' : 'OK',
                            })
                          }
                          className={`px-2 py-1 rounded cursor-pointer ${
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
                            setHsseItem(def.key, {
                              status: entry.status === 'Not OK' ? '' : 'Not OK',
                            })
                          }
                          className={`px-2 py-1 rounded cursor-pointer ${
                            entry.status === 'Not OK'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Not OK
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={entry.remark ?? ''}
                      onChange={(e) =>
                        setHsseItem(def.key, { remark: e.target.value })
                      }
                      placeholder="Optional remark"
                      className="w-full h-9 rounded border border-slate-200 bg-white px-2 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold text-slate-600">
                  <tr>
                    <th className="py-1.5 px-2 w-7 text-center">#</th>
                    <th className="py-1.5 px-2">Compliance Item</th>
                    <th className="py-1.5 px-2 w-36 text-center">Status</th>
                    <th className="py-1.5 px-2 w-44">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DSR_HSSE_ITEMS.map((def) => {
                    const entry = hsseMap[def.key] ?? { status: '', remark: '' };
                    return (
                      <tr key={def.key} className="hover:bg-slate-50/70">
                        <td className="py-1.5 px-2 text-center font-bold text-slate-400 tabular-nums">
                          {def.number}
                        </td>
                        <td className="py-1.5 px-2 text-slate-800 leading-snug">
                          {def.description}
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10.5px] font-bold">
                            <button
                              type="button"
                              onClick={() =>
                                setHsseItem(def.key, {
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
                                setHsseItem(def.key, {
                                  status:
                                    entry.status === 'Not OK' ? '' : 'Not OK',
                                })
                              }
                              className={`px-2 py-0.5 rounded cursor-pointer ${
                                entry.status === 'Not OK'
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Not OK
                            </button>
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={entry.remark ?? ''}
                            onChange={(e) =>
                              setHsseItem(def.key, { remark: e.target.value })
                            }
                            placeholder="Optional remark"
                            className="w-full h-7 rounded border border-slate-200 px-2 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <label className="block">
            <span className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-600 mb-1">
              DSR Red Comments Box
            </span>
            <textarea
              rows={2}
              value={dsrData.comments ?? ''}
              onChange={(e) =>
                onChange({ ...dsrData, comments: e.target.value })
              }
              placeholder="Client DSR comments, constraints, or corrective remarks..."
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </label>

          {/* 6-Slot DSR Site Photos Picker */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Camera className="w-3.5 h-3.5 text-sky-600" />
                <span>DSR Site Photos Selection (6 Slots)</span>
              </div>
              {!usingAutoPhotos && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...dsrData, selectedPhotoIds: undefined })
                  }
                  className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                >
                  Reset to first 6 photos
                </button>
              )}
            </div>
            {uploadedPhotos.length === 0 ? (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-2.5 py-2">
                Upload photos in Section 10 (Documentation) below — up to 6 photos will fill the DSR Site Photos grid automatically.
              </p>
            ) : (
              <>
                <p className="text-[11px] text-slate-500">
                  {usingAutoPhotos
                    ? `Auto-including the first ${Math.min(6, uploadedPhotos.length)} uploaded photo(s). Click any photo to customize which 6 appear on Client DSR.`
                    : `${activeSelectedIds.length}/6 slot(s) selected in order for Client DSR.`}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {uploadedPhotos.map((doc) => {
                    const effectiveIds = usingAutoPhotos
                      ? uploadedPhotos.slice(0, 6).map((p) => p.id)
                      : activeSelectedIds;
                    const slotIdx = effectiveIds.indexOf(doc.id);
                    const isPicked = slotIdx !== -1;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDsrPhoto(doc.id)}
                        className={`relative rounded-lg border p-1.5 text-left transition cursor-pointer ${
                          isPicked
                            ? 'border-sky-500 bg-sky-50/60 ring-1 ring-sky-500'
                            : 'border-slate-200 bg-white opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={doc.photoDataUrl}
                          alt={doc.description || doc.photoName || 'Site photo'}
                          className="w-full h-16 object-cover rounded bg-slate-100"
                        />
                        <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                          <span className="truncate font-medium text-slate-700">
                            {doc.description || doc.photoName || 'Photo'}
                          </span>
                          {isPicked && (
                            <span className="shrink-0 px-1 py-0.2 rounded bg-sky-600 text-white font-bold tabular-nums">
                              #{slotIdx + 1}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
