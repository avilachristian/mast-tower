import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ProjectPresentationInfo,
  ProjectPresentationSpec,
  R2MediaObjectItem,
  ShowcaseGalleryPhoto,
} from '@/entities/project/types';
import { apiClient } from '@/shared/api/client';
import { dataUrlToBlob, readAndResizeImageFile } from '@/shared/lib/imageUpload';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { R2MediaPickerModal } from './R2MediaPickerModal';

export interface ProjectPresentationEditorPatch {
  coverPhotoUrl?: string;
  portfolioSummary?: string;
  showcaseGallery?: ShowcaseGalleryPhoto[];
  presentation?: ProjectPresentationInfo;
}

export interface ProjectPresentationEditorProps {
  projectId: string;
  projectName: string;
  coverPhotoUrl: string;
  autoCoverUrl?: string | null;
  portfolioSummary: string;
  showcaseGallery: ShowcaseGalleryPhoto[];
  presentation: ProjectPresentationInfo;
  isOffline?: boolean;
  onChange: (patch: ProjectPresentationEditorPatch) => void;
}

function createGalleryPhotoId(url: string): string {
  const tail = url.split('/').pop()?.replace(/[^a-zA-Z0-9_-]/g, '').slice(-10);
  return `sg-${Date.now().toString(36)}-${tail || Math.random().toString(36).slice(2, 7)}`;
}

export function ProjectPresentationEditor({
  projectId,
  projectName,
  coverPhotoUrl,
  autoCoverUrl,
  portfolioSummary,
  showcaseGallery,
  presentation,
  isOffline = false,
  onChange,
}: ProjectPresentationEditorProps) {
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [pickerMode, setPickerMode] = useState<'cover' | 'gallery' | null>(null);
  const [uploadingTarget, setUploadingTarget] = useState<
    'cover' | 'gallery' | null
  >(null);

  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

  const highlights = presentation.highlights ?? [];
  const keySpecs = presentation.keySpecs ?? [];

  const updatePresentation = (patch: Partial<ProjectPresentationInfo>) => {
    onChange({
      presentation: {
        ...presentation,
        ...patch,
      },
    });
  };

  const handleUploadDirect = async (
    file: File,
    target: 'cover' | 'gallery'
  ) => {
    if (isOffline) {
      pushToast({
        tone: 'error',
        title: 'Offline',
        message: 'Connect to cloud to upload images to R2 storage.',
      });
      return;
    }
    setUploadingTarget(target);
    try {
      const dataUrl = await readAndResizeImageFile(file, 1440, 0.84);
      const blob = await dataUrlToBlob(dataUrl);
      const safeName = file.name.replace(/\.[^.]+$/, '') || 'showcase-photo';
      const uploaded = await apiClient.uploadImageToR2({
        blob,
        filename: `${safeName}.jpg`,
        projectId,
        category: 'portfolio',
      });
      if (target === 'cover') {
        onChange({ coverPhotoUrl: uploaded.url });
        pushToast({
          tone: 'success',
          title: 'Cover Updated',
          message: 'Cover photo uploaded to R2 cloud storage.',
        });
      } else {
        if (showcaseGallery.some((item) => item.url === uploaded.url)) {
          return;
        }
        const nextGallery: ShowcaseGalleryPhoto[] = [
          ...showcaseGallery,
          {
            id: createGalleryPhotoId(uploaded.url),
            url: uploaded.url,
            caption: '',
          },
        ].slice(0, 24);
        onChange({ showcaseGallery: nextGallery });
        pushToast({
          tone: 'success',
          title: 'Gallery Photo Added',
          message: 'Added new photo to Showcase Gallery.',
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Upload Failed',
        message:
          err instanceof Error ? err.message : 'Failed to upload image to R2.',
      });
    } finally {
      setUploadingTarget(null);
    }
  };

  const handlePickerSelect = (selected: R2MediaObjectItem[]) => {
    if (pickerMode === 'cover') {
      const first = selected[0];
      if (first?.url) {
        onChange({ coverPhotoUrl: first.url });
      }
      return;
    }
    if (pickerMode === 'gallery') {
      const existingByUrl = new Map(
        showcaseGallery.map((item) => [item.url, item])
      );
      const nextGallery: ShowcaseGalleryPhoto[] = selected
        .slice(0, 24)
        .map((media) => {
          const prev = existingByUrl.get(media.url);
          if (prev) return prev;
          return {
            id: createGalleryPhotoId(media.url),
            url: media.url,
            caption: '',
          };
        });
      onChange({ showcaseGallery: nextGallery });
    }
  };

  const moveGalleryItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= showcaseGallery.length) return;
    const next = [...showcaseGallery];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange({ showcaseGallery: next });
  };

  const updateGalleryCaption = (id: string, caption: string) => {
    onChange({
      showcaseGallery: showcaseGallery.map((item) =>
        item.id === id ? { ...item, caption } : item
      ),
    });
  };

  const removeGalleryItem = (id: string) => {
    onChange({
      showcaseGallery: showcaseGallery.filter((item) => item.id !== id),
    });
  };

  const addHighlight = () => {
    if (highlights.length >= 12) return;
    updatePresentation({ highlights: [...highlights, ''] });
  };

  const updateHighlight = (index: number, value: string) => {
    const next = [...highlights];
    next[index] = value;
    updatePresentation({ highlights: next });
  };

  const removeHighlight = (index: number) => {
    updatePresentation({
      highlights: highlights.filter((_, idx) => idx !== index),
    });
  };

  const addKeySpec = () => {
    if (keySpecs.length >= 16) return;
    updatePresentation({
      keySpecs: [...keySpecs, { label: '', value: '' }],
    });
  };

  const updateKeySpec = (
    index: number,
    patch: Partial<ProjectPresentationSpec>
  ) => {
    const next = keySpecs.map((spec, idx) =>
      idx === index ? { ...spec, ...patch } : spec
    );
    updatePresentation({ keySpecs: next });
  };

  const removeKeySpec = (index: number) => {
    updatePresentation({
      keySpecs: keySpecs.filter((_, idx) => idx !== index),
    });
  };

  const resolvedCoverPreview =
    coverPhotoUrl || showcaseGallery[0]?.url || autoCoverUrl || '';

  return (
    <div className="space-y-6">
      {/* 1. Cover Photograph */}
      <div className="border border-stone-200 bg-stone-50/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
              Hero & Portfolio Cover Photograph
            </h4>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Displayed at the top of the project presentation page and on the
              firm portfolio card.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerMode('cover')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-950 text-white hover:bg-stone-800"
            >
              <Cloud className="w-3.5 h-3.5" />
              Pick from R2 Cloud
            </button>
            <input
              ref={coverFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadDirect(file, 'cover');
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploadingTarget === 'cover' || isOffline}
              onClick={() => coverFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:border-stone-700 disabled:opacity-50"
            >
              {uploadingTarget === 'cover' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Upload New
            </button>
            {coverPhotoUrl && (
              <button
                type="button"
                onClick={() => onChange({ coverPhotoUrl: '' })}
                className="px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:text-stone-950 underline"
              >
                Use Auto
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="w-full sm:w-52 aspect-[16/10] bg-stone-200 border border-stone-300 overflow-hidden shrink-0 flex items-center justify-center">
            {resolvedCoverPreview ? (
              <img
                src={resolvedCoverPreview}
                alt={`${projectName} cover preview`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center px-3">
                <ImageIcon className="w-6 h-6 text-stone-400 mx-auto" />
                <p className="text-[11px] text-stone-500 mt-1">No cover set</p>
              </div>
            )}
          </div>
          <div className="text-xs text-stone-600 space-y-1.5">
            <p className="font-semibold text-stone-900">
              {coverPhotoUrl
                ? 'Custom R2 cover photograph active'
                : showcaseGallery[0]?.url
                  ? 'Using first curated Showcase Gallery image'
                  : autoCoverUrl
                    ? 'Auto-selecting latest site photo'
                    : 'Schematic architectural cover fallback'}
            </p>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              Choose any uploaded image from Cloudflare R2 storage across this
              project or your wider library. Selecting a dedicated cover ensures
              crisp hero framing on public showcase pages.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Presentation Copy & Narrative */}
      <div className="border border-stone-200 bg-white p-4 space-y-4">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
            Presentation Narrative & Project Brief
          </h4>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Blank fields are automatically omitted from the public presentation
            page.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Presentation Subtitle
            </label>
            <input
              type="text"
              value={presentation.subtitle ?? ''}
              onChange={(e) =>
                updatePresentation({ subtitle: e.target.value })
              }
              placeholder="e.g., 120m Guyed Meteorological Mast · Structural Foundation & Erection"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Portfolio Card Excerpt
            </label>
            <input
              type="text"
              value={portfolioSummary}
              onChange={(e) =>
                onChange({ portfolioSummary: e.target.value })
              }
              placeholder="Concise 1–2 sentence summary shown on the firm portfolio card"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Project Timeline / Duration
            </label>
            <input
              type="text"
              value={presentation.projectTimeline ?? ''}
              onChange={(e) =>
                updatePresentation({ projectTimeline: e.target.value })
              }
              placeholder="e.g., Q3 – Q4 2026 · 68 Field Days"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Site & Terrain Conditions
            </label>
            <input
              type="text"
              value={presentation.siteConditions ?? ''}
              onChange={(e) =>
                updatePresentation({ siteConditions: e.target.value })
              }
              placeholder="e.g., 1,420m ASL Highland Ridge · Class III Wind Zone"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
            Project Overview
          </label>
          <textarea
            rows={3}
            value={presentation.overview ?? ''}
            onChange={(e) => updatePresentation({ overview: e.target.value })}
            placeholder="Describe the engineering objective, installation context, and overall delivery for prospective clients..."
            className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Scope of Work
            </label>
            <textarea
              rows={3}
              value={presentation.scopeOfWork ?? ''}
              onChange={(e) =>
                updatePresentation({ scopeOfWork: e.target.value })
              }
              placeholder="Civil earthworks, 13-pad reinforced concrete anchor foundations, 120m tubular mast erection, guy tensioning..."
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Engineering Notes
            </label>
            <textarea
              rows={3}
              value={presentation.engineeringNotes ?? ''}
              onChange={(e) =>
                updatePresentation({ engineeringNotes: e.target.value })
              }
              placeholder="Optional execution highlights, QA/QC verification notes, or structural remarks..."
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
            />
          </div>
        </div>
      </div>

      {/* 3. Key Highlights & Custom Technical Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Highlights */}
        <div className="border border-stone-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                Key Highlights & Deliverables
              </h4>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Concise engineering milestones shown on the presentation sheet.
              </p>
            </div>
            <button
              type="button"
              disabled={highlights.length >= 12}
              onClick={addHighlight}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:border-stone-900 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Highlight
            </button>
          </div>

          {highlights.length === 0 ? (
            <p className="text-xs text-stone-400 italic py-2">
              No custom highlights added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {highlights.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-stone-400 w-5 text-right shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateHighlight(idx, e.target.value)}
                    placeholder="e.g., Zero lost-time incidents across full civil & erection sequence"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => removeHighlight(idx)}
                    aria-label="Remove highlight"
                    className="p-1.5 text-stone-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Custom Technical Specs */}
        <div className="border border-stone-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                Additional Technical Specifications
              </h4>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Custom specification rows appended to the technical sheet.
              </p>
            </div>
            <button
              type="button"
              disabled={keySpecs.length >= 16}
              onClick={addKeySpec}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:border-stone-900 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Spec
            </button>
          </div>

          {keySpecs.length === 0 ? (
            <p className="text-xs text-stone-400 italic py-2">
              No custom technical specifications added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {keySpecs.map((spec, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    type="text"
                    value={spec.label}
                    onChange={(e) =>
                      updateKeySpec(idx, { label: e.target.value })
                    }
                    placeholder="Label (e.g. Concrete Grade)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) =>
                      updateKeySpec(idx, { value: e.target.value })
                    }
                    placeholder="Value (e.g. 28 MPa)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => removeKeySpec(idx)}
                    aria-label="Remove specification"
                    className="p-1.5 text-stone-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. Curated R2 Showcase Gallery */}
      <div className="border border-stone-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
              Curated Showcase Gallery ({showcaseGallery.length} / 24)
            </h4>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Select uploaded images from Cloudflare R2 storage to curate the
              project presentation gallery. Daily site logs are never shown
              publicly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerMode('gallery')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-950 text-white hover:bg-stone-800"
            >
              <Cloud className="w-3.5 h-3.5" />
              Select from R2 Cloud
            </button>
            <input
              ref={galleryFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadDirect(file, 'gallery');
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={
                uploadingTarget === 'gallery' ||
                isOffline ||
                showcaseGallery.length >= 24
              }
              onClick={() => galleryFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:border-stone-700 disabled:opacity-50"
            >
              {uploadingTarget === 'gallery' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Upload Photo
            </button>
          </div>
        </div>

        {showcaseGallery.length === 0 ? (
          <div className="py-8 px-4 border border-dashed border-stone-300 bg-stone-50/60 text-center space-y-2">
            <ImageIcon className="w-6 h-6 text-stone-400 mx-auto" />
            <p className="text-xs font-semibold text-stone-800">
              No curated gallery photos selected yet
            </p>
            <p className="text-[11px] text-stone-500 max-w-md mx-auto">
              Click “Select from R2 Cloud” to pick uploaded field, inspection,
              or completed project photographs for the public gallery.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {showcaseGallery.map((photo, index) => (
              <div
                key={photo.id}
                className="border border-stone-300 bg-stone-50/50 flex flex-col overflow-hidden"
              >
                <div className="relative aspect-[16/10] bg-stone-200 overflow-hidden">
                  <img
                    src={photo.url}
                    alt={photo.caption || `Showcase photo ${index + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 px-2 py-0.5 bg-stone-950/80 text-white text-[10px] font-mono tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveGalleryItem(index, -1)}
                      aria-label="Move photo earlier"
                      className="p-1 bg-white/90 text-stone-700 hover:text-stone-950 border border-stone-300 disabled:opacity-40"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index === showcaseGallery.length - 1}
                      onClick={() => moveGalleryItem(index, 1)}
                      aria-label="Move photo later"
                      className="p-1 bg-white/90 text-stone-700 hover:text-stone-950 border border-stone-300 disabled:opacity-40"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeGalleryItem(photo.id)}
                      aria-label="Remove gallery photo"
                      className="p-1 bg-white/90 text-red-600 hover:bg-red-600 hover:text-white border border-stone-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="p-2.5 bg-white border-t border-stone-200">
                  <input
                    type="text"
                    value={photo.caption ?? ''}
                    onChange={(e) =>
                      updateGalleryCaption(photo.id, e.target.value)
                    }
                    placeholder="Optional editorial caption..."
                    className="w-full px-2 py-1 text-xs bg-white border border-stone-200 text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* R2 Media Picker Modal */}
      <R2MediaPickerModal
        open={pickerMode !== null}
        mode={pickerMode === 'cover' ? 'single' : 'multiple'}
        title={
          pickerMode === 'cover'
            ? `Choose Cover Photograph — ${projectName}`
            : `Curate Showcase Gallery — ${projectName}`
        }
        subtitle={
          pickerMode === 'cover'
            ? 'Select a single photograph from Cloudflare R2 to feature as the hero & portfolio cover image.'
            : 'Choose up to 24 photographs from Cloudflare R2 to showcase in the public project gallery.'
        }
        projectId={projectId}
        projectName={projectName}
        initialSelectedUrls={
          pickerMode === 'cover'
            ? coverPhotoUrl
              ? [coverPhotoUrl]
              : []
            : showcaseGallery.map((p) => p.url)
        }
        maxSelect={24}
        isOffline={isOffline}
        onClose={() => setPickerMode(null)}
        onSelect={handlePickerSelect}
      />
    </div>
  );
}
