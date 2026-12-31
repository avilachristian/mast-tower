import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  X,
} from 'lucide-react';
import {
  formatFileSizeBytes,
  PROJECT_FILE_CATEGORY_META,
  resolveInAppPreviewKind,
  resolveProjectFileStreamUrl,
} from '@/entities/project/projectFiles';
import type { ProjectFileItem } from '@/entities/project/types';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';

export function FilePreviewModal({
  file,
  files,
  onSelectFile,
  onClose,
}: {
  file: ProjectFileItem | null;
  files?: ProjectFileItem[];
  onSelectFile?: (next: ProjectFileItem) => void;
  onClose: () => void;
}) {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  useEffect(() => {
    setImageLoadFailed(false);
    setCopiedLink(false);
  }, [file?.id]);

  const currentIndex = useMemo(() => {
    if (!file || !files || files.length <= 1) return -1;
    return files.findIndex((f) => f.id === file.id);
  }, [file, files]);

  const canNavigate = currentIndex !== -1 && Boolean(files && files.length > 1 && onSelectFile);

  const goPrev = () => {
    if (!canNavigate || !files || !onSelectFile) return;
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : files.length - 1;
    onSelectFile(files[prevIdx]);
  };

  const goNext = () => {
    if (!canNavigate || !files || !onSelectFile) return;
    const nextIdx = currentIndex < files.length - 1 ? currentIndex + 1 : 0;
    onSelectFile(files[nextIdx]);
  };

  useEffect(() => {
    if (!file) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && canNavigate && files && onSelectFile) {
        e.preventDefault();
        const prevIdx = currentIndex > 0 ? currentIndex - 1 : files.length - 1;
        onSelectFile(files[prevIdx]);
      } else if (e.key === 'ArrowRight' && canNavigate && files && onSelectFile) {
        e.preventDefault();
        const nextIdx = currentIndex < files.length - 1 ? currentIndex + 1 : 0;
        onSelectFile(files[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [file, onClose, canNavigate, currentIndex, files, onSelectFile]);

  const authRole = useAuthStore((s) => s.user?.role);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);

  if (!file) return null;

  const previewKind = resolveInAppPreviewKind(file);
  const categoryMeta =
    PROJECT_FILE_CATEGORY_META[file.category] ?? PROJECT_FILE_CATEGORY_META.other;
  const sizeLabel = formatFileSizeBytes(file.sizeBytes);
  const streamUrl = resolveProjectFileStreamUrl(file, authRole, activeProjectId);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(file.webViewLink);
      setCopiedLink(true);
      pushToast({ tone: 'success', message: 'Copied Google Drive link.' });
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      pushToast({
        tone: 'info',
        message: file.webViewLink,
      });
    }
  };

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
                {file.takenAt ? `Taken ${file.takenAt}` : file.uploadedAt}
              </span>
              {canNavigate && files && (
                <span className="px-1.5 py-0.2 border border-stone-300 bg-white text-[10px] font-mono text-neutral-700 tabular-nums">
                  {currentIndex + 1} / {files.length}
                </span>
              )}
            </div>
            <h3 className="text-sm font-bold text-neutral-950 truncate mt-1">
              {file.name}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {canNavigate && (
              <div className="inline-flex items-center border border-stone-300 bg-white">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous file"
                  title="Previous (Left Arrow)"
                  className="p-2 text-neutral-700 hover:bg-stone-100 border-r border-stone-300 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next file"
                  title="Next (Right Arrow)"
                  className="p-2 text-neutral-700 hover:bg-stone-100 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              aria-label="Copy Google Drive link"
              title="Copy Google Drive link"
              className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-xs font-semibold cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>

            {streamUrl && (
              <a
                href={streamUrl}
                download={file.name}
                className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Download</span>
              </a>
            )}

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
