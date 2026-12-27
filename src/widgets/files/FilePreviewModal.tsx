import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, FileText, FolderOpen, X } from 'lucide-react';
import {
  formatFileSizeBytes,
  getAdminDriveFileContentUrl,
  PROJECT_FILE_CATEGORY_META,
  resolveInAppPreviewKind,
} from '@/entities/project/projectFiles';
import type { ProjectFileItem } from '@/entities/project/types';
import { useAuthStore } from '@/shared/state/authStore';
import { useProjectStore } from '@/shared/state/projectStore';

export function FilePreviewModal({
  file,
  onClose,
}: {
  file: ProjectFileItem | null;
  onClose: () => void;
}) {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  useEffect(() => {
    setImageLoadFailed(false);
  }, [file?.id]);

  useEffect(() => {
    if (!file) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [file, onClose]);

  const authRole = useAuthStore((s) => s.user?.role);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);

  if (!file) return null;

  const previewKind = resolveInAppPreviewKind(file);
  const categoryMeta =
    PROJECT_FILE_CATEGORY_META[file.category] ?? PROJECT_FILE_CATEGORY_META.other;
  const sizeLabel = formatFileSizeBytes(file.sizeBytes);
  const streamUrl = file.driveFileId
    ? authRole === 'staff' && activeProjectId
      ? `/api/admin/staff/projects/${encodeURIComponent(activeProjectId)}/files/content/${encodeURIComponent(file.driveFileId)}`
      : getAdminDriveFileContentUrl(file.driveFileId)
    : undefined;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.name}`}
      className="fixed inset-0 z-50 bg-neutral-950/65 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88dvh] bg-white border border-stone-300 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 border text-[10px] font-mono font-bold uppercase ${categoryMeta.badgeClass}`}
              >
                {categoryMeta.label}
              </span>
              {sizeLabel && (
                <span className="text-[11px] font-mono text-neutral-600 tabular-nums">
                  {sizeLabel}
                </span>
              )}
              <span className="text-[11px] font-mono text-neutral-500">
                {file.uploadedAt}
              </span>
            </div>
            <h3 className="text-sm font-bold text-neutral-950 truncate mt-1">
              {file.name}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={file.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider transition"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Open in Google Drive</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close file preview"
              className="p-2 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 min-h-0 bg-stone-100 flex flex-col">
          {previewKind === 'image' && streamUrl && !imageLoadFailed ? (
            <div className="flex-1 overflow-auto flex items-center justify-center p-4">
              <img
                src={streamUrl}
                alt={file.name}
                onError={() => setImageLoadFailed(true)}
                className="max-w-full max-h-full object-contain border border-stone-300 bg-white shadow-sm"
              />
            </div>
          ) : previewKind === 'pdf' && streamUrl ? (
            <iframe
              title={`PDF Preview — ${file.name}`}
              src={streamUrl}
              className="w-full flex-1 border-0 bg-white"
            />
          ) : previewKind === 'drive_embed' && file.previewUrl ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span>
                  Embedded Google Drive viewer — if sign-in or permissions prevent inline display, use <strong>Open in Google Drive</strong>.
                </span>
              </div>
              <iframe
                title={`Google Drive Preview — ${file.name}`}
                src={file.previewUrl}
                allow="autoplay"
                className="w-full flex-1 border-0 bg-white"
              />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="max-w-md w-full border border-stone-300 bg-white p-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto bg-[#F2F0EA] border border-stone-300 flex items-center justify-center text-neutral-800">
                  {file.driveFolderId && !file.driveFileId ? (
                    <FolderOpen className="w-6 h-6" />
                  ) : (
                    <FileText className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-neutral-950">
                    {file.driveFolderId && !file.driveFileId
                      ? 'Google Drive Folder Link'
                      : 'Preview Opens in Google Drive'}
                  </h4>
                  <p className="text-xs text-neutral-600 mt-1">
                    {imageLoadFailed
                      ? 'Inline preview could not load (you may be offline or Google Drive credentials need reconnecting).'
                      : 'This file format opens directly inside Google Drive for full viewing and download.'}
                  </p>
                  {file.notes && (
                    <p className="text-xs text-neutral-700 bg-[#F7F6F2] border border-stone-200 p-2 mt-2 text-left">
                      {file.notes}
                    </p>
                  )}
                </div>
                <a
                  href={file.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open in Google Drive</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
