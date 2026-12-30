import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { resolveClientShowcaseSettings } from '@/entities/project/clientProjection';
import {
  DEFAULT_FIRM_PORTFOLIO_SETTINGS,
  isPortfolioEligibleProjectType,
  sanitizeFirmPortfolioSettings,
  sanitizeSafePublicMediaUrl,
} from '@/entities/project/portfolio';
import type {
  ClientShowcasePhaseMode,
  FirmPortfolioSettings,
  SavedProjectRecord,
} from '@/entities/project/types';
import { apiClient } from '@/shared/api/client';
import {
  dataUrlToBlob,
  readAndResizeImageFile,
  resizeLogoFileToDataUrl,
} from '@/shared/lib/imageUpload';
import { navigateTo } from '@/shared/lib/router';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';

interface EditablePortfolioProject {
  id: string;
  projectName: string;
  projectType: SavedProjectRecord['state']['projectType'];
  location: string;
  clientName: string;
  towerHeightM: number;
  slug: string;
  updatedAt: string;
  enabled: boolean;
  featured: boolean;
  portfolioOrder: number;
  portfolioSummary: string;
  coverPhotoUrl: string;
  phaseMode: ClientShowcasePhaseMode;
  autoCoverUrl: string | null;
  candidatePhotos: Array<{ url: string; label: string }>;
}

function collectCandidateSitePhotos(
  record: SavedProjectRecord
): Array<{ url: string; label: string }> {
  const seen = new Set<string>();
  const out: Array<{ url: string; label: string }> = [];
  const logs = [...(record.state.dailyLogs ?? [])].sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  for (const log of logs) {
    for (const item of log.documentationItems ?? []) {
      const safe = sanitizeSafePublicMediaUrl(item.photoDataUrl);
      if (!safe || seen.has(safe)) continue;
      seen.add(safe);
      out.push({
        url: safe,
        label: item.description?.trim() || `${log.date || 'Field'} photo`,
      });
      if (out.length >= 8) return out;
    }
  }
  return out;
}

function buildEditableProjects(
  records: SavedProjectRecord[]
): {
  eligible: EditablePortfolioProject[];
  excludedCount: number;
} {
  let excludedCount = 0;
  const raw: EditablePortfolioProject[] = [];

  for (const record of records) {
    if (!isPortfolioEligibleProjectType(record.state.projectType)) {
      excludedCount += 1;
      continue;
    }
    const settings = resolveClientShowcaseSettings(record);
    const projectName =
      record.state.reportDetails?.projectName?.trim() ||
      record.state.projectName?.trim() ||
      'Untitled Project';
    const location = record.state.location?.trim() || '';
    const clientName = record.state.reportDetails?.clientName?.trim() || '';
    const candidatePhotos = collectCandidateSitePhotos(record);
    const autoCoverUrl = candidatePhotos[0]?.url ?? null;

    raw.push({
      id: record.id,
      projectName,
      projectType: record.state.projectType,
      location,
      clientName,
      towerHeightM: Number(record.state.towerHeightM) || 120,
      slug: settings.slug ?? record.id,
      updatedAt: record.updatedAt,
      enabled: Boolean(settings.enabled),
      featured: Boolean(settings.featured),
      portfolioOrder:
        typeof settings.portfolioOrder === 'number' &&
        Number.isFinite(settings.portfolioOrder)
          ? settings.portfolioOrder
          : 9999,
      portfolioSummary: settings.portfolioSummary ?? '',
      coverPhotoUrl: settings.coverPhotoUrl ?? '',
      phaseMode: settings.phaseMode,
      autoCoverUrl,
      candidatePhotos,
    });
  }

  raw.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    if (a.portfolioOrder !== b.portfolioOrder) {
      return a.portfolioOrder - b.portfolioOrder;
    }
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  // Normalize contiguous display order indices
  const normalized = raw.map((item, idx) => ({
    ...item,
    portfolioOrder: idx,
  }));

  return { eligible: normalized, excludedCount };
}

export interface ClientPortfolioSettingsPanelProps {
  onOpenLivePortfolio?: () => void;
  isOffline?: boolean;
}

export function ClientPortfolioSettingsPanel({
  onOpenLivePortfolio,
  isOffline = false,
}: ClientPortfolioSettingsPanelProps) {
  const localProjects = useProjectStore((s) => s.projects);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [firm, setFirm] = useState<FirmPortfolioSettings>(
    DEFAULT_FIRM_PORTFOLIO_SETTINGS
  );
  const [projects, setProjects] = useState<EditablePortfolioProject[]>([]);
  const [excludedCount, setExcludedCount] = useState(0);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(
    null
  );

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadPortfolioConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [settingsRes, projectsRes] = await Promise.all([
        apiClient.getAdminPortfolioSettings(),
        apiClient.listAdminProjects(),
      ]);
      setFirm(sanitizeFirmPortfolioSettings(settingsRes.settings));
      const built = buildEditableProjects(projectsRes.projects ?? []);
      setProjects(built.eligible);
      setExcludedCount(built.excludedCount);
      setHasUnsavedChanges(false);
    } catch (err) {
      // Fallback to local workspace projects if cloud is momentarily unreachable
      const built = buildEditableProjects(localProjects);
      setProjects(built.eligible);
      setExcludedCount(built.excludedCount);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load cloud portfolio settings. Showing local project records.'
      );
    } finally {
      setLoading(false);
    }
  }, [localProjects]);

  useEffect(() => {
    void loadPortfolioConfig();
    // Load once on mount (and manually via Refresh button)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateFirmField = <K extends keyof FirmPortfolioSettings>(
    key: K,
    value: FirmPortfolioSettings[K]
  ) => {
    setFirm((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
  };

  const updateProjectItem = (
    id: string,
    patch: Partial<EditablePortfolioProject>
  ) => {
    setProjects((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const next = { ...item, ...patch };
          // Unpublishing automatically clears featured spotlight
          if (patch.enabled === false) {
            next.featured = false;
          }
          return next;
        }
        // Only one project can be the spotlight at a time
        if (patch.featured === true && item.featured) {
          return { ...item, featured: false };
        }
        return item;
      })
    );
    setHasUnsavedChanges(true);
  };

  const moveProject = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= projects.length) return;
    setProjects((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next.map((item, idx) => ({ ...item, portfolioOrder: idx }));
    });
    setHasUnsavedChanges(true);
  };

  const handleUploadPortfolioAsset = async (
    file: File,
    target:
      | { kind: 'logo' }
      | { kind: 'hero' }
      | { kind: 'project_cover'; projectId: string }
  ) => {
    const uploadKey =
      target.kind === 'project_cover'
        ? `cover:${target.projectId}`
        : target.kind;
    setUploadingKey(uploadKey);
    try {
      const dataUrl =
        target.kind === 'logo'
          ? await resizeLogoFileToDataUrl(file)
          : await readAndResizeImageFile(
              file,
              target.kind === 'hero' ? 1600 : 1200,
              0.84
            );
      const blob = await dataUrlToBlob(dataUrl);
      const ext = blob.type === 'image/png' ? 'png' : 'jpg';
      const filename =
        target.kind === 'logo'
          ? `firm-logo.${ext}`
          : target.kind === 'hero'
            ? `portfolio-hero.${ext}`
            : `project-cover-${target.projectId}.${ext}`;
      const uploaded = await apiClient.uploadImageToR2({
        blob,
        filename,
        projectId:
          target.kind === 'project_cover' ? target.projectId : 'firm-portfolio',
        category: 'portfolio',
      });

      if (target.kind === 'logo') {
        updateFirmField('logoUrl', uploaded.url);
      } else if (target.kind === 'hero') {
        updateFirmField('heroImageUrl', uploaded.url);
      } else {
        updateProjectItem(target.projectId, { coverPhotoUrl: uploaded.url });
      }
      pushToast({
        tone: 'success',
        title: 'Image Uploaded',
        message: 'Save portfolio settings to publish this visual update.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Upload Failed',
        message:
          err instanceof Error
            ? err.message
            : 'Could not upload image. Please check connection and try again.',
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveAll = async () => {
    if (saving || uploadingKey) return;
    setSaving(true);
    try {
      const sanitizedFirm = sanitizeFirmPortfolioSettings(firm);
      const projectUpdates = projects.map((item, idx) => ({
        id: item.id,
        enabled: item.enabled,
        featured: item.enabled ? item.featured : false,
        portfolioOrder: idx,
        portfolioSummary: item.portfolioSummary.trim(),
        coverPhotoUrl: item.coverPhotoUrl.trim(),
        phaseMode: item.phaseMode,
      }));

      const res = await apiClient.saveAdminPortfolioSettings({
        firm: sanitizedFirm,
        projectUpdates,
      });

      setFirm(sanitizeFirmPortfolioSettings(res.settings));
      setHasUnsavedChanges(false);

      // Sync updated clientSettings into local project store without clobbering unsaved drafts
      const store = useProjectStore.getState();
      for (const updatedRec of res.updatedProjects ?? []) {
        const local = store.projects.find((p) => p.id === updatedRec.id);
        if (!local) continue;
        if (local.syncStatus === 'pending' || local.syncStatus === 'local_only') {
          if (updatedRec.clientSettings) {
            store.updateProjectClientSettings(
              updatedRec.id,
              updatedRec.clientSettings,
              { skipAutoSync: true }
            );
          }
        } else {
          store.applyCloudSyncResult(updatedRec.id, updatedRec);
        }
      }

      const publishedCount = projectUpdates.filter((p) => p.enabled).length;
      pushToast({
        tone: 'success',
        title: 'Portfolio Published',
        message: `Saved firm profile and ${publishedCount} published portfolio ${
          publishedCount === 1 ? 'project' : 'projects'
        }.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Save Failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to save portfolio settings. Please verify connection.',
      });
    } finally {
      setSaving(false);
    }
  };

  const publishedCount = useMemo(
    () => projects.filter((p) => p.enabled).length,
    [projects]
  );

  const handleOpenPortfolio = () => {
    if (onOpenLivePortfolio) {
      onOpenLivePortfolio();
    } else {
      navigateTo('/');
    }
  };

  if (loading) {
    return (
      <div className="border border-stone-300 bg-white p-10 flex items-center justify-center gap-2.5 text-xs font-mono uppercase tracking-wider text-neutral-600">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading Portfolio Settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="border border-stone-300 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 bg-neutral-950 text-white flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
              Public Client Showcase · Multi-Project Firm Portfolio
            </div>
            <h3 className="text-base font-bold text-neutral-950 tracking-tight">
              Firm Branding &amp; Selected Works
            </h3>
            <p className="text-xs text-neutral-600 mt-0.5">
              Curate the public firm portfolio at <span className="font-mono">/</span>. Published projects open into full interactive 2D, 3D, gallery, and report dossiers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPortfolioConfig()}
            disabled={saving || Boolean(uploadingKey)}
            className="px-3 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-mono uppercase tracking-wider text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            onClick={handleOpenPortfolio}
            className="px-3 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-mono uppercase tracking-wider text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Live Portfolio</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveAll()}
            disabled={saving || Boolean(uploadingKey) || isOffline}
            className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-mono uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {saving
                ? 'Saving...'
                : hasUnsavedChanges
                  ? 'Save Changes'
                  : 'Save Portfolio'}
            </span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {loadError}
        </div>
      )}

      {/* Section 1: Firm Profile & Visual Assets */}
      <section className="border border-stone-300 bg-white p-4 sm:p-5 space-y-5">
        <div className="border-b border-stone-200 pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
              01 · Firm Identity
            </div>
            <h4 className="text-sm font-bold text-neutral-950 mt-0.5">
              Editorial Header, Branding &amp; Optional Footer Contact
            </h4>
          </div>
          {hasUnsavedChanges && (
            <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-semibold">
              Unsaved edits
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Identity Copy */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="pf-firm-name"
                  className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
                >
                  Firm Name
                </label>
                <input
                  id="pf-firm-name"
                  type="text"
                  value={firm.firmName}
                  onChange={(e) => updateFirmField('firmName', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Geowind Engineering & Construction"
                  className="w-full px-3 py-2 border border-stone-300 bg-[#F7F6F2] text-sm text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="pf-firm-location"
                  className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
                >
                  Region / Headquarters (Optional)
                </label>
                <input
                  id="pf-firm-location"
                  type="text"
                  value={firm.locationLabel ?? ''}
                  onChange={(e) => updateFirmField('locationLabel', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Metro Manila, Philippines"
                  className="w-full px-3 py-2 border border-stone-300 bg-[#F7F6F2] text-sm text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pf-headline"
                className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
              >
                Portfolio Headline
              </label>
              <input
                id="pf-headline"
                type="text"
                value={firm.headline}
                onChange={(e) => updateFirmField('headline', e.target.value)}
                maxLength={180}
                placeholder="Wind Resource Mast & PV LiDAR Installations"
                className="w-full px-3 py-2 border border-stone-300 bg-[#F7F6F2] text-sm font-medium text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pf-tagline"
                className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
              >
                Firm Overview / Editorial Summary
              </label>
              <textarea
                id="pf-tagline"
                rows={3}
                value={firm.tagline}
                onChange={(e) => updateFirmField('tagline', e.target.value)}
                maxLength={420}
                placeholder="Concise overview of your firm's engineering scope, precision field execution, and live client project dossiers."
                className="w-full px-3 py-2 border border-stone-300 bg-[#F7F6F2] text-sm text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white resize-y"
              />
            </div>

            {/* Quiet Footer Contact Details */}
            <div className="pt-3 border-t border-stone-200 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                Quiet Footer Contact Details (Optional · Leave Blank to Omit)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="pf-contact-email"
                    className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600"
                  >
                    Email
                  </label>
                  <input
                    id="pf-contact-email"
                    type="email"
                    value={firm.contactEmail ?? ''}
                    onChange={(e) =>
                      updateFirmField('contactEmail', e.target.value)
                    }
                    maxLength={120}
                    placeholder="info@firm.com"
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-[#F7F6F2] text-xs text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="pf-contact-phone"
                    className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600"
                  >
                    Phone
                  </label>
                  <input
                    id="pf-contact-phone"
                    type="text"
                    value={firm.contactPhone ?? ''}
                    onChange={(e) =>
                      updateFirmField('contactPhone', e.target.value)
                    }
                    maxLength={60}
                    placeholder="+63 ..."
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-[#F7F6F2] text-xs text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="pf-website"
                    className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600"
                  >
                    Website
                  </label>
                  <input
                    id="pf-website"
                    type="url"
                    value={firm.websiteUrl ?? ''}
                    onChange={(e) =>
                      updateFirmField('websiteUrl', e.target.value)
                    }
                    maxLength={200}
                    placeholder="https://..."
                    className="w-full px-2.5 py-1.5 border border-stone-300 bg-[#F7F6F2] text-xs text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Visual Assets: Firm Logo & Hero Image */}
          <div className="lg:col-span-5 space-y-4">
            {/* Firm Logo */}
            <div className="border border-stone-200 bg-[#F7F6F2] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold">
                  Firm Logo
                </span>
                {firm.logoUrl && (
                  <button
                    type="button"
                    onClick={() => updateFirmField('logoUrl', '')}
                    className="text-[10px] font-mono uppercase tracking-wider text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <div className="h-16 border border-stone-300 bg-white flex items-center justify-center px-4">
                {firm.logoUrl ? (
                  <img
                    src={firm.logoUrl}
                    alt="Firm logo preview"
                    className="max-h-12 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-mono text-neutral-400">
                    No custom logo · Wordmark shown
                  </span>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    void handleUploadPortfolioAsset(file, { kind: 'logo' });
                  }
                }}
              />
              <button
                type="button"
                disabled={Boolean(uploadingKey) || isOffline}
                onClick={() => logoInputRef.current?.click()}
                className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-mono uppercase tracking-wider text-neutral-800 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {uploadingKey === 'logo' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingKey === 'logo'
                    ? 'Uploading Logo...'
                    : firm.logoUrl
                      ? 'Replace Firm Logo'
                      : 'Upload Firm Logo'}
                </span>
              </button>
            </div>

            {/* Hero Editorial Photo */}
            <div className="border border-stone-200 bg-[#F7F6F2] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold">
                  Portfolio Hero Photo
                </span>
                {firm.heroImageUrl && (
                  <button
                    type="button"
                    onClick={() => updateFirmField('heroImageUrl', '')}
                    className="text-[10px] font-mono uppercase tracking-wider text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Reset to Auto</span>
                  </button>
                )}
              </div>

              <div className="aspect-[16/9] border border-stone-300 bg-stone-200 overflow-hidden flex items-center justify-center relative">
                <img
                  src={firm.heroImageUrl || '/images/portfolio-hero-mast.jpg'}
                  alt="Portfolio hero preview"
                  className="w-full h-full object-cover"
                />
                {!firm.heroImageUrl && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-neutral-950/80 text-white text-[10px] font-mono uppercase tracking-wider">
                    Auto: Spotlight / Default
                  </span>
                )}
              </div>

              <input
                ref={heroInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    void handleUploadPortfolioAsset(file, { kind: 'hero' });
                  }
                }}
              />
              <button
                type="button"
                disabled={Boolean(uploadingKey) || isOffline}
                onClick={() => heroInputRef.current?.click()}
                className="w-full py-1.5 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-mono uppercase tracking-wider text-neutral-800 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {uploadingKey === 'hero' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingKey === 'hero'
                    ? 'Uploading Hero Photo...'
                    : firm.heroImageUrl
                      ? 'Replace Hero Photo'
                      : 'Upload Custom Hero Photo'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Selected Projects & Ordering */}
      <section className="border border-stone-300 bg-white p-4 sm:p-5 space-y-4">
        <div className="border-b border-stone-200 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
              02 · Selected Works Curation
            </div>
            <h4 className="text-sm font-bold text-neutral-950 mt-0.5">
              Published Projects, Spotlight &amp; Display Order
            </h4>
          </div>
          <div className="text-xs font-mono text-neutral-600 tabular-nums">
            <strong className="text-neutral-950">{publishedCount}</strong> published ·{' '}
            {projects.length} eligible
            {excludedCount > 0 && (
              <span className="text-neutral-500">
                {' '}
                · {excludedCount} internal safety/survey excluded
              </span>
            )}
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="border border-dashed border-stone-300 bg-[#F7F6F2] p-8 text-center text-xs text-neutral-600">
            No Mast &amp; Foundation or PV LiDAR projects found yet. Create an engineering site project first to publish it to the firm portfolio.
          </div>
        ) : (
          <div className="divide-y divide-stone-200 border border-stone-200">
            {projects.map((item, idx) => {
              const isExpanded = expandedProjectId === item.id;
              const effectiveCover = item.coverPhotoUrl || item.autoCoverUrl;
              const isLidar = item.projectType === 'lidar';
              const isUploadingCover = uploadingKey === `cover:${item.id}`;

              return (
                <div
                  key={item.id}
                  className={`p-3.5 sm:p-4 transition-colors ${
                    item.enabled ? 'bg-white' : 'bg-[#F7F6F2]/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left: Order Controls + Thumbnail + Identity */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Reorder Controls */}
                      <div className="flex flex-col items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveProject(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${item.projectName} up`}
                          className="p-1 border border-stone-300 bg-white hover:border-neutral-950 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3 h-3 text-neutral-800" />
                        </button>
                        <span className="text-[10px] font-mono text-neutral-500 tabular-nums leading-none py-0.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          onClick={() => moveProject(idx, 1)}
                          disabled={idx === projects.length - 1}
                          aria-label={`Move ${item.projectName} down`}
                          className="p-1 border border-stone-300 bg-white hover:border-neutral-950 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3 h-3 text-neutral-800" />
                        </button>
                      </div>

                      {/* Cover Preview Thumb */}
                      <div className="hidden sm:flex w-16 h-12 border border-stone-300 bg-stone-100 shrink-0 overflow-hidden items-center justify-center">
                        {effectiveCover ? (
                          <img
                            src={effectiveCover}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-neutral-400" />
                        )}
                      </div>

                      {/* Name & Meta */}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-neutral-950 truncate">
                            {item.projectName}
                          </span>
                          {item.featured && item.enabled && (
                            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 bg-neutral-950 text-white">
                              Spotlight
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500 truncate mt-0.5">
                          {isLidar ? 'PV LiDAR Station' : `${item.towerHeightM}m Mast & Foundation`}
                          {item.location ? ` · ${item.location}` : ''}
                          {` · /p/${item.slug}`}
                        </div>
                      </div>
                    </div>

                    {/* Right: Publish Toggle, Spotlight Toggle, Customize */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateProjectItem(item.id, { enabled: !item.enabled })
                        }
                        className={`px-2.5 py-1.5 border text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          item.enabled
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold'
                            : 'border-stone-300 bg-white text-neutral-600 hover:border-neutral-950'
                        }`}
                      >
                        {item.enabled ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{item.enabled ? 'Published' : 'Hidden'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!item.enabled}
                        onClick={() =>
                          updateProjectItem(item.id, {
                            featured: !item.featured,
                          })
                        }
                        title={
                          item.enabled
                            ? 'Set as Featured Spotlight on the portfolio homepage'
                            : 'Publish project first to feature as Spotlight'
                        }
                        className={`px-2.5 py-1.5 border text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                          item.featured && item.enabled
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-stone-300 bg-white text-neutral-700 hover:border-neutral-950'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>Spotlight</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProjectId(isExpanded ? null : item.id)
                        }
                        className="px-2.5 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-mono uppercase tracking-wider text-neutral-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Details</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Card Customization */}
                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-stone-200 grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-7 space-y-3">
                        <div className="space-y-1">
                          <label
                            htmlFor={`pf-summary-${item.id}`}
                            className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
                          >
                            Portfolio Card Summary Excerpt
                          </label>
                          <textarea
                            id={`pf-summary-${item.id}`}
                            rows={2}
                            maxLength={280}
                            value={item.portfolioSummary}
                            onChange={(e) =>
                              updateProjectItem(item.id, {
                                portfolioSummary: e.target.value,
                              })
                            }
                            placeholder="Optional 1–2 sentence scope summary displayed on the portfolio card."
                            className="w-full px-3 py-2 border border-stone-300 bg-[#F7F6F2] text-xs text-neutral-950 focus:outline-none focus:border-neutral-950 focus:bg-white resize-y"
                          />
                        </div>

                        {!isLidar && (
                          <div className="space-y-1">
                            <label
                              htmlFor={`pf-phase-${item.id}`}
                              className="block text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold"
                            >
                              Public Dossier Scope
                            </label>
                            <select
                              id={`pf-phase-${item.id}`}
                              value={item.phaseMode}
                              onChange={(e) =>
                                updateProjectItem(item.id, {
                                  phaseMode: e.target
                                    .value as ClientShowcasePhaseMode,
                                })
                              }
                              className="w-full sm:w-64 px-2.5 py-1.5 border border-stone-300 bg-[#F7F6F2] text-xs text-neutral-950 focus:outline-none focus:border-neutral-950"
                            >
                              <option value="both">
                                Both Phases (Foundation + Mast)
                              </option>
                              <option value="foundation">
                                Foundation Civil Works Only
                              </option>
                              <option value="vertical_mast">
                                Vertical Mast Erection Only
                              </option>
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Cover Photo Picker */}
                      <div className="lg:col-span-5 space-y-2.5 border border-stone-200 bg-[#F7F6F2] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 font-semibold">
                            Card Cover Photo
                          </span>
                          {item.coverPhotoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateProjectItem(item.id, {
                                  coverPhotoUrl: '',
                                })
                              }
                              className="text-[10px] font-mono uppercase tracking-wider text-rose-700 hover:underline cursor-pointer"
                            >
                              Use Auto Cover
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            ref={(el) => {
                              coverInputRefs.current[item.id] = el;
                            }}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                void handleUploadPortfolioAsset(file, {
                                  kind: 'project_cover',
                                  projectId: item.id,
                                });
                              }
                            }}
                          />
                          <button
                            type="button"
                            disabled={Boolean(uploadingKey) || isOffline}
                            onClick={() =>
                              coverInputRefs.current[item.id]?.click()
                            }
                            className="flex-1 py-1.5 px-2.5 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-mono uppercase tracking-wider text-neutral-800 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {isUploadingCover ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isUploadingCover
                                ? 'Uploading...'
                                : 'Upload Custom Cover'}
                            </span>
                          </button>
                        </div>

                        {item.candidatePhotos.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-mono text-neutral-500">
                              Or choose from site daily-log photos:
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {item.candidatePhotos.map((photo) => {
                                const selected =
                                  item.coverPhotoUrl === photo.url;
                                return (
                                  <button
                                    key={photo.url}
                                    type="button"
                                    title={photo.label}
                                    onClick={() =>
                                      updateProjectItem(item.id, {
                                        coverPhotoUrl: photo.url,
                                      })
                                    }
                                    className={`relative aspect-[4/3] border overflow-hidden cursor-pointer ${
                                      selected
                                        ? 'border-neutral-950 ring-2 ring-neutral-950'
                                        : 'border-stone-300 hover:border-neutral-700'
                                    }`}
                                  >
                                    <img
                                      src={photo.url}
                                      alt={photo.label}
                                      className="w-full h-full object-cover"
                                    />
                                    {selected && (
                                      <span className="absolute top-1 right-1 w-4 h-4 bg-neutral-950 text-white flex items-center justify-center">
                                        <Check className="w-2.5 h-2.5" />
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
