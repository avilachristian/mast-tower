import { useRef } from 'react';
import { Camera, ImagePlus, Plus, Trash2 } from 'lucide-react';
import type { SafetyReportPhotoItem } from '@/entities/project/types';
import { createEmptySafetyPhoto } from '@/entities/project/safetyReports';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';

export function SafetyPhotosEditor({
  projectId,
  photos,
  showPhotosOnPrint,
  onChangePhotos,
  onToggleShowOnPrint,
  defaultDate,
  hint = 'Optional site safety photos (hazard evidence, PPE check, toolbox briefing, or corrective actions). Leave empty if no photos are needed.',
}: {
  projectId: string;
  photos: SafetyReportPhotoItem[];
  showPhotosOnPrint: boolean;
  onChangePhotos: (next: SafetyReportPhotoItem[]) => void;
  onToggleShowOnPrint: (next: boolean) => void;
  defaultDate?: string;
  hint?: string;
}) {
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;

  const commitPhotos = (next: SafetyReportPhotoItem[]) => {
    photosRef.current = next;
    onChangePhotos(next);
  };

  const handleAdd = () => {
    commitPhotos([...photosRef.current, createEmptySafetyPhoto(defaultDate)]);
  };

  const handleUpdate = (id: string, patch: Partial<SafetyReportPhotoItem>) => {
    commitPhotos(
      photosRef.current.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  };

  const handleRemove = (id: string) => {
    commitPhotos(photosRef.current.filter((p) => p.id !== id));
  };

  const handleUpload = async (id: string, file?: File | null) => {
    if (!file) return;
    const capturedProjectId = projectId;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: capturedProjectId,
      category: 'safety_report',
    });
    if (!uploaded || projectIdRef.current !== capturedProjectId) return;
    handleUpdate(id, {
      photoDataUrl: uploaded.url,
      photoName: uploaded.name,
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-emerald-600" />
            Optional Photo Documentation ({photos.length})
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPhotosOnPrint}
              onChange={(e) => onToggleShowOnPrint(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Include photos on Print / PDF
          </label>

          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Photo Slot
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
          No photos attached. Images are optional — click{' '}
          <span className="font-semibold text-slate-700">Add Photo Slot</span>{' '}
          only when visual evidence is needed for this report.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">
                  Photo #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(photo.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>

              {photo.photoDataUrl ? (
                <div className="relative rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <img
                    src={photo.photoDataUrl}
                    alt={photo.caption || `Safety photo ${idx + 1}`}
                    className="w-full h-44 object-cover"
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px]">
                    <span className="truncate text-slate-600">
                      {photo.photoName || 'Attached image'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer">
                        Replace
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleUpload(photo.id, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdate(photo.id, {
                            photoDataUrl: undefined,
                            photoName: undefined,
                          })
                        }
                        className="text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label className="h-28 rounded-lg border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-emerald-700 cursor-pointer transition-colors">
                  <ImagePlus className="w-5 h-5" />
                  <span className="text-xs font-semibold">
                    Upload Photo (Optional)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    JPG, PNG, or WebP
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUpload(photo.id, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  value={photo.caption}
                  onChange={(e) =>
                    handleUpdate(photo.id, { caption: e.target.value })
                  }
                  placeholder="Caption / finding description..."
                  className="sm:col-span-2 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={photo.location ?? ''}
                  onChange={(e) =>
                    handleUpdate(photo.id, { location: e.target.value })
                  }
                  placeholder="Area / location..."
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={photo.date ?? ''}
                  onChange={(e) =>
                    handleUpdate(photo.id, { date: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={photo.remarks ?? ''}
                  onChange={(e) =>
                    handleUpdate(photo.id, { remarks: e.target.value })
                  }
                  placeholder="Optional remarks (leave blank to omit)..."
                  className="sm:col-span-2 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
