import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Camera,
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

function ProjectFileCard({
  item,
  authRole,
  activeProjectId,
  showCategoryBadge = true,
  onPreview,
  onEdit,
  onDelete,
}: {
  item: ProjectFileItem;
  authRole?: string | null;
  activeProjectId?: string | null;
  showCategoryBadge?: boolean;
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
    <div className="group border border-stone-300 bg-white flex flex-col overflow-hidden hover:border-neutral-950 transition">
      {/* Thumbnail / Type Preview Area */}
      <button
        type="button"
        onClick={() => onPreview(item)}
        className="relative aspect-[4/3] w-full bg-[#F2F0EA] border-b border-stone-200 overflow-hidden flex items-center justify-center cursor-pointer text-left"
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

        {showCategoryBadge && (
          <span
            className={`absolute top-2 left-2 px-1.5 py-0.5 border text-[9.5px] font-mono font-bold uppercase shadow-2xs ${catMeta.badgeClass}`}
          >
            {catMeta.shortLabel}
          </span>
        )}
        {sizeLabel && (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-neutral-950/75 text-white text-[9.5px] font-mono tabular-nums">
            {sizeLabel}
          </span>
        )}
      </button>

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
  const deleteProjectFile = useProjectStore((s) => s.deleteProjectFile);
  const setActiveAppTab = useUiStore((s) => s.setActiveAppTab);
  const setSettingsSubTab = useUiStore((s) => s.setSettingsSubTab);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const siteImageInputRef = useRef<HTMLInputElement>(null);

  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatusDto | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [activeSection, setActiveSection] = useState<'documents' | 'site_images'>('documents');
  const [viewMode, setViewMode] = useState<'list' | 'card'>('list');

  const [uploadCategory, setUploadCategory] = useState<ProjectFileCategory>('plans');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectFileCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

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
    return documentFiles.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        return false;
      }
      return matchesSearch(f, q);
    });
  }, [documentFiles, categoryFilter, searchQuery]);

  const groupedSiteImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matching = siteImageFiles.filter((f) => matchesSearch(f, q));
    return groupProjectFilesByTakenDate(matching);
  }, [siteImageFiles, searchQuery]);

  const maxUploadBytes = driveStatus?.maxUploadBytes ?? MAX_GOOGLE_DRIVE_UPLOAD_BYTES;
  const isDriveConnected = !isSuperAdmin || Boolean(driveStatus?.connected);

  const switchSection = (next: 'documents' | 'site_images') => {
    setActiveSection(next);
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
      for (const file of selected) {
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

  const renderListRows = (items: ProjectFileItem[], isSiteImageList = false) => (
    <>
      {/* Mobile Cards */}
      <div className="md:hidden space-y-2.5">
        {items.map((item) => {
          const catMeta =
            PROJECT_FILE_CATEGORY_META[item.category] ??
            PROJECT_FILE_CATEGORY_META.other;
          const sizeLabel = formatFileSizeBytes(item.sizeBytes);
          return (
            <div
              key={item.id}
              className="border border-stone-300 bg-white p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2 min-w-0">
                <div className="mt-0.5">
                  <FileIconForMime item={item} />
                </div>
                <div className="min-w-0">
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
              <th className="px-3 py-2.5 font-bold">File / Resource</th>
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
              return (
                <tr key={item.id} className="hover:bg-[#F7F6F2]/70 align-middle">
                  <td className="px-3 py-2.5">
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

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4">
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
                <span>{uploading ? 'Uploading...' : 'Upload to Drive'}</span>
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
              Upload multiple site photos at once or capture directly with your camera. Photos are automatically segregated into <span className="font-mono">Site Images / YYYY-MM-DD</span> folders in Google Drive using each photo&apos;s capture date.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedSiteImages.map((group) => {
              const groupDriveFolderId = group.files.find(
                (f) => f.source === 'google_drive_upload' && f.driveFolderId
              )?.driveFolderId;
              return (
                <section key={group.date} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border border-stone-300 bg-[#F2F0EA]">
                    <div className="flex items-center gap-2 min-w-0">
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
              ? `Upload PDF plans, reports, and references directly to Google Drive (up to ${formatFileSizeBytes(maxUploadBytes)} per file), or paste any existing Google Drive file or folder link.`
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

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
