import { FolderOpen, ImagePlus, Trash2 } from 'lucide-react';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';

/**
 * Shared closeout photo input slot supporting direct upload, removal, and
 * 1-click reuse of existing project photos via ProjectPhotoPickerModal.
 */
export function CloseoutPhotoSlotCard({
  label,
  badge,
  accentClass = 'text-slate-700',
  photoDataUrl,
  emptyLabel = 'No photo attached',
  onUpload,
  onClear,
  onPickExisting,
}: {
  label: string;
  badge?: string;
  accentClass?: string;
  photoDataUrl?: string;
  emptyLabel?: string;
  onUpload: (next: { photoDataUrl: string; photoName: string }) => void;
  onClear: () => void;
  onPickExisting: () => void;
}) {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: activeProjectId,
      category: 'inspection',
    });
    if (uploaded) {
      onUpload({ photoDataUrl: uploaded.url, photoName: uploaded.name });
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 flex flex-col justify-between gap-2 text-xs">
      <div className="flex items-start justify-between gap-1.5">
        <span className={`text-[11px] font-bold leading-snug ${accentClass}`}>
          {label}
        </span>
        {badge && (
          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9.5px] font-semibold text-slate-500 shrink-0">
            {badge}
          </span>
        )}
      </div>

      {photoDataUrl ? (
        <div className="space-y-1.5">
          <img
            src={photoDataUrl}
            alt={label}
            className="w-full h-32 object-contain rounded bg-white border border-slate-200"
          />
          <div className="flex items-center gap-1">
            <label className="flex-1 h-8 inline-flex items-center justify-center gap-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[10.5px] font-semibold text-slate-700 cursor-pointer">
              <ImagePlus className="w-3 h-3 text-sky-600" />
              <span>Replace</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onPickExisting}
              title="Pick from existing project photos"
              className="h-8 px-2 inline-flex items-center justify-center rounded border border-slate-300 bg-white hover:bg-sky-50 text-[10.5px] font-semibold text-sky-700 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClear}
              aria-label={`Remove ${label} photo`}
              className="h-8 w-8 inline-flex items-center justify-center rounded border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="h-32 rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center gap-1.5 p-2 text-center">
          <span className="text-[10.5px] text-slate-400">{emptyLabel}</span>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <label className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-semibold text-sky-800 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Upload</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onPickExisting}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>Pick</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
