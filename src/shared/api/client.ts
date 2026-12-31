import { currentSessionEpoch } from './sessionEpoch';
import type {
  AccessUser,
  AuditEntry,
  ScopedStatePatch,
  ScopedStateResponse,
  StaffPermission,
} from './access';
import type {
  ClientProjectShowcaseDto,
  ClientShowcasePhaseMode,
  ClientShowcaseSettings,
  FirmPortfolioSettings,
  MastProjectState,
  ProjectFileCategory,
  ProjectFileItem,
  ProjectPresentationInfo,
  PublicPortfolioResponseDto,
  PublicProjectSummary,
  PublicWorkerIdVerificationDto,
  R2MediaObjectItem,
  SavedProjectRecord,
  ShowcaseGalleryPhoto,
} from '@/entities/project/types';
import type { R2StorageStatus } from '@/shared/storage/r2Quota';

export interface GoogleDriveStatusDto {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  rootFolderId: string | null;
  rootFolderName: string | null;
  defaultEnvRootFolderId: string | null;
  maxUploadBytes: number;
  updatedAt: string | null;
}

export type AdminUserDto = import('./access').AccessUser;

export interface SavedProjectSummary {
  id: string;
  name: string;
  slug: string;
  projectType: string;
  clientVisible: boolean;
  clientFeatured: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  payload: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    payload?: unknown
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export class R2StorageBlockedError extends ApiError {
  storage?: R2StorageStatus;

  constructor(message: string, storage?: R2StorageStatus, payload?: unknown) {
    super(507, 'R2_STORAGE_BLOCKED', message, payload);
    this.storage = storage;
  }
}

export const DEFAULT_API_TIMEOUT_MS = 15_000;
export const UPLOAD_API_TIMEOUT_MS = 60_000;

export interface RequestJsonInit extends RequestInit {
  timeoutMs?: number;
}

export async function requestJson<T>(
  input: string,
  init: RequestJsonInit = {}
): Promise<T> {
  const requestEpoch = currentSessionEpoch();
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, signal: callerSignal, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers);
  if (
    fetchInit.body &&
    !(fetchInit.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const controller =
    typeof AbortController !== 'undefined' && timeoutMs > 0
      ? new AbortController()
      : null;
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const onCallerAbort = () => {
    controller?.abort(callerSignal?.reason);
  };

  if (controller) {
    if (callerSignal?.aborted) {
      controller.abort(callerSignal.reason);
    } else if (callerSignal) {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  let res: Response;
  let text: string;
  try {
    res = await fetch(input, {
      ...fetchInit,
      cache: fetchInit.cache ?? 'no-store',
      credentials: 'include',
      headers,
      signal: controller ? controller.signal : callerSignal,
    });
    text = await res.text();
  } catch (err) {
    if (requestEpoch !== currentSessionEpoch()) {
      throw new ApiError(
        409,
        'SESSION_CHANGED',
        'The signed-in account changed. Please retry in the current session.'
      );
    }
    if (timedOut) {
      throw new ApiError(
        408,
        'REQUEST_TIMEOUT',
        'The server took too long to respond. Please check your connection and try again.'
      );
    }
    throw err;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (callerSignal && controller) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }

  if (requestEpoch !== currentSessionEpoch())
    throw new ApiError(
      409,
      'SESSION_CHANGED',
      'The signed-in account changed. Please retry in the current session.'
    );

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const trimmedText = text.trim();
  let data: Record<string, unknown> = {};
  let parsedOk = true;
  if (trimmedText) {
    try {
      const parsed = JSON.parse(trimmedText) as unknown;
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, unknown>;
      } else {
        parsedOk = false;
      }
    } catch {
      parsedOk = false;
      data = {};
    }
  }

  if (!res.ok) {
    const code =
      typeof data.code === 'string' ? data.code : `HTTP_${res.status}`;
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;

    if (res.status === 507 || code === 'R2_STORAGE_BLOCKED') {
      throw new R2StorageBlockedError(
        message,
        data.storage as R2StorageStatus | undefined,
        data
      );
    }

    throw new ApiError(res.status, code, message, data);
  }

  const looksLikeHtml =
    contentType.includes('text/html') ||
    /^<!doctype html|^<html[\s>]/i.test(trimmedText);
  if (looksLikeHtml || (trimmedText.length > 0 && !parsedOk)) {
    throw new ApiError(
      502,
      'INVALID_API_RESPONSE',
      'The API server returned an unexpected response instead of JSON. Please reload or verify Cloudflare API routing.'
    );
  }

  return data as T;
}

export const apiClient = {
  // Public Client Showcase (uses 'no-cache' so browser honors ETag / 304 conditional revalidation)
  fetchClientPortfolio: () =>
    requestJson<PublicPortfolioResponseDto>('/api/client/portfolio', {
      cache: 'no-cache',
    }),

  fetchClientProjects: () =>
    requestJson<{ projects: ClientProjectShowcaseDto[] }>(
      '/api/client/projects',
      {
        cache: 'no-cache',
      }
    ),

  fetchClientProject: (idOrSlug: string) =>
    requestJson<{
      project: ClientProjectShowcaseDto;
      availableProjects?: PublicProjectSummary[];
    }>(`/api/client/projects/${encodeURIComponent(idOrSlug)}`, {
      cache: 'no-cache',
    }),

  verifyWorkerIdPublic: (projectId: string, memberId: string) =>
    requestJson<{ verification: PublicWorkerIdVerificationDto }>(
      `/api/public/verify-id/${encodeURIComponent(projectId)}/${encodeURIComponent(memberId)}`
    ),

  // Admin Auth
  getSession: () =>
    requestJson<{ authenticated: boolean; user: AdminUserDto | null }>(
      '/api/auth/me'
    ),

  login: (username: string, password: string) =>
    requestJson<{ authenticated: boolean; user: AdminUserDto }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }
    ),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  // Admin Projects
  listAdminProjects: () =>
    requestJson<{ projects: SavedProjectRecord[]; storage: R2StorageStatus }>(
      '/api/admin/projects'
    ),

  listAdminProjectSummaries: () =>
    requestJson<{ projects: SavedProjectSummary[]; storage: R2StorageStatus }>(
      '/api/admin/projects?summary=1'
    ),

  getAdminProject: (id: string) =>
    requestJson<{ project: SavedProjectRecord }>(
      `/api/admin/projects/${encodeURIComponent(id)}`
    ),

  createAdminProject: (payload: {
    id?: string;
    state: MastProjectState;
    clientSettings?: Partial<ClientShowcaseSettings>;
    createdAt?: string;
    updatedAt?: string;
  }) =>
    requestJson<{ project: SavedProjectRecord; storage: R2StorageStatus }>(
      '/api/admin/projects',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  saveAdminProject: (
    id: string,
    payload: {
      state: MastProjectState;
      clientSettings?: Partial<ClientShowcaseSettings>;
      expectedVersion?: number;
    }
  ) =>
    requestJson<{ project: SavedProjectRecord; storage: R2StorageStatus }>(
      `/api/admin/projects/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  updateClientVisibility: (
    id: string,
    patch: Partial<ClientShowcaseSettings>
  ) =>
    requestJson<{ project: SavedProjectRecord }>(
      `/api/admin/projects/${encodeURIComponent(id)}/visibility`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  listAdminMedia: (params?: {
    projectId?: string;
    category?: string;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.projectId) query.set('projectId', params.projectId);
    if (params?.category) query.set('category', params.category);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return requestJson<{ items: R2MediaObjectItem[] }>(
      `/api/admin/media${qs ? `?${qs}` : ''}`
    );
  },

  getAdminPortfolioSettings: () =>
    requestJson<{ settings: FirmPortfolioSettings }>(
      '/api/admin/portfolio-settings'
    ),

  saveAdminPortfolioSettings: (payload: {
    firm?: Partial<FirmPortfolioSettings>;
    projectUpdates?: Array<{
      id: string;
      enabled?: boolean;
      featured?: boolean;
      portfolioOrder?: number;
      portfolioSummary?: string;
      coverPhotoUrl?: string;
      phaseMode?: ClientShowcasePhaseMode;
      showcaseGallery?: ShowcaseGalleryPhoto[];
      presentation?: ProjectPresentationInfo;
    }>;
  }) =>
    requestJson<{
      settings: FirmPortfolioSettings;
      updatedProjects: SavedProjectRecord[];
    }>('/api/admin/portfolio-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteAdminProject: (id: string) =>
    requestJson<{
      ok: boolean;
      deletedMediaCount: number;
      storage: R2StorageStatus;
    }>(`/api/admin/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // R2 Storage & Images
  getStorageStatus: () =>
    requestJson<{ storage: R2StorageStatus }>('/api/admin/storage'),

  reconcileStorageStatus: () =>
    requestJson<{ storage: R2StorageStatus }>('/api/admin/storage/reconcile', {
      method: 'POST',
    }),

  // Safety Officer Scoped Projects & Images
  listSafetyProjects: () =>
    requestJson<{
      projects: SavedProjectRecord[];
      storage: R2StorageStatus;
    }>('/api/admin/safety/projects'),

  getSafetyProject: (id: string) =>
    requestJson<{ project: SavedProjectRecord }>(
      `/api/admin/safety/projects/${encodeURIComponent(id)}`
    ),

  createSafetyProject: (payload: {
    id?: string;
    state: MastProjectState;
    createdAt?: string;
    updatedAt?: string;
  }) =>
    requestJson<{ project: SavedProjectRecord; storage: R2StorageStatus }>(
      '/api/admin/safety/projects',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  saveSafetyProject: (
    id: string,
    payload: {
      state: MastProjectState;
      expectedVersion?: number;
    }
  ) =>
    requestJson<{ project: SavedProjectRecord; storage: R2StorageStatus }>(
      `/api/admin/safety/projects/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  deleteSafetyProject: (id: string) =>
    requestJson<{
      ok: boolean;
      deletedMediaCount: number;
      storage: R2StorageStatus;
    }>(`/api/admin/safety/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  uploadSafetyImageToR2: (params: {
    blob: Blob;
    filename: string;
    projectId: string;
    category: 'safety_report' | 'logo' | 'signature';
  }) => {
    const formData = new FormData();
    formData.append('file', params.blob, params.filename);
    formData.append('projectId', params.projectId);
    formData.append('category', params.category);

    return requestJson<{
      objectKey: string;
      url: string;
      sizeBytes: number;
      storage: R2StorageStatus;
    }>('/api/admin/safety/images/upload', {
      method: 'POST',
      body: formData,
      timeoutMs: UPLOAD_API_TIMEOUT_MS,
    });
  },

  uploadImageToR2: (params: {
    blob: Blob;
    filename: string;
    projectId: string;
    category:
      | 'inspection'
      | 'daily_log'
      | 'weekly_report'
      | 'safety_report'
      | 'site_survey'
      | 'logo'
      | 'signature'
      | 'manpower'
      | 'portfolio';
  }) => {
    const formData = new FormData();
    formData.append('file', params.blob, params.filename);
    formData.append('projectId', params.projectId);
    formData.append('category', params.category);

    return requestJson<{
      objectKey: string;
      url: string;
      sizeBytes: number;
      storage: R2StorageStatus;
    }>('/api/admin/images/upload', {
      method: 'POST',
      body: formData,
      timeoutMs: UPLOAD_API_TIMEOUT_MS,
    });
  },

  getGoogleDriveStatus: () =>
    requestJson<{ status: GoogleDriveStatusDto }>(
      '/api/admin/google-drive/status'
    ),

  getGoogleDriveAuthUrl: (returnPath = '/') =>
    requestJson<{ authUrl: string }>(
      `/api/admin/google-drive/auth-url?returnPath=${encodeURIComponent(returnPath)}`
    ),

  updateGoogleDriveConfig: (rootFolderInput: string) =>
    requestJson<{ status: GoogleDriveStatusDto }>(
      '/api/admin/google-drive/config',
      {
        method: 'PATCH',
        body: JSON.stringify({ rootFolderInput }),
      }
    ),

  disconnectGoogleDrive: () =>
    requestJson<{ status: GoogleDriveStatusDto }>(
      '/api/admin/google-drive/disconnect',
      { method: 'POST' }
    ),

  uploadProjectFileToDrive: (params: {
    file: File;
    projectName: string;
    projectFolderId?: string;
    category: ProjectFileCategory;
    takenAt?: string;
    notes?: string;
  }) => {
    const formData = new FormData();
    formData.append('file', params.file, params.file.name);
    formData.append('projectName', params.projectName);
    if (params.projectFolderId) {
      formData.append('projectFolderId', params.projectFolderId);
    }
    formData.append('category', params.category);
    if (params.takenAt?.trim()) {
      formData.append('takenAt', params.takenAt.trim());
    }
    if (params.notes?.trim()) {
      formData.append('notes', params.notes.trim());
    }
    return requestJson<{ file: ProjectFileItem; projectFolderId: string }>(
      '/api/admin/files/upload',
      {
        method: 'POST',
        body: formData,
        timeoutMs: UPLOAD_API_TIMEOUT_MS,
      }
    );
  },

  moveProjectFileInDrive: (params: {
    driveFileId: string;
    projectName: string;
    projectFolderId?: string;
    category: ProjectFileCategory;
    takenAt?: string;
  }) =>
    requestJson<{
      moved: boolean;
      driveFolderId: string;
      projectFolderId: string;
    }>(
      `/api/admin/files/${encodeURIComponent(params.driveFileId)}/move`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          projectName: params.projectName,
          projectFolderId: params.projectFolderId,
          category: params.category,
          takenAt: params.takenAt,
        }),
      }
    ),

  deleteProjectFileFromDrive: (driveFileId: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/admin/files/${encodeURIComponent(driveFileId)}`,
      { method: 'DELETE' }
    ),

  // Team Account Management (super_admin) & Scoped Staff Endpoints
  listUsers: () =>
    requestJson<{
      users: AccessUser[];
      projects: Array<{ id: string; name: string }>;
    }>('/api/admin/users'),

  createUser: (payload: {
    username: string;
    displayName: string;
    password: string;
    permissions: StaffPermission[];
    projectIds: string[];
  }) =>
    requestJson<{ user: AccessUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUser: (
    id: string,
    patch: {
      displayName?: string;
      permissions?: StaffPermission[];
      projectIds?: string[];
      isActive?: boolean;
    }
  ) =>
    requestJson<{ user: AccessUser }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  resetUserPassword: (id: string, password: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(id)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      }
    ),

  deleteUser: (id: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    ),

  listAuditLogs: (params?: {
    projectId?: string;
    userId?: string;
    domain?: string;
    cursor?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.projectId) qs.set('projectId', params.projectId);
    if (params?.userId) qs.set('userId', params.userId);
    if (params?.domain) qs.set('domain', params.domain);
    if (params?.cursor) qs.set('cursor', params.cursor);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return requestJson<{ entries: AuditEntry[]; nextCursor: string | null }>(
      `/api/admin/audit${q ? `?${q}` : ''}`
    );
  },

  listScopedProjects: () =>
    requestJson<{
      projects: SavedProjectSummary[];
    }>('/api/admin/staff/projects'),

  getScopedProjectState: (projectId: string) =>
    requestJson<ScopedStateResponse>(
      `/api/admin/staff/projects/${encodeURIComponent(projectId)}/state`
    ),

  saveScopedProjectPatch: (
    projectId: string,
    payload: { expectedVersion: number; patch: ScopedStatePatch }
  ) =>
    requestJson<{ project: SavedProjectRecord; version: number }>(
      `/api/admin/staff/projects/${encodeURIComponent(projectId)}/scoped-save`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  uploadScopedImageToR2: (params: {
    blob: Blob;
    filename: string;
    projectId: string;
    category:
      | 'inspection'
      | 'daily_log'
      | 'weekly_report'
      | 'logo'
      | 'signature'
      | 'manpower';
  }) => {
    const formData = new FormData();
    formData.append('file', params.blob, params.filename);
    formData.append('category', params.category);
    return requestJson<{
      objectKey: string;
      url: string;
      sizeBytes: number;
      storage: R2StorageStatus;
    }>(
      `/api/admin/staff/projects/${encodeURIComponent(params.projectId)}/images/upload`,
      {
        method: 'POST',
        body: formData,
        timeoutMs: UPLOAD_API_TIMEOUT_MS,
      }
    );
  },

  uploadScopedProjectFileToDrive: (params: {
    projectId: string;
    file: File;
    category: ProjectFileCategory;
    takenAt?: string;
    notes?: string;
  }) => {
    const formData = new FormData();
    formData.append('file', params.file, params.file.name);
    formData.append('category', params.category);
    if (params.takenAt?.trim()) {
      formData.append('takenAt', params.takenAt.trim());
    }
    if (params.notes?.trim()) {
      formData.append('notes', params.notes.trim());
    }
    return requestJson<{ file: ProjectFileItem; projectFolderId: string }>(
      `/api/admin/staff/projects/${encodeURIComponent(params.projectId)}/files/upload`,
      {
        method: 'POST',
        body: formData,
        timeoutMs: UPLOAD_API_TIMEOUT_MS,
      }
    );
  },

  moveScopedProjectFileInDrive: (params: {
    projectId: string;
    driveFileId: string;
    category: ProjectFileCategory;
    takenAt?: string;
  }) =>
    requestJson<{
      moved: boolean;
      driveFolderId: string;
      projectFolderId: string;
    }>(
      `/api/admin/staff/projects/${encodeURIComponent(params.projectId)}/files/${encodeURIComponent(params.driveFileId)}/move`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          category: params.category,
          takenAt: params.takenAt,
        }),
      }
    ),

  deleteScopedProjectFileFromDrive: (projectId: string, driveFileId: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/admin/staff/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(driveFileId)}`,
      { method: 'DELETE' }
    ),
};
