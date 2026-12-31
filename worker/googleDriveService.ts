import {
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  normalizeIsoDate,
  PROJECT_FILE_CATEGORY_META,
} from '../src/entities/project/projectFiles';
import type { ProjectFileCategory } from '../src/entities/project/types';
import type { Env } from './types';

export const GOOGLE_DRIVE_PROVIDER = 'google_drive';
export const DEFAULT_DRIVE_ROOT_FOLDER_NAME = 'Mast Tower Project Files';

const GOOGLE_OAUTH_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_OAUTH_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const GOOGLE_DRIVE_UPLOAD_ENDPOINT =
  'https://www.googleapis.com/upload/drive/v3/files';

const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export interface AppIntegrationRow {
  provider: string;
  account_email: string | null;
  root_folder_id: string | null;
  root_folder_name: string | null;
  encrypted_refresh_token: string | null;
  updated_at: string;
}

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

export class GoogleDriveConfigError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'GOOGLE_DRIVE_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const b64 = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function resolveEncryptionSecret(env: Env): string {
  const secret =
    env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim() ||
    env.GOOGLE_CLIENT_SECRET?.trim() ||
    env.ADMIN_PASSWORD?.trim();
  if (!secret) {
    throw new GoogleDriveConfigError(
      'Google OAuth secret is not configured on the Worker.',
      503,
      'GOOGLE_DRIVE_NOT_CONFIGURED'
    );
  }
  return secret;
}

async function deriveAesKey(secret: string, usage: KeyUsage[]): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`mast-tower-drive:${secret}`)
  );
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, usage);
}

async function deriveHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`mast-tower-oauth-state:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function encryptDriveRefreshToken(
  plaintext: string,
  secret: string
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(secret, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext)
  );
  return `v1:${toBase64Url(iv)}:${toBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptDriveRefreshToken(
  encryptedPayload: string,
  secret: string
): Promise<string | null> {
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  try {
    const iv = fromBase64Url(parts[1]);
    const ciphertext = fromBase64Url(parts[2]);
    const key = await deriveAesKey(secret, ['decrypt']);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

export interface OAuthStatePayload {
  userId: string;
  returnPath: string;
  exp: number;
  nonce: string;
}

export async function createSignedOAuthState(
  env: Env,
  userId: string,
  returnPath = '/'
): Promise<string> {
  const secret = resolveEncryptionSecret(env);
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const payload: OAuthStatePayload = {
    userId,
    returnPath: returnPath.startsWith('/') ? returnPath : '/',
    exp: Date.now() + 15 * 60 * 1000,
    nonce: toBase64Url(nonceBytes),
  };
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify(payload))
  );
  const key = await deriveHmacKey(secret);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadB64)
  );
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySignedOAuthState(
  env: Env,
  token: string,
  expectedUserId: string
): Promise<OAuthStatePayload | null> {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  try {
    const secret = resolveEncryptionSecret(env);
    const key = await deriveHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64))
    );
    const actualSig = fromBase64Url(sigB64);
    if (!timingSafeEqualBytes(expectedSig, actualSig)) return null;

    const decoded = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payloadB64))
    ) as Partial<OAuthStatePayload>;
    if (
      !decoded ||
      typeof decoded.userId !== 'string' ||
      decoded.userId !== expectedUserId ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now()
    ) {
      return null;
    }
    return {
      userId: decoded.userId,
      returnPath:
        typeof decoded.returnPath === 'string' && decoded.returnPath.startsWith('/')
          ? decoded.returnPath
          : '/',
      exp: decoded.exp,
      nonce: String(decoded.nonce ?? ''),
    };
  } catch {
    return null;
  }
}

export function isGoogleDriveOAuthConfigured(env: Env): boolean {
  return Boolean(
    env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function buildGoogleOAuthCallbackUrl(requestUrl: string): string {
  const url = new URL(requestUrl);
  return `${url.origin}/api/admin/google-drive/callback`;
}

export function buildGoogleDriveAuthUrl(
  env: Env,
  requestUrl: string,
  signedState: string
): string {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    throw new GoogleDriveConfigError(
      'GOOGLE_CLIENT_ID is not configured on this server.',
      503,
      'GOOGLE_DRIVE_NOT_CONFIGURED'
    );
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: buildGoogleOAuthCallbackUrl(requestUrl),
    response_type: 'code',
    scope: GOOGLE_OAUTH_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: signedState,
  });
  return `${GOOGLE_OAUTH_AUTH_ENDPOINT}?${params.toString()}`;
}

async function readIntegrationRow(env: Env): Promise<AppIntegrationRow | null> {
  try {
    return await env.DB.prepare(
      'SELECT provider, account_email, root_folder_id, root_folder_name, encrypted_refresh_token, updated_at FROM app_integrations WHERE provider = ?'
    )
      .bind(GOOGLE_DRIVE_PROVIDER)
      .first<AppIntegrationRow>();
  } catch {
    return null;
  }
}

export async function getGoogleDriveStatus(env: Env): Promise<GoogleDriveStatusDto> {
  const configured = isGoogleDriveOAuthConfigured(env);
  const row = await readIntegrationRow(env);
  const envRoot = env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || null;
  const connected = Boolean(
    configured && row?.encrypted_refresh_token && row.encrypted_refresh_token.length > 0
  );
  return {
    configured,
    connected,
    accountEmail: row?.account_email ?? null,
    rootFolderId: row?.root_folder_id || envRoot,
    rootFolderName: row?.root_folder_name ?? null,
    defaultEnvRootFolderId: envRoot,
    maxUploadBytes: MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
    updatedAt: row?.updated_at ?? null,
  };
}

export async function exchangeAuthorizationCodeForIntegration(
  env: Env,
  requestUrl: string,
  code: string
): Promise<{ accountEmail: string | null; rootFolderId: string | null }> {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new GoogleDriveConfigError(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set on the server.',
      503,
      'GOOGLE_DRIVE_NOT_CONFIGURED'
    );
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: buildGoogleOAuthCallbackUrl(requestUrl),
    grant_type: 'authorization_code',
  });

  const tokenRes = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
    error?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new GoogleDriveConfigError(
      tokenJson.error_description ||
        tokenJson.error ||
        'Google rejected the OAuth authorization code.',
      502,
      'GOOGLE_OAUTH_FAILED'
    );
  }

  const existing = await readIntegrationRow(env);
  const encSecret = resolveEncryptionSecret(env);
  const existingRefresh =
    existing?.encrypted_refresh_token
      ? await decryptDriveRefreshToken(existing.encrypted_refresh_token, encSecret)
      : null;

  const refreshToken = tokenJson.refresh_token?.trim() || existingRefresh;
  if (!refreshToken) {
    throw new GoogleDriveConfigError(
      'Google did not return a refresh token. Revoke existing app permission in your Google account or retry with consent.',
      400,
      'GOOGLE_REFRESH_TOKEN_MISSING'
    );
  }

  let accountEmail: string | null = existing?.account_email ?? null;
  try {
    const infoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (infoRes.ok) {
      const infoJson = (await infoRes.json()) as { email?: string };
      if (infoJson.email) {
        accountEmail = infoJson.email;
      }
    }
  } catch {
    // Non-fatal; proceed cleanly even if userinfo lookup fails
  }

  const encrypted = await encryptDriveRefreshToken(refreshToken, encSecret);
  const rootFolderId =
    existing?.root_folder_id || env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || null;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO app_integrations (provider, account_email, root_folder_id, root_folder_name, encrypted_refresh_token, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET
       account_email = excluded.account_email,
       root_folder_id = COALESCE(app_integrations.root_folder_id, excluded.root_folder_id),
       encrypted_refresh_token = excluded.encrypted_refresh_token,
       updated_at = excluded.updated_at`
  )
    .bind(
      GOOGLE_DRIVE_PROVIDER,
      accountEmail,
      rootFolderId,
      existing?.root_folder_name ?? null,
      encrypted,
      now
    )
    .run();

  return { accountEmail, rootFolderId };
}

export async function disconnectGoogleDrive(env: Env): Promise<void> {
  await env.DB.prepare('DELETE FROM app_integrations WHERE provider = ?')
    .bind(GOOGLE_DRIVE_PROVIDER)
    .run();
}

export async function updateGoogleDriveRootFolder(
  env: Env,
  rootFolderId: string | null,
  rootFolderName?: string | null
): Promise<GoogleDriveStatusDto> {
  const existing = await readIntegrationRow(env);
  if (!existing) {
    throw new GoogleDriveConfigError(
      'Connect Google Drive before setting a root folder.',
      400,
      'GOOGLE_DRIVE_NOT_CONNECTED'
    );
  }
  const cleanId = rootFolderId?.trim() || null;
  await env.DB.prepare(
    'UPDATE app_integrations SET root_folder_id = ?, root_folder_name = ?, updated_at = ? WHERE provider = ?'
  )
    .bind(
      cleanId,
      cleanId ? rootFolderName?.trim() || existing.root_folder_name || null : null,
      new Date().toISOString(),
      GOOGLE_DRIVE_PROVIDER
    )
    .run();
  return getGoogleDriveStatus(env);
}

export async function getGoogleDriveAccessToken(env: Env): Promise<{
  accessToken: string;
  integration: AppIntegrationRow;
}> {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new GoogleDriveConfigError(
      'Google Drive OAuth environment variables are missing.',
      503,
      'GOOGLE_DRIVE_NOT_CONFIGURED'
    );
  }
  const row = await readIntegrationRow(env);
  if (!row?.encrypted_refresh_token) {
    throw new GoogleDriveConfigError(
      'Google Drive is not connected yet. Connect it in Workspace Settings.',
      409,
      'GOOGLE_DRIVE_NOT_CONNECTED'
    );
  }
  const encSecret = resolveEncryptionSecret(env);
  const refreshToken = await decryptDriveRefreshToken(
    row.encrypted_refresh_token,
    encSecret
  );
  if (!refreshToken) {
    throw new GoogleDriveConfigError(
      'Stored Google Drive credentials could not be decrypted. Please reconnect Google Drive in Settings.',
      409,
      'GOOGLE_DRIVE_RECONNECT_REQUIRED'
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new GoogleDriveConfigError(
      json.error_description ||
        json.error ||
        'Failed to refresh Google Drive access token. Please reconnect in Settings.',
      401,
      'GOOGLE_DRIVE_TOKEN_REFRESH_FAILED'
    );
  }

  return { accessToken: json.access_token, integration: row };
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeDriveName(name: string, fallback: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*]+/g, '-').trim();
  return cleaned.slice(0, 120) || fallback;
}

async function verifyDriveFolderExists(
  accessToken: string,
  folderId: string
): Promise<{ id: string; name?: string } | null> {
  const res = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(folderId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    trashed?: boolean;
  };
  if (
    !data.id ||
    data.trashed ||
    data.mimeType !== 'application/vnd.google-apps.folder'
  ) {
    return null;
  }
  return { id: data.id, name: data.name };
}

async function findOrCreateDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string | null
): Promise<string> {
  const safeName = sanitizeDriveName(folderName, 'Folder');
  const queryParts = [
    `name = '${escapeDriveQueryValue(safeName)}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    'trashed = false',
  ];
  if (parentId) {
    queryParts.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }

  const listParams = new URLSearchParams({
    q: queryParts.join(' and '),
    fields: 'files(id,name)',
    pageSize: '1',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const listRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}?${listParams.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (listRes.ok) {
    const listJson = (await listRes.json()) as {
      files?: Array<{ id?: string; name?: string }>;
    };
    const foundId = listJson.files?.[0]?.id;
    if (foundId) return foundId;
  }

  const createRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}?supportsAllDrives=true&fields=id,name`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: safeName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  const createJson = (await createRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createRes.ok || !createJson.id) {
    throw new GoogleDriveConfigError(
      createJson.error?.message || `Unable to create Google Drive folder "${safeName}".`,
      502,
      'GOOGLE_DRIVE_FOLDER_ERROR'
    );
  }
  return createJson.id;
}

export async function ensureProjectCategoryDriveFolder(
  env: Env,
  accessToken: string,
  integration: AppIntegrationRow,
  params: {
    projectFolderId?: string | null;
    projectName: string;
    category: ProjectFileCategory;
    takenAt?: string | null;
  }
): Promise<{
  rootFolderId: string;
  projectFolderId: string;
  categoryFolderId: string;
  targetFolderId: string;
}> {
  let rootFolderId =
    integration.root_folder_id?.trim() ||
    env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() ||
    '';

  if (rootFolderId) {
    const validRoot = await verifyDriveFolderExists(accessToken, rootFolderId);
    if (!validRoot) {
      rootFolderId = '';
    }
  }
  if (!rootFolderId) {
    rootFolderId = await findOrCreateDriveFolder(
      accessToken,
      DEFAULT_DRIVE_ROOT_FOLDER_NAME
    );
    await env.DB.prepare(
      'UPDATE app_integrations SET root_folder_id = ?, root_folder_name = ?, updated_at = ? WHERE provider = ?'
    )
      .bind(
        rootFolderId,
        DEFAULT_DRIVE_ROOT_FOLDER_NAME,
        new Date().toISOString(),
        GOOGLE_DRIVE_PROVIDER
      )
      .run();
  }

  let projectFolderId = params.projectFolderId?.trim() || '';
  if (projectFolderId) {
    const validProj = await verifyDriveFolderExists(accessToken, projectFolderId);
    if (!validProj) {
      projectFolderId = '';
    }
  }
  if (!projectFolderId) {
    projectFolderId = await findOrCreateDriveFolder(
      accessToken,
      sanitizeDriveName(params.projectName, 'Mast Project'),
      rootFolderId
    );
  }

  const categoryMeta =
    PROJECT_FILE_CATEGORY_META[params.category] ?? PROJECT_FILE_CATEGORY_META.other;
  const categoryFolderId = await findOrCreateDriveFolder(
    accessToken,
    categoryMeta.driveFolderName,
    projectFolderId
  );

  let targetFolderId = categoryFolderId;
  if (params.category === 'site_images') {
    const dateFolderName = normalizeIsoDate(params.takenAt);
    if (dateFolderName) {
      targetFolderId = await findOrCreateDriveFolder(
        accessToken,
        dateFolderName,
        categoryFolderId
      );
    }
  }

  return { rootFolderId, projectFolderId, categoryFolderId, targetFolderId };
}

export async function moveGoogleDriveFileToFolder(
  accessToken: string,
  driveFileId: string,
  targetFolderId: string
): Promise<{ moved: boolean; folderId: string }> {
  const metaRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(driveFileId)}?fields=id,parents,trashed&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (metaRes.status === 404) {
    throw new GoogleDriveConfigError(
      'File not found in Google Drive.',
      404,
      'GOOGLE_DRIVE_FILE_NOT_FOUND'
    );
  }
  if (!metaRes.ok) {
    throw new GoogleDriveConfigError(
      'Unable to inspect file parents in Google Drive.',
      metaRes.status >= 400 ? metaRes.status : 502,
      'GOOGLE_DRIVE_MOVE_FAILED'
    );
  }
  const meta = (await metaRes.json()) as {
    id?: string;
    parents?: string[];
    trashed?: boolean;
  };
  if (!meta.id || meta.trashed) {
    throw new GoogleDriveConfigError(
      'File has been moved to trash in Google Drive.',
      404,
      'GOOGLE_DRIVE_FILE_NOT_FOUND'
    );
  }

  const existingParents = meta.parents ?? [];
  const removeParents = existingParents.filter((p) => p !== targetFolderId);
  if (existingParents.includes(targetFolderId) && removeParents.length === 0) {
    return { moved: false, folderId: targetFolderId };
  }

  const params = new URLSearchParams({
    supportsAllDrives: 'true',
    fields: 'id,parents',
  });
  if (!existingParents.includes(targetFolderId)) {
    params.set('addParents', targetFolderId);
  }
  if (removeParents.length > 0) {
    params.set('removeParents', removeParents.join(','));
  }

  const patchRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(driveFileId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  if (!patchRes.ok) {
    throw new GoogleDriveConfigError(
      'Unable to move file to the updated Google Drive folder.',
      patchRes.status >= 400 ? patchRes.status : 502,
      'GOOGLE_DRIVE_MOVE_FAILED'
    );
  }

  return { moved: true, folderId: targetFolderId };
}

export interface UploadedDriveFileMetadata {
  driveFileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
  previewUrl: string;
}

export async function uploadFileToGoogleDrive(
  accessToken: string,
  params: {
    folderId: string;
    file: Blob;
    fileName: string;
    mimeType: string;
  }
): Promise<UploadedDriveFileMetadata> {
  const safeFileName = sanitizeDriveName(params.fileName, 'project-file');
  const cleanMime = params.mimeType.trim() || 'application/octet-stream';
  const boundary = `mast_drive_${crypto.randomUUID().replace(/-/g, '')}`;

  const metadataPart = JSON.stringify({
    name: safeFileName,
    parents: [params.folderId],
  });

  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadataPart}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${cleanMime}\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;

  // Using Blob avoids duplicating the uploaded file bytes in heap memory on 128 MB Workers.
  const bodyBlob = new Blob([preamble, params.file, epilogue]);

  const uploadRes = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_ENDPOINT}?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    }
  );

  const json = (await uploadRes.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    mimeType?: string;
    size?: string | number;
    webViewLink?: string;
    error?: { message?: string };
  };

  if (!uploadRes.ok || !json.id) {
    throw new GoogleDriveConfigError(
      json.error?.message || 'Google Drive upload failed.',
      uploadRes.status >= 400 ? uploadRes.status : 502,
      'GOOGLE_DRIVE_UPLOAD_FAILED'
    );
  }

  return {
    driveFileId: json.id,
    name: json.name || safeFileName,
    mimeType: json.mimeType || cleanMime,
    sizeBytes: Number(json.size) || params.file.size,
    webViewLink:
      json.webViewLink || `https://drive.google.com/file/d/${json.id}/view`,
    previewUrl: `https://drive.google.com/file/d/${json.id}/preview`,
  };
}

export async function fetchGoogleDriveFileStream(
  accessToken: string,
  driveFileId: string,
  rangeHeader?: string | null
): Promise<Response> {
  const metaRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(driveFileId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (metaRes.status === 404) {
    return new Response(JSON.stringify({ error: 'File not found in Google Drive.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!metaRes.ok) {
    return new Response(JSON.stringify({ error: 'Unable to read Google Drive metadata.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const meta = (await metaRes.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    trashed?: boolean;
  };
  if (meta.trashed) {
    return new Response(JSON.stringify({ error: 'File has been moved to trash.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const mediaHeaders: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (rangeHeader) {
    mediaHeaders.Range = rangeHeader;
  }

  const mediaRes = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
    { headers: mediaHeaders }
  );
  if (!mediaRes.ok) {
    return new Response(JSON.stringify({ error: 'Unable to stream Google Drive file.' }), {
      status: mediaRes.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const mimeType =
    meta.mimeType || mediaRes.headers.get('Content-Type') || 'application/octet-stream';
  const safeFilename = (meta.name || 'file').replace(/["\r\n]/g, '_');
  const isInlineSafe =
    mimeType === 'application/pdf' ||
    (mimeType.startsWith('image/') && !mimeType.includes('svg'));

  const headers = new Headers();
  headers.set('Content-Type', mimeType);
  headers.set(
    'Content-Disposition',
    `${isInlineSafe ? 'inline' : 'attachment'}; filename="${safeFilename}"`
  );
  headers.set('Cache-Control', 'private, max-age=60');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; img-src 'self' data: blob:; object-src 'self'; frame-ancestors 'self';"
  );
  const contentLength = mediaRes.headers.get('Content-Length');
  if (contentLength) headers.set('Content-Length', contentLength);
  const contentRange = mediaRes.headers.get('Content-Range');
  if (contentRange) headers.set('Content-Range', contentRange);
  const acceptRanges = mediaRes.headers.get('Accept-Ranges');
  if (acceptRanges) headers.set('Accept-Ranges', acceptRanges);

  return new Response(mediaRes.body, {
    status: mediaRes.status,
    headers,
  });
}

export async function trashGoogleDriveFile(
  accessToken: string,
  driveFileId: string
): Promise<boolean> {
  const res = await fetch(
    `${GOOGLE_DRIVE_FILES_ENDPOINT}/${encodeURIComponent(driveFileId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    }
  );
  if (res.status === 404) return false;
  if (!res.ok) {
    throw new GoogleDriveConfigError(
      'Unable to delete file from Google Drive.',
      res.status >= 400 ? res.status : 502,
      'GOOGLE_DRIVE_DELETE_FAILED'
    );
  }
  return true;
}
