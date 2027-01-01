import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, Search, X } from 'lucide-react';
import type { MastProjectState } from '@/entities/project/types';
import { collectAllProjectPhotos, type PhotoSourceKind } from '@/shared/storage/photoGalleryUtils';

export function ProjectPhotoPickerModal({
  open,
  project,
  title = 'Pick from Existing Project Photos',
  onSelect,
  onClose,
}: {
  open: boolean;
  project: MastProjectState;
  title?: string;
  onSelect: (picked: {
    photoDataUrl: string;
    photoName?: string;
    description?: string;
    remarks?: string;
    date?: string;
    location?: string;
    sharedPhotoId?: string;
    source?: PhotoSourceKind;
  }) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const allPhotos = useMemo(() => collectAllProjectPhotos(project), [project]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPhotos;
    return allPhotos.filter(
      (p) =>
        p.description.toLowerCase().includes(q) ||
        p.sourceLabel.toLowerCase().includes(q) ||
        (p.photoName ?? '').toLowerCase().includes(q) ||
        (p.foundationId ?? '').toLowerCase().includes(q)
    );
  }, [allPhotos, query]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {title}
              </h3>
              <p className="text-[11px] text-slate-500">
                {allPhotos.length} photo{allPhotos.length === 1 ? '' : 's'} already captured across logs &amp; inspections
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo picker"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-100 bg-white shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by stage, pad ID, daily log, or caption..."
              className="w-full h-9 rounded-lg border border-slate-300 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {allPhotos.length === 0
                ? 'No photos have been uploaded in Daily Logs or Inspections yet. Upload a photo directly on any slot.'
                : 'No project photos match your search filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect({
                      photoDataUrl: item.photoDataUrl,
                      photoName: item.photoName,
                      description: item.description,
                      remarks: item.remarks,
                      date: item.date,
                      location: item.location || item.foundationId,
                      sharedPhotoId: item.sharedPhotoId,
                      source: item.source,
                    });
                    onClose();
                  }}
                  className="group text-left rounded-xl border border-slate-200 hover:border-sky-500 bg-white overflow-hidden transition cursor-pointer flex flex-col"
                >
                  <div className="relative h-28 bg-slate-100 flex items-center justify-center overflow-hidden">
                    <img
                      src={item.photoDataUrl}
                      alt={item.description}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 bg-sky-900/35 flex items-center justify-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-sky-800 text-[11px] font-bold shadow">
                        <Check className="w-3 h-3" />
                        Select
                      </span>
                    </span>
                  </div>
                  <div className="p-2 space-y-0.5 text-[10.5px]">
                    <div className="font-bold text-slate-900 truncate">
                      {item.sourceLabel}
                    </div>
                    <div className="text-slate-500 truncate">
                      {item.description}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
