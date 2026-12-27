import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Cloud,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFileSizeBytes,
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  parseGoogleDriveUrl,
  PROJECT_FILE_CATEGORY_META,
  PROJECT_FILE_CATEGORY_ORDER,
} from '@/entities/project/projectFiles';
import type { ProjectFileCategory, ProjectFileItem } from '@/entities/project/types';
import { apiClient, ApiError, type GoogleDriveStatusDto } from '@/shared/api/client';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { FilePreviewModal } from './FilePreviewModal';

function FileIconForMime({ item }: { item: ProjectFileItem }) {
  if (item.driveFolderId && !item.driveFileId) {
    return <FolderOpen className="w-4 h-4 text-amber-700 shrink-0" />;
  }
  const mime = (item.mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) {
    return <ImageIcon className="w-4 h-4 text-sky-700 shrink-0" />;
  }
  if (mime === 'application/pdf') {
    return <FileText className="w-4 h-4 text-rose-700 shrink-0" />;
  }
  return <FileIcon className="w-4 h-4 text-neutral-700 shrink-0" />;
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

  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatusDto | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<ProjectFileCategory>('plans');

  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectFileCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Link modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkCategory, setLinkCategory] = useState<ProjectFileCategory>('plans');
  const [linkNotes, setLinkNotes] = useState('');

  // Edit metadata modal state
  const [editingFile, setEditingFile] = useState<ProjectFileItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProjectFileCategory>('plans');
  const [editNotes, setEditNotes] = useState('');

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

  const categoryCounts = useMemo(() => {
    const counts: Record<ProjectFileCategory, number> = {
      plans: 0,
      reports: 0,
      references: 0,
      permits: 0,
      other: 0,
    };
    for (const f of files) {
      counts[f.category] = (counts[f.category] ?? 0) + 1;
    }
    return counts;
  }, [files]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        PROJECT_FILE_CATEGORY_META[f.category].label.toLowerCase().includes(q) ||
        (f.mimeType ?? '').toLowerCase().includes(q) ||
        (f.notes ?? '').toLowerCase().includes(q) ||
        (f.uploadedBy ?? '').toLowerCase().includes(q)
      );
    });
  }, [files, categoryFilter, searchQuery]);

  const maxUploadBytes = driveStatus?.maxUploadBytes ?? MAX_GOOGLE_DRIVE_UPLOAD_BYTES;
  const isDriveConnected = !isSuperAdmin || Boolean(driveStatus?.connected);

  const handleOpenUploadPicker = () => {
    if (isSuperAdmin && !driveStatus?.connected) {
      pushToast({
        tone: 'info',
        message:
          'Connect Google Drive in Settings -> Sync & Storage to upload directly, or use Paste Drive Link.',
      });
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    setUploading(true);
    let currentFolderId = project.googleDriveFolderId;
    let uploadedCount = 0;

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
          const res =
            authRole === 'staff' && activeProjectId
              ? await apiClient.uploadScopedProjectFileToDrive({
                  projectId: activeProjectId,
                  file,
                  category: uploadCategory,
                })
              : await apiClient.uploadProjectFileToDrive({
                  file,
                  projectName: projectDisplayName,
                  projectFolderId: currentFolderId,
                  category: uploadCategory,
                });
          if (res.projectFolderId) {
            currentFolderId = res.projectFolderId;
          }
          addProjectFile(res.file, res.projectFolderId);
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
        pushToast({
          tone: 'success',
          message: `Uploaded ${uploadedCount} ${uploadedCount === 1 ? 'file' : 'files'} to Google Drive (${PROJECT_FILE_CATEGORY_META[uploadCategory].label}).`,
        });
      }
    } finally {
      setUploading(false);
    }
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
    setEditNotes(item.notes ?? '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFile || !editName.trim()) return;
    updateProjectFile(editingFile.id, {
      name: editName.trim(),
      category: editCategory,
      notes: editNotes.trim() || undefined,
    });
    setEditingFile(null);
    pushToast({ tone: 'success', message: 'File details updated.' });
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

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFilesSelected}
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
              Store plans, drawings, reports, references &amp; permits in Google Drive. Open previews in-app or jump straight to Drive.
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
                  categoryFilter === 'all' ? 'plans' : categoryFilter
                );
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

      {/* Category Filter Strip + Search */}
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
              {files.length}
            </span>
          </button>

          {PROJECT_FILE_CATEGORY_ORDER.map((cat) => {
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

      {/* Files List */}
      {filteredFiles.length === 0 ? (
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
          <FolderOpen className="w-8 h-8 text-stone-300 mx-auto" />
          <div className="text-sm font-bold text-neutral-800">
            {files.length === 0
              ? 'No project files stored yet'
              : 'No files match the selected filter'}
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            {files.length === 0
              ? `Upload PDF plans, reports, and references directly to Google Drive (up to ${formatFileSizeBytes(maxUploadBytes)} per file), or paste any existing Google Drive file or folder link.`
              : 'Try switching category filters or clearing your search query.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredFiles.map((item) => {
              const catMeta =
                PROJECT_FILE_CATEGORY_META[item.category] ??
                PROJECT_FILE_CATEGORY_META.other;
              const sizeLabel = formatFileSizeBytes(item.sizeBytes);
              return (
                <div
                  key={item.id}
                  className="border border-stone-300 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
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
                            {item.uploadedAt}
                          </span>
                        </div>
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
                  <th className="px-2.5 py-2.5 font-bold w-32">Uploaded</th>
                  <th className="px-3 py-2.5 font-bold text-right w-56">View &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredFiles.map((item) => {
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
                        {sizeLabel || (item.driveFolderId && !item.driveFileId ? 'Folder' : 'Linked')}
                      </td>
                      <td className="px-2.5 py-2.5 text-[11px] text-neutral-600 whitespace-nowrap">
                        <div className="font-mono tabular-nums">{item.uploadedAt}</div>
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
                    className="px-4 py-2 bg-neutral-950 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
