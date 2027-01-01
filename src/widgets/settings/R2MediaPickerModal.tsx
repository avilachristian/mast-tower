import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Image as ImageIcon,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { R2MediaObjectItem } from '@/entities/project/types';
import { apiClient } from '@/shared/api/client';
import { dataUrlToBlob, readAndResizeImageFile } from '@/shared/lib/imageUpload';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { collectAllProjectPhotos } from '@/shared/storage/photoGalleryUtils';

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Categories' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'daily_log', label: 'Daily Logs' },
  { value: 'inspection', label: 'Inspections' },
  { value: 'weekly_report', label: 'Weekly Reports' },
  { value: 'logo', label: 'Logos' },
];

const CATEGORY_LABELS: Record<string, string> = {
  portfolio: 'Portfolio',
  daily_log: 'Daily Log',
  inspection: 'Inspection',
  weekly_report: 'Weekly',
  logo: 'Logo',
};

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface R2MediaPickerModalProps {
  open: boolean;
  mode: 'single' | 'multiple';
  title?: string;
  subtitle?: string;
  projectId?: string;
  projectName?: string;
  initialSelectedUrls?: string[];
  maxSelect?: number;
  isOffline?: boolean;
  onClose: () => void;
  onSelect: (items: R2MediaObjectItem[]) => void;
}

export function R2MediaPickerModal({
  open,
  mode,
  title,
  subtitle,
  projectId,
  projectName,
  initialSelectedUrls = [],
  maxSelect = 24,
  isOffline = false,
  onClose,
  onSelect,
}: R2MediaPickerModalProps) {
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [scope, setScope] = useState<'project' | 'all'>(
    projectId ? 'project' : 'all'
  );
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<R2MediaObjectItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card');
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [customItemsByUrl, setCustomItemsByUrl] = useState<
    Record<string, R2MediaObjectItem>
  >({});

  const projects = useProjectStore((s) => s.projects);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(projectId ? 'project' : 'all');
    setCategory('all');
    setSearch('');
    setSelectedUrls(
      mode === 'single'
        ? initialSelectedUrls.slice(0, 1)
        : Array.from(new Set(initialSelectedUrls)).slice(0, maxSelect)
    );
  }, [open, projectId, mode, initialSelectedUrls, maxSelect]);

  const fetchMedia = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.listAdminMedia({
        projectId: scope === 'project' && projectId ? projectId : undefined,
        category: category !== 'all' ? category : undefined,
        limit: 160,
      });
      setItems(res.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load R2 cloud images right now.'
      );
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [open, scope, projectId, category]);

  useEffect(() => {
    if (!open) return;
    void fetchMedia();
  }, [open, fetchMedia]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const metadataByUrl = useMemo(() => {
    const map = new Map<
      string,
      { description?: string; remarks?: string; date?: string; sourceLabel?: string }
    >();
    for (const rec of projects) {
      for (const p of collectAllProjectPhotos(rec.state)) {
        if (!p.photoDataUrl || map.has(p.photoDataUrl)) continue;
        map.set(p.photoDataUrl, {
          description: p.description,
          remarks: p.remarks,
          date: p.date,
          sourceLabel: p.sourceLabel,
        });
      }
    }
    return map;
  }, [projects]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const meta = metadataByUrl.get(item.url);
      const haystack = [
        item.originalName || '',
        item.projectName || '',
        item.category || '',
        item.objectKey || '',
        meta?.description || '',
        meta?.remarks || '',
        meta?.date || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, search, metadataByUrl]);

  const itemByUrl = useMemo(() => {
    const map: Record<string, R2MediaObjectItem> = { ...customItemsByUrl };
    for (const item of items) {
      map[item.url] = item;
    }
    return map;
  }, [items, customItemsByUrl]);

  const toggleSelect = (item: R2MediaObjectItem) => {
    setCustomItemsByUrl((prev) => ({ ...prev, [item.url]: item }));
    if (mode === 'single') {
      setSelectedUrls([item.url]);
      return;
    }
    setSelectedUrls((prev) => {
      if (prev.includes(item.url)) {
        return prev.filter((u) => u !== item.url);
      }
      if (prev.length >= maxSelect) {
        pushToast({
          tone: 'info',
          title: 'Gallery Limit Reached',
          message: `You can select up to ${maxSelect} gallery photos.`,
        });
        return prev;
      }
      return [...prev, item.url];
    });
  };

  const handleConfirm = () => {
    const resolved: R2MediaObjectItem[] = selectedUrls.map((url) => {
      if (itemByUrl[url]) return itemByUrl[url];
      return {
        objectKey: url.replace(/^\/api\/images\//, ''),
        url,
        projectId: projectId ?? null,
        projectName: projectName ?? null,
        category: 'portfolio',
        contentType: 'image/jpeg',
        sizeBytes: 0,
        originalName: null,
        createdAt: new Date().toISOString(),
      };
    });
    onSelect(resolved);
    onClose();
  };

  const handleUploadNew = async (file: File) => {
    if (isOffline) {
      pushToast({
        tone: 'error',
        title: 'Offline',
        message: 'Connect to cloud to upload photos to R2 storage.',
      });
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await readAndResizeImageFile(file, 1440, 0.84);
      const blob = await dataUrlToBlob(dataUrl);
      const safeName = file.name.replace(/\.[^.]+$/, '') || 'showcase-photo';
      const uploaded = await apiClient.uploadImageToR2({
        blob,
        filename: `${safeName}.jpg`,
        projectId: projectId || 'portfolio',
        category: 'portfolio',
      });
      const newItem: R2MediaObjectItem = {
        objectKey: uploaded.objectKey,
        url: uploaded.url,
        projectId: projectId || 'portfolio',
        projectName: projectName || null,
        category: 'portfolio',
        contentType: 'image/jpeg',
        sizeBytes: uploaded.sizeBytes,
        originalName: `${safeName}.jpg`,
        createdAt: new Date().toISOString(),
      };
      setItems((prev) => [
        newItem,
        ...prev.filter((existing) => existing.url !== newItem.url),
      ]);
      setCustomItemsByUrl((prev) => ({ ...prev, [newItem.url]: newItem }));
      if (mode === 'single') {
        setSelectedUrls([newItem.url]);
      } else {
        setSelectedUrls((prev) =>
          prev.includes(newItem.url)
            ? prev
            : [...prev, newItem.url].slice(0, maxSelect)
        );
      }
      pushToast({
        tone: 'success',
        title: 'Uploaded to R2',
        message: 'Uploaded image to R2 cloud storage.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Upload Failed',
        message:
          err instanceof Error ? err.message : 'Failed to upload image to R2.',
      });
    } finally {
      setUploading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Select from R2 Cloud Storage'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[96vw] xl:max-w-7xl h-[92vh] flex flex-col bg-[#F5F4F0] text-stone-900 border border-stone-300 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-white border-b border-stone-300">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
              <Cloud className="w-3.5 h-3.5 text-stone-700" />
              Cloudflare R2 Media Library
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-stone-950">
              {title ||
                (mode === 'single'
                  ? 'Select Image from R2 Cloud Storage'
                  : 'Select Showcase Gallery Photos from R2 Cloud')}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-stone-600">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-stone-500 hover:text-stone-950 hover:bg-stone-100 transition-colors"
            aria-label="Close R2 media picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Upload Toolbar */}
        <div className="px-5 py-3 bg-white/80 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {projectId && (
              <div className="inline-flex border border-stone-300 bg-white">
                <button
                  type="button"
                  onClick={() => setScope('project')}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    scope === 'project'
                      ? 'bg-stone-950 text-white'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  This Project
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-3 py-1.5 text-xs font-semibold border-l border-stone-300 transition-colors ${
                    scope === 'all'
                      ? 'bg-stone-950 text-white'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  All R2 Cloud Photos
                </button>
              </div>
            )}

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter R2 media by category"
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 focus:outline-none focus:border-stone-900"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search filename or project..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 w-48 sm:w-56 focus:outline-none focus:border-stone-900"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex border border-stone-300 bg-white"
              role="group"
              aria-label="R2 media view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('card')}
                aria-label="Card view"
                title="Card view"
                className={`p-1.5 transition-colors cursor-pointer ${
                  viewMode === 'card'
                    ? 'bg-stone-950 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                title="List view"
                className={`p-1.5 border-l border-stone-300 transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-stone-950 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => void fetchMedia()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-stone-300 bg-white text-stone-700 hover:text-stone-950 hover:border-stone-500 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadNew(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading || isOffline}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-950 text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Upload to R2
            </button>
          </div>
        </div>

        {/* Body Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-stone-500">
              <Loader2 className="w-6 h-6 animate-spin text-stone-800" />
              <p className="text-xs font-medium">
                Loading uploaded images from Cloudflare R2…
              </p>
            </div>
          ) : error ? (
            <div className="py-12 px-6 bg-white border border-stone-300 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-900">
                Could not load R2 cloud media
              </p>
              <p className="text-xs text-stone-600 max-w-md mx-auto">{error}</p>
              <button
                type="button"
                onClick={() => void fetchMedia()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold border border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Try Again
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-14 px-6 bg-white border border-dashed border-stone-300 text-center space-y-3">
              <ImageIcon className="w-8 h-8 text-stone-400 mx-auto" />
              <p className="text-sm font-semibold text-stone-900">
                No R2 cloud images found for this filter
              </p>
              <p className="text-xs text-stone-600 max-w-md mx-auto">
                {scope === 'project'
                  ? 'Try switching to “All R2 Cloud Photos” or upload a new showcase photograph directly to R2.'
                  : 'Upload a photograph to Cloudflare R2 to use it on your project presentation page.'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {scope === 'project' && (
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className="px-3 py-1.5 text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:border-stone-900"
                  >
                    Browse All R2 Photos
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploading || isOffline}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-950 text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload New Photo
                </button>
              </div>
            </div>
          ) : viewMode === 'card' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {filteredItems.map((item) => {
                const selectedIndex = selectedUrls.indexOf(item.url);
                const isSelected = selectedIndex !== -1;
                const meta = metadataByUrl.get(item.url);
                const displayTitle =
                  meta?.description ||
                  item.originalName ||
                  item.objectKey.split('/').pop() ||
                  'Cloud Image';
                return (
                  <button
                    key={item.objectKey}
                    type="button"
                    onClick={() => toggleSelect(item)}
                    onDoubleClick={() => {
                      if (mode === 'single') {
                        onSelect([item]);
                        onClose();
                      }
                    }}
                    className={`group text-left bg-white border transition-all overflow-hidden focus:outline-none flex flex-col ${
                      isSelected
                        ? 'border-stone-950 ring-2 ring-stone-950'
                        : 'border-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <div className="relative aspect-[16/10] bg-stone-200 overflow-hidden w-full">
                      <img
                        src={item.url}
                        alt={displayTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div
                        className={`absolute top-2 right-2 w-6 h-6 flex items-center justify-center border text-[11px] font-bold transition-colors ${
                          isSelected
                            ? 'bg-stone-950 border-stone-950 text-white'
                            : 'bg-white/90 border-stone-300 text-stone-500 group-hover:border-stone-600'
                        }`}
                      >
                        {isSelected ? (
                          mode === 'multiple' ? (
                            selectedIndex + 1
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )
                        ) : null}
                      </div>
                    </div>
                    <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-stone-900 line-clamp-2 leading-snug">
                          {displayTitle}
                        </p>
                        {meta?.remarks && (
                          <p className="text-[11px] text-stone-500 line-clamp-1">
                            {meta.remarks}
                          </p>
                        )}
                        {item.originalName &&
                          meta?.description &&
                          meta.description !== item.originalName && (
                            <p className="text-[10px] font-mono text-stone-400 truncate">
                              {item.originalName}
                            </p>
                          )}
                      </div>
                      <div>
                        <p className="text-[11px] text-stone-500 truncate tabular-nums">
                          {CATEGORY_LABELS[item.category] || item.category}
                          {item.projectName ? ` · ${item.projectName}` : ''}
                        </p>
                        <p className="text-[10px] text-stone-400 tabular-nums">
                          {formatFileSize(item.sizeBytes)}
                          {meta?.date
                            ? ` · ${meta.date}`
                            : item.createdAt
                              ? ` · ${formatShortDate(item.createdAt)}`
                              : ''}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item) => {
                const selectedIndex = selectedUrls.indexOf(item.url);
                const isSelected = selectedIndex !== -1;
                const meta = metadataByUrl.get(item.url);
                const displayTitle =
                  meta?.description ||
                  item.originalName ||
                  item.objectKey.split('/').pop() ||
                  'Cloud Image';
                return (
                  <button
                    key={item.objectKey}
                    type="button"
                    onClick={() => toggleSelect(item)}
                    onDoubleClick={() => {
                      if (mode === 'single') {
                        onSelect([item]);
                        onClose();
                      }
                    }}
                    className={`w-full text-left bg-white border p-2.5 flex items-center gap-3.5 transition-all focus:outline-none ${
                      isSelected
                        ? 'border-stone-950 ring-2 ring-stone-950'
                        : 'border-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <div className="w-24 h-16 sm:w-28 sm:h-20 bg-stone-200 overflow-hidden shrink-0 border border-stone-200">
                      <img
                        src={item.url}
                        alt={displayTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-stone-950 break-words">
                        {displayTitle}
                      </p>
                      {meta?.remarks && (
                        <p className="text-xs text-stone-600 break-words">
                          {meta.remarks}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-500 tabular-nums">
                        <span className="font-semibold text-stone-700">
                          {CATEGORY_LABELS[item.category] || item.category}
                        </span>
                        {item.projectName && <span>{item.projectName}</span>}
                        {meta?.sourceLabel && <span>{meta.sourceLabel}</span>}
                        <span>{formatFileSize(item.sizeBytes)}</span>
                        <span>
                          {meta?.date ||
                            (item.createdAt ? formatShortDate(item.createdAt) : '')}
                        </span>
                        {item.originalName && (
                          <span className="font-mono text-stone-400">
                            {item.originalName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      className={`w-7 h-7 flex items-center justify-center border text-xs font-bold shrink-0 ${
                        isSelected
                          ? 'bg-stone-950 border-stone-950 text-white'
                          : 'bg-white border-stone-300 text-stone-400'
                      }`}
                    >
                      {isSelected ? (
                        mode === 'multiple' ? (
                          selectedIndex + 1
                        ) : (
                          <Check className="w-4 h-4" />
                        )
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-stone-300 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-stone-600 tabular-nums">
            {mode === 'single' ? (
              selectedUrls.length > 0 ? (
                <span className="font-semibold text-stone-900">
                  1 image selected
                </span>
              ) : (
                'Click an image to select it'
              )
            ) : (
              <>
                <span className="font-semibold text-stone-900">
                  {selectedUrls.length}
                </span>{' '}
                of {maxSelect} selected
                {selectedUrls.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedUrls([])}
                    className="ml-3 underline text-stone-500 hover:text-stone-900"
                  >
                    Clear selection
                  </button>
                )}
              </>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold border border-stone-300 bg-white text-stone-700 hover:text-stone-950 hover:border-stone-500"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={mode === 'single' && selectedUrls.length === 0}
              onClick={handleConfirm}
              className="px-4 py-2 text-xs font-semibold bg-stone-950 text-white hover:bg-stone-800 disabled:opacity-40"
            >
              {mode === 'single'
                ? 'Use Selected Image'
                : `Apply ${selectedUrls.length} Photo${selectedUrls.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
