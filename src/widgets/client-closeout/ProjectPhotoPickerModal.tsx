import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Camera,
  Check,
  Cloud,
  HardDrive,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  findCachedR2UrlForDriveFile,
  isDateWithinWeeklyReport,
  isDriveProjectImageFile,
  resolveDriveFilePhotoDate,
} from '@/entities/project/documentationPhotoLink';
import { resolveProjectFileStreamUrl } from '@/entities/project/projectFiles';
import type { MastProjectState } from '@/entities/project/types';
import { importDriveImageToR2 } from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import {
  collectAllProjectPhotos,
  type PhotoSourceKind,
} from '@/shared/storage/photoGalleryUtils';

export type PickerPhotoSourceKind = PhotoSourceKind | 'google_drive';

export interface PickedProjectPhoto {
  photoDataUrl: string;
  photoName?: string;
  description?: string;
  remarks?: string;
  date?: string;
  location?: string;
  sharedPhotoId?: string;
  sourceDriveFileId?: string;
  source?: PickerPhotoSourceKind;
}

interface UnifiedPickerItem {
  id: string;
  source: PickerPhotoSourceKind;
  linkedSources?: PhotoSourceKind[];
  sourceLabel: string;
  photoDataUrl: string;
  photoName?: string;
  description: string;
  remarks?: string;
  date?: string;
  location?: string;
  sharedPhotoId?: string;
  sourceDriveFileId?: string;
  isGoogleDrive: boolean;
  cachedR2Url?: string;
  isCloudUploaded: boolean;
  isStagedOffline: boolean;
  shareScope?: 'shared' | 'daily_only' | 'weekly_only';
  mimeType?: string;
}

type SourceFilterTab =
  | 'all'
  | 'weekly_report'
  | 'daily_log'
  | 'google_drive'
  | 'other';

type DateFilterMode = 'same_date' | 'this_week' | 'custom_date' | 'all';

export function ProjectPhotoPickerModal({
  open,
  project,
  title = 'Pick from Existing Project Photos',
  contextKind = 'other',
  targetDate,
  weekStartDate,
  weekEndDate,
  extendToSunday = false,
  onSelect,
  onClose,
}: {
  open: boolean;
  project: MastProjectState;
  title?: string;
  contextKind?: 'daily_log' | 'weekly_report' | 'other';
  targetDate?: string;
  weekStartDate?: string;
  weekEndDate?: string;
  extendToSunday?: boolean;
  onSelect: (picked: PickedProjectPhoto) => void;
  onClose: () => void;
}) {
  const authRole = useAuthStore((s) => s.user?.role);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card');
  const [sourceTab, setSourceTab] = useState<SourceFilterTab>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>(() => {
    if (contextKind === 'daily_log' && targetDate) return 'same_date';
    if (contextKind === 'weekly_report' && weekStartDate && weekEndDate) {
      return 'this_week';
    }
    return 'all';
  });
  const [customDate, setCustomDate] = useState(targetDate || '');
  const [importingId, setImportingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setImportingId(null);
    if (contextKind === 'daily_log' && targetDate) {
      setDateFilterMode('same_date');
      setCustomDate(targetDate);
      setSourceTab('all');
    } else if (contextKind === 'weekly_report' && weekStartDate && weekEndDate) {
      setDateFilterMode('this_week');
      setCustomDate(targetDate || '');
      setSourceTab('all');
    } else {
      setDateFilterMode('all');
      setCustomDate(targetDate || '');
      setSourceTab('all');
    }
  }, [open, contextKind, targetDate, weekStartDate, weekEndDate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importingId) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, importingId, onClose]);

  const allItems = useMemo<UnifiedPickerItem[]>(() => {
    const projectPhotos = collectAllProjectPhotos(project).map<UnifiedPickerItem>(
      (p) => ({
        id: p.id,
        source: p.source,
        linkedSources: p.linkedSources,
        sourceLabel: p.sourceLabel,
        photoDataUrl: p.photoDataUrl,
        photoName: p.photoName,
        description: p.description,
        remarks: p.remarks,
        date: p.date,
        location: p.location || p.foundationId,
        sharedPhotoId: p.sharedPhotoId,
        sourceDriveFileId: p.sourceDriveFileId,
        isGoogleDrive: false,
        isCloudUploaded: p.isCloudUploaded,
        isStagedOffline: p.isStagedOffline,
        shareScope: p.shareScope,
      })
    );

    const drivePhotos: UnifiedPickerItem[] = [];
    for (const file of project.projectFiles ?? []) {
      if (!isDriveProjectImageFile(file) || !file.driveFileId) continue;
      const cachedR2Url = findCachedR2UrlForDriveFile(project, file.driveFileId);
      const streamUrl = resolveProjectFileStreamUrl(
        file,
        authRole,
        activeProjectId
      );
      const previewUrl = cachedR2Url || streamUrl;
      if (!previewUrl) continue;

      const resolvedDate = resolveDriveFilePhotoDate(file);
      const baseTitle =
        file.notes?.trim() ||
        file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') ||
        file.name;

      drivePhotos.push({
        id: `gdrive-${file.id}`,
        source: 'google_drive',
        sourceLabel: `Google Drive${resolvedDate ? ` · ${resolvedDate}` : ''}`,
        photoDataUrl: previewUrl,
        photoName: file.name,
        description: baseTitle,
        remarks: file.notes?.trim() ? `File: ${file.name}` : undefined,
        date: resolvedDate || undefined,
        sourceDriveFileId: file.driveFileId,
        isGoogleDrive: true,
        cachedR2Url,
        isCloudUploaded: Boolean(cachedR2Url),
        isStagedOffline: false,
        mimeType: file.mimeType,
      });
    }

    return [...projectPhotos, ...drivePhotos];
  }, [project, authRole, activeProjectId]);

  const matchesDateFilter = (item: UnifiedPickerItem): boolean => {
    const itemDate = item.date?.trim() || '';
    if (dateFilterMode === 'all') return true;
    if (dateFilterMode === 'same_date' && targetDate) {
      return itemDate === targetDate.trim();
    }
    if (dateFilterMode === 'custom_date' && customDate) {
      return itemDate === customDate.trim();
    }
    if (dateFilterMode === 'this_week' && weekStartDate && weekEndDate) {
      return (
        Boolean(itemDate) &&
        isDateWithinWeeklyReport(itemDate, {
          weekStartDate,
          weekEndDate,
          extendToSunday,
        })
      );
    }
    return true;
  };

  const matchesSource = (
    item: UnifiedPickerItem,
    tab: SourceFilterTab
  ): boolean => {
    if (tab === 'all') return true;
    if (tab === 'google_drive') return item.source === 'google_drive';
    if (tab === 'daily_log') {
      return (
        item.source === 'daily_log' ||
        Boolean(item.linkedSources?.includes('daily_log'))
      );
    }
    if (tab === 'weekly_report') {
      return (
        item.source === 'weekly_report' ||
        Boolean(item.linkedSources?.includes('weekly_report'))
      );
    }
    return (
      item.source !== 'daily_log' &&
      item.source !== 'weekly_report' &&
      item.source !== 'google_drive'
    );
  };

  const dateFilteredItems = useMemo(
    () => allItems.filter(matchesDateFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allItems, dateFilterMode, targetDate, customDate, weekStartDate, weekEndDate, extendToSunday]
  );

  const sourceCounts = useMemo(() => {
    return {
      all: dateFilteredItems.length,
      weekly_report: dateFilteredItems.filter((i) =>
        matchesSource(i, 'weekly_report')
      ).length,
      daily_log: dateFilteredItems.filter((i) => matchesSource(i, 'daily_log'))
        .length,
      google_drive: dateFilteredItems.filter((i) =>
        matchesSource(i, 'google_drive')
      ).length,
      other: dateFilteredItems.filter((i) => matchesSource(i, 'other')).length,
    };
  }, [dateFilteredItems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dateFilteredItems.filter((p) => {
      if (!matchesSource(p, sourceTab)) return false;
      if (!q) return true;
      return (
        p.description.toLowerCase().includes(q) ||
        (p.remarks ?? '').toLowerCase().includes(q) ||
        p.sourceLabel.toLowerCase().includes(q) ||
        (p.photoName ?? '').toLowerCase().includes(q) ||
        (p.location ?? '').toLowerCase().includes(q) ||
        (p.date ?? '').toLowerCase().includes(q)
      );
    });
  }, [dateFilteredItems, sourceTab, query]);

  const handlePickItem = async (item: UnifiedPickerItem) => {
    if (importingId) return;
    if (item.isGoogleDrive && item.sourceDriveFileId) {
      setImportingId(item.id);
      try {
        const imported = await importDriveImageToR2({
          driveFileId: item.sourceDriveFileId,
          fileName: item.photoName || 'drive-photo.jpg',
          mimeType: item.mimeType,
          projectId: activeProjectId,
          category:
            contextKind === 'weekly_report' ? 'weekly_report' : 'daily_log',
          authRole,
          existingR2Url: item.cachedR2Url,
        });

        pushToast({
          tone: imported.uploadedToR2 ? 'success' : 'info',
          title: imported.reusedR2
            ? 'Reused R2 Image'
            : imported.uploadedToR2
              ? 'Uploaded to R2'
              : 'Saved Locally',
          message: imported.reusedR2
            ? 'Linked existing R2 image from Google Drive.'
            : imported.uploadedToR2
              ? 'Uploaded Google Drive photo to R2 for fast loading.'
              : 'Offline: staged Drive photo locally for R2 upload on next sync.',
        });

        onSelect({
          photoDataUrl: imported.url,
          photoName: imported.name,
          description: item.description,
          remarks: item.remarks,
          date: item.date,
          location: item.location,
          sourceDriveFileId: item.sourceDriveFileId,
          source: 'google_drive',
        });
        onClose();
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Drive Import Failed',
          message:
            err instanceof Error
              ? err.message
              : 'Could not import Google Drive photo.',
        });
      } finally {
        setImportingId(null);
      }
      return;
    }

    onSelect({
      photoDataUrl: item.photoDataUrl,
      photoName: item.photoName,
      description: item.description,
      remarks: item.remarks,
      date: item.date,
      location: item.location,
      sharedPhotoId: item.sharedPhotoId,
      sourceDriveFileId: item.sourceDriveFileId,
      source: item.source,
    });
    onClose();
  };

  if (!open || typeof document === 'undefined') return null;

  const sourceTabs: Array<{ id: SourceFilterTab; label: string; count: number }> =
    contextKind === 'daily_log'
      ? [
          { id: 'all', label: 'All Sources', count: sourceCounts.all },
          {
            id: 'weekly_report',
            label: 'Weekly Reports',
            count: sourceCounts.weekly_report,
          },
          {
            id: 'google_drive',
            label: 'Google Drive',
            count: sourceCounts.google_drive,
          },
          { id: 'daily_log', label: 'Daily Logs', count: sourceCounts.daily_log },
          { id: 'other', label: 'Inspections / Other', count: sourceCounts.other },
        ]
      : [
          { id: 'all', label: 'All Sources', count: sourceCounts.all },
          { id: 'daily_log', label: 'Daily Logs', count: sourceCounts.daily_log },
          {
            id: 'google_drive',
            label: 'Google Drive',
            count: sourceCounts.google_drive,
          },
          {
            id: 'weekly_report',
            label: 'Weekly Reports',
            count: sourceCounts.weekly_report,
          },
          { id: 'other', label: 'Inspections / Other', count: sourceCounts.other },
        ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!importingId) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[96vw] xl:max-w-7xl h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Camera className="w-5 h-5 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {title}
              </h3>
              <p className="text-xs text-slate-500">
                {filtered.length} matching photo{filtered.length === 1 ? '' : 's'}{' '}
                ({allItems.length} total across R2 logs, inspections &amp; Google Drive)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(importingId)}
            onClick={onClose}
            aria-label="Close photo picker"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Date Filter, Source Tabs, Search & View Toggle Toolbar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Date Filters */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                Date:
              </span>
              {targetDate && (
                <button
                  type="button"
                  onClick={() => setDateFilterMode('same_date')}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition cursor-pointer ${
                    dateFilterMode === 'same_date'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Same Date ({targetDate})
                </button>
              )}
              {weekStartDate && weekEndDate && (
                <button
                  type="button"
                  onClick={() => setDateFilterMode('this_week')}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition cursor-pointer ${
                    dateFilterMode === 'this_week'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  This Week ({weekStartDate} – {weekEndDate})
                </button>
              )}
              <button
                type="button"
                onClick={() => setDateFilterMode('all')}
                className={`px-2.5 py-1 rounded-md font-semibold border transition cursor-pointer ${
                  dateFilterMode === 'all'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                All Dates
              </button>
              <input
                type="date"
                aria-label="Filter photos by specific date"
                value={dateFilterMode === 'custom_date' ? customDate : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomDate(val);
                  setDateFilterMode(val ? 'custom_date' : 'all');
                }}
                className="h-7 rounded-md border border-slate-200 px-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>

            {/* Search & View Toggle */}
            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title, caption, location, filename..."
                  className="w-full h-8 rounded-lg border border-slate-300 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div
                className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 shrink-0"
                role="group"
                aria-label="Picker view mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('card')}
                  aria-label="Card view"
                  title="Card view"
                  className={`p-1.5 rounded-md cursor-pointer transition ${
                    viewMode === 'card'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  title="List view"
                  className={`p-1.5 rounded-md cursor-pointer transition ${
                    viewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ListIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Source Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {sourceTabs.map((tab) => {
              const active = sourceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Photo Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 bg-slate-50/50">
          {filtered.length === 0 ? (
            <div className="py-14 text-center space-y-2.5 text-xs text-slate-500">
              <Camera className="w-8 h-8 mx-auto text-slate-300" />
              <div className="font-semibold text-slate-700">
                {allItems.length === 0
                  ? 'No photos uploaded in Daily Logs, Weekly Reports, or Google Drive yet.'
                  : dateFilterMode !== 'all'
                    ? 'No photos match this date or source filter.'
                    : 'No project photos match your search filter.'}
              </div>
              {dateFilterMode !== 'all' && allItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDateFilterMode('all')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold cursor-pointer"
                >
                  Show All Dates ({allItems.length})
                </button>
              )}
            </div>
          ) : viewMode === 'card' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {filtered.map((item) => {
                const isImporting = importingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={Boolean(importingId)}
                    onClick={() => void handlePickItem(item)}
                    className="group text-left rounded-xl border border-slate-200 hover:border-sky-500 bg-white overflow-hidden transition cursor-pointer flex flex-col disabled:opacity-60"
                  >
                    <div className="relative aspect-4/3 bg-slate-100 flex items-center justify-center overflow-hidden">
                      <img
                        src={item.photoDataUrl}
                        alt={item.description}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                      <div className="absolute top-1.5 left-1.5 flex flex-wrap items-center gap-1">
                        {item.isGoogleDrive ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-600/90 text-white shadow-2xs">
                            {item.cachedR2Url ? 'Drive · In R2' : 'Google Drive → R2'}
                          </span>
                        ) : item.isStagedOffline ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/90 text-white">
                            <HardDrive className="w-2.5 h-2.5" />
                            Staged
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-600/90 text-white">
                            <Cloud className="w-2.5 h-2.5" />
                            R2
                          </span>
                        )}
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 bg-sky-900/35 flex items-center justify-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-sky-800 text-[11px] font-bold shadow">
                          {isImporting ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Uploading to R2...
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3" />
                              {item.isGoogleDrive && !item.cachedR2Url
                                ? 'Import & Upload to R2'
                                : 'Link Photo'}
                            </>
                          )}
                        </span>
                      </span>
                      {isImporting && (
                        <span className="absolute inset-0 bg-slate-900/50 flex items-center justify-center text-white text-xs font-semibold gap-1.5">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Uploading to R2...
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                          {item.description}
                        </div>
                        {item.remarks && (
                          <div className="text-[11px] text-slate-500 line-clamp-1">
                            {item.remarks}
                          </div>
                        )}
                      </div>
                      <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                        <span className="truncate font-semibold text-slate-700">
                          {item.sourceLabel}
                        </span>
                        {item.date && (
                          <span className="shrink-0 tabular-nums">
                            {item.date}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => {
                const isImporting = importingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={Boolean(importingId)}
                    onClick={() => void handlePickItem(item)}
                    className="w-full text-left rounded-xl border border-slate-200 hover:border-sky-500 bg-white p-2.5 flex items-center gap-3 transition cursor-pointer disabled:opacity-60"
                  >
                    <div className="w-24 h-16 sm:w-28 sm:h-20 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                      <img
                        src={item.photoDataUrl}
                        alt={item.description}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                        {item.description}
                      </div>
                      {item.remarks && (
                        <div className="text-[11px] text-slate-600 break-words">
                          Remarks: {item.remarks}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {item.sourceLabel}
                        </span>
                        {item.date && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold tabular-nums">
                            {item.date}
                          </span>
                        )}
                        {item.location && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                            {item.location}
                          </span>
                        )}
                        {item.isGoogleDrive && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold">
                            {item.cachedR2Url
                              ? 'Google Drive (Cached in R2)'
                              : 'Google Drive (Uploads to R2 on select)'}
                          </span>
                        )}
                        {item.photoName && (
                          <span className="font-mono text-slate-400 truncate max-w-xs">
                            {item.photoName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold">
                        {isImporting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Select
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
