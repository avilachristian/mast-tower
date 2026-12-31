import { accessRoutes } from './accessRoutes';
import { auditedWrite, auditStatement } from './audit';
import { Hono } from 'hono';
import {
  buildClientShowcaseDto,
  CLIENT_SHOWCASE_DTO_VERSION,
  deriveClientMetaFromState,
  resolveClientShowcaseSettings,
  slugifyProjectSlug,
} from '../src/entities/project/clientProjection';
import {
  buildPublicPortfolioResponse,
  isPortfolioEligibleProjectType,
  sanitizeFirmPortfolioSettings,
} from '../src/entities/project/portfolio';
import type {
  ClientShowcasePhaseMode,
  ClientShowcaseSettings,
  FirmPortfolioSettings,
  MastProjectState,
  ProjectPresentationInfo,
  R2MediaObjectItem,
  SavedProjectRecord,
  ShowcaseGalleryPhoto,
} from '../src/entities/project/types';
import {
  authenticateAdminCredentials,
  checkLoginRateLimit,
  clearLoginAttempts,
  createAdminSession,
  destroySessionFromRequest,
  getSessionUserFromRequest,
  MAX_FAILED_IP_ATTEMPTS,
  recordFailedLoginAttempt,
  requireAdmin,
  setSessionCookie,
} from './auth';
import {
  chunkArray,
  cleanupOrphanedMediaKeys,
  extractMediaKeysFromClientSettings,
  extractMediaKeysFromProjectState,
  getR2StorageStatus,
  MEDIA_URL_PREFIX,
  R2UploadRejectedError,
  reconcileR2BucketUsage,
  uploadImageToR2,
  type MediaCategory,
} from './r2Service';
import {
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  normalizeIsoDate,
  parseGoogleDriveUrl,
  PROJECT_FILE_CATEGORY_ORDER,
} from '../src/entities/project/projectFiles';
import {
  buildGoogleDriveAuthUrl,
  createSignedOAuthState,
  disconnectGoogleDrive,
  ensureProjectCategoryDriveFolder,
  exchangeAuthorizationCodeForIntegration,
  fetchGoogleDriveFileStream,
  getGoogleDriveAccessToken,
  getGoogleDriveStatus,
  GoogleDriveConfigError,
  moveGoogleDriveFileToFolder,
  trashGoogleDriveFile,
  updateGoogleDriveRootFolder,
  uploadFileToGoogleDrive,
  verifySignedOAuthState,
} from './googleDriveService';
import type {
  AdminSessionUser,
  Env,
  ProjectRow,
  PublicProjectSummary,
} from './types';
import {
  resolveManpowerRoster,
} from '../src/entities/project/manpowerPayroll';
import {
  isWorkerIdExpired,
  resolveManpowerIdLogoUrl,
  resolveMemberEmployeeId,
  resolveMemberExpirationDate,
  resolveMemberIssuedDate,
} from '../src/entities/project/manpowerIdCard';
import type {
  ClientProjectShowcaseDto,
  ProjectFileCategory,
  ProjectFileItem,
  PublicWorkerIdVerificationDto,
} from '../src/entities/project/types';

export interface WorkerAppOptions {
  edgeCache?: Cache | null;
}

const PUBLIC_CLIENT_CACHE_CONTROL = 'public, max-age=30, s-maxage=300';

function getEdgeCache(options?: WorkerAppOptions): Cache | null {
  if (options && 'edgeCache' in options) {
    return options.edgeCache ?? null;
  }
  const cacheStorage = (globalThis as { caches?: { default?: Cache } }).caches;
  return cacheStorage?.default ?? null;
}

async function safeEdgeCacheMatch(
  edgeCache: Cache | null,
  cacheReq: Request
): Promise<Response | undefined> {
  if (!edgeCache) return undefined;
  try {
    return await edgeCache.match(cacheReq);
  } catch {
    return undefined;
  }
}

function runInBackground(
  c: { executionCtx: { waitUntil(promise: Promise<unknown>): void } },
  task: Promise<unknown>
): void {
  try {
    c.executionCtx.waitUntil(task.catch(() => undefined));
  } catch {
    void task.catch(() => undefined);
  }
}

function buildCanonicalCacheRequest(
  requestUrl: string,
  pathnameOverride?: string
): Request {
  const url = new URL(requestUrl);
  if (pathnameOverride) {
    url.pathname = pathnameOverride;
  }
  url.search = '';
  return new Request(url.toString(), { method: 'GET' });
}

function normalizeEtagToken(tag: string): string {
  return tag.trim().replace(/^W\//i, '');
}

function matchesIfNoneMatch(
  headerValue: string | undefined,
  etag: string
): boolean {
  if (!headerValue) return false;
  if (headerValue.trim() === '*') return true;
  const target = normalizeEtagToken(etag);
  return headerValue
    .split(',')
    .some((part) => normalizeEtagToken(part) === target);
}

async function computeWeakOrStrongEtag(seed: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(seed)
  );
  const hex = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  )
    .join('')
    .slice(0, 24);
  return `"${hex}"`;
}

async function purgeCacheKeys(
  edgeCache: Cache | null,
  requestUrl: string,
  pathnames: Iterable<string>
): Promise<void> {
  if (!edgeCache) return;
  const uniquePaths = Array.from(
    new Set(Array.from(pathnames).filter(Boolean))
  );
  await Promise.all(
    uniquePaths.map((p) =>
      edgeCache
        .delete(buildCanonicalCacheRequest(requestUrl, p))
        .catch(() => false)
    )
  );
}

function projectPathsForInvalidation(
  identifiers: Iterable<string | null | undefined>
): string[] {
  const paths = ['/api/client/projects', '/api/client/portfolio'];
  for (const raw of identifiers) {
    const clean = raw?.trim();
    if (!clean) continue;
    paths.push(`/api/client/projects/${encodeURIComponent(clean)}`);
  }
  return paths;
}

async function allVisibleProjectInvalidationPaths(
  env: Env,
  identifiers: Iterable<string | null | undefined>
): Promise<string[]> {
  const visibleRows = await env.DB.prepare(
    'SELECT id, slug FROM projects WHERE client_visible = 1'
  )
    .all<{ id: string; slug: string | null }>()
    .catch(() => ({ results: [] as Array<{ id: string; slug: string | null }> }));

  return projectPathsForInvalidation([
    ...identifiers,
    ...(visibleRows.results ?? []).flatMap((r) => [r.id, r.slug]),
  ]);
}

function parseMediaObjectKeyFromPathname(
  pathname: string,
  prefix: string
): string | null {
  if (!pathname.startsWith(prefix)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname.slice(prefix.length));
  } catch {
    return null;
  }
  if (
    !decoded ||
    decoded.startsWith('/') ||
    decoded.endsWith('/') ||
    decoded.includes('//') ||
    decoded.includes('\\') ||
    decoded.includes('\0') ||
    decoded.includes(':') ||
    decoded.toLowerCase().endsWith('.meta.json')
  ) {
    return null;
  }
  const segments = decoded.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) {
    return null;
  }
  return decoded;
}

type AppContext = {
  Bindings: Env;
  Variables: {
    adminUser?: AdminSessionUser;
  };
};

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToSavedProjectRecord(row: ProjectRow): SavedProjectRecord {
  const state = JSON.parse(row.state_json) as MastProjectState;
  const rawSettings = parseJsonSafe<Partial<ClientShowcaseSettings>>(
    row.client_settings_json,
    {}
  );
  const clientSettings = resolveClientShowcaseSettings({
    id: row.id,
    state,
    clientSettings: {
      enabled: Boolean(row.client_visible),
      featured: Boolean(row.client_featured),
      slug: row.slug ?? rawSettings.slug,
      welcomeNote: rawSettings.welcomeNote,
      phaseMode: rawSettings.phaseMode ?? 'both',
      showPhotos: rawSettings.showPhotos ?? true,
      showReports: rawSettings.showReports ?? true,
      show3DModel: rawSettings.show3DModel ?? true,
    },
  });

  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: 'synced',
    clientSettings,
    state,
  };
}

async function ensureUniqueSlug(
  env: Env,
  desiredSlug: string,
  excludeId: string
): Promise<string> {
  const base = slugifyProjectSlug(desiredSlug, excludeId);
  let candidate = base;
  let suffix = 2;

  while (suffix < 100) {
    const existing = await env.DB.prepare(
      'SELECT id FROM projects WHERE slug = ? AND id != ?'
    )
      .bind(candidate, excludeId)
      .first<{ id: string }>();

    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return `${base}-${excludeId.slice(-6)}`;
}

async function clearOtherFeaturedProjects(
  env: Env,
  activeFeaturedId: string,
  actor: AdminSessionUser
): Promise<Array<{ id: string; slug: string | null }>> {
  const rows = await env.DB.prepare(
    'SELECT id, slug, client_settings_json, client_dto_json, version FROM projects WHERE client_featured = 1 AND id != ?'
  )
    .bind(activeFeaturedId)
    .all<{
      id: string;
      slug: string | null;
      client_settings_json: string;
      client_dto_json?: string | null;
      version: number;
    }>();

  const list = rows.results ?? [];
  if (list.length === 0) return [];

  const statements = list.flatMap((row) => {
    const parsedSettings = parseJsonSafe<Partial<ClientShowcaseSettings>>(
      row.client_settings_json,
      {}
    );
    const updatedSettings = JSON.stringify({
      ...parsedSettings,
      featured: false,
    });

    let updatedDtoJson: string | null = null;
    if (row.client_dto_json) {
      const parsedDto = parseJsonSafe<ClientProjectShowcaseDto | null>(
        row.client_dto_json,
        null
      );
      if (parsedDto) {
        updatedDtoJson = JSON.stringify({
          ...parsedDto,
          featured: false,
          settings: {
            ...parsedDto.settings,
            featured: false,
          },
        });
      }
    }

    return [
      env.DB.prepare(
        'UPDATE projects SET client_featured = 0, client_settings_json = ?, client_dto_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?'
      ).bind(
        updatedSettings,
        updatedDtoJson ?? row.client_dto_json ?? null,
        new Date().toISOString(),
        row.id,
        row.version
      ),
      auditStatement(
        env,
        actor,
        row.id,
        [
          {
            domain: 'project',
            entity: 'clientSettings',
            entityId: row.id,
            action: 'UPDATE',
            diff: { featured: { old: true, new: false } },
          },
        ],
        crypto.randomUUID(),
        row.version,
        row.version + 1
      ),
    ];
  });

  for (const batch of chunkArray(statements, 50)) {
    await env.DB.batch(batch);
  }

  return list.map((r) => ({ id: r.id, slug: r.slug }));
}

function extractAllProjectMediaKeys(
  state: MastProjectState | undefined | null,
  clientSettings?: ClientShowcaseSettings | null
): Set<string> {
  const keys = extractMediaKeysFromProjectState(state);
  for (const k of extractMediaKeysFromClientSettings(clientSettings)) {
    keys.add(k);
  }
  return keys;
}

async function linkProjectMediaKeys(
  env: Env,
  projectId: string,
  nextKeys: Set<string>,
  options?: { safetyOnly?: boolean }
): Promise<void> {
  const existingRows = await env.DB.prepare(
    'SELECT object_key FROM project_media WHERE project_id = ?'
  )
    .bind(projectId)
    .all<{ object_key: string }>();

  const existingLinked = new Set(
    (existingRows.results ?? []).map((r) => r.object_key)
  );

  const keysToAdd: string[] = [];
  for (const key of nextKeys) {
    if (!existingLinked.has(key)) keysToAdd.push(key);
  }

  const keysToRemove: string[] = [];
  for (const key of existingLinked) {
    if (!nextKeys.has(key)) keysToRemove.push(key);
  }

  if (keysToAdd.length === 0 && keysToRemove.length === 0) {
    return;
  }

  const statements: ReturnType<Env['DB']['prepare']>[] = [];
  const safetyOwnershipClause = options?.safetyOnly
    ? "AND (project_id IS NULL OR project_id IN (SELECT id FROM projects WHERE project_type = 'safety_officer'))"
    : '';

  for (const chunk of chunkArray(keysToAdd, 70)) {
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO project_media (project_id, object_key)
         SELECT ?, object_key FROM media_objects WHERE object_key IN (${placeholders}) ${safetyOwnershipClause}`
      ).bind(projectId, ...chunk),
      env.DB.prepare(
        `UPDATE media_objects
         SET project_id = ?
         WHERE object_key IN (${placeholders})
           AND (project_id IS NULL OR project_id != ?)
           ${safetyOwnershipClause}`
      ).bind(projectId, ...chunk, projectId)
    );
  }

  for (const chunk of chunkArray(keysToRemove, 70)) {
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      env.DB.prepare(
        `DELETE FROM project_media WHERE project_id = ? AND object_key IN (${placeholders})`
      ).bind(projectId, ...chunk)
    );
  }

  for (const batch of chunkArray(statements, 50)) {
    await env.DB.batch(batch);
  }
}

function buildPrecomputedClientDtoJson(params: {
  id: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  clientSettings: ClientShowcaseSettings;
  state: MastProjectState;
}): string {
  return JSON.stringify(
    buildClientShowcaseDto({
      id: params.id,
      createdAt: params.createdAt,
      updatedAt: params.updatedAt,
      version: params.version,
      syncStatus: 'synced',
      clientSettings: params.clientSettings,
      state: params.state,
    })
  );
}

function extractClientDtoFromRow(row: ProjectRow): {
  dto: ClientProjectShowcaseDto;
  needsBackfill: boolean;
} {
  if (row.client_dto_json) {
    const parsed = parseJsonSafe<ClientProjectShowcaseDto | null>(
      row.client_dto_json,
      null
    );
    if (
      parsed &&
      parsed.id &&
      Array.isArray(parsed.foundations) &&
      (parsed.dtoVersion ?? 1) >= CLIENT_SHOWCASE_DTO_VERSION
    ) {
      return { dto: parsed, needsBackfill: false };
    }
  }
  const dto = buildClientShowcaseDto(rowToSavedProjectRecord(row));
  return { dto, needsBackfill: true };
}

function isValidProjectStatePayload(value: unknown): value is MastProjectState {
  const candidate = value as Partial<MastProjectState> | null | undefined;
  if (!candidate || typeof candidate !== 'object') return false;
  if (
    candidate.projectType === 'safety_officer' ||
    candidate.projectType === 'site_survey' ||
    candidate.projectType === 'lidar' ||
    candidate.projectType === 'general_construction'
  ) {
    return (
      typeof candidate.projectName === 'string' &&
      Array.isArray(candidate.foundations)
    );
  }
  return Boolean(
    Array.isArray(candidate.foundations) &&
    candidate.foundations.length > 0
  );
}

export function createWorkerApp(options?: WorkerAppOptions) {
  const app = new Hono<AppContext>();
  const edgeCache = getEdgeCache(options);

  app.onError((err, c) => {
    console.error('Unhandled Worker error:', err);
    return c.json(
      {
        error: 'An unexpected server error occurred. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
      { 'Cache-Control': 'no-store' }
    );
  });

  app.use('/api/*', async (c, next) => {
    const method = c.req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const secFetchSite = c.req.header('Sec-Fetch-Site')?.trim().toLowerCase();
      if (secFetchSite === 'cross-site') {
        return c.json(
          { error: 'Cross-site requests are forbidden.', code: 'CSRF_FORBIDDEN' },
          403
        );
      }
      const reqOrigin = new URL(c.req.url).origin;
      const origin = c.req.header('Origin')?.trim();
      if (origin) {
        let parsedOrigin = '';
        try {
          parsedOrigin = new URL(origin).origin;
        } catch {
          parsedOrigin = '';
        }
        if (parsedOrigin !== reqOrigin) {
          return c.json(
            { error: 'Cross-origin request blocked.', code: 'CSRF_FORBIDDEN' },
            403
          );
        }
      } else {
        const referer = c.req.header('Referer')?.trim();
        if (referer) {
          let parsedReferer = '';
          try {
            parsedReferer = new URL(referer).origin;
          } catch {
            parsedReferer = '';
          }
          if (parsedReferer !== reqOrigin) {
            return c.json(
              { error: 'Cross-origin request blocked.', code: 'CSRF_FORBIDDEN' },
              403
            );
          }
        }
      }
    }
    await next();
  });

  app.get('/api/health', (c) =>
    c.json({ ok: true, timestamp: new Date().toISOString() })
  );

  // ---------------------------------------------------------------------------
  // Public Client Showcase Endpoints (Precomputed Sanitized DTOs + Edge Cache)
  // ---------------------------------------------------------------------------
  app.get('/api/client/projects', async (c) => {
    const cacheReq = buildCanonicalCacheRequest(
      c.req.url,
      '/api/client/projects'
    );
    const ifNoneMatch = c.req.header('If-None-Match');

    if (edgeCache) {
      const cached = await safeEdgeCacheMatch(edgeCache, cacheReq);
      if (cached) {
        const cachedEtag = cached.headers.get('ETag');
        if (cachedEtag && matchesIfNoneMatch(ifNoneMatch, cachedEtag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: cachedEtag,
              'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
            },
          });
        }
        return new Response(cached.body, {
          status: cached.status,
          headers: cached.headers,
        });
      }
    }

    const result = await c.env.DB.prepare(
      `SELECT id, slug, name, project_type, client_visible, client_featured, version,
              created_at, updated_at, client_dto_json,
              CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN client_settings_json ELSE NULL END AS client_settings_json,
              CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN state_json ELSE NULL END AS state_json
       FROM projects
       WHERE client_visible = 1
       ORDER BY client_featured DESC, updated_at DESC`
    ).all<ProjectRow>();

    const rows = result.results ?? [];
    const backfillStmts: ReturnType<Env['DB']['prepare']>[] = [];
    const projects = rows.map((row) => {
      const { dto, needsBackfill } = extractClientDtoFromRow(row);
      if (needsBackfill) {
        backfillStmts.push(
          c.env.DB.prepare(
            'UPDATE projects SET client_dto_json = ? WHERE id = ? AND version = ?'
          ).bind(JSON.stringify(dto), row.id, row.version)
        );
      }
      return dto;
    });

    if (backfillStmts.length > 0) {
      for (const batch of chunkArray(backfillStmts, 25)) {
        runInBackground(c, c.env.DB.batch(batch));
      }
    }

    const etagSeed = rows
      .map((r) => `${r.id}:${r.version}:${r.updated_at}`)
      .join('|');
    const etag = await computeWeakOrStrongEtag(
      `list:v${CLIENT_SHOWCASE_DTO_VERSION}:${etagSeed}`
    );

    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
        },
      });
    }

    const body = JSON.stringify({ projects });
    const res = new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
        ETag: etag,
      },
    });

    if (edgeCache) {
      runInBackground(c, edgeCache.put(cacheReq, res.clone()));
    }

    return res;
  });

  async function ensurePortfolioSettingsTable(env: Env): Promise<void> {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS portfolio_settings (
        id TEXT PRIMARY KEY DEFAULT 'default',
        settings_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL
      )`
    )
      .run()
      .catch(() => undefined);
  }

  async function readFirmPortfolioSettings(
    env: Env
  ): Promise<FirmPortfolioSettings | null> {
    try {
      const row = await env.DB.prepare(
        "SELECT settings_json, updated_at FROM portfolio_settings WHERE id = 'default'"
      ).first<{ settings_json: string; updated_at: string }>();
      if (!row) return null;
      const parsed = parseJsonSafe<Partial<FirmPortfolioSettings>>(
        row.settings_json,
        {}
      );
      return sanitizeFirmPortfolioSettings({
        ...parsed,
        updatedAt: parsed.updatedAt || row.updated_at || '',
      });
    } catch {
      return null;
    }
  }

  app.get('/api/client/portfolio', async (c) => {
    const cacheReq = buildCanonicalCacheRequest(
      c.req.url,
      '/api/client/portfolio'
    );
    const ifNoneMatch = c.req.header('If-None-Match');

    if (edgeCache) {
      const cached = await safeEdgeCacheMatch(edgeCache, cacheReq);
      if (cached) {
        const cachedEtag = cached.headers.get('ETag');
        if (cachedEtag && matchesIfNoneMatch(ifNoneMatch, cachedEtag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: cachedEtag,
              'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
            },
          });
        }
        return new Response(cached.body, {
          status: cached.status,
          headers: cached.headers,
        });
      }
    }

    const [savedFirm, result] = await Promise.all([
      readFirmPortfolioSettings(c.env),
      c.env.DB.prepare(
        `SELECT id, slug, name, project_type, client_visible, client_featured, version,
                created_at, updated_at, client_dto_json,
                CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN client_settings_json ELSE NULL END AS client_settings_json,
                CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN state_json ELSE NULL END AS state_json
         FROM projects
         WHERE client_visible = 1
           AND project_type NOT IN ('safety_officer', 'site_survey')
         ORDER BY client_featured DESC, updated_at DESC`
      ).all<ProjectRow>(),
    ]);

    const rows = result.results ?? [];
    const backfillStmts: ReturnType<Env['DB']['prepare']>[] = [];
    const dtos = rows.map((row) => {
      const { dto, needsBackfill } = extractClientDtoFromRow(row);
      if (needsBackfill) {
        backfillStmts.push(
          c.env.DB.prepare(
            'UPDATE projects SET client_dto_json = ? WHERE id = ? AND version = ?'
          ).bind(JSON.stringify(dto), row.id, row.version)
        );
      }
      return dto;
    });

    if (backfillStmts.length > 0) {
      for (const batch of chunkArray(backfillStmts, 25)) {
        runInBackground(c, c.env.DB.batch(batch));
      }
    }

    const portfolio = buildPublicPortfolioResponse(dtos, savedFirm);
    const etagSeed = [
      savedFirm?.updatedAt ?? 'none',
      ...rows.map((r) => `${r.id}:${r.version}:${r.updated_at}`),
    ].join('|');
    const etag = await computeWeakOrStrongEtag(
      `portfolio:v${CLIENT_SHOWCASE_DTO_VERSION}:${etagSeed}`
    );

    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
        },
      });
    }

    const res = new Response(JSON.stringify(portfolio), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
        ETag: etag,
      },
    });

    if (edgeCache) {
      runInBackground(c, edgeCache.put(cacheReq, res.clone()));
    }

    return res;
  });

  // ---------------------------------------------------------------------------
  // Public Worker ID Verification Endpoints (No Auth, Strictly Sanitized)
  // ---------------------------------------------------------------------------
  app.get('/api/public/verify-id/:projectId/:memberId', async (c) => {
    const projectIdOrSlug = decodeURIComponent(c.req.param('projectId')).trim();
    const memberIdOrCode = decodeURIComponent(c.req.param('memberId')).trim();
    const row = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ? OR slug = ? LIMIT 1'
    )
      .bind(projectIdOrSlug, projectIdOrSlug)
      .first<ProjectRow>();

    if (!row) {
      return c.json(
        {
          error: 'Worker ID record not found.',
          code: 'NOT_FOUND',
        },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    const state = parseJsonSafe<MastProjectState | null>(row.state_json, null);
    if (!state) {
      return c.json({ error: 'Project state unavailable.' }, 404);
    }

    const roster = resolveManpowerRoster(state);
    const idConfig = state.manpowerIdConfig;
    let memberIndex = roster.findIndex((m) => m.id === memberIdOrCode);
    if (memberIndex === -1) {
      const needle = memberIdOrCode.toLowerCase();
      memberIndex = roster.findIndex(
        (m, i) =>
          resolveMemberEmployeeId(m, i, idConfig).toLowerCase() === needle
      );
    }

    if (memberIndex === -1) {
      return c.json(
        {
          error: 'Worker ID not registered in this project.',
          code: 'NOT_FOUND',
        },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    const member = roster[memberIndex];
    const employeeIdNo = resolveMemberEmployeeId(member, memberIndex, idConfig);
    const issuedDate = resolveMemberIssuedDate(member, idConfig) || undefined;
    const expirationDate =
      resolveMemberExpirationDate(member, idConfig) || undefined;
    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const expired = isWorkerIdExpired(expirationDate, todayIso);

    let status: PublicWorkerIdVerificationDto['status'] = 'valid';
    let statusReason = 'Active & Verified Site Personnel';
    if (!member.active) {
      status = 'inactive';
      statusReason = 'ID Deactivated / No Longer Active on Project';
    } else if (expired) {
      status = 'expired';
      statusReason = `ID Validity Expired on ${expirationDate}`;
    }

    const rawPhoto = member.photoDataUrl?.trim() || '';
    const rawLogo = resolveManpowerIdLogoUrl(state, idConfig);
    const photoUrl = rawPhoto
      ? rawPhoto.startsWith('/api/images/')
        ? `/api/public/verify-id/${encodeURIComponent(row.id)}/${encodeURIComponent(member.id)}/asset/photo`
        : rawPhoto
      : undefined;
    const logoUrl = rawLogo
      ? rawLogo.startsWith('/api/images/')
        ? `/api/public/verify-id/${encodeURIComponent(row.id)}/${encodeURIComponent(member.id)}/asset/logo`
        : rawLogo
      : undefined;

    const payload: PublicWorkerIdVerificationDto = {
      valid: status === 'valid',
      status,
      statusReason,
      employeeIdNo,
      name: member.name,
      position: member.position,
      category: member.category,
      active: member.active,
      issuedDate,
      expirationDate,
      projectName:
        state.reportDetails?.projectName?.trim() ||
        state.projectName ||
        row.name,
      projectLocation:
        state.reportDetails?.projectLocation?.trim() || state.location || '',
      companyName:
        idConfig?.companyName?.trim() ||
        state.reportDetails?.contractor?.trim() ||
        state.contractor ||
        'Contractor',
      companyTagline: idConfig?.companyTagline?.trim() || undefined,
      hasPhoto: Boolean(photoUrl),
      photoUrl,
      hasLogo: Boolean(logoUrl),
      logoUrl,
      verifiedAt: new Date().toISOString(),
    };

    return c.json({ verification: payload }, 200, {
      'Cache-Control': 'no-store',
    });
  });

  app.get(
    '/api/public/verify-id/:projectId/:memberId/asset/:assetKind',
    async (c) => {
      const projectIdOrSlug = decodeURIComponent(
        c.req.param('projectId')
      ).trim();
      const memberIdOrCode = decodeURIComponent(c.req.param('memberId')).trim();
      const assetKind = c.req.param('assetKind');
      if (assetKind !== 'photo' && assetKind !== 'logo') {
        return c.json({ error: 'Invalid asset kind' }, 400);
      }
      const row = await c.env.DB.prepare(
        'SELECT state_json, id FROM projects WHERE id = ? OR slug = ? LIMIT 1'
      )
        .bind(projectIdOrSlug, projectIdOrSlug)
        .first<{ state_json: string; id: string }>();
      if (!row) return c.json({ error: 'Not found' }, 404);
      const state = parseJsonSafe<MastProjectState | null>(row.state_json, null);
      if (!state) return c.json({ error: 'Not found' }, 404);
      const roster = resolveManpowerRoster(state);
      const idConfig = state.manpowerIdConfig;
      const member =
        roster.find((m) => m.id === memberIdOrCode) ??
        roster.find(
          (m, i) =>
            resolveMemberEmployeeId(m, i, idConfig).toLowerCase() ===
            memberIdOrCode.toLowerCase()
        );
      if (!member) return c.json({ error: 'Not found' }, 404);
      const rawUrl =
        assetKind === 'photo'
          ? member.photoDataUrl?.trim()
          : resolveManpowerIdLogoUrl(state, idConfig);
      const objectKey = parseMediaObjectKeyFromPathname(
        rawUrl || '',
        MEDIA_URL_PREFIX
      );
      if (!objectKey) return c.json({ error: 'Asset not stored in R2' }, 404);
      const r2Object = await c.env.IMAGES_BUCKET.get(objectKey);
      if (!r2Object) return c.json({ error: 'Image missing' }, 404);
      const headers = new Headers();
      if (r2Object.httpMetadata?.contentType) {
        headers.set('Content-Type', r2Object.httpMetadata.contentType);
      } else {
        headers.set('Content-Type', 'image/jpeg');
      }
      headers.set('Cache-Control', 'public, max-age=300');
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(r2Object.body as BodyInit, { status: 200, headers });
    }
  );

  app.get('/api/client/projects/:idOrSlug', async (c) => {
    const idOrSlug = c.req.param('idOrSlug');
    const cacheReq = buildCanonicalCacheRequest(
      c.req.url,
      `/api/client/projects/${encodeURIComponent(idOrSlug)}`
    );
    const ifNoneMatch = c.req.header('If-None-Match');

    if (edgeCache) {
      const cached = await safeEdgeCacheMatch(edgeCache, cacheReq);
      if (cached) {
        const cachedEtag = cached.headers.get('ETag');
        if (cachedEtag && matchesIfNoneMatch(ifNoneMatch, cachedEtag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: cachedEtag,
              'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
            },
          });
        }
        return new Response(cached.body, {
          status: cached.status,
          headers: cached.headers,
        });
      }
    }

    const [row, summaryResult] = await Promise.all([
      c.env.DB.prepare(
        `SELECT id, slug, name, project_type, client_visible, client_featured, version,
                created_at, updated_at, client_dto_json,
                CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN client_settings_json ELSE NULL END AS client_settings_json,
                CASE WHEN client_dto_json IS NULL OR COALESCE(json_extract(client_dto_json, '$.dtoVersion'), 1) < ${CLIENT_SHOWCASE_DTO_VERSION} THEN state_json ELSE NULL END AS state_json
         FROM projects
         WHERE client_visible = 1 AND (id = ? OR slug = ?)
         LIMIT 1`
      )
        .bind(idOrSlug, idOrSlug)
        .first<ProjectRow>(),
      c.env.DB.prepare(
        `SELECT id, slug, name, client_featured, version, updated_at,
                json_extract(client_dto_json, '$.projectName') AS dto_project_name,
                json_extract(client_dto_json, '$.location') AS dto_location
         FROM projects
         WHERE client_visible = 1
         ORDER BY client_featured DESC, updated_at DESC`
      ).all<{
        id: string;
        slug: string | null;
        name: string;
        client_featured: number;
        version: number;
        updated_at: string;
        dto_project_name?: string | null;
        dto_location?: string | null;
      }>(),
    ]);

    if (!row) {
      return c.json(
        { error: 'Published project not found.', code: 'NOT_FOUND' },
        404
      );
    }

    const { dto, needsBackfill } = extractClientDtoFromRow(row);
    if (needsBackfill) {
      runInBackground(
        c,
        c.env.DB.prepare(
          'UPDATE projects SET client_dto_json = ? WHERE id = ? AND version = ?'
        )
          .bind(JSON.stringify(dto), row.id, row.version)
          .run()
      );
    }

    const summaryRows = summaryResult.results ?? [];
    const availableProjects: PublicProjectSummary[] = summaryRows.map((s) => ({
      id: s.id,
      slug: s.slug || s.id,
      projectName: s.dto_project_name?.trim() || s.name || dto.projectName,
      location: (s.id === dto.id ? dto.location : s.dto_location?.trim()) || '',
      featured: Boolean(s.client_featured),
    }));

    const summarySeed = summaryRows
      .map((s) => `${s.id}:${s.slug ?? ''}:${s.version}:${s.updated_at}`)
      .join('|');
    const etag = await computeWeakOrStrongEtag(
      `one:v${CLIENT_SHOWCASE_DTO_VERSION}:${row.id}:${row.version}:${row.updated_at}:${summarySeed}`
    );

    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
        },
      });
    }

    const res = new Response(
      JSON.stringify({ project: dto, availableProjects }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': PUBLIC_CLIENT_CACHE_CONTROL,
          ETag: etag,
        },
      }
    );

    if (edgeCache) {
      runInBackground(c, edgeCache.put(cacheReq, res.clone()));
    }

    return res;
  });

  // ---------------------------------------------------------------------------
  // Public Worker ID Verification Endpoints (No Auth, Strictly Sanitized)
  // ---------------------------------------------------------------------------
  app.get('/api/public/verify-id/:projectId/:memberId', async (c) => {
    const projectIdOrSlug = decodeURIComponent(c.req.param('projectId')).trim();
    const memberIdOrCode = decodeURIComponent(c.req.param('memberId')).trim();
    const row = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ? OR slug = ? LIMIT 1'
    )
      .bind(projectIdOrSlug, projectIdOrSlug)
      .first<ProjectRow>();

    if (!row) {
      return c.json(
        {
          error: 'Worker ID record not found.',
          code: 'NOT_FOUND',
        },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    const state = parseJsonSafe<MastProjectState | null>(row.state_json, null);
    if (!state) {
      return c.json({ error: 'Project state unavailable.' }, 404);
    }

    const roster = resolveManpowerRoster(state);
    const idConfig = state.manpowerIdConfig;
    let memberIndex = roster.findIndex((m) => m.id === memberIdOrCode);
    if (memberIndex === -1) {
      const needle = memberIdOrCode.toLowerCase();
      memberIndex = roster.findIndex(
        (m, i) =>
          resolveMemberEmployeeId(m, i, idConfig).toLowerCase() === needle
      );
    }

    if (memberIndex === -1) {
      return c.json(
        {
          error: 'Worker ID not registered in this project.',
          code: 'NOT_FOUND',
        },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    const member = roster[memberIndex];
    const employeeIdNo = resolveMemberEmployeeId(member, memberIndex, idConfig);
    const issuedDate = resolveMemberIssuedDate(member, idConfig) || undefined;
    const expirationDate =
      resolveMemberExpirationDate(member, idConfig) || undefined;
    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const expired = isWorkerIdExpired(expirationDate, todayIso);

    let status: PublicWorkerIdVerificationDto['status'] = 'valid';
    let statusReason = 'Active & Verified Site Personnel';
    if (!member.active) {
      status = 'inactive';
      statusReason = 'ID Deactivated / No Longer Active on Project';
    } else if (expired) {
      status = 'expired';
      statusReason = `ID Validity Expired on ${expirationDate}`;
    }

    const rawPhoto = member.photoDataUrl?.trim() || '';
    const rawLogo = resolveManpowerIdLogoUrl(state, idConfig);
    const photoUrl = rawPhoto
      ? rawPhoto.startsWith('/api/images/')
        ? `/api/public/verify-id/${encodeURIComponent(row.id)}/${encodeURIComponent(member.id)}/asset/photo`
        : rawPhoto
      : undefined;
    const logoUrl = rawLogo
      ? rawLogo.startsWith('/api/images/')
        ? `/api/public/verify-id/${encodeURIComponent(row.id)}/${encodeURIComponent(member.id)}/asset/logo`
        : rawLogo
      : undefined;

    const payload: PublicWorkerIdVerificationDto = {
      valid: status === 'valid',
      status,
      statusReason,
      employeeIdNo,
      name: member.name,
      position: member.position,
      category: member.category,
      active: member.active,
      issuedDate,
      expirationDate,
      projectName:
        state.reportDetails?.projectName?.trim() ||
        state.projectName ||
        row.name,
      projectLocation:
        state.reportDetails?.projectLocation?.trim() || state.location || '',
      companyName:
        idConfig?.companyName?.trim() ||
        state.reportDetails?.contractor?.trim() ||
        state.contractor ||
        'Contractor',
      companyTagline: idConfig?.companyTagline?.trim() || undefined,
      hasPhoto: Boolean(photoUrl),
      photoUrl,
      hasLogo: Boolean(logoUrl),
      logoUrl,
      verifiedAt: new Date().toISOString(),
    };

    return c.json({ verification: payload }, 200, {
      'Cache-Control': 'no-store',
    });
  });

  app.get(
    '/api/public/verify-id/:projectId/:memberId/asset/:assetKind',
    async (c) => {
      const projectIdOrSlug = decodeURIComponent(
        c.req.param('projectId')
      ).trim();
      const memberIdOrCode = decodeURIComponent(c.req.param('memberId')).trim();
      const assetKind = c.req.param('assetKind');
      if (assetKind !== 'photo' && assetKind !== 'logo') {
        return c.json({ error: 'Invalid asset kind' }, 400);
      }
      const row = await c.env.DB.prepare(
        'SELECT state_json, id FROM projects WHERE id = ? OR slug = ? LIMIT 1'
      )
        .bind(projectIdOrSlug, projectIdOrSlug)
        .first<{ state_json: string; id: string }>();
      if (!row) return c.json({ error: 'Not found' }, 404);
      const state = parseJsonSafe<MastProjectState | null>(row.state_json, null);
      if (!state) return c.json({ error: 'Not found' }, 404);
      const roster = resolveManpowerRoster(state);
      const idConfig = state.manpowerIdConfig;
      const member =
        roster.find((m) => m.id === memberIdOrCode) ??
        roster.find(
          (m, i) =>
            resolveMemberEmployeeId(m, i, idConfig).toLowerCase() ===
            memberIdOrCode.toLowerCase()
        );
      if (!member) return c.json({ error: 'Not found' }, 404);
      const rawUrl =
        assetKind === 'photo'
          ? member.photoDataUrl?.trim()
          : resolveManpowerIdLogoUrl(state, idConfig);
      const objectKey = parseMediaObjectKeyFromPathname(
        rawUrl || '',
        MEDIA_URL_PREFIX
      );
      if (!objectKey) return c.json({ error: 'Asset not stored in R2' }, 404);
      const r2Object = await c.env.IMAGES_BUCKET.get(objectKey);
      if (!r2Object) return c.json({ error: 'Image missing' }, 404);
      const headers = new Headers();
      if (r2Object.httpMetadata?.contentType) {
        headers.set('Content-Type', r2Object.httpMetadata.contentType);
      } else {
        headers.set('Content-Type', 'image/jpeg');
      }
      headers.set('Cache-Control', 'public, max-age=300');
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(r2Object.body as BodyInit, { status: 200, headers });
    }
  );

  // ---------------------------------------------------------------------------
  // Same-Origin Image Serving from R2 (Edge Cached for Public + Scoped Auth for Internal)
  // ---------------------------------------------------------------------------
  app.get('/api/images/*', async (c) => {
    const pathname = new URL(c.req.url).pathname;
    const objectKey = parseMediaObjectKeyFromPathname(
      pathname,
      MEDIA_URL_PREFIX
    );
    if (!objectKey) {
      return c.json({ error: 'Invalid image key' }, 400);
    }

    const ifNoneMatch = c.req.header('If-None-Match');
    const cacheReq = buildCanonicalCacheRequest(
      c.req.url,
      `${MEDIA_URL_PREFIX}${encodeURI(objectKey)}`
    );

    if (edgeCache) {
      const cached = await safeEdgeCacheMatch(edgeCache, cacheReq);
      if (cached) {
        const cachedEtag = cached.headers.get('ETag');
        if (cachedEtag && matchesIfNoneMatch(ifNoneMatch, cachedEtag)) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: cachedEtag,
              'Cache-Control': 'public, max-age=31536000, immutable',
            },
          });
        }
        return new Response(cached.body, {
          status: cached.status,
          headers: cached.headers,
        });
      }
    }

    const mediaMeta = await c.env.DB.prepare(
      `SELECT m.category, m.project_id,
              EXISTS(
                SELECT 1
                FROM project_media pm
                JOIN projects p ON p.id = pm.project_id
                WHERE pm.object_key = m.object_key
                  AND p.client_visible = 1
              ) AS is_public_project_media
       FROM media_objects m
       WHERE m.object_key = ?`
    )
      .bind(objectKey)
      .first<{
        category: string;
        project_id: string | null;
        is_public_project_media: number;
      }>();

    const isStrictlyInternalCategory =
      mediaMeta?.category === 'safety_report' ||
      mediaMeta?.category === 'site_survey';
    const isPortfolioBrandAsset = mediaMeta?.category === 'portfolio';
    const isPubliclyCacheable =
      isPortfolioBrandAsset ||
      (Boolean(mediaMeta?.is_public_project_media) &&
        !isStrictlyInternalCategory);

    if (!isPubliclyCacheable) {
      const sessionUser = await getSessionUserFromRequest(c);
      if (!sessionUser) {
        return c.json(
          { error: 'Authentication required to access internal media.', code: 'UNAUTHORIZED' },
          401,
          { 'Cache-Control': 'no-store' }
        );
      }
      if (
        sessionUser.role === 'safety_officer' &&
        mediaMeta?.project_id
      ) {
        const ownerProj = await c.env.DB.prepare(
          'SELECT project_type FROM projects WHERE id = ?'
        )
          .bind(mediaMeta.project_id)
          .first<{ project_type: string }>();
        if (ownerProj && ownerProj.project_type !== 'safety_officer') {
          return c.json(
            { error: 'Access denied to non-safety media.', code: 'FORBIDDEN' },
            403,
            { 'Cache-Control': 'no-store' }
          );
        }
      }
    }

    const object = await c.env.IMAGES_BUCKET.get(objectKey);
    if (!object) {
      return c.json({ error: 'Image not found' }, 404);
    }

    const cacheControlHeader = isPubliclyCacheable
      ? 'public, max-age=31536000, immutable'
      : 'private, max-age=3600';

    const headers = new Headers();
    object.writeHttpMetadata(
      headers as unknown as Parameters<typeof object.writeHttpMetadata>[0]
    );
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/octet-stream');
    }
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('ETag', object.httpEtag);
    headers.set('Cache-Control', cacheControlHeader);

    if (matchesIfNoneMatch(ifNoneMatch, object.httpEtag)) {
      const bodyStream = object.body as unknown as {
        cancel?: () => Promise<void>;
      } | null;
      if (bodyStream && typeof bodyStream.cancel === 'function') {
        void bodyStream.cancel().catch(() => undefined);
      }
      return new Response(null, {
        status: 304,
        headers: {
          ETag: object.httpEtag,
          'Cache-Control': cacheControlHeader,
        },
      });
    }

    const res = new Response(object.body as BodyInit, {
      status: 200,
      headers,
    });

    if (edgeCache && isPubliclyCacheable) {
      runInBackground(c, edgeCache.put(cacheReq, res.clone()));
    }

    return res;
  });

  // ---------------------------------------------------------------------------
  // Admin Authentication Routes
  // ---------------------------------------------------------------------------
  app.get('/api/auth/me', async (c) => {
    const user = await getSessionUserFromRequest(c);
    return c.json({ authenticated: Boolean(user), user: user ?? null }, 200, {
      'Cache-Control': 'no-store',
    });
  });

  app.post('/api/auth/login', async (c) => {
    const body = await c.req
      .json<{ username?: string; password?: string }>()
      .catch(() => null);
    const username = body?.username?.trim() ?? '';
    const password = body?.password ?? '';

    if (!username || !password) {
      return c.json(
        { error: 'Username and password are required.', code: 'BAD_REQUEST' },
        400
      );
    }

    const clientIp = c.req.header('CF-Connecting-IP')?.trim() || 'unknown';
    const userIpKey = `${clientIp}:${username.toLowerCase()}`;
    const ipOnlyKey = `ip:${clientIp}`;

    const [ipRate, userRate] = await Promise.all([
      checkLoginRateLimit(c.env, ipOnlyKey),
      checkLoginRateLimit(c.env, userIpKey),
    ]);
    if (!ipRate.allowed || !userRate.allowed) {
      const retryAfterSec = Math.max(
        !ipRate.allowed ? ipRate.retryAfterSec : 0,
        !userRate.allowed ? userRate.retryAfterSec : 0
      );
      return c.json(
        {
          error: `Too many failed sign-in attempts. Please wait ${retryAfterSec} seconds and try again.`,
          code: 'RATE_LIMITED',
          retryAfterSec,
        },
        429
      );
    }

    const user = await authenticateAdminCredentials(c.env, username, password);
    if (!user) {
      await Promise.all([
        recordFailedLoginAttempt(c.env, userIpKey),
        recordFailedLoginAttempt(c.env, ipOnlyKey, MAX_FAILED_IP_ATTEMPTS),
      ]);
      return c.json(
        {
          error: 'Invalid admin username or password.',
          code: 'INVALID_CREDENTIALS',
        },
        401
      );
    }

    await Promise.all([
      clearLoginAttempts(c.env, userIpKey),
      c.env.DB.prepare(
        'UPDATE login_attempts SET attempts = MAX(0, attempts - 1) WHERE ip_key = ? AND locked_until IS NULL'
      )
        .bind(ipOnlyKey)
        .run(),
    ]);
    const { token } = await createAdminSession(c.env, user.id);
    setSessionCookie(c, token);

    return c.json({ authenticated: true, user });
  });

  app.post('/api/auth/logout', async (c) => {
    await destroySessionFromRequest(c);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Protected Admin Endpoints
  // ---------------------------------------------------------------------------
  app.use('/api/admin/*', requireAdmin);
  app.route(
    '/api/admin',
    accessRoutes(
      (env, row, next, now) => {
        const settings = JSON.parse(
          row.client_settings_json
        ) as ClientShowcaseSettings;
        const dto = buildPrecomputedClientDtoJson({
          id: row.id,
          createdAt: row.created_at,
          updatedAt: now,
          version: row.version + 1,
          clientSettings: settings,
          state: next,
        });
        return env.DB.prepare(
          'UPDATE projects SET state_json = ?, client_dto_json = ?, version = ?, updated_at = ? WHERE id = ? AND version = ?'
        ).bind(
          JSON.stringify(next),
          dto,
          row.version + 1,
          now,
          row.id,
          row.version
        );
      },
      (url, row, env) =>
        allVisibleProjectInvalidationPaths(env, [row.id, row.slug]).then(
          (paths) => purgeCacheKeys(edgeCache, url, paths)
        ),
      (env, projectId, nextState) =>
        linkProjectMediaKeys(
          env,
          projectId,
          extractMediaKeysFromProjectState(nextState)
        )
    )
  );
  // ---------------------------------------------------------------------------
  // Safety Officer Scoped Routes (accessible to safety_officer & super_admin)
  // ---------------------------------------------------------------------------
  app.use('/api/admin/safety/*', async (c, next) => {
    const role = c.get('adminUser')?.role;
    if (role !== 'safety_officer' && role !== 'super_admin') {
      return c.json(
        { error: 'Safety Officer access required.', code: 'FORBIDDEN' },
        403
      );
    }
    await next();
  });

  app.get('/api/admin/safety/projects', async (c) => {
    const storage = await getR2StorageStatus(c.env);
    const rows = await c.env.DB.prepare(
      "SELECT * FROM projects WHERE project_type = 'safety_officer' ORDER BY updated_at DESC"
    ).all<ProjectRow>();
    const projects = (rows.results ?? []).map(rowToSavedProjectRecord);
    return c.json({ projects, storage }, 200, { 'Cache-Control': 'no-store' });
  });

  app.get('/api/admin/safety/projects/:id', async (c) => {
    const id = c.req.param('id');
    const row = await c.env.DB.prepare(
      "SELECT * FROM projects WHERE id = ? AND project_type = 'safety_officer'"
    )
      .bind(id)
      .first<ProjectRow>();
    if (!row) {
      return c.json(
        { error: 'Safety project not found.', code: 'PROJECT_NOT_FOUND' },
        404
      );
    }
    return c.json(
      { project: rowToSavedProjectRecord(row) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  });

  app.post('/api/admin/safety/projects', async (c) => {
    const body = await c.req
      .json<{
        id?: string;
        state?: MastProjectState;
        createdAt?: string;
        updatedAt?: string;
      }>()
      .catch(() => null);

    if (!body?.state || typeof body.state !== 'object') {
      return c.json(
        { error: 'Invalid safety project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    if (body.state.projectType !== 'safety_officer') {
      return c.json(
        {
          error: 'Safety Officer routes only accept safety_officer projects.',
          code: 'INVALID_PROJECT_TYPE',
        },
        400
      );
    }

    const safetyState: MastProjectState = {
      ...body.state,
      projectType: 'safety_officer',
      foundations: Array.isArray(body.state.foundations)
        ? body.state.foundations
        : [],
    };

    if (!isValidProjectStatePayload(safetyState)) {
      return c.json(
        { error: 'Invalid safety project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    const id =
      body.id?.trim() ||
      `osh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const createdAt = body.createdAt || now;
    const updatedAt = body.updatedAt || now;

    const existing = await c.env.DB.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(id)
      .first<{ id: string }>();
    if (existing) {
      return c.json(
        {
          error: 'A project with this ID already exists.',
          code: 'DUPLICATE_ID',
        },
        409
      );
    }

    const meta = deriveClientMetaFromState(id, safetyState, {
      enabled: false,
      featured: false,
      phaseMode: 'foundation',
      showPhotos: false,
      showReports: false,
      show3DModel: false,
    });
    const uniqueSlug = await ensureUniqueSlug(
      c.env,
      meta.settings.slug || meta.name,
      id
    );
    const finalSettings: ClientShowcaseSettings = {
      ...meta.settings,
      enabled: false,
      featured: false,
      slug: uniqueSlug,
    };
    const clientDtoJson = buildPrecomputedClientDtoJson({
      id,
      createdAt,
      updatedAt,
      version: 1,
      clientSettings: finalSettings,
      state: safetyState,
    });

    await auditedWrite(
      c.env,
      c.env.DB.prepare(
        `INSERT INTO projects (
         id, slug, name, project_type, client_visible, client_featured,
         client_settings_json, state_json, client_dto_json, version, created_at, updated_at
       ) VALUES (?, ?, ?, 'safety_officer', 0, 0, ?, ?, ?, 1, ?, ?)`
      ).bind(
        id,
        uniqueSlug,
        meta.name,
        JSON.stringify(finalSettings),
        JSON.stringify(safetyState),
        clientDtoJson,
        createdAt,
        updatedAt
      ),
      c.get('adminUser')!,
      id,
      null,
      safetyState,
      null,
      1
    );

    await linkProjectMediaKeys(
      c.env,
      id,
      extractMediaKeysFromProjectState(safetyState),
      { safetyOnly: true }
    );

    const createdProject: SavedProjectRecord = {
      id,
      createdAt,
      updatedAt,
      version: 1,
      syncStatus: 'synced',
      clientSettings: finalSettings,
      state: safetyState,
    };
    const storage = await getR2StorageStatus(c.env);
    return c.json({ project: createdProject, storage }, 201);
  });

  app.put('/api/admin/safety/projects/:id', async (c) => {
    const id = c.req.param('id');
    const body = await c.req
      .json<{
        state?: MastProjectState;
        expectedVersion?: number;
      }>()
      .catch(() => null);

    if (!body?.state || typeof body.state !== 'object') {
      return c.json(
        { error: 'Invalid safety project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    const safetyState: MastProjectState = {
      ...body.state,
      projectType: 'safety_officer',
      foundations: Array.isArray(body.state.foundations)
        ? body.state.foundations
        : [],
    };
    if (!isValidProjectStatePayload(safetyState)) {
      return c.json(
        { error: 'Invalid safety project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    const existing = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<ProjectRow>();

    if (!existing) {
      return c.json(
        { error: 'Safety project not found.', code: 'PROJECT_NOT_FOUND' },
        404
      );
    }

    if (existing.project_type !== 'safety_officer') {
      return c.json(
        {
          error: 'Safety Officer accounts can only modify Safety Officer projects.',
          code: 'FORBIDDEN',
        },
        403
      );
    }

    if (
      typeof body.expectedVersion === 'number' &&
      existing.version !== body.expectedVersion
    ) {
      return c.json(
        {
          error: 'Safety project was updated elsewhere. Reload before saving.',
          code: 'VERSION_CONFLICT',
          serverProject: rowToSavedProjectRecord(existing),
        },
        409
      );
    }

    const now = new Date().toISOString();
    const prevRecord = rowToSavedProjectRecord(existing);
    const prevMediaKeys = extractMediaKeysFromProjectState(prevRecord.state);
    const nextMediaKeys = extractMediaKeysFromProjectState(safetyState);
    const removedKeys = Array.from(prevMediaKeys).filter(
      (k) => !nextMediaKeys.has(k)
    );

    const existingSettings = parseJsonSafe<ClientShowcaseSettings>(
      existing.client_settings_json,
      {
        enabled: false,
        featured: false,
        phaseMode: 'foundation',
        showPhotos: false,
        showReports: false,
        show3DModel: false,
      }
    );
    const meta = deriveClientMetaFromState(id, safetyState, {
      ...existingSettings,
      enabled: false,
      featured: false,
    });
    const nextVersion = existing.version + 1;
    const clientDtoJson = buildPrecomputedClientDtoJson({
      id,
      createdAt: existing.created_at,
      updatedAt: now,
      version: nextVersion,
      clientSettings: meta.settings,
      state: safetyState,
    });

    const updated = await auditedWrite(
      c.env,
      c.env.DB.prepare(
        `UPDATE projects
         SET name = ?, state_json = ?, client_dto_json = ?, version = ?, updated_at = ?
         WHERE id = ? AND version = ? AND project_type = 'safety_officer'`
      ).bind(
        meta.name,
        JSON.stringify(safetyState),
        clientDtoJson,
        nextVersion,
        now,
        id,
        existing.version
      ),
      c.get('adminUser')!,
      id,
      prevRecord.state,
      safetyState,
      existing.version,
      nextVersion
    );

    if (!updated || updated.meta?.changes !== 1) {
      const latest = await c.env.DB.prepare(
        "SELECT * FROM projects WHERE id = ? AND project_type = 'safety_officer'"
      )
        .bind(id)
        .first<ProjectRow>();
      return c.json(
        {
          error: 'Safety project changed. Reload before saving.',
          code: 'VERSION_CONFLICT',
          ...(latest ? { serverProject: rowToSavedProjectRecord(latest) } : {}),
        },
        409
      );
    }

    await linkProjectMediaKeys(c.env, id, nextMediaKeys, { safetyOnly: true });
    if (removedKeys.length > 0) {
      // Only let safety routes delete media owned by safety projects or unlinked uploads
      const ownedRemovedKeys: string[] = [];
      for (const chunk of chunkArray(removedKeys, 70)) {
        const placeholders = chunk.map(() => '?').join(', ');
        const rows = await c.env.DB.prepare(
          `SELECT m.object_key
           FROM media_objects m
           LEFT JOIN projects p ON p.id = m.project_id
           WHERE m.object_key IN (${placeholders})
             AND (m.project_id IS NULL OR m.project_id = ? OR p.project_type = 'safety_officer')`
        )
          .bind(...chunk, id)
          .all<{ object_key: string }>();
        for (const r of rows.results ?? []) {
          ownedRemovedKeys.push(r.object_key);
        }
      }
      if (ownedRemovedKeys.length > 0) {
        const deleted = await cleanupOrphanedMediaKeys(c.env, ownedRemovedKeys);
        if (deleted > 0) {
          runInBackground(
            c,
            purgeCacheKeys(
              edgeCache,
              c.req.url,
              ownedRemovedKeys.map((k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`)
            )
          );
        }
      }
    }

    const savedProject: SavedProjectRecord = {
      id,
      createdAt: existing.created_at,
      updatedAt: now,
      version: nextVersion,
      syncStatus: 'synced',
      clientSettings: meta.settings,
      state: safetyState,
    };
    const storage = await getR2StorageStatus(c.env);
    return c.json({ project: savedProject, storage });
  });

  app.delete('/api/admin/safety/projects/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<ProjectRow>();

    if (!existing) {
      return c.json({ error: 'Safety project not found.' }, 404);
    }
    if (existing.project_type !== 'safety_officer') {
      return c.json(
        {
          error: 'Safety Officer accounts can only delete Safety Officer projects.',
          code: 'FORBIDDEN',
        },
        403
      );
    }

    const record = rowToSavedProjectRecord(existing);
    const candidateKeys = extractMediaKeysFromProjectState(record.state);
    const deletion = await c.env.DB.batch([
      c.env.DB.prepare(
        'DELETE FROM project_media WHERE project_id = ? AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND version = ?)'
      ).bind(id, id, existing.version),
      c.env.DB.prepare(
        'UPDATE media_objects SET project_id = NULL WHERE project_id = ? AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND version = ?)'
      ).bind(id, id, existing.version),
      c.env.DB.prepare(
        "DELETE FROM projects WHERE id = ? AND version = ? AND project_type = 'safety_officer'"
      ).bind(id, existing.version),
      auditStatement(
        c.env,
        c.get('adminUser')!,
        id,
        [
          {
            domain: 'project',
            entity: 'project',
            entityId: id,
            action: 'DELETE',
            diff: { name: { old: existing.name, new: null } },
          },
        ],
        crypto.randomUUID(),
        existing.version,
        null
      ),
    ]);

    if (deletion[2].meta.changes !== 1) {
      return c.json(
        {
          error: 'Safety project changed. Reload before deleting.',
          code: 'VERSION_CONFLICT',
        },
        409
      );
    }

    const deletedMediaCount = await cleanupOrphanedMediaKeys(
      c.env,
      candidateKeys
    );
    if (deletedMediaCount > 0) {
      runInBackground(
        c,
        purgeCacheKeys(
          edgeCache,
          c.req.url,
          Array.from(candidateKeys).map((k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`)
        )
      );
    }
    const storage = await getR2StorageStatus(c.env);
    return c.json({ ok: true, deletedMediaCount, storage });
  });

  app.post('/api/admin/safety/images/upload', async (c) => {
    try {
      const formData = await c.req.formData();
      const file = formData.get('file');
      const rawProjectId = String(formData.get('projectId') || 'unassigned').trim();
      const projectId = rawProjectId || 'unassigned';
      if (projectId !== 'unassigned' && !/^[a-zA-Z0-9_-]+$/.test(projectId)) {
        return c.json(
          { error: 'Invalid project identifier.', code: 'INVALID_PROJECT_ID' },
          400
        );
      }
      const categoryRaw = String(formData.get('category') || 'safety_report');
      const category: MediaCategory =
        categoryRaw === 'safety_report' ||
        categoryRaw === 'logo' ||
        categoryRaw === 'signature'
          ? categoryRaw
          : 'safety_report';

      if (projectId !== 'unassigned') {
        const target = await c.env.DB.prepare(
          'SELECT project_type FROM projects WHERE id = ?'
        )
          .bind(projectId)
          .first<{ project_type: string }>();
        if (target && target.project_type !== 'safety_officer') {
          return c.json(
            {
              error: 'Cannot upload safety media to a non-safety project.',
              code: 'FORBIDDEN',
            },
            403
          );
        }
      }

      if (!file || typeof file === 'string') {
        return c.json(
          { error: 'Image file field is required.', code: 'MISSING_FILE' },
          400
        );
      }

      const uploadedFile = file as File;
      const bytes = await uploadedFile.arrayBuffer();
      const result = await uploadImageToR2(c.env, {
        projectId,
        category,
        contentType: uploadedFile.type || 'image/jpeg',
        originalName: uploadedFile.name,
        bytes,
      });

      return c.json(result, 201);
    } catch (err) {
      if (err instanceof R2UploadRejectedError) {
        return c.json(
          {
            error: err.message,
            code: err.code,
            storage: err.storage,
          },
          err.statusCode
        );
      }
      return c.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Failed to upload safety image.',
          code: 'UPLOAD_FAILED',
        },
        500
      );
    }
  });

  app.use('/api/admin/*', async (c, next) => {
    if (c.get('adminUser')?.role !== 'super_admin')
      return c.json(
        { error: 'Site Engineer access required.', code: 'FORBIDDEN' },
        403
      );
    await next();
  });

  app.get('/api/admin/projects', async (c) => {
    const summaryMode =
      c.req.query('summary') === '1' || c.req.query('summary') === 'true';
    const storage = await getR2StorageStatus(c.env);

    if (summaryMode) {
      const rows = await c.env.DB.prepare(
        'SELECT id, slug, name, project_type, client_visible, client_featured, client_settings_json, version, created_at, updated_at FROM projects ORDER BY updated_at DESC'
      ).all<Omit<ProjectRow, 'state_json' | 'client_dto_json'>>();

      const projectSummaries = (rows.results ?? []).map((row) => {
        const rawSettings = parseJsonSafe<Partial<ClientShowcaseSettings>>(
          row.client_settings_json,
          {}
        );
        return {
          id: row.id,
          name: row.name,
          slug: row.slug ?? rawSettings.slug ?? '',
          projectType: row.project_type ?? 'foundation',
          clientVisible: Boolean(row.client_visible),
          clientFeatured: Boolean(row.client_featured),
          version: row.version,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });

      return c.json({ projects: projectSummaries, storage }, 200, {
        'Cache-Control': 'no-store',
      });
    }

    const rows = await c.env.DB.prepare(
      'SELECT * FROM projects ORDER BY updated_at DESC'
    ).all<ProjectRow>();

    const projects = (rows.results ?? []).map(rowToSavedProjectRecord);

    return c.json({ projects, storage }, 200, { 'Cache-Control': 'no-store' });
  });

  app.get('/api/admin/projects/:id', async (c) => {
    const id = c.req.param('id');
    const row = await c.env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(id)
      .first<ProjectRow>();

    if (!row) {
      return c.json(
        { error: 'Project not found.', code: 'PROJECT_NOT_FOUND' },
        404
      );
    }

    const project = rowToSavedProjectRecord(row);
    return c.json({ project }, 200, { 'Cache-Control': 'no-store' });
  });

  app.post('/api/admin/projects', async (c) => {
    const body = await c.req
      .json<{
        id?: string;
        state?: MastProjectState;
        clientSettings?: Partial<ClientShowcaseSettings>;
        createdAt?: string;
        updatedAt?: string;
      }>()
      .catch(() => null);

    if (!body || !isValidProjectStatePayload(body.state)) {
      return c.json(
        { error: 'Invalid project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    const id =
      body.id?.trim() ||
      `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const createdAt = body.createdAt || now;
    const updatedAt = body.updatedAt || now;

    const existing = await c.env.DB.prepare(
      'SELECT id FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<{ id: string }>();

    if (existing) {
      return c.json(
        {
          error: 'A project with this ID already exists.',
          code: 'DUPLICATE_ID',
        },
        409
      );
    }

    const meta = deriveClientMetaFromState(
      id,
      body.state,
      body.clientSettings as ClientShowcaseSettings | undefined
    );
    const uniqueSlug = await ensureUniqueSlug(
      c.env,
      meta.settings.slug || meta.name,
      id
    );
    const finalSettings: ClientShowcaseSettings = {
      ...meta.settings,
      slug: uniqueSlug,
    };

    const clientDtoJson = buildPrecomputedClientDtoJson({
      id,
      createdAt,
      updatedAt,
      version: 1,
      clientSettings: finalSettings,
      state: body.state,
    });

    await auditedWrite(
      c.env,
      c.env.DB.prepare(
        `INSERT INTO projects (
         id, slug, name, project_type, client_visible, client_featured,
         client_settings_json, state_json, client_dto_json, version, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).bind(
        id,
        uniqueSlug,
        meta.name,
        meta.projectType,
        finalSettings.enabled ? 1 : 0,
        finalSettings.featured ? 1 : 0,
        JSON.stringify(finalSettings),
        JSON.stringify(body.state),
        clientDtoJson,
        createdAt,
        updatedAt
      ),
      c.get('adminUser')!,
      id,
      null,
      { ...body.state, clientSettings: finalSettings },
      null,
      1
    );

    const clearedFeatured = finalSettings.featured
      ? await clearOtherFeaturedProjects(c.env, id, c.get('adminUser')!)
      : [];

    await linkProjectMediaKeys(
      c.env,
      id,
      extractMediaKeysFromProjectState(body.state)
    );

    runInBackground(
      c,
      allVisibleProjectInvalidationPaths(c.env, [
        id,
        uniqueSlug,
        ...clearedFeatured.flatMap((r) => [r.id, r.slug]),
      ]).then((paths) => purgeCacheKeys(edgeCache, c.req.url, paths))
    );

    const createdProject: SavedProjectRecord = {
      id,
      createdAt,
      updatedAt,
      version: 1,
      syncStatus: 'synced',
      clientSettings: finalSettings,
      state: body.state,
    };

    const storage = await getR2StorageStatus(c.env);
    return c.json(
      {
        project: createdProject,
        storage,
      },
      201
    );
  });

  app.put('/api/admin/projects/:id', async (c) => {
    const id = c.req.param('id');
    const body = await c.req
      .json<{
        state?: MastProjectState;
        clientSettings?: Partial<ClientShowcaseSettings>;
        expectedVersion?: number;
      }>()
      .catch(() => null);

    if (!body || !isValidProjectStatePayload(body.state)) {
      return c.json(
        { error: 'Invalid project payload.', code: 'INVALID_PROJECT' },
        400
      );
    }

    const existing = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<ProjectRow>();

    const now = new Date().toISOString();

    if (!existing) {
      if (typeof body.expectedVersion === 'number') {
        return c.json(
          {
            error:
              'This project was deleted on another device and cannot be saved over.',
            code: 'VERSION_CONFLICT',
          },
          409
        );
      }
      // Allow clean upsert for offline-drafted projects syncing for the first time
      const meta = deriveClientMetaFromState(
        id,
        body.state,
        body.clientSettings as ClientShowcaseSettings | undefined
      );
      const uniqueSlug = await ensureUniqueSlug(
        c.env,
        meta.settings.slug || meta.name,
        id
      );
      const finalSettings: ClientShowcaseSettings = {
        ...meta.settings,
        slug: uniqueSlug,
      };
      const clientDtoJson = buildPrecomputedClientDtoJson({
        id,
        createdAt: now,
        updatedAt: now,
        version: 1,
        clientSettings: finalSettings,
        state: body.state,
      });

      await auditedWrite(
        c.env,
        c.env.DB.prepare(
          `INSERT INTO projects (
           id, slug, name, project_type, client_visible, client_featured,
           client_settings_json, state_json, client_dto_json, version, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        ).bind(
          id,
          uniqueSlug,
          meta.name,
          meta.projectType,
          finalSettings.enabled ? 1 : 0,
          finalSettings.featured ? 1 : 0,
          JSON.stringify(finalSettings),
          JSON.stringify(body.state),
          clientDtoJson,
          now,
          now
        ),
        c.get('adminUser')!,
        id,
        null,
        { ...body.state, clientSettings: finalSettings },
        null,
        1
      );

      const clearedFeatured = finalSettings.featured
        ? await clearOtherFeaturedProjects(c.env, id, c.get('adminUser')!)
        : [];

      await linkProjectMediaKeys(
        c.env,
        id,
        extractMediaKeysFromProjectState(body.state)
      );

      runInBackground(
        c,
        allVisibleProjectInvalidationPaths(c.env, [
          id,
          uniqueSlug,
          ...clearedFeatured.flatMap((r) => [r.id, r.slug]),
        ]).then((paths) => purgeCacheKeys(edgeCache, c.req.url, paths))
      );

      const savedProject: SavedProjectRecord = {
        id,
        createdAt: now,
        updatedAt: now,
        version: 1,
        syncStatus: 'synced',
        clientSettings: finalSettings,
        state: body.state,
      };
      const storage = await getR2StorageStatus(c.env);
      return c.json({
        project: savedProject,
        storage,
      });
    }

    if (
      typeof body.expectedVersion === 'number' &&
      existing.version !== body.expectedVersion
    ) {
      return c.json(
        {
          error:
            'This project was updated on another device. Reload the latest cloud copy before saving.',
          code: 'VERSION_CONFLICT',
          latestProject: rowToSavedProjectRecord(existing),
        },
        409
      );
    }

    const prevRecord = rowToSavedProjectRecord(existing);
    const mergedSettings = resolveClientShowcaseSettings({
      id,
      state: body.state,
      clientSettings: {
        ...(prevRecord.clientSettings ?? {
          enabled: false,
          featured: false,
          phaseMode: 'both',
          showPhotos: true,
          showReports: true,
          show3DModel: true,
        }),
        ...(body.clientSettings ?? {}),
      },
    });
    const uniqueSlug = await ensureUniqueSlug(
      c.env,
      mergedSettings.slug || body.state.projectName,
      id
    );
    const finalSettings: ClientShowcaseSettings = {
      ...mergedSettings,
      slug: uniqueSlug,
    };

    const name =
      body.state.reportDetails?.projectName?.trim() ||
      body.state.projectName ||
      existing.name;
    const projectType = body.state.projectType ?? 'foundation';
    const nextVersion = existing.version + 1;
    const clientDtoJson = buildPrecomputedClientDtoJson({
      id,
      createdAt: existing.created_at,
      updatedAt: now,
      version: nextVersion,
      clientSettings: finalSettings,
      state: body.state,
    });

    const updateResult = await auditedWrite(
      c.env,
      c.env.DB.prepare(
        `UPDATE projects
       SET slug = ?, name = ?, project_type = ?, client_visible = ?, client_featured = ?,
           client_settings_json = ?, state_json = ?, client_dto_json = ?, version = ?, updated_at = ?
       WHERE id = ? AND version = ?`
      ).bind(
        uniqueSlug,
        name,
        projectType,
        finalSettings.enabled ? 1 : 0,
        finalSettings.featured ? 1 : 0,
        JSON.stringify(finalSettings),
        JSON.stringify(body.state),
        clientDtoJson,
        nextVersion,
        now,
        id,
        existing.version
      ),
      c.get('adminUser')!,
      id,
      { ...prevRecord.state, clientSettings: prevRecord.clientSettings },
      { ...body.state, clientSettings: finalSettings },
      existing.version,
      nextVersion
    );

    if (
      updateResult?.meta &&
      typeof updateResult.meta.changes === 'number' &&
      updateResult.meta.changes === 0
    ) {
      const latest = await c.env.DB.prepare(
        'SELECT * FROM projects WHERE id = ?'
      )
        .bind(id)
        .first<ProjectRow>();
      return c.json(
        {
          error:
            'This project was updated on another device. Reload the latest cloud copy before saving.',
          code: 'VERSION_CONFLICT',
          latestProject: latest ? rowToSavedProjectRecord(latest) : undefined,
        },
        409
      );
    }

    const clearedFeatured = finalSettings.featured
      ? await clearOtherFeaturedProjects(c.env, id, c.get('adminUser')!)
      : [];

    const prevKeys = extractAllProjectMediaKeys(
      prevRecord.state,
      prevRecord.clientSettings
    );
    const nextKeys = extractAllProjectMediaKeys(body.state, finalSettings);
    await linkProjectMediaKeys(c.env, id, nextKeys);

    const removedKeys: string[] = [];
    for (const k of prevKeys) {
      if (!nextKeys.has(k)) removedKeys.push(k);
    }
    let deletedCount = 0;
    if (removedKeys.length > 0) {
      deletedCount = await cleanupOrphanedMediaKeys(c.env, removedKeys);
    }

    runInBackground(
      c,
      allVisibleProjectInvalidationPaths(c.env, [
        id,
        existing.slug,
        uniqueSlug,
        ...clearedFeatured.flatMap((r) => [r.id, r.slug]),
      ]).then((paths) =>
        purgeCacheKeys(edgeCache, c.req.url, [
          ...paths,
          ...(deletedCount > 0
            ? removedKeys.map((k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`)
            : []),
          ...(finalSettings.enabled
            ? []
            : Array.from(nextKeys).map(
                (k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`
              )),
        ])
      )
    );

    const updatedProject: SavedProjectRecord = {
      id,
      createdAt: existing.created_at,
      updatedAt: now,
      version: nextVersion,
      syncStatus: 'synced',
      clientSettings: finalSettings,
      state: body.state,
    };
    const storage = await getR2StorageStatus(c.env);

    return c.json({
      project: updatedProject,
      storage,
    });
  });

  app.patch('/api/admin/projects/:id/visibility', async (c) => {
    const id = c.req.param('id');
    const patch = await c.req
      .json<Partial<ClientShowcaseSettings>>()
      .catch(() => null);

    if (!patch) {
      return c.json({ error: 'Invalid settings payload.' }, 400);
    }

    const existing = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<ProjectRow>();

    if (!existing) {
      return c.json({ error: 'Project not found.' }, 404);
    }

    const prevRecord = rowToSavedProjectRecord(existing);
    const merged = resolveClientShowcaseSettings({
      id,
      state: prevRecord.state,
      clientSettings: {
        ...(prevRecord.clientSettings ?? {
          enabled: false,
          featured: false,
          phaseMode: 'both',
          showPhotos: true,
          showReports: true,
          show3DModel: true,
        }),
        ...patch,
      },
    });
    const uniqueSlug = await ensureUniqueSlug(
      c.env,
      merged.slug || prevRecord.state.projectName,
      id
    );
    const finalSettings: ClientShowcaseSettings = {
      ...merged,
      slug: uniqueSlug,
    };

    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    const clientDtoJson = buildPrecomputedClientDtoJson({
      id,
      createdAt: existing.created_at,
      updatedAt: now,
      version: nextVersion,
      clientSettings: finalSettings,
      state: prevRecord.state,
    });

    const updateResult = await auditedWrite(
      c.env,
      c.env.DB.prepare(
        `UPDATE projects
       SET slug = ?, client_visible = ?, client_featured = ?, client_settings_json = ?,
           client_dto_json = ?, version = ?, updated_at = ?
       WHERE id = ? AND version = ?`
      ).bind(
        uniqueSlug,
        finalSettings.enabled ? 1 : 0,
        finalSettings.featured ? 1 : 0,
        JSON.stringify(finalSettings),
        clientDtoJson,
        nextVersion,
        now,
        id,
        existing.version
      ),
      c.get('adminUser')!,
      id,
      { ...prevRecord.state, clientSettings: prevRecord.clientSettings },
      { ...prevRecord.state, clientSettings: finalSettings },
      existing.version,
      nextVersion
    );

    if (
      updateResult?.meta &&
      typeof updateResult.meta.changes === 'number' &&
      updateResult.meta.changes === 0
    ) {
      const latest = await c.env.DB.prepare(
        'SELECT * FROM projects WHERE id = ?'
      )
        .bind(id)
        .first<ProjectRow>();
      return c.json(
        {
          error:
            'This project was updated on another device. Reload the latest cloud copy before updating visibility.',
          code: 'VERSION_CONFLICT',
          latestProject: latest ? rowToSavedProjectRecord(latest) : undefined,
        },
        409
      );
    }

    const clearedFeatured = finalSettings.featured
      ? await clearOtherFeaturedProjects(c.env, id, c.get('adminUser')!)
      : [];

    const mediaKeys = extractAllProjectMediaKeys(
      prevRecord.state,
      finalSettings
    );
    await linkProjectMediaKeys(c.env, id, mediaKeys);
    runInBackground(
      c,
      allVisibleProjectInvalidationPaths(c.env, [
        id,
        existing.slug,
        uniqueSlug,
        ...clearedFeatured.flatMap((r) => [r.id, r.slug]),
      ]).then((paths) =>
        purgeCacheKeys(edgeCache, c.req.url, [
          ...paths,
          ...(finalSettings.enabled
            ? []
            : Array.from(mediaKeys).map(
                (k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`
              )),
        ])
      )
    );

    const updatedProject: SavedProjectRecord = {
      ...prevRecord,
      updatedAt: now,
      version: nextVersion,
      syncStatus: 'synced',
      clientSettings: finalSettings,
    };

    return c.json({
      project: updatedProject,
    });
  });

  app.get('/api/admin/media', async (c) => {
    const projectIdFilter = c.req.query('projectId')?.trim() || '';
    const categoryFilter = c.req.query('category')?.trim() || '';
    const rawLimit = Number.parseInt(c.req.query('limit') || '160', 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(200, Math.max(1, rawLimit))
      : 160;

    const allowedPublicCategories = [
      'daily_log',
      'inspection',
      'weekly_report',
      'portfolio',
      'logo',
    ];

    const clauses: string[] = [
      `m.category IN (${allowedPublicCategories.map(() => '?').join(', ')})`,
      `(p.project_type IS NULL OR p.project_type NOT IN ('safety_officer', 'site_survey'))`,
    ];
    const bindings: Array<string | number> = [...allowedPublicCategories];

    if (projectIdFilter) {
      clauses.push('m.project_id = ?');
      bindings.push(projectIdFilter);
    }
    if (
      categoryFilter &&
      allowedPublicCategories.includes(categoryFilter)
    ) {
      clauses.push('m.category = ?');
      bindings.push(categoryFilter);
    }

    const sql = `
      SELECT m.object_key, m.project_id, m.category, m.content_type,
             m.size_bytes, m.original_name, m.created_at, p.name AS project_name
      FROM media_objects m
      LEFT JOIN projects p ON p.id = m.project_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY m.created_at DESC
      LIMIT ?
    `;
    bindings.push(limit);

    const rows = await c.env.DB.prepare(sql)
      .bind(...bindings)
      .all<{
        object_key: string;
        project_id: string | null;
        category: string;
        content_type: string;
        size_bytes: number;
        original_name: string | null;
        created_at: string;
        project_name: string | null;
      }>();

    const items: R2MediaObjectItem[] = (rows.results ?? []).map((r) => ({
      objectKey: r.object_key,
      url: `${MEDIA_URL_PREFIX}${r.object_key}`,
      projectId: r.project_id,
      projectName: r.project_name ?? null,
      category: r.category,
      contentType: r.content_type,
      sizeBytes: r.size_bytes,
      originalName: r.original_name,
      createdAt: r.created_at,
    }));

    return c.json({ items }, 200, { 'Cache-Control': 'no-store' });
  });

  app.get('/api/admin/portfolio-settings', async (c) => {
    const saved = await readFirmPortfolioSettings(c.env);
    return c.json(
      { settings: sanitizeFirmPortfolioSettings(saved) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  });

  app.put('/api/admin/portfolio-settings', async (c) => {
    const body = await c.req
      .json<{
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
      }>()
      .catch(() => null);

    if (!body || typeof body !== 'object') {
      return c.json({ error: 'Invalid portfolio settings payload.' }, 400);
    }

    await ensurePortfolioSettingsTable(c.env);
    const now = new Date().toISOString();
    const existingFirm = await readFirmPortfolioSettings(c.env);
    const nextFirm = sanitizeFirmPortfolioSettings({
      ...(existingFirm ?? {}),
      ...(body.firm ?? {}),
      updatedAt: now,
    });

    await c.env.DB.prepare(
      `INSERT INTO portfolio_settings (id, settings_json, updated_at)
       VALUES ('default', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         settings_json = excluded.settings_json,
         updated_at = excluded.updated_at`
    )
      .bind(JSON.stringify(nextFirm), now)
      .run();

    const updatedProjects: SavedProjectRecord[] = [];
    const invalidationIds: Array<string | null | undefined> = [];
    const updates = Array.isArray(body.projectUpdates)
      ? body.projectUpdates.slice(0, 100)
      : [];

    let featuredWinnerId: string | null = null;
    for (const item of updates) {
      if (item?.featured && typeof item.id === 'string') {
        featuredWinnerId = item.id;
      }
    }

    for (const item of updates) {
      if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
      const existing = await c.env.DB.prepare(
        'SELECT * FROM projects WHERE id = ?'
      )
        .bind(item.id)
        .first<ProjectRow>();
      if (!existing) continue;

      const prevRecord = rowToSavedProjectRecord(existing);
      if (!isPortfolioEligibleProjectType(prevRecord.state.projectType)) {
        continue;
      }

      const isFeatured =
        featuredWinnerId !== null
          ? existing.id === featuredWinnerId &&
            Boolean(item.enabled ?? prevRecord.clientSettings?.enabled)
          : item.featured !== undefined
            ? Boolean(item.featured)
            : Boolean(prevRecord.clientSettings?.featured);

      const merged = resolveClientShowcaseSettings({
        id: existing.id,
        state: prevRecord.state,
        clientSettings: {
          ...(prevRecord.clientSettings ?? {
            enabled: false,
            featured: false,
            phaseMode: 'both',
            showPhotos: true,
            showReports: true,
            show3DModel: true,
          }),
          ...(item.enabled !== undefined ? { enabled: Boolean(item.enabled) } : {}),
          featured: isFeatured,
          ...(item.portfolioOrder !== undefined
            ? { portfolioOrder: item.portfolioOrder }
            : {}),
          ...(item.portfolioSummary !== undefined
            ? { portfolioSummary: item.portfolioSummary }
            : {}),
          ...(item.coverPhotoUrl !== undefined
            ? { coverPhotoUrl: item.coverPhotoUrl }
            : {}),
          ...(item.phaseMode !== undefined ? { phaseMode: item.phaseMode } : {}),
          ...(item.showcaseGallery !== undefined
            ? { showcaseGallery: item.showcaseGallery }
            : {}),
          ...(item.presentation !== undefined
            ? { presentation: item.presentation }
            : {}),
        },
      });

      const uniqueSlug = await ensureUniqueSlug(
        c.env,
        merged.slug || prevRecord.state.projectName,
        existing.id
      );
      const finalSettings: ClientShowcaseSettings = {
        ...merged,
        slug: uniqueSlug,
      };
      const nextVersion = existing.version + 1;
      const clientDtoJson = buildPrecomputedClientDtoJson({
        id: existing.id,
        createdAt: existing.created_at,
        updatedAt: now,
        version: nextVersion,
        clientSettings: finalSettings,
        state: prevRecord.state,
      });

      await auditedWrite(
        c.env,
        c.env.DB.prepare(
          `UPDATE projects
           SET slug = ?, client_visible = ?, client_featured = ?, client_settings_json = ?,
               client_dto_json = ?, version = ?, updated_at = ?
           WHERE id = ?`
        ).bind(
          uniqueSlug,
          finalSettings.enabled ? 1 : 0,
          finalSettings.featured ? 1 : 0,
          JSON.stringify(finalSettings),
          clientDtoJson,
          nextVersion,
          now,
          existing.id
        ),
        c.get('adminUser')!,
        existing.id,
        { ...prevRecord.state, clientSettings: prevRecord.clientSettings },
        { ...prevRecord.state, clientSettings: finalSettings },
        existing.version,
        nextVersion
      );

      await linkProjectMediaKeys(
        c.env,
        existing.id,
        extractAllProjectMediaKeys(prevRecord.state, finalSettings)
      );

      invalidationIds.push(existing.id, existing.slug, uniqueSlug);
      updatedProjects.push({
        ...prevRecord,
        updatedAt: now,
        version: nextVersion,
        syncStatus: 'synced',
        clientSettings: finalSettings,
      });
    }

    if (featuredWinnerId) {
      const cleared = await clearOtherFeaturedProjects(
        c.env,
        featuredWinnerId,
        c.get('adminUser')!
      );
      for (const r of cleared) {
        invalidationIds.push(r.id, r.slug);
      }
    }

    runInBackground(
      c,
      allVisibleProjectInvalidationPaths(c.env, invalidationIds).then((paths) =>
        purgeCacheKeys(edgeCache, c.req.url, paths)
      )
    );

    return c.json(
      {
        settings: nextFirm,
        updatedProjects,
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  });

  app.delete('/api/admin/projects/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await c.env.DB.prepare(
      'SELECT * FROM projects WHERE id = ?'
    )
      .bind(id)
      .first<ProjectRow>();

    if (!existing) {
      return c.json({ error: 'Project not found.' }, 404);
    }

    const record = rowToSavedProjectRecord(existing);
    const candidateKeys = extractMediaKeysFromProjectState(record.state);

    // Clear project_media and project_id references before deleting project row so shared media in duplicates isn't cascaded away
    const deletion = await c.env.DB.batch([
      c.env.DB.prepare(
        'DELETE FROM project_media WHERE project_id = ? AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND version = ?)'
      ).bind(id, id, existing.version),
      c.env.DB.prepare(
        'UPDATE media_objects SET project_id = NULL WHERE project_id = ? AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND version = ?)'
      ).bind(id, id, existing.version),
      c.env.DB.prepare(
        'DELETE FROM projects WHERE id = ? AND version = ?'
      ).bind(id, existing.version),
      auditStatement(
        c.env,
        c.get('adminUser')!,
        id,
        [
          {
            domain: 'project',
            entity: 'project',
            entityId: id,
            action: 'DELETE',
            diff: { name: { old: existing.name, new: null } },
          },
        ],
        crypto.randomUUID(),
        existing.version,
        null
      ),
    ]);

    if (deletion[2].meta.changes !== 1)
      return c.json(
        {
          error: 'Project changed. Reload before deleting.',
          code: 'VERSION_CONFLICT',
        },
        409
      );
    const deletedMediaCount = await cleanupOrphanedMediaKeys(
      c.env,
      candidateKeys
    );
    if (deletedMediaCount > 0) {
      runInBackground(
        c,
        purgeCacheKeys(
          edgeCache,
          c.req.url,
          Array.from(candidateKeys).map((k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`)
        )
      );
    }
    const storage = await getR2StorageStatus(c.env);

    runInBackground(
      c,
      allVisibleProjectInvalidationPaths(c.env, [id, existing.slug]).then(
        (paths) =>
          purgeCacheKeys(edgeCache, c.req.url, [
            ...paths,
            ...Array.from(candidateKeys).map(
              (k) => `${MEDIA_URL_PREFIX}${encodeURI(k)}`
            ),
          ])
      )
    );

    return c.json({ ok: true, deletedMediaCount, storage });
  });

  // ---------------------------------------------------------------------------
  // R2 Storage Status, Quota Enforcement & Media Upload Routes
  // ---------------------------------------------------------------------------
  app.get('/api/admin/storage', async (c) => {
    const storage = await getR2StorageStatus(c.env);
    return c.json({ storage }, 200, { 'Cache-Control': 'no-store' });
  });

  app.post('/api/admin/storage/reconcile', async (c) => {
    const storage = await reconcileR2BucketUsage(c.env);
    return c.json({ storage });
  });

  app.post('/api/admin/images/upload', async (c) => {
    try {
      const formData = await c.req.formData();
      const file = formData.get('file');
      const projectId = String(formData.get('projectId') || 'unassigned');
      const categoryRaw = String(formData.get('category') || 'daily_log');
      const category: MediaCategory =
        categoryRaw === 'inspection' ||
        categoryRaw === 'daily_log' ||
        categoryRaw === 'weekly_report' ||
        categoryRaw === 'safety_report' ||
        categoryRaw === 'site_survey' ||
        categoryRaw === 'logo' ||
        categoryRaw === 'signature' ||
        categoryRaw === 'manpower' ||
        categoryRaw === 'portfolio'
          ? categoryRaw
          : 'daily_log';

      if (!file || typeof file === 'string') {
        return c.json(
          { error: 'Image file field is required.', code: 'MISSING_FILE' },
          400
        );
      }

      const uploadedFile = file as File;
      const bytes = await uploadedFile.arrayBuffer();
      const result = await uploadImageToR2(c.env, {
        projectId,
        category,
        contentType: uploadedFile.type || 'image/jpeg',
        originalName: uploadedFile.name,
        bytes,
      });

      return c.json(result, 201);
    } catch (err) {
      if (err instanceof R2UploadRejectedError) {
        return c.json(
          {
            error: err.message,
            code: err.code,
            storage: err.storage,
          },
          err.statusCode
        );
      }
      return c.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Failed to upload image to R2.',
          code: 'UPLOAD_FAILED',
        },
        500
      );
    }
  });

  app.delete('/api/admin/images/*', async (c) => {
    const pathname = new URL(c.req.url).pathname;
    const objectKey = parseMediaObjectKeyFromPathname(
      pathname,
      '/api/admin/images/'
    );
    if (!objectKey) {
      return c.json({ error: 'Invalid object key' }, 400);
    }

    const deletedCount = await cleanupOrphanedMediaKeys(c.env, [objectKey]);
    if (deletedCount > 0) {
      runInBackground(
        c,
        purgeCacheKeys(edgeCache, c.req.url, [
          `${MEDIA_URL_PREFIX}${encodeURI(objectKey)}`,
        ])
      );
    }
    const storage = await getR2StorageStatus(c.env);
    return c.json({ deleted: deletedCount > 0, storage });
  });

  // ---------------------------------------------------------------------------
  // Google Drive Project Files Integration & Proxy Streaming (Super Admin Only)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/google-drive/status', async (c) => {
    const status = await getGoogleDriveStatus(c.env);
    return c.json({ status }, 200, { 'Cache-Control': 'no-store' });
  });

  app.get('/api/admin/google-drive/auth-url', async (c) => {
    try {
      const user = c.get('adminUser')!;
      const returnPath = c.req.query('returnPath') || '/';
      const state = await createSignedOAuthState(c.env, user.id, returnPath);
      const authUrl = buildGoogleDriveAuthUrl(c.env, c.req.url, state);
      return c.json({ authUrl }, 200, { 'Cache-Control': 'no-store' });
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      throw err;
    }
  });

  app.get('/api/admin/google-drive/callback', async (c) => {
    const url = new URL(c.req.url);
    const errorParam = url.searchParams.get('error');
    if (errorParam) {
      return c.redirect(
        `/?drive_error=${encodeURIComponent(errorParam)}`,
        302
      );
    }

    const code = url.searchParams.get('code')?.trim();
    const state = url.searchParams.get('state')?.trim();
    if (!code || !state) {
      return c.redirect(
        `/?drive_error=${encodeURIComponent('Missing Google OAuth code or state.')}`,
        302
      );
    }

    const user = c.get('adminUser')!;
    const verified = await verifySignedOAuthState(c.env, state, user.id);
    if (!verified) {
      return c.redirect(
        `/?drive_error=${encodeURIComponent('Invalid or expired Google OAuth session state.')}`,
        302
      );
    }

    try {
      await exchangeAuthorizationCodeForIntegration(c.env, c.req.url, code);
      const dest = new URL(verified.returnPath, url.origin);
      dest.searchParams.set('drive_connected', '1');
      return c.redirect(`${dest.pathname}${dest.search}`, 302);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Drive authorization failed.';
      return c.redirect(
        `/?drive_error=${encodeURIComponent(msg)}`,
        302
      );
    }
  });

  app.patch('/api/admin/google-drive/config', async (c) => {
    try {
      const body = (await c.req.json().catch(() => ({}))) as {
        rootFolderInput?: string;
      };
      const raw = body.rootFolderInput?.trim() ?? '';
      let rootFolderId: string | null = null;
      if (raw) {
        const parsed = parseGoogleDriveUrl(raw);
        if (parsed && parsed.kind === 'folder') {
          rootFolderId = parsed.id;
        } else if (/^[a-zA-Z0-9_-]{10,}$/.test(raw)) {
          rootFolderId = raw;
        } else {
          return c.json(
            {
              error:
                'Enter a valid Google Drive Folder ID or folder URL (https://drive.google.com/drive/folders/...).',
              code: 'INVALID_FOLDER_ID',
            },
            400
          );
        }
      }
      const status = await updateGoogleDriveRootFolder(c.env, rootFolderId);
      return c.json({ status }, 200, { 'Cache-Control': 'no-store' });
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      throw err;
    }
  });

  app.post('/api/admin/google-drive/disconnect', async (c) => {
    await disconnectGoogleDrive(c.env);
    const status = await getGoogleDriveStatus(c.env);
    return c.json({ status }, 200, { 'Cache-Control': 'no-store' });
  });

  app.post('/api/admin/files/upload', async (c) => {
    try {
      const contentLength = Number(c.req.header('Content-Length') || 0);
      if (contentLength > MAX_GOOGLE_DRIVE_UPLOAD_BYTES + 2 * 1024 * 1024) {
        return c.json(
          {
            error:
              'File exceeds the 25 MB Cloudflare Free Tier direct upload limit. Upload large archives directly in Google Drive and paste the link here.',
            code: 'PAYLOAD_TOO_LARGE',
          },
          413
        );
      }

      const formData = await c.req.formData();
      const fileField = formData.get('file');
      if (!fileField || typeof fileField === 'string') {
        return c.json(
          { error: 'File field is required.', code: 'MISSING_FILE' },
          400
        );
      }

      const uploadedFile = fileField as File;
      if (uploadedFile.size > MAX_GOOGLE_DRIVE_UPLOAD_BYTES) {
        return c.json(
          {
            error:
              'File exceeds the 25 MB Cloudflare Free Tier direct upload limit. Upload large archives directly in Google Drive and paste the link here.',
            code: 'PAYLOAD_TOO_LARGE',
          },
          413
        );
      }

      const projectName = String(formData.get('projectName') || 'Mast Project').trim();
      const existingFolderId = String(formData.get('projectFolderId') || '').trim();
      const categoryRaw = String(formData.get('category') || 'other') as ProjectFileCategory;
      const category: ProjectFileCategory = PROJECT_FILE_CATEGORY_ORDER.includes(
        categoryRaw
      )
        ? categoryRaw
        : 'other';
      const notes = String(formData.get('notes') || '').trim() || undefined;
      const takenAtRaw = String(formData.get('takenAt') || '').trim();
      const takenAt =
        category === 'site_images' ? normalizeIsoDate(takenAtRaw) : null;
      const user = c.get('adminUser');

      const { accessToken, integration } = await getGoogleDriveAccessToken(c.env);
      const { projectFolderId, targetFolderId } =
        await ensureProjectCategoryDriveFolder(c.env, accessToken, integration, {
          projectFolderId: existingFolderId || null,
          projectName,
          category,
          takenAt,
        });

      const uploaded = await uploadFileToGoogleDrive(accessToken, {
        folderId: targetFolderId,
        file: uploadedFile,
        fileName: uploadedFile.name || 'project-file',
        mimeType: uploadedFile.type || 'application/octet-stream',
      });

      const fileItem: ProjectFileItem = {
        id: `pfile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: uploaded.name,
        category,
        source: 'google_drive_upload',
        driveFileId: uploaded.driveFileId,
        driveFolderId: targetFolderId,
        webViewLink: uploaded.webViewLink,
        previewUrl: uploaded.previewUrl,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        uploadedBy: user?.displayName || user?.username || 'Admin',
        uploadedAt: new Date().toISOString().slice(0, 10),
        ...(takenAt ? { takenAt } : {}),
        ...(notes ? { notes } : {}),
      };

      return c.json({ file: fileItem, projectFolderId }, 201);
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Failed to upload file to Google Drive.',
          code: 'GOOGLE_DRIVE_UPLOAD_FAILED',
        },
        500
      );
    }
  });

  app.get('/api/admin/files/content/:driveFileId', async (c) => {
    const driveFileId = c.req.param('driveFileId').trim();
    if (!/^[a-zA-Z0-9_-]{10,}$/.test(driveFileId)) {
      return c.json({ error: 'Invalid Google Drive file ID.' }, 400);
    }
    try {
      const { accessToken } = await getGoogleDriveAccessToken(c.env);
      const rangeHeader = c.req.header('Range');
      return await fetchGoogleDriveFileStream(accessToken, driveFileId, rangeHeader);
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json(
        { error: 'Unable to load file preview from Google Drive.' },
        502
      );
    }
  });

  app.patch('/api/admin/files/:driveFileId/move', async (c) => {
    const driveFileId = c.req.param('driveFileId').trim();
    if (!/^[a-zA-Z0-9_-]{10,}$/.test(driveFileId)) {
      return c.json({ error: 'Invalid Google Drive file ID.' }, 400);
    }
    try {
      const body = (await c.req.json().catch(() => ({}))) as {
        projectName?: string;
        projectFolderId?: string;
        category?: ProjectFileCategory;
        takenAt?: string;
      };
      const categoryRaw = String(body.category || 'other') as ProjectFileCategory;
      const category: ProjectFileCategory = PROJECT_FILE_CATEGORY_ORDER.includes(
        categoryRaw
      )
        ? categoryRaw
        : 'other';
      const takenAt =
        category === 'site_images' ? normalizeIsoDate(body.takenAt) : null;
      const projectName = String(body.projectName || 'Mast Project').trim();
      const existingFolderId = String(body.projectFolderId || '').trim();

      const { accessToken, integration } = await getGoogleDriveAccessToken(c.env);
      const { projectFolderId, targetFolderId } =
        await ensureProjectCategoryDriveFolder(c.env, accessToken, integration, {
          projectFolderId: existingFolderId || null,
          projectName,
          category,
          takenAt,
        });
      const result = await moveGoogleDriveFileToFolder(
        accessToken,
        driveFileId,
        targetFolderId
      );
      return c.json({
        moved: result.moved,
        driveFolderId: targetFolderId,
        projectFolderId,
      });
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json({ error: 'Failed to move file in Google Drive.' }, 500);
    }
  });

  app.delete('/api/admin/files/:driveFileId', async (c) => {
    const driveFileId = c.req.param('driveFileId').trim();
    if (!/^[a-zA-Z0-9_-]{10,}$/.test(driveFileId)) {
      return c.json({ error: 'Invalid Google Drive file ID.' }, 400);
    }
    try {
      const { accessToken } = await getGoogleDriveAccessToken(c.env);
      const deleted = await trashGoogleDriveFile(accessToken, driveFileId);
      return c.json({ deleted });
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json({ error: 'Failed to delete file from Google Drive.' }, 500);
    }
  });

  // ---------------------------------------------------------------------------
  // Unmatched API Fallback (never return SPA index.html for /api/* paths)
  // ---------------------------------------------------------------------------
  app.all('/api/*', (c) =>
    c.json(
      { error: 'API endpoint not found.', code: 'NOT_FOUND' },
      404,
      { 'Cache-Control': 'no-store' }
    )
  );

  // ---------------------------------------------------------------------------
  // Fallback to Static SPA Assets
  // ---------------------------------------------------------------------------
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return (await c.env.ASSETS.fetch(
        c.req.raw as unknown as Parameters<
          NonNullable<Env['ASSETS']>['fetch']
        >[0]
      )) as unknown as Response;
    }
    return c.json({ error: 'Not found' }, 404);
  });

  return app;
}

const app = createWorkerApp();

export default app;
