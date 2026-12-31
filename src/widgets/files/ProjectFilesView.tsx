import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpDown,
  Calendar,
  Camera,
  Check,
  Cloud,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computeSelectionRangeIds,
  DOCUMENT_FILE_CATEGORY_ORDER,
  extractImageTakenDateIso,
  formatFileSizeBytes,
  groupProjectFilesByTakenDate,
  inferFileTakenDateIso,
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  normalizeIsoDate,
  parseGoogleDriveUrl,
  PROJECT_FILE_CATEGORY_META,
  PROJECT_FILE_CATEGORY_ORDER,
  resolveInAppPreviewKind,
  resolveProjectFileStreamUrl,
  sortProjectFiles,
  type ProjectFileSortMode,
} from '@/entities/project/projectFiles';
import type { ProjectFileCategory, ProjectFileItem } from '@/entities/project/types';
import { apiClient, ApiError, type GoogleDriveStatusDto } from '@/shared/api/client';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { CameraCaptureModal } from '@/shared/ui/CameraCaptureModal';
import { FilePreviewModal } from './FilePreviewModal';

function formatReadableTakenDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function isImageItem(item: ProjectFileItem): boolean {
  const mime = (item.mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (resolveInAppPreviewKind(item) === 'image') return true;
  return /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(item.name);
}

function FileIconForMime({
  item,
  sizeClass = 'w-4 h-4',
}: {
  item: ProjectFileItem;
  sizeClass?: string;
}) {
  if (item.driveFolderId && !item.driveFileId) {
    return <FolderOpen className={`${sizeClass} text-amber-700 shrink-0`} />;
  }
  const mime = (item.mimeType ?? '').toLowerCase();
  if (isImageItem(item)) {
    return <ImageIcon className={`${sizeClass} text-teal-700 shrink-0`} />;
  }
  if (mime === 'application/pdf') {
    return <FileText className={`${sizeClass} text-rose-700 shrink-0`} />;
  }
  return <FileIcon className={`${sizeClass} text-neutral-700 shrink-0`} />;
}

export function ProjectFileCard({
  item,
  authRole,
  activeProjectId,
  showCategoryBadge = true,
  isSelected = false,
  anySelected = false,
  onToggleSelect,
  onPreview,
  onEdit,
  onDelete,
}: {
  item: ProjectFileItem;
  authRole?: string | null;
  activeProjectId?: string | null;
  showCategoryBadge?: boolean;
  isSelected?: boolean;
  anySelected?: boolean;
  onToggleSelect?: (id: string, shiftKey: boolean) => void;
  onPreview: (item: ProjectFileItem) => void;
  onEdit: (item: ProjectFileItem) => void;
  onDelete: (item: ProjectFileItem) => void;
}) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const catMeta =
    PROJECT_FILE_CATEGORY_META[item.category] ?? PROJECT_FILE_CATEGORY_META.other;
  const sizeLabel = formatFileSizeBytes(item.sizeBytes);
  const streamUrl = isImageItem(item)
    ? resolveProjectFileStreamUrl(item, authRole, activeProjectId)
    : undefined;
  const showThumb = Boolean(streamUrl) && !thumbFailed;

  return (
    <div
      className={`group border bg-white flex flex-col overflow-hidden transition ${
        isSelected
          ? 'border-neutral-950 ring-1 ring-neutral-950 bg-[#F7F6F2]'
          : 'border-stone-300 hover:border-neutral-950'
      }`}
    >
      {/* Thumbnail / Type Preview Area */}
      <div className="relative aspect-[4/3] w-full bg-[#F2F0EA] border-b border-stone-200 overflow-hidden">
        <button
          type="button"
          onClick={(e) => {
            if ((e.shiftKey || e.ctrlKey || e.metaKey || anySelected) && onToggleSelect) {
              e.preventDefault();
              onToggleSelect(item.id, e.shiftKey);
              return;
            }
            onPreview(item);
          }}
          className="w-full h-full flex items-center justify-center cursor-pointer text-left"
        >
          {showThumb ? (
            <img
              src={streamUrl}
              alt={item.name}
              loading="lazy"
              onError={() => setThumbFailed(true)}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center">
              <FileIconForMime item={item} sizeClass="w-8 h-8" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                {item.driveFolderId && !item.driveFileId
                  ? 'Drive Folder'
                  : item.mimeType?.split('/').pop()?.toUpperCase() || 'File'}
              </span>
            </div>
          )}
        </button>

        {onToggleSelect && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(item.id, e.shiftKey);
            }}
            aria-label={`Select ${item.name}`}
            aria-pressed={isSelected}
            title="Select (Shift+Click for range)"
            className={`absolute top-2 right-2 w-6 h-6 border flex items-center justify-center cursor-pointer transition ${
              isSelected
                ? 'bg-neutral-950 border-neutral-950 text-white opacity-100'
                : anySelected
                  ? 'bg-white/95 border-stone-400 text-transparent hover:border-neutral-950 opacity-100'
                  : 'bg-white/90 border-stone-400 text-transparent opacity-0 group-hover:opacity-100 focus:opacity-100 hover:border-neutral-950'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        )}

        {showCategoryBadge && (
          <span
            className={`absolute top-2 left-2 px-1.5 py-0.5 border text-[9.5px] font-mono font-bold uppercase shadow-2xs pointer-events-none ${catMeta.badgeClass}`}
          >
            {catMeta.shortLabel}
          </span>
        )}
        {sizeLabel && (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-neutral-950/75 text-white text-[9.5px] font-mono tabular-nums pointer-events-none">
            {sizeLabel}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onPreview(item)}
            title={item.name}
            className="text-xs font-bold text-neutral-950 hover:underline text-left line-clamp-2 break-words cursor-pointer w-full"
          >
            {item.name}
          </button>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[10px] font-mono text-neutral-500">
            <span>{item.takenAt ? `Taken ${item.takenAt}` : item.uploadedAt}</span>
            {item.uploadedBy && (
              <span className="truncate max-w-[130px]">{item.uploadedBy}</span>
            )}
          </div>
          {item.notes && (
            <p className="text-[11px] text-neutral-600 mt-1.5 line-clamp-2 bg-[#F7F6F2] border border-stone-200 px-2 py-1">
              {item.notes}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-stone-100">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPreview(item)}
              className="inline-flex items-center gap-1 px-2 py-1 bg-neutral-950 hover:bg-neutral-800 text-white text-[10.5px] font-mono uppercase cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              <span>Open</span>
            </button>
            <a
              href={item.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-[10.5px] font-semibold"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Drive</span>
            </a>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onEdit(item)}
              aria-label={`Edit ${item.name}`}
              className="p-1.5 text-neutral-500 hover:text-neutral-950 hover:bg-stone-100 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label={`Remove ${item.name}`}
              className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectFilesView() {
  const authRole = useAuthStore((s) => s.user?.role);
  const isSuperAdmin = authRole === 'super_admin';
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const project = useProjectStore((s) => s.project);
  const addProjectFile = useProjectStore((s) => s.addProjectFile);
  const updateProjectFile = useProjectStore((s) => s.updateProjectFile);
  const bulkUpdateProjectFiles = useProjectStore((s) => s.bulkUpdateProjectFiles);
  const deleteProjectFile = useProjectStore((s) => s.deleteProjectFile);
  const bulkDeleteProjectFiles = useProjectStore((s) => s.bulkDeleteProjectFiles);
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const setSettingsSubTab = useUiStore((s) => s.setSettingsSubTab);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const siteImageInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatusDto | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [activeSection, setActiveSection] = useState<'documents' | 'site_images'>('documents');
  const [viewMode, setViewMode] = useState<'list' | 'card'>('list');

  const [uploadCategory, setUploadCategory] = useState<ProjectFileCategory>('plans');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectFileCategory>('all');
  const [siteImageDateFilter, setSiteImageDateFilter] = useState<'all' | string>('all');
  const [sortBy, setSortBy] = useState<ProjectFileSortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-selection & bulk action state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [anchorSelectionId, setAnchorSelectionId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkCategory, setBulkCategory] = useState<'keep' | ProjectFileCategory>('keep');
  const [bulkTakenAtMode, setBulkTakenAtMode] = useState<'keep' | 'set'>('keep');
  const [bulkTakenAt, setBulkTakenAt] = useState<string>('');
  const [bulkNotesMode, setBulkNotesMode] = useState<'keep' | 'replace' | 'append'>('keep');
  const [bulkNotes, setBulkNotes] = useState('');

  // Site images upload state
  const todayIso = useMemo(
    () => inferFileTakenDateIso({ lastModified: Date.now() }),
    []
  );
  const [siteImageDateTaken, setSiteImageDateTaken] = useState<string>(todayIso);
  const [usePhotoFileDate, setUsePhotoFileDate] = useState<boolean>(true);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  // Link modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkCategory, setLinkCategory] = useState<ProjectFileCategory>('plans');
  const [linkTakenAt, setLinkTakenAt] = useState<string>(todayIso);
  const [linkNotes, setLinkNotes] = useState('');

  // Edit metadata modal state
  const [editingFile, setEditingFile] = useState<ProjectFileItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProjectFileCategory>('plans');
  const [editTakenAt, setEditTakenAt] = useState<string>('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Preview modal state
  const [previewFile, setPreviewFile] = useState<ProjectFileItem | null>(null);

  const files = project.projectFiles ?? [];
  const projectDisplayName =
    project.reportDetails?.projectName?.trim() || project.projectName;

  useEffect(() => {
    if (!isSuperAdmin) {
      setDriveStatus(null);
      setStatusLoading(false);
      return;
    }
    let cancelled = false;
    setStatusLoading(true);
    apiClient
      .getGoogleDriveStatus()
      .then((res) => {
        if (!cancelled) setDriveStatus(res.status);
      })
      .catch(() => {
        if (!cancelled) setDriveStatus(null);
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin]);

  const documentFiles = useMemo(
    () => files.filter((f) => f.category !== 'site_images'),
    [files]
  );

  const siteImageFiles = useMemo(
    () => files.filter((f) => f.category === 'site_images'),
    [files]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<ProjectFileCategory, number> = {
      plans: 0,
      reports: 0,
      references: 0,
      permits: 0,
      site_images: 0,
      other: 0,
    };
    for (const f of files) {
      counts[f.category] = (counts[f.category] ?? 0) + 1;
    }
    return counts;
  }, [files]);

  const matchesSearch = (f: ProjectFileItem, q: string): boolean => {
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      PROJECT_FILE_CATEGORY_META[f.category].label.toLowerCase().includes(q) ||
      (f.mimeType ?? '').toLowerCase().includes(q) ||
      (f.takenAt ?? '').toLowerCase().includes(q) ||
      (f.notes ?? '').toLowerCase().includes(q) ||
      (f.uploadedBy ?? '').toLowerCase().includes(q)
    );
  };

  const filteredDocumentFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = documentFiles.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        return false;
      }
      return matchesSearch(f, q);
    });
    return sortProjectFiles(filtered, sortBy);
  }, [documentFiles, categoryFilter, searchQuery, sortBy]);

  const allSiteImageDateGroups = useMemo(
    () => groupProjectFilesByTakenDate(siteImageFiles),
    [siteImageFiles]
  );

  const groupedSiteImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matching = siteImageFiles.filter((f) => matchesSearch(f, q));
    const grouped = groupProjectFilesByTakenDate(matching)
      .filter((g) => siteImageDateFilter === 'all' || g.date === siteImageDateFilter)
      .map((g) => ({
        ...g,
        files: sortProjectFiles(g.files, sortBy),
      }));
    return grouped;
  }, [siteImageFiles, searchQuery, siteImageDateFilter, sortBy]);

  const visibleOrderedItems = useMemo(() => {
    if (activeSection === 'site_images') {
      return groupedSiteImages.flatMap((g) => g.files);
    }
    return filteredDocumentFiles;
  }, [activeSection, groupedSiteImages, filteredDocumentFiles]);

  const visibleOrderedIds = useMemo(
    () => visibleOrderedItems.map((f) => f.id),
    [visibleOrderedItems]
  );

  const selectedItems = useMemo(
    () => files.filter((f) => selectedIds.has(f.id)),
    [files, selectedIds]
  );

  const selectedTotalBytes = useMemo(
    () => selectedItems.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0),
    [selectedItems]
  );

  const allVisibleSelected =
    visibleOrderedIds.length > 0 &&
    visibleOrderedIds.every((id) => selectedIds.has(id));

  // Prune stale IDs if files are removed externally
  useEffect(() => {
    const valid = new Set(files.map((f) => f.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [files]);

  // Reset Site Images date filter if the selected date no longer has any images
  useEffect(() => {
    if (
      siteImageDateFilter !== 'all' &&
      !allSiteImageDateGroups.some((g) => g.date === siteImageDateFilter)
    ) {
      setSiteImageDateFilter('all');
    }
  }, [siteImageDateFilter, allSiteImageDateGroups]);

  // Clear selection with Escape when no modal is open
  useEffect(() => {
    if (
      selectedIds.size === 0 ||
      linkModalOpen ||
      editingFile ||
      bulkEditOpen ||
      cameraModalOpen ||
      previewFile
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds(new Set());
        setAnchorSelectionId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedIds.size,
    linkModalOpen,
    editingFile,
    bulkEditOpen,
    cameraModalOpen,
    previewFile,
  ]);

  const maxUploadBytes = driveStatus?.maxUploadBytes ?? MAX_GOOGLE_DRIVE_UPLOAD_BYTES;
  const isDriveConnected = !isSuperAdmin || Boolean(driveStatus?.connected);

  const switchSection = (next: 'documents' | 'site_images') => {
    setActiveSection(next);
    setSelectedIds(new Set());
    setAnchorSelectionId(null);
    if (next === 'site_images') {
      setViewMode('card');
      setUploadCategory('site_images');
    } else {
      setViewMode('list');
      if (uploadCategory === 'site_images') {
        setUploadCategory('plans');
      }
    }
  };

  const toggleItemSelection = (id: string, shiftKey = false) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && anchorSelectionId && anchorSelectionId !== id) {
        const range = computeSelectionRangeIds(visibleOrderedIds, anchorSelectionId, id);
        const shouldSelect = !prev.has(id);
        for (const rid of range) {
          if (shouldSelect) {
            next.add(rid);
          } else {
            next.delete(rid);
          }
        }
        return next;
      }
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setAnchorSelectionId(id);
  };

  const toggleSelectAllVisible = () => {
    if (visibleOrderedIds.length === 0) return;
    if (allVisibleSelected) {
      setSelectedIds(new Set());
      setAnchorSelectionId(null);
    } else {
      setSelectedIds(new Set(visibleOrderedIds));
      setAnchorSelectionId(visibleOrderedIds[0] ?? null);
    }
  };

  const toggleSelectGroup = (groupFiles: ProjectFileItem[]) => {
    const groupIds = groupFiles.map((f) => f.id);
    if (groupIds.length === 0) return;
    const allGroupSelected = groupIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (allGroupSelected) {
          next.delete(id);
        } else {
          next.add(id);
        }
      }
      return next;
    });
    setAnchorSelectionId(groupIds[0] ?? null);
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setAnchorSelectionId(null);
  };

  const ensureDriveReadyForUpload = (): boolean => {
    if (isSuperAdmin && !driveStatus?.connected) {
      pushToast({
        tone: 'info',
        message:
          'Connect Google Drive in Settings -> Sync & Storage to upload directly, or use Paste Drive Link.',
      });
      return false;
    }
    return true;
  };

  const uploadBatchToDrive = async (
    selected: File[],
    targetCategory: ProjectFileCategory,
    explicitTakenAt?: string,
    autoDetectPhotoDate?: boolean
  ) => {
    if (selected.length === 0) return;

    setUploading(true);
    let currentFolderId = project.googleDriveFolderId;
    let uploadedCount = 0;
    const dateFolderCounts = new Map<string, number>();

    try {
      for (let idx = 0; idx < selected.length; idx++) {
        const file = selected[idx];
        setUploadProgress({
          current: idx + 1,
          total: selected.length,
          fileName: file.name,
        });
        if (file.size > maxUploadBytes) {
          pushToast({
            tone: 'warning',
            message: `"${file.name}" (${formatFileSizeBytes(file.size)}) exceeds the ${formatFileSizeBytes(maxUploadBytes)} direct upload limit. Upload it to Google Drive directly and paste the link here.`,
            durationMs: 6000,
          });
          continue;
        }
        try {
          const fallbackTakenAt = normalizeIsoDate(explicitTakenAt) ?? todayIso;
          const resolvedTakenAt =
            targetCategory === 'site_images'
              ? autoDetectPhotoDate
                ? (await extractImageTakenDateIso(file, fallbackTakenAt)).takenAt
                : fallbackTakenAt
              : undefined;

          const res =
            authRole === 'staff' && activeProjectId
              ? await apiClient.uploadScopedProjectFileToDrive({
                  projectId: activeProjectId,
                  file,
                  category: targetCategory,
                  takenAt: resolvedTakenAt,
                })
              : await apiClient.uploadProjectFileToDrive({
                  file,
                  projectName: projectDisplayName,
                  projectFolderId: currentFolderId,
                  category: targetCategory,
                  takenAt: resolvedTakenAt,
                });
          if (res.projectFolderId) {
            currentFolderId = res.projectFolderId;
          }

          const finalTakenAt = res.file.takenAt || resolvedTakenAt;
          addProjectFile(
            finalTakenAt ? { ...res.file, takenAt: finalTakenAt } : res.file,
            res.projectFolderId
          );
          if (finalTakenAt) {
            dateFolderCounts.set(
              finalTakenAt,
              (dateFolderCounts.get(finalTakenAt) ?? 0) + 1
            );
          }
          uploadedCount += 1;
        } catch (err) {
          const msg =
            err instanceof ApiError
              ? err.message
              : `Failed to upload "${file.name}" to Google Drive.`;
          pushToast({ tone: 'error', message: msg, durationMs: 5000 });
        }
      }
      if (uploadedCount > 0) {
        if (targetCategory === 'site_images' && dateFolderCounts.size > 0) {
          const dateSummary = Array.from(dateFolderCounts.entries())
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([d, count]) => (dateFolderCounts.size > 1 ? `${d}: ${count}` : d))
            .join(', ');
          pushToast({
            tone: 'success',
            message: `Uploaded ${uploadedCount} site ${uploadedCount === 1 ? 'image' : 'images'} to Google Drive (Site Images / ${dateSummary}).`,
          });
        } else {
          pushToast({
            tone: 'success',
            message: `Uploaded ${uploadedCount} ${uploadedCount === 1 ? 'file' : 'files'} to Google Drive (${PROJECT_FILE_CATEGORY_META[targetCategory].label}).`,
          });
        }
      }
    } finally {
      setUploadProgress(null);
      setUploading(false);
    }
  };

  const handleOpenUploadPicker = () => {
    if (!ensureDriveReadyForUpload()) return;
    fileInputRef.current?.click();
  };

  const handleOpenSiteImagePicker = () => {
    if (!ensureDriveReadyForUpload()) return;
    siteImageInputRef.current?.click();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    await uploadBatchToDrive(
      selected,
      uploadCategory,
      siteImageDateTaken,
      usePhotoFileDate
    );
  };

  const handleSiteImagesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    await uploadBatchToDrive(
      selected,
      'site_images',
      siteImageDateTaken,
      usePhotoFileDate
    );
  };

  const handleCameraSiteCapture = async (file: File) => {
    // Live camera photos were captured just now; only use the date picker if manual override is active.
    const captureDate = usePhotoFileDate
      ? todayIso
      : normalizeIsoDate(siteImageDateTaken) ?? todayIso;
    await uploadBatchToDrive([file], 'site_images', captureDate, usePhotoFileDate);
  };

  const parsedLinkPreview = useMemo(() => parseGoogleDriveUrl(linkUrl), [linkUrl]);

  const handleSaveDriveLink = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGoogleDriveUrl(linkUrl);
    if (!parsed) {
      pushToast({
        tone: 'warning',
        message: 'Paste a valid Google Drive or Google Docs/Sheets URL.',
      });
      return;
    }
    const cleanName =
      linkName.trim() ||
      (parsed.kind === 'folder' ? 'Google Drive Folder' : 'Linked Drive File');

    addProjectFile({
      name: cleanName,
      category: linkCategory,
      source: 'google_drive_link',
      ...(parsed.kind === 'folder'
        ? { driveFolderId: parsed.id }
        : { driveFileId: parsed.id }),
      webViewLink: parsed.webViewLink,
      ...(parsed.previewUrl ? { previewUrl: parsed.previewUrl } : {}),
      ...(linkCategory === 'site_images' && linkTakenAt
        ? { takenAt: linkTakenAt }
        : {}),
      notes: linkNotes.trim() || undefined,
    });

    setLinkModalOpen(false);
    setLinkUrl('');
    setLinkName('');
    setLinkNotes('');
    pushToast({ tone: 'success', message: `Added "${cleanName}" to Project Files.` });
  };

  const handleOpenEdit = (item: ProjectFileItem) => {
    setEditingFile(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditTakenAt(item.takenAt ?? (item.category === 'site_images' ? item.uploadedAt : ''));
    setEditNotes(item.notes ?? '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFile || !editName.trim() || savingEdit) return;
    const nextCategory = editCategory;
    const nextTakenAt = normalizeIsoDate(editTakenAt) ?? (editTakenAt.trim() || undefined);
    const prevTakenAt =
      editingFile.takenAt ??
      (editingFile.category === 'site_images' ? editingFile.uploadedAt : undefined);

    let updatedFolderId = editingFile.driveFolderId;
    const shouldMoveDriveFile =
      editingFile.source === 'google_drive_upload' &&
      Boolean(editingFile.driveFileId) &&
      isDriveConnected &&
      (nextCategory !== editingFile.category ||
        (nextCategory === 'site_images' && nextTakenAt !== prevTakenAt));

    setSavingEdit(true);
    try {
      if (shouldMoveDriveFile && editingFile.driveFileId) {
        try {
          const moveRes =
            authRole === 'staff' && activeProjectId
              ? await apiClient.moveScopedProjectFileInDrive({
                  projectId: activeProjectId,
                  driveFileId: editingFile.driveFileId,
                  category: nextCategory,
                  takenAt: nextTakenAt,
                })
              : await apiClient.moveProjectFileInDrive({
                  driveFileId: editingFile.driveFileId,
                  projectName: projectDisplayName,
                  projectFolderId: project.googleDriveFolderId,
                  category: nextCategory,
                  takenAt: nextTakenAt,
                });
          updatedFolderId = moveRes.driveFolderId;
        } catch (err) {
          pushToast({
            tone: 'warning',
            message:
              err instanceof Error
                ? `Saved details locally, but could not move file in Google Drive: ${err.message}`
                : 'Saved details locally, but could not move file in Google Drive.',
          });
        }
      }

      updateProjectFile(editingFile.id, {
        name: editName.trim(),
        category: nextCategory,
        takenAt: nextTakenAt,
        driveFolderId: updatedFolderId,
        notes: editNotes.trim() || undefined,
      });
      setEditingFile(null);
      pushToast({ tone: 'success', message: 'File details updated.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteFile = async (item: ProjectFileItem) => {
    const canTrashInDrive =
      item.source === 'google_drive_upload' && Boolean(item.driveFileId) && isDriveConnected;
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Remove Project File?',
      message: `Remove "${item.name}" from this project?`,
      detail: canTrashInDrive
        ? 'This uploaded file will also be moved to Trash in Google Drive.'
        : 'This removes the link record from the project (the original file in Google Drive is untouched).',
      confirmLabel: 'Remove File',
    });
    if (!ok) return;

    if (canTrashInDrive && item.driveFileId) {
      try {
        if (authRole === 'staff' && activeProjectId) {
          await apiClient.deleteScopedProjectFileFromDrive(
            activeProjectId,
            item.driveFileId
          );
        } else {
          await apiClient.deleteProjectFileFromDrive(item.driveFileId);
        }
      } catch (err) {
        pushToast({
          tone: 'warning',
          message:
            err instanceof Error
              ? `${err.message} Removed link from project.`
              : 'Removed link from project (could not move file to Google Drive trash).',
        });
      }
    }
    deleteProjectFile(item.id);
  };

  const handleOpenBulkEdit = () => {
    if (selectedItems.length === 0) return;
    setBulkCategory('keep');
    setBulkTakenAtMode('keep');
    setBulkTakenAt(siteImageDateTaken || todayIso);
    setBulkNotesMode('keep');
    setBulkNotes('');
    setBulkEditOpen(true);
  };

  const handleSaveBulkEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0 || bulkBusy) return;

    const normalizedDate =
      bulkTakenAtMode === 'set' ? normalizeIsoDate(bulkTakenAt) : null;
    if (bulkTakenAtMode === 'set' && !normalizedDate) {
      pushToast({
        tone: 'warning',
        message: 'Select a valid YYYY-MM-DD Date Taken.',
      });
      return;
    }

    setBulkBusy(true);
    let driveMovedCount = 0;
    let driveMoveFailedCount = 0;
    const updates: Array<{ id: string; patch: Partial<Omit<ProjectFileItem, 'id'>> }> =
      [];

    try {
      for (const item of selectedItems) {
        const nextCategory =
          bulkCategory === 'keep' ? item.category : bulkCategory;
        const prevTakenAt =
          item.takenAt ??
          (item.category === 'site_images' ? item.uploadedAt : undefined);
        const nextTakenAt =
          bulkTakenAtMode === 'set' ? normalizedDate ?? undefined : item.takenAt;

        let nextNotes = item.notes;
        if (bulkNotesMode === 'replace') {
          nextNotes = bulkNotes.trim() || undefined;
        } else if (bulkNotesMode === 'append' && bulkNotes.trim()) {
          nextNotes = item.notes?.trim()
            ? `${item.notes.trim()} · ${bulkNotes.trim()}`
            : bulkNotes.trim();
        }

        let nextFolderId = item.driveFolderId;
        const shouldMoveInDrive =
          item.source === 'google_drive_upload' &&
          Boolean(item.driveFileId) &&
          isDriveConnected &&
          (nextCategory !== item.category ||
            (nextCategory === 'site_images' &&
              bulkTakenAtMode === 'set' &&
              nextTakenAt !== prevTakenAt));

        if (shouldMoveInDrive && item.driveFileId) {
          try {
            const moveRes =
              authRole === 'staff' && activeProjectId
                ? await apiClient.moveScopedProjectFileInDrive({
                    projectId: activeProjectId,
                    driveFileId: item.driveFileId,
                    category: nextCategory,
                    takenAt: nextTakenAt,
                  })
                : await apiClient.moveProjectFileInDrive({
                    driveFileId: item.driveFileId,
                    projectName: projectDisplayName,
                    projectFolderId: project.googleDriveFolderId,
                    category: nextCategory,
                    takenAt: nextTakenAt,
                  });
            nextFolderId = moveRes.driveFolderId;
            driveMovedCount += 1;
          } catch {
            driveMoveFailedCount += 1;
          }
        }

        updates.push({
          id: item.id,
          patch: {
            category: nextCategory,
            ...(bulkTakenAtMode === 'set' ? { takenAt: nextTakenAt } : {}),
            notes: nextNotes,
            driveFolderId: nextFolderId,
          },
        });
      }

      bulkUpdateProjectFiles(updates);
      setBulkEditOpen(false);
      clearSelection();

      if (driveMoveFailedCount > 0) {
        pushToast({
          tone: 'warning',
          message: `Updated ${updates.length} files locally (${driveMovedCount} moved in Drive, ${driveMoveFailedCount} could not move in Drive).`,
        });
      } else {
        pushToast({
          tone: 'success',
          message:
            driveMovedCount > 0
              ? `Updated ${updates.length} files and organized ${driveMovedCount} in Google Drive.`
              : `Updated ${updates.length} files.`,
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedItems.length === 0 || bulkBusy) return;
    const driveUploadCount = selectedItems.filter(
      (f) => f.source === 'google_drive_upload' && Boolean(f.driveFileId) && isDriveConnected
    ).length;

    const ok = await requestConfirm({
      tone: 'danger',
      title: `Remove ${selectedItems.length} Selected ${
        selectedItems.length === 1 ? 'File' : 'Files'
      }?`,
      message: `Remove ${selectedItems.length} selected ${
        selectedItems.length === 1 ? 'item' : 'items'
      } (${formatFileSizeBytes(selectedTotalBytes) || 'linked items'}) from this project?`,
      detail:
        driveUploadCount > 0
          ? `${driveUploadCount} uploaded ${
              driveUploadCount === 1 ? 'file' : 'files'
            } will also be moved to Trash in Google Drive.`
          : 'Linked records will be removed from the project (original Google Drive files are untouched).',
      confirmLabel: `Remove ${selectedItems.length}`,
    });
    if (!ok) return;

    setBulkBusy(true);
    let driveTrashErrors = 0;
    try {
      for (const item of selectedItems) {
        const canTrashInDrive =
          item.source === 'google_drive_upload' &&
          Boolean(item.driveFileId) &&
          isDriveConnected;
        if (canTrashInDrive && item.driveFileId) {
          try {
            if (authRole === 'staff' && activeProjectId) {
              await apiClient.deleteScopedProjectFileFromDrive(
                activeProjectId,
                item.driveFileId
              );
            } else {
              await apiClient.deleteProjectFileFromDrive(item.driveFileId);
            }
          } catch {
            driveTrashErrors += 1;
          }
        }
      }

      const idsToRemove = selectedItems.map((f) => f.id);
      bulkDeleteProjectFiles(idsToRemove);
      clearSelection();

      if (driveTrashErrors > 0) {
        pushToast({
          tone: 'warning',
          message: `Removed ${idsToRemove.length} files from project (${driveTrashErrors} could not be moved to Google Drive trash).`,
        });
      } else {
        pushToast({
          tone: 'success',
          message: `Removed ${idsToRemove.length} ${
            idsToRemove.length === 1 ? 'file' : 'files'
          }.`,
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    if (uploading || !ensureDriveReadyForUpload()) return;
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length === 0) return;

    const targetCat: ProjectFileCategory =
      activeSection === 'site_images' ? 'site_images' : uploadCategory;
    await uploadBatchToDrive(
      dropped,
      targetCat,
      siteImageDateTaken,
      usePhotoFileDate
    );
  };

  const renderListRows = (items: ProjectFileItem[], isSiteImageList = false) => {
    const groupAllSelected =
      items.length > 0 && items.every((item) => selectedIds.has(item.id));
    return (
      <>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {items.map((item) => {
            const catMeta =
              PROJECT_FILE_CATEGORY_META[item.category] ??
              PROJECT_FILE_CATEGORY_META.other;
            const sizeLabel = formatFileSizeBytes(item.sizeBytes);
            const isSelected = selectedIds.has(item.id);
            return (
              <div
                key={item.id}
                className={`border bg-white p-3.5 space-y-2.5 ${
                  isSelected
                    ? 'border-neutral-950 ring-1 ring-neutral-950 bg-[#F7F6F2]'
                    : 'border-stone-300'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => toggleItemSelection(item.id, e.shiftKey)}
                    aria-label={`Select ${item.name}`}
                    aria-pressed={isSelected}
                    className={`mt-0.5 w-5 h-5 shrink-0 border flex items-center justify-center cursor-pointer ${
                      isSelected
                        ? 'bg-neutral-950 border-neutral-950 text-white'
                        : 'bg-white border-stone-400 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="mt-0.5">
                    <FileIconForMime item={item} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-neutral-950 break-words">
                      {item.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className={`px-1.5 py-0.2 border text-[10px] font-mono font-bold uppercase ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabel}
                      </span>
                      {sizeLabel && (
                        <span className="text-[10px] font-mono text-neutral-600 tabular-nums">
                          {sizeLabel}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-neutral-500">
                        {isSiteImageList && item.takenAt
                          ? `Taken ${item.takenAt}`
                          : item.uploadedAt}
                      </span>
                    </div>
                  </div>
                </div>

                {item.notes && (
                  <p className="text-[11px] text-neutral-600 bg-[#F7F6F2] border border-stone-200 px-2.5 py-1.5">
                    {item.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(item)}
                      className="inline-flex items-center gap-1 min-h-9 px-2.5 bg-neutral-950 text-white text-[11px] font-mono uppercase cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Open in App</span>
                    </button>
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 min-h-9 px-2.5 border border-stone-300 bg-white text-neutral-800 text-[11px] font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Drive</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      aria-label={`Edit ${item.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center border border-stone-300 text-neutral-600 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteFile(item)}
                      aria-label={`Remove ${item.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center border border-rose-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block border border-stone-300 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F2F0EA] border-b border-stone-300 text-[10.5px] font-mono uppercase tracking-wider text-neutral-600">
              <tr>
                <th className="pl-3 pr-1 py-2.5 w-9">
                  <input
                    type="checkbox"
                    checked={groupAllSelected}
                    onChange={() => toggleSelectGroup(items)}
                    aria-label="Select all items in list"
                    className="w-4 h-4 accent-neutral-950 cursor-pointer align-middle"
                  />
                </th>
                <th className="px-2.5 py-2.5 font-bold">File / Resource</th>
                <th className="px-2.5 py-2.5 font-bold w-40">Category</th>
                <th className="px-2.5 py-2.5 font-bold w-24 text-right">Size</th>
                <th className="px-2.5 py-2.5 font-bold w-32">
                  {isSiteImageList ? 'Date Taken' : 'Uploaded'}
                </th>
                <th className="px-3 py-2.5 font-bold text-right w-56">View &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {items.map((item) => {
                const catMeta =
                  PROJECT_FILE_CATEGORY_META[item.category] ??
                  PROJECT_FILE_CATEGORY_META.other;
                const sizeLabel = formatFileSizeBytes(item.sizeBytes);
                const isSelected = selectedIds.has(item.id);
                return (
                  <tr
                    key={item.id}
                    className={`align-middle ${
                      isSelected ? 'bg-[#F2F0EA]/90' : 'hover:bg-[#F7F6F2]/70'
                    }`}
                  >
                    <td className="pl-3 pr-1 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) =>
                          toggleItemSelection(
                            item.id,
                            (e.nativeEvent as MouseEvent).shiftKey
                          )
                        }
                        aria-label={`Select ${item.name}`}
                        className="w-4 h-4 accent-neutral-950 cursor-pointer align-middle"
                      />
                    </td>
                    <td className="px-2.5 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5">
                          <FileIconForMime item={item} />
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setPreviewFile(item)}
                            className="font-bold text-neutral-950 hover:underline text-left cursor-pointer"
                          >
                            {item.name}
                          </button>
                          {item.notes && (
                            <div className="text-[11px] text-neutral-500 mt-0.5">
                              {item.notes}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 border text-[10px] font-mono font-bold uppercase ${catMeta.badgeClass}`}
                      >
                        {catMeta.label}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[11px] text-neutral-700 whitespace-nowrap tabular-nums">
                      {sizeLabel ||
                        (item.driveFolderId && !item.driveFileId ? 'Folder' : 'Linked')}
                    </td>
                    <td className="px-2.5 py-2.5 text-[11px] text-neutral-600 whitespace-nowrap">
                      <div className="font-mono tabular-nums">
                        {isSiteImageList && item.takenAt
                          ? item.takenAt
                          : item.uploadedAt}
                      </div>
                      {item.uploadedBy && (
                        <div className="text-[10px] text-neutral-500 truncate max-w-[120px]">
                          {item.uploadedBy}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Open</span>
                        </button>
                        <a
                          href={item.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open directly in Google Drive"
                          className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-[11px] font-semibold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Drive</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className="p-1.5 text-neutral-500 hover:text-neutral-950 hover:bg-stone-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFile(item)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDropFiles(e)}
      className="relative max-w-6xl mx-auto p-3 sm:p-5 space-y-4"
    >
      {isDragOver && (
        <div className="fixed inset-0 z-40 pointer-events-none bg-neutral-950/35 flex items-center justify-center p-4">
          <div className="border-2 border-dashed border-neutral-950 bg-white px-8 py-6 text-center shadow-2xl space-y-1.5">
            <Upload className="w-8 h-8 text-neutral-950 mx-auto" />
            <div className="text-sm font-bold text-neutral-950">
              Drop files to upload to Google Drive
            </div>
            <div className="text-xs text-neutral-600">
              Target:{' '}
              <span className="font-mono font-semibold">
                {activeSection === 'site_images'
                  ? 'Site Images (auto-segregated by Date Taken)'
                  : PROJECT_FILE_CATEGORY_META[uploadCategory].label}
              </span>
            </div>
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />
      <input
        ref={siteImageInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleSiteImagesSelected}
        className="hidden"
      />

      {/* Top Header Banner */}
      <div className="border border-stone-300 bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                Google Drive Document Vault
              </span>
              <button
                type="button"
                onClick={() => {
                  setSettingsSubTab('sync_storage');
                  setActiveAppTab('settings');
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[10px] font-mono uppercase cursor-pointer ${
                  isDriveConnected
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-amber-300 bg-amber-50 text-amber-800'
                }`}
              >
                <Cloud className="w-3 h-3 shrink-0" />
                <span>
                  {statusLoading
                    ? 'Checking Drive...'
                    : isDriveConnected
                      ? `Connected: ${driveStatus?.accountEmail || 'Google Drive'}`
                      : 'Drive Not Connected · Link Mode'}
                </span>
              </button>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5 truncate">
              Project Files — {projectDisplayName}
            </h2>
            <p className="text-xs text-neutral-600 mt-0.5">
              Store plans, drawings, reports, permits &amp; date-grouped site progress photos in Google Drive. Preview in-app or jump straight to Drive.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {project.googleDriveFolderId && (
              <a
                href={`https://drive.google.com/drive/folders/${encodeURIComponent(project.googleDriveFolderId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 transition"
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Project Folder ↗</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setLinkCategory(
                  activeSection === 'site_images'
                    ? 'site_images'
                    : categoryFilter === 'all'
                      ? 'plans'
                      : categoryFilter
                );
                setLinkTakenAt(siteImageDateTaken);
                setLinkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>Paste Drive Link</span>
            </button>

            <div className="inline-flex items-center border border-neutral-950 bg-neutral-950">
              <select
                aria-label="Target category for Google Drive upload"
                value={uploadCategory}
                onChange={(e) =>
                  setUploadCategory(e.target.value as ProjectFileCategory)
                }
                className="min-h-9 bg-neutral-900 text-white text-[11px] font-mono px-2 border-r border-stone-700 focus:outline-none cursor-pointer"
              >
                {PROJECT_FILE_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROJECT_FILE_CATEGORY_META[cat].shortLabel}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={uploading}
                onClick={handleOpenUploadPicker}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {uploading
                    ? uploadProgress
                      ? `Uploading ${uploadProgress.current}/${uploadProgress.total}`
                      : 'Uploading...'
                    : 'Upload to Drive'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Section Tabs + View Switcher Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
          <div className="inline-flex border border-stone-300 bg-[#F2F0EA] p-0.5">
            <button
              type="button"
              onClick={() => switchSection('documents')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase cursor-pointer transition ${
                activeSection === 'documents'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'text-neutral-700 hover:text-neutral-950'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Project Documents</span>
              <span
                className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                  activeSection === 'documents'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-neutral-700'
                }`}
              >
                {documentFiles.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => switchSection('site_images')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase cursor-pointer transition ${
                activeSection === 'site_images'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'text-neutral-700 hover:text-neutral-950'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Site Images</span>
              <span
                className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                  activeSection === 'site_images'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-neutral-700'
                }`}
              >
                {siteImageFiles.length}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1 border border-stone-300 bg-[#F2F0EA] px-2 py-1 text-[11px] font-mono text-neutral-700">
              <ArrowUpDown className="w-3 h-3 text-neutral-500" />
              <select
                aria-label="Sort files"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProjectFileSortMode)}
                className="bg-transparent focus:outline-none cursor-pointer font-semibold text-neutral-900"
              >
                <option value="newest">Newest First</option>
                <option value="name_asc">Name A–Z</option>
                <option value="size_desc">Largest First</option>
                <option value="category">Category</option>
              </select>
            </label>

            <div
              role="group"
              aria-label="Files view mode"
              className="inline-flex border border-stone-300 bg-[#F2F0EA] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode('card')}
                aria-pressed={viewMode === 'card'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono uppercase cursor-pointer transition ${
                  viewMode === 'card'
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'text-neutral-700 hover:text-neutral-950'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Card View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono uppercase cursor-pointer transition ${
                  viewMode === 'list'
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'text-neutral-700 hover:text-neutral-950'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
                <span>List View</span>
              </button>
            </div>
          </div>
        </div>

        {uploadProgress && (
          <div className="border border-teal-300 bg-teal-50/70 px-3 py-2 text-xs text-teal-950 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">
                Uploading <strong>{uploadProgress.current}</strong> of{' '}
                <strong>{uploadProgress.total}</strong>: {uploadProgress.fileName}
              </span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums shrink-0">
              {Math.round((uploadProgress.current / uploadProgress.total) * 100)}%
            </span>
          </div>
        )}

        {!statusLoading && !isDriveConnected && (
          <div className="border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Direct upload requires Google Drive authorization.</strong> You can connect Google Drive in Settings or paste any Drive file/folder link right now.
            </span>
            <button
              type="button"
              onClick={() => {
                setSettingsSubTab('sync_storage');
                setActiveAppTab('settings');
              }}
              className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              Configure Google Drive
            </button>
          </div>
        )}
      </div>

      {/* Site Images Quick Capture & Date Taken Upload Strip */}
      {activeSection === 'site_images' ? (
        <div className="border border-stone-300 bg-[#F2F0EA] p-3 space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={handleOpenSiteImagePicker}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload Site Photos</span>
              </button>

              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  if (!ensureDriveReadyForUpload()) return;
                  setCameraModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-teal-700 bg-teal-700 hover:bg-teal-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Take Site Photo</span>
              </button>

              <label className="inline-flex items-center gap-1.5 border border-stone-300 bg-white px-2.5 min-h-9 text-xs">
                <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                <span className="text-[10.5px] font-mono uppercase text-neutral-600">
                  {usePhotoFileDate ? 'Fallback Date:' : 'Date Taken:'}
                </span>
                <input
                  type="date"
                  value={siteImageDateTaken}
                  onChange={(e) => setSiteImageDateTaken(e.target.value)}
                  className="text-xs font-mono text-neutral-900 focus:outline-none"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-700 cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={usePhotoFileDate}
                  onChange={(e) => setUsePhotoFileDate(e.target.checked)}
                />
                <span>Auto-detect photo Date Taken (EXIF / filename)</span>
              </label>
            </div>

            <div className="relative w-full lg:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search site images or YYYY-MM-DD..."
                className="w-full min-h-9 border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>
          </div>

          {allSiteImageDateGroups.length > 1 && (
            <div className="flex flex-nowrap overflow-x-auto gap-1 pt-1 border-t border-stone-300/70">
              <button
                type="button"
                onClick={() => setSiteImageDateFilter('all')}
                className={`shrink-0 px-2.5 py-1 text-[10.5px] font-mono uppercase cursor-pointer transition ${
                  siteImageDateFilter === 'all'
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                }`}
              >
                All Dates ({siteImageFiles.length})
              </button>
              {allSiteImageDateGroups.map((g) => (
                <button
                  key={g.date}
                  type="button"
                  onClick={() => setSiteImageDateFilter(g.date)}
                  className={`shrink-0 px-2.5 py-1 text-[10.5px] font-mono cursor-pointer transition ${
                    siteImageDateFilter === g.date
                      ? 'bg-neutral-950 text-white font-bold'
                      : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                  }`}
                >
                  {g.date} ({g.files.length})
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Category Filter Strip + Search for Project Documents */
        <div className="border border-stone-300 bg-[#F2F0EA] p-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-nowrap overflow-x-auto pb-1 lg:pb-0 gap-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`shrink-0 inline-flex items-center gap-1.5 min-h-8 px-2.5 text-xs font-mono uppercase cursor-pointer transition ${
                categoryFilter === 'all'
                  ? 'bg-neutral-950 text-white font-bold'
                  : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
              }`}
            >
              <span>All</span>
              <span
                className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                  categoryFilter === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-100 text-neutral-700'
                }`}
              >
                {documentFiles.length}
              </span>
            </button>

            {DOCUMENT_FILE_CATEGORY_ORDER.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-8 px-2.5 text-xs font-mono uppercase cursor-pointer transition ${
                    active
                      ? 'bg-neutral-950 text-white font-bold'
                      : 'border border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                  }`}
                >
                  <span>{PROJECT_FILE_CATEGORY_META[cat].shortLabel}</span>
                  <span
                    className={`px-1.5 py-0.2 text-[10px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-100 text-neutral-700'
                    }`}
                  >
                    {categoryCounts[cat]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter plans, reports, notes..."
              className="w-full min-h-9 border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Sticky Bulk Multi-Selection Toolbar */}
      {(selectedItems.length > 0 || visibleOrderedIds.length > 0) && (
        <div
          className={`border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
            selectedItems.length > 0
              ? 'sticky top-2 z-30 border-neutral-950 bg-neutral-950 text-white shadow-lg'
              : 'border-stone-300 bg-white text-neutral-700'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-mono uppercase cursor-pointer ${
                selectedItems.length > 0
                  ? 'border-stone-600 bg-neutral-900 text-white hover:bg-neutral-800'
                  : 'border-stone-300 bg-[#F2F0EA] text-neutral-800 hover:border-neutral-950'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {allVisibleSelected
                  ? `Deselect All (${visibleOrderedIds.length})`
                  : `Select All (${visibleOrderedIds.length})`}
              </span>
            </button>

            {selectedItems.length > 0 ? (
              <span className="font-mono text-[11px] text-stone-200 tabular-nums">
                <strong>{selectedItems.length}</strong> selected
                {selectedTotalBytes > 0 && ` · ${formatFileSizeBytes(selectedTotalBytes)}`}
              </span>
            ) : (
              <span className="text-[11px] text-neutral-500">
                Tip: Check items or <span className="font-mono">Shift+Click</span> to select a range, or drag &amp; drop files here to upload.
              </span>
            )}
          </div>

          {selectedItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleOpenBulkEdit}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-stone-100 text-neutral-950 text-[11px] font-mono font-bold uppercase cursor-pointer disabled:opacity-60"
              >
                <Pencil className="w-3 h-3" />
                <span>Modify Selected</span>
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkDelete()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-mono font-bold uppercase cursor-pointer disabled:opacity-60"
              >
                {bulkBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Trash2 className="w-3 h-3" />
                )}
                <span>Delete Selected</span>
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={clearSelection}
                className="inline-flex items-center gap-1 px-2 py-1 border border-stone-600 text-stone-200 hover:text-white text-[11px] font-mono uppercase cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area */}
      {activeSection === 'site_images' ? (
        groupedSiteImages.length === 0 ? (
          <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
            <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" />
            <div className="text-sm font-bold text-neutral-800">
              {siteImageFiles.length === 0
                ? 'No site images uploaded yet'
                : 'No site images match your search'}
            </div>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              Upload or drag &amp; drop multiple site photos at once, or capture directly with your camera. Photos are automatically segregated into <span className="font-mono">Site Images / YYYY-MM-DD</span> folders in Google Drive using each photo&apos;s capture date.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedSiteImages.map((group) => {
              const groupDriveFolderId = group.files.find(
                (f) => f.source === 'google_drive_upload' && f.driveFolderId
              )?.driveFolderId;
              const groupAllSelected =
                group.files.length > 0 &&
                group.files.every((f) => selectedIds.has(f.id));
              return (
                <section key={group.date} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border border-stone-300 bg-[#F2F0EA]">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleSelectGroup(group.files)}
                        aria-label={`Select all photos for ${group.date}`}
                        aria-pressed={groupAllSelected}
                        title="Select or deselect this date group"
                        className={`w-5 h-5 shrink-0 border flex items-center justify-center cursor-pointer ${
                          groupAllSelected
                            ? 'bg-neutral-950 border-neutral-950 text-white'
                            : 'bg-white border-stone-400 text-transparent hover:border-neutral-950'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <Calendar className="w-4 h-4 text-teal-800 shrink-0" />
                      <h3 className="text-xs sm:text-sm font-bold text-neutral-950 truncate">
                        {formatReadableTakenDate(group.date)}
                      </h3>
                      {group.date !== 'Unknown Date' && (
                        <span className="text-[11px] font-mono text-neutral-500">
                          ({group.date})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {groupDriveFolderId && (
                        <a
                          href={`https://drive.google.com/drive/folders/${encodeURIComponent(groupDriveFolderId)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 border border-stone-300 bg-white hover:border-neutral-950 text-[10.5px] font-semibold text-neutral-800"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Drive Folder ↗</span>
                        </a>
                      )}
                      <span className="px-2 py-0.5 border border-stone-300 bg-white text-[10.5px] font-mono font-bold text-neutral-700">
                        {group.files.length}{' '}
                        {group.files.length === 1 ? 'photo' : 'photos'}
                      </span>
                    </div>
                  </div>

                  {viewMode === 'card' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {group.files.map((item) => (
                        <ProjectFileCard
                          key={item.id}
                          item={item}
                          authRole={authRole}
                          activeProjectId={activeProjectId}
                          showCategoryBadge={false}
                          isSelected={selectedIds.has(item.id)}
                          anySelected={selectedIds.size > 0}
                          onToggleSelect={toggleItemSelection}
                          onPreview={setPreviewFile}
                          onEdit={handleOpenEdit}
                          onDelete={(target) => void handleDeleteFile(target)}
                        />
                      ))}
                    </div>
                  ) : (
                    renderListRows(group.files, true)
                  )}
                </section>
              );
            })}
          </div>
        )
      ) : filteredDocumentFiles.length === 0 ? (
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
          <FolderOpen className="w-8 h-8 text-stone-300 mx-auto" />
          <div className="text-sm font-bold text-neutral-800">
            {documentFiles.length === 0
              ? 'No project documents stored yet'
              : 'No files match the selected filter'}
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            {documentFiles.length === 0
              ? `Upload or drag & drop PDF plans, reports, and references directly to Google Drive (up to ${formatFileSizeBytes(maxUploadBytes)} per file), or paste any existing Google Drive file or folder link.`
              : 'Try switching category filters or clearing your search query.'}
          </p>
        </div>
      ) : viewMode === 'card' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredDocumentFiles.map((item) => (
            <ProjectFileCard
              key={item.id}
              item={item}
              authRole={authRole}
              activeProjectId={activeProjectId}
              isSelected={selectedIds.has(item.id)}
              anySelected={selectedIds.size > 0}
              onToggleSelect={toggleItemSelection}
              onPreview={setPreviewFile}
              onEdit={handleOpenEdit}
              onDelete={(target) => void handleDeleteFile(target)}
            />
          ))}
        </div>
      ) : (
        renderListRows(filteredDocumentFiles, false)
      )}

      {/* Paste Google Drive Link Modal */}
      {linkModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Paste Google Drive File or Folder Link"
            className="fixed inset-0 z-50 bg-neutral-950/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setLinkModalOpen(false)}
          >
            <div
              className="bg-white w-full sm:max-w-lg border border-stone-300 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-neutral-900" />
                  <h3 className="text-sm font-bold text-neutral-950">
                    Link Google Drive File or Folder
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1 border border-stone-300 bg-white text-neutral-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDriveLink} className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Google Drive URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... or .../drive/folders/..."
                    className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
                  />
                  {linkUrl.trim() && (
                    <div
                      className={`text-[10.5px] mt-1 font-medium ${
                        parsedLinkPreview ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {parsedLinkPreview
                        ? `Detected valid Google Drive ${parsedLinkPreview.kind} (${parsedLinkPreview.id})`
                        : 'URL must be a drive.google.com or docs.google.com link'}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={linkName}
                      onChange={(e) => setLinkName(e.target.value)}
                      placeholder="e.g. Structural Foundation Plan Rev B"
                      className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                      Category
                    </label>
                    <select
                      value={linkCategory}
                      onChange={(e) =>
                        setLinkCategory(e.target.value as ProjectFileCategory)
                      }
                      className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
                    >
                      {PROJECT_FILE_CATEGORY_ORDER.map((cat) => (
                        <option key={cat} value={cat}>
                          {PROJECT_FILE_CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {linkCategory === 'site_images' && (
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                      Date Taken
                    </label>
                    <input
                      type="date"
                      value={linkTakenAt}
                      onChange={(e) => setLinkTakenAt(e.target.value)}
                      className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs font-mono text-neutral-900 focus:border-neutral-950 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Notes / Revision Info
                  </label>
                  <input
                    type="text"
                    value={linkNotes}
                    onChange={(e) => setLinkNotes(e.target.value)}
                    placeholder="Optional revision number, sender, or sheet range"
                    className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs text-neutral-800 focus:border-neutral-950 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => setLinkModalOpen(false)}
                    className="px-4 py-2 border border-stone-300 bg-white text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!parsedLinkPreview || !linkName.trim()}
                    className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    Save File Link
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Edit File Metadata Modal */}
      {editingFile &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit File Details"
            className="fixed inset-0 z-50 bg-neutral-950/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setEditingFile(null)}
          >
            <div
              className="bg-white w-full sm:max-w-md border border-stone-300 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950">Edit File Details</h3>
                <button
                  type="button"
                  onClick={() => setEditingFile(null)}
                  aria-label="Close modal"
                  className="p-1 border border-stone-300 bg-white text-neutral-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveEdit} className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) =>
                      setEditCategory(e.target.value as ProjectFileCategory)
                    }
                    className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
                  >
                    {PROJECT_FILE_CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {PROJECT_FILE_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
                {(editCategory === 'site_images' || editTakenAt) && (
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                      Date Taken
                    </label>
                    <input
                      type="date"
                      value={editTakenAt}
                      onChange={(e) => setEditTakenAt(e.target.value)}
                      className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs font-mono text-neutral-900 focus:border-neutral-950 focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs text-neutral-800 focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => setEditingFile(null)}
                    className="px-4 py-2 border border-stone-300 bg-white text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 bg-neutral-950 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
                  >
                    {savingEdit ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Bulk Modify Selected Files Modal */}
      {bulkEditOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bulk Modify Selected Files"
            className="fixed inset-0 z-50 bg-neutral-950/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !bulkBusy && setBulkEditOpen(false)}
          >
            <div
              className="bg-white w-full sm:max-w-md border border-stone-300 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950">
                  Modify {selectedItems.length} Selected{' '}
                  {selectedItems.length === 1 ? 'File' : 'Files'}
                </h3>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setBulkEditOpen(false)}
                  aria-label="Close modal"
                  className="p-1 border border-stone-300 bg-white text-neutral-600 cursor-pointer disabled:opacity-60"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveBulkEdit} className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Category
                  </label>
                  <select
                    value={bulkCategory}
                    onChange={(e) =>
                      setBulkCategory(e.target.value as 'keep' | ProjectFileCategory)
                    }
                    className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
                  >
                    <option value="keep">Keep existing categories</option>
                    {PROJECT_FILE_CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {PROJECT_FILE_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                {(bulkCategory === 'site_images' ||
                  (bulkCategory === 'keep' &&
                    selectedItems.some((f) => f.category === 'site_images'))) && (
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600">
                      Date Taken (relocates uploaded Drive photos)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={bulkTakenAtMode}
                        onChange={(e) =>
                          setBulkTakenAtMode(e.target.value as 'keep' | 'set')
                        }
                        className="min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
                      >
                        <option value="keep">Keep existing dates</option>
                        <option value="set">Set Date Taken</option>
                      </select>
                      {bulkTakenAtMode === 'set' && (
                        <input
                          type="date"
                          required
                          value={bulkTakenAt}
                          onChange={(e) => setBulkTakenAt(e.target.value)}
                          className="flex-1 min-h-10 border border-stone-300 px-3 py-1.5 text-xs font-mono text-neutral-900 focus:border-neutral-950 focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600">
                    Notes
                  </label>
                  <select
                    value={bulkNotesMode}
                    onChange={(e) =>
                      setBulkNotesMode(
                        e.target.value as 'keep' | 'replace' | 'append'
                      )
                    }
                    className="w-full min-h-10 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none"
                  >
                    <option value="keep">Keep existing notes</option>
                    <option value="append">Append note to all selected</option>
                    <option value="replace">Replace notes on all selected</option>
                  </select>
                  {bulkNotesMode !== 'keep' && (
                    <input
                      type="text"
                      value={bulkNotes}
                      onChange={(e) => setBulkNotes(e.target.value)}
                      placeholder={
                        bulkNotesMode === 'append'
                          ? 'Text to append (leave blank for none)'
                          : 'New notes (leave blank to clear notes)'
                      }
                      className="w-full min-h-10 border border-stone-300 px-3 py-1.5 text-xs text-neutral-800 focus:border-neutral-950 focus:outline-none"
                    />
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setBulkEditOpen(false)}
                    className="px-4 py-2 border border-stone-300 bg-white text-xs font-semibold text-neutral-700 cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkBusy}
                    className="px-4 py-2 bg-neutral-950 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
                  >
                    {bulkBusy ? 'Applying...' : 'Apply Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <CameraCaptureModal
        open={cameraModalOpen}
        title="Capture Site Photo"
        subtitle={`Uploads directly to Google Drive Site Images / ${usePhotoFileDate ? todayIso : siteImageDateTaken || todayIso}`}
        aspectMode="free"
        defaultFacingMode="environment"
        fileNamePrefix="site-photo"
        onClose={() => setCameraModalOpen(false)}
        onCapture={handleCameraSiteCapture}
      />

      <FilePreviewModal
        file={previewFile}
        files={visibleOrderedItems}
        onSelectFile={setPreviewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
}
