import { apiClient } from '@/shared/api/client';
import { resolveProjectFileStreamUrl } from '@/entities/project/projectFiles';
import {
  collectInlineImageRefs,
  replaceInlineImageUrlsInState,
  type InlineImageCapableState,
} from '@/shared/lib/inlineImageRefs';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useStorageQuotaStore } from '@/shared/state/storageQuotaStore';
import { canAcceptUpload, formatStorageBytes } from '@/shared/storage/r2Quota';

export { replaceInlineImageUrlsInState, type InlineImageCapableState };

const additionalStagedBytesProviders = new Set<() => number>();

export function registerAdditionalStagedBytesProvider(
  provider: () => number
): () => void {
  additionalStagedBytesProviders.add(provider);
  return () => {
    additionalStagedBytesProviders.delete(provider);
  };
}

/**
 * Reads an uploaded image File and downscales it (max 960px dimension) into a
 * compressed JPEG data URL so inspection photos print sharply while staying lightweight in storage.
 */
export function readAndResizeImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl.startsWith('data:image/')) {
        reject(new Error('Please select a valid image file (PNG, JPG, or WebP).'));
        return;
      }
      if (
        file.type === 'image/svg+xml' ||
        rawUrl.startsWith('data:image/svg+xml')
      ) {
        reject(new Error('SVG format is not supported. Please upload a PNG, JPG, or WebP image.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || 1) * scale));
        const targetH = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        const keepPng =
          file.type === 'image/png' ||
          file.type === 'image/webp' ||
          rawUrl.startsWith('data:image/png') ||
          rawUrl.startsWith('data:image/webp');
        if (!keepPng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL(keepPng ? 'image/png' : 'image/jpeg', 0.88));
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image format.'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export interface UploadedImageResult {
  url: string;
  name: string;
  queuedOffline: boolean;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const base64Marker = ';base64,';
  const idx = dataUrl.indexOf(base64Marker);
  if (idx === -1) return dataUrl.length;
  const b64 = dataUrl.slice(idx + base64Marker.length);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

/**
 * Counts inline `data:image/...` photos staged inside a project state
 * and estimates their decoded upload size in bytes.
 */
export function estimateInlineImagesUsage(
  state: InlineImageCapableState | undefined | null
): { count: number; uniqueCount: number; estimatedBytes: number } {
  if (!state) return { count: 0, uniqueCount: 0, estimatedBytes: 0 };
  const refs = collectInlineImageRefs(state);
  const seen = new Set<string>();
  let estimatedBytes = 0;

  for (const ref of refs) {
    const val = ref.getValue();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    estimatedBytes += estimateDataUrlBytes(val);
  }

  return {
    count: refs.length,
    uniqueCount: seen.size,
    estimatedBytes,
  };
}

/**
 * Resizes an image, validates R2 free-tier storage quota limits (< 100 MB remaining blocks staging),
 * and saves it locally in IndexedDB so zero cloud requests occur until the periodic sync timer
 * or manual Sync button uploads staged photos to R2.
 */
export async function uploadOrStageProjectImage(params: {
  file: File;
  projectId: string;
  category:
    | 'inspection'
    | 'daily_log'
    | 'weekly_report'
    | 'safety_report'
    | 'site_survey'
    | 'logo'
    | 'signature'
    | 'manpower';
  maxDimension?: number;
  quality?: number;
}): Promise<UploadedImageResult | null> {
  const { file, category, maxDimension = 960, quality = 0.8 } = params;
  const quotaStore = useStorageQuotaStore.getState();
  const feedback = useFeedbackStore.getState();

  // Immediate client-side block check before reading/resizing if R2 is already < 100 MB left
  if (quotaStore.status?.level === 'blocked') {
    await feedback.showAlert({
      tone: 'danger',
      title: 'Image Upload Blocked (R2 Storage Full)',
      message:
        quotaStore.status.message ||
        'Cloudflare R2 free-tier storage has less than 100 MB left. Delete unused images or projects before uploading new photos.',
    });
    return null;
  }

  let dataUrl: string;
  let blob: Blob;
  try {
    dataUrl =
      category === 'logo' || category === 'signature'
        ? await resizeLogoFileToDataUrl(file)
        : await readAndResizeImageFile(file, maxDimension, quality);
    blob = await dataUrlToBlob(dataUrl);
  } catch (err) {
    feedback.pushToast({
      tone: 'warning',
      title: 'Unable to Read Image',
      message:
        err instanceof Error
          ? err.message
          : 'Selected file could not be loaded as an image.',
    });
    return null;
  }

  if (quotaStore.status) {
    const projects = useProjectStore.getState().projects;
    let stagedBytesTotal = projects.reduce(
      (sum, p) => sum + estimateInlineImagesUsage(p.state).estimatedBytes,
      0
    );
    for (const provider of additionalStagedBytesProviders) {
      stagedBytesTotal += provider();
    }
    const check = canAcceptUpload(
      quotaStore.status.usedBytes + stagedBytesTotal,
      blob.size,
      quotaStore.status.objectCount
    );
    if (!check.allowed) {
      await feedback.showAlert({
        tone: 'danger',
        title: 'Image Upload Blocked (R2 Storage Limit)',
        message: check.reason,
      });
      return null;
    }
  }

  feedback.pushToast({
    tone: 'info',
    title: category === 'signature' ? 'Signature Saved Locally' : 'Photo Saved Locally',
    message: `${file.name} (${formatStorageBytes(blob.size)}) queued for R2 upload on next Sync.`,
    durationMs: 2600,
  });

  return {
    url: dataUrl,
    name: file.name,
    queuedOffline: true,
  };
}

/**
 * Uploads any inline `data:image/...` strings embedded in a MastProjectState to R2,
 * returning an updated state where those URLs point to `/api/images/...`.
 * Optional `uploadedUrlMap` records each uploaded dataUrl -> URL immediately so callers
 * can recover partial batch uploads if a subsequent photo or project save fails.
 */
export async function uploadInlineImagesInProjectState<
  T extends InlineImageCapableState,
>(
  projectId: string,
  state: T,
  uploadedUrlMap?: Map<string, string>,
  options?: { useSafetyEndpoint?: boolean }
): Promise<{ nextState: T; uploadedCount: number }> {
  const cloned = JSON.parse(JSON.stringify(state)) as T;
  const refs = collectInlineImageRefs(cloned);
  const cache = uploadedUrlMap ?? new Map<string, string>();
  const sharedIdCache = new Map<string, string>();

  // Reuse any already-uploaded R2 URL associated with a sharedPhotoId so Daily & Weekly never create duplicate R2 objects
  for (const log of cloned.dailyLogs ?? []) {
    for (const doc of log.documentationItems ?? []) {
      if (
        doc.sharedPhotoId &&
        doc.photoDataUrl &&
        !doc.photoDataUrl.startsWith('data:image/')
      ) {
        sharedIdCache.set(doc.sharedPhotoId, doc.photoDataUrl);
      }
    }
  }
  for (const report of cloned.weeklyReports ?? []) {
    for (const doc of report.documentationItems ?? []) {
      if (
        doc.sharedPhotoId &&
        doc.photoDataUrl &&
        !doc.photoDataUrl.startsWith('data:image/')
      ) {
        sharedIdCache.set(doc.sharedPhotoId, doc.photoDataUrl);
      }
    }
  }

  let uploadedCount = 0;

  for (const ref of refs) {
    const value = ref.getValue();
    if (!value || !value.startsWith('data:image/')) continue;

    let uploadedUrl =
      (ref.sharedPhotoId ? sharedIdCache.get(ref.sharedPhotoId) : undefined) ??
      cache.get(value);
    if (!uploadedUrl) {
      const blob = await dataUrlToBlob(value);
      const uploaded = options?.useSafetyEndpoint
        ? await apiClient.uploadSafetyImageToR2({
            blob,
            filename: ref.nameHint,
            projectId,
            category:
              ref.category === 'logo' || ref.category === 'signature'
                ? ref.category
                : 'safety_report',
          })
        : useAuthStore.getState().user?.role === 'staff'
          ? await apiClient.uploadScopedImageToR2({
              blob,
              filename: ref.nameHint,
              projectId,
              category:
                ref.category === 'safety_report' || ref.category === 'site_survey'
                  ? 'daily_log'
                  : ref.category,
            })
          : await apiClient.uploadImageToR2({
              blob,
              filename: ref.nameHint,
              projectId,
              category: ref.category,
            });
      useStorageQuotaStore.getState().applyStatus(uploaded.storage, true);
      uploadedUrl = uploaded.url;
      cache.set(value, uploadedUrl);
      if (ref.sharedPhotoId) {
        sharedIdCache.set(ref.sharedPhotoId, uploadedUrl);
      }
      uploadedCount += 1;
    } else if (ref.sharedPhotoId && !sharedIdCache.has(ref.sharedPhotoId)) {
      sharedIdCache.set(ref.sharedPhotoId, uploadedUrl);
    }
    ref.setValue(uploadedUrl);
  }

  return { nextState: cloned, uploadedCount };
}

export interface ImportedDriveImageResult {
  url: string;
  name: string;
  uploadedToR2: boolean;
  reusedR2: boolean;
}

/**
 * Downloads a Google Drive image via the authenticated stream endpoint, resizes it for fast report
 * rendering, and uploads it directly to Cloudflare R2 (falling back to local offline staging when offline).
 * If `existingR2Url` is already present, returns it immediately without duplicating R2 storage.
 */
export async function importDriveImageToR2(params: {
  driveFileId: string;
  fileName: string;
  mimeType?: string;
  projectId: string;
  category?: 'daily_log' | 'weekly_report' | 'inspection';
  authRole?: string | null;
  existingR2Url?: string;
  maxDimension?: number;
  quality?: number;
}): Promise<ImportedDriveImageResult> {
  const {
    driveFileId,
    fileName,
    mimeType = 'image/jpeg',
    projectId,
    category = 'daily_log',
    authRole,
    existingR2Url,
    maxDimension = 1280,
    quality = 0.84,
  } = params;

  if (existingR2Url) {
    return {
      url: existingR2Url,
      name: fileName,
      uploadedToR2: true,
      reusedR2: true,
    };
  }

  const streamUrl = resolveProjectFileStreamUrl(
    { driveFileId },
    authRole,
    projectId
  );
  if (!streamUrl) {
    throw new Error('Missing Google Drive file ID.');
  }

  const response = await fetch(streamUrl, { credentials: 'include' });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch Google Drive photo (HTTP ${response.status}).`
    );
  }

  const rawBlob = await response.blob();
  const file = new File([rawBlob], fileName, {
    type: mimeType || rawBlob.type || 'image/jpeg',
  });

  const dataUrl = await readAndResizeImageFile(file, maxDimension, quality);
  const resizedBlob = await dataUrlToBlob(dataUrl);
  const safeBaseName = fileName.replace(/\.[^.]+$/, '') || 'drive-photo';
  const uploadName = `${safeBaseName}.jpg`;

  const quotaStore = useStorageQuotaStore.getState();
  const auth = useAuthStore.getState();
  const isOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const canUploadDirect =
    isOnline &&
    auth.status === 'authenticated' &&
    (auth.user?.role === 'super_admin' || auth.user?.role === 'staff');

  if (quotaStore.status?.level === 'blocked') {
    throw new Error(
      quotaStore.status.message ||
        'Cloudflare R2 storage is nearly full (< 100 MB left).'
    );
  }

  if (quotaStore.status) {
    const projects = useProjectStore.getState().projects;
    let stagedBytesTotal = projects.reduce(
      (sum, p) => sum + estimateInlineImagesUsage(p.state).estimatedBytes,
      0
    );
    for (const provider of additionalStagedBytesProviders) {
      stagedBytesTotal += provider();
    }
    const check = canAcceptUpload(
      quotaStore.status.usedBytes + stagedBytesTotal,
      resizedBlob.size,
      quotaStore.status.objectCount
    );
    if (!check.allowed) {
      throw new Error(check.reason);
    }
  }

  if (canUploadDirect) {
    try {
      const uploaded =
        auth.user?.role === 'staff'
          ? await apiClient.uploadScopedImageToR2({
              blob: resizedBlob,
              filename: uploadName,
              projectId,
              category,
            })
          : await apiClient.uploadImageToR2({
              blob: resizedBlob,
              filename: uploadName,
              projectId,
              category,
            });
      quotaStore.applyStatus(uploaded.storage, true);
      return {
        url: uploaded.url,
        name: uploadName,
        uploadedToR2: true,
        reusedR2: false,
      };
    } catch {
      // Fall back to local staged dataUrl if transient network failure occurs
    }
  }

  return {
    url: dataUrl,
    name: uploadName,
    uploadedToR2: false,
    reusedR2: false,
  };
}
