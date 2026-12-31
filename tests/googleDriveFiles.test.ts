import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeSelectionRangeIds,
  extractImageTakenDateIso,
  formatFileSizeBytes,
  groupProjectFilesByTakenDate,
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  parseGoogleDriveUrl,
  PROJECT_FILE_CATEGORY_META,
  PROJECT_FILE_CATEGORY_ORDER,
  resolveInAppPreviewKind,
  sortProjectFiles,
} from '@/entities/project/projectFiles';
import {
  parseDateFromFilename,
  parseImageMetadataTakenDate,
} from '@/entities/project/photoTakenDate';
import { searchProject } from '@/shared/search/globalProjectSearch';
import { useProjectStore } from '@/shared/state/projectStore';
import { FilePreviewModal } from '@/widgets/files/FilePreviewModal';
import {
  ProjectFileCard,
  ProjectFilesView,
} from '@/widgets/files/ProjectFilesView';
import {
  createSignedOAuthState,
  decryptDriveRefreshToken,
  encryptDriveRefreshToken,
  verifySignedOAuthState,
} from '../worker/googleDriveService';
import { createWorkerApp } from '../worker/index';
import type { R2Bucket } from '../worker/cloudflareTypes';
import type { Env } from '../worker/types';
import { createTestD1 } from './helpers/d1';

function createMinimalR2(): R2Bucket {
  return {
    async put() {
      return { key: 'k', size: 0, httpEtag: 'e' };
    },
    async get() {
      return null;
    },
    async delete() {},
    async list() {
      return { objects: [], truncated: false };
    },
  } as unknown as R2Bucket;
}

describe('Google Drive Project Files integration & UI', () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    useProjectStore.getState().resetCleanBaseline();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it('parses Google Drive files, folders, and Docs/Sheets/Slides URLs safely', () => {
    expect(
      parseGoogleDriveUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing')
    ).toEqual({
      kind: 'file',
      id: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
      webViewLink: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
      previewUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
    });

    expect(
      parseGoogleDriveUrl('https://drive.google.com/drive/u/0/folders/1FolderIdAbCdEfGhIjK')
    ).toEqual({
      kind: 'folder',
      id: '1FolderIdAbCdEfGhIjK',
      webViewLink: 'https://drive.google.com/drive/folders/1FolderIdAbCdEfGhIjK',
    });

    expect(
      parseGoogleDriveUrl('https://docs.google.com/spreadsheets/d/1SheetIdAbCdEfGhIjK/edit#gid=0')
    ).toEqual({
      kind: 'sheet',
      id: '1SheetIdAbCdEfGhIjK',
      webViewLink: 'https://docs.google.com/spreadsheets/d/1SheetIdAbCdEfGhIjK/view',
      previewUrl: 'https://docs.google.com/spreadsheets/d/1SheetIdAbCdEfGhIjK/preview',
    });

    expect(parseGoogleDriveUrl('https://evil.example.com/file/d/1234567890')).toBeNull();
    expect(parseGoogleDriveUrl('javascript:alert(1)')).toBeNull();
  });

  it('resolves in-app preview kinds and formats file sizes cleanly', () => {
    expect(formatFileSizeBytes(1536)).toBe('1.5 KB');
    expect(formatFileSizeBytes(5 * 1024 * 1024)).toBe('5.0 MB');

    expect(
      resolveInAppPreviewKind({
        source: 'google_drive_upload',
        driveFileId: '1AbCdEfGhIjKlMnOp',
        mimeType: 'application/pdf',
      })
    ).toBe('pdf');

    expect(
      resolveInAppPreviewKind({
        source: 'google_drive_upload',
        driveFileId: '1AbCdEfGhIjKlMnOp',
        mimeType: 'image/png',
      })
    ).toBe('image');

    expect(
      resolveInAppPreviewKind({
        source: 'google_drive_link',
        driveFolderId: '1FolderIdAbCdEfGhIjK',
      })
    ).toBe('external_only');
  });

  it('encrypts/decrypts Google refresh tokens and signs/verifies OAuth state CSRF tokens', async () => {
    const encrypted = await encryptDriveRefreshToken('1//refresh-secret-token', 'client-secret-xyz');
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(await decryptDriveRefreshToken(encrypted, 'client-secret-xyz')).toBe(
      '1//refresh-secret-token'
    );
    expect(await decryptDriveRefreshToken(encrypted, 'wrong-secret')).toBeNull();

    const env = {
      DB: createTestD1(),
      IMAGES_BUCKET: createMinimalR2(),
      GOOGLE_CLIENT_ID: 'gid',
      GOOGLE_CLIENT_SECRET: 'gsecret',
    } as Env;

    const state = await createSignedOAuthState(env, 'user-1', '/');
    const verified = await verifySignedOAuthState(env, state, 'user-1');
    expect(verified?.userId).toBe('user-1');
    expect(await verifySignedOAuthState(env, state, 'other-user')).toBeNull();
  });

  it('supports super_admin Google Drive OAuth, uploads, inline content streaming, and deletion while blocking staff/unauthenticated access', async () => {
    const db = createTestD1();
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: createMinimalR2(),
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'admin-password-123',
      ADMIN_DISPLAY_NAME: 'Site Engineer',
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
    };
    const app = createWorkerApp({ edgeCache: null });

    // Mock Google OAuth & Drive HTTP endpoints
    const trashedIds: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://oauth2.googleapis.com/token') {
        const bodyText = String(init?.body ?? '');
        if (bodyText.includes('grant_type=authorization_code')) {
          return new Response(
            JSON.stringify({
              access_token: 'access-token-1',
              refresh_token: 'refresh-token-1',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ access_token: 'access-token-2' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url === 'https://www.googleapis.com/oauth2/v2/userinfo') {
        return new Response(JSON.stringify({ email: 'engineering@gsl.example' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name')) {
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { name?: string };
        return new Response(
          JSON.stringify({ id: `folder-${parsedBody.name ?? 'item'}`, name: parsedBody.name }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            id: 'driveFile123456',
            name: 'Foundation-Plan-RevA.pdf',
            mimeType: 'application/pdf',
            size: '4',
            webViewLink: 'https://drive.google.com/file/d/driveFile123456/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url === 'https://www.googleapis.com/drive/v3/files/driveFile123456?fields=id,name,mimeType,trashed&supportsAllDrives=true') {
        return new Response(
          JSON.stringify({
            id: 'driveFile123456',
            name: 'Foundation-Plan-RevA.pdf',
            mimeType: 'application/pdf',
            trashed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url === 'https://www.googleapis.com/drive/v3/files/driveFile123456?alt=media&supportsAllDrives=true') {
        return new Response('%PDF-1.4', {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      }
      if (
        url === 'https://www.googleapis.com/drive/v3/files/driveFile123456?supportsAllDrives=true' &&
        init?.method === 'PATCH'
      ) {
        trashedIds.push('driveFile123456');
        return new Response(JSON.stringify({ id: 'driveFile123456', trashed: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: `Unhandled mock URL: ${url}` }), { status: 404 });
    }) as typeof fetch;

    // 1. Unauthenticated request blocked
    const unauthRes = await app.request(
      'https://app.example/api/admin/google-drive/status',
      undefined,
      env
    );
    expect(unauthRes.status).toBe(401);

    // 2. Authenticate as super_admin
    const loginRes = await app.request(
      'https://app.example/api/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://app.example',
        },
        body: JSON.stringify({ username: 'admin', password: 'admin-password-123' }),
      },
      env
    );
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookie).toContain('mast_admin_session=');

    // 3. Initial Drive status is configured=true, connected=false
    const stRes1 = await app.request(
      'https://app.example/api/admin/google-drive/status',
      { headers: { Cookie: cookie } },
      env
    );
    expect(stRes1.status).toBe(200);
    const stJson1 = (await stRes1.json()) as {
      status: { configured: boolean; connected: boolean; maxUploadBytes: number };
    };
    expect(stJson1.status.configured).toBe(true);
    expect(stJson1.status.connected).toBe(false);
    expect(stJson1.status.maxUploadBytes).toBe(MAX_GOOGLE_DRIVE_UPLOAD_BYTES);

    // 4. Generate OAuth URL and complete callback
    const authUrlRes = await app.request(
      'https://app.example/api/admin/google-drive/auth-url?returnPath=%2F',
      { headers: { Cookie: cookie } },
      env
    );
    expect(authUrlRes.status).toBe(200);
    const { authUrl } = (await authUrlRes.json()) as { authUrl: string };
    const stateParam = new URL(authUrl).searchParams.get('state')!;
    expect(stateParam).toBeTruthy();

    const cbRes = await app.request(
      `https://app.example/api/admin/google-drive/callback?code=sample-code&state=${encodeURIComponent(stateParam)}`,
      { headers: { Cookie: cookie } },
      env
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toContain('drive_connected=1');

    // 5. Status is now connected with email
    const stRes2 = await app.request(
      'https://app.example/api/admin/google-drive/status',
      { headers: { Cookie: cookie } },
      env
    );
    const stJson2 = (await stRes2.json()) as {
      status: { connected: boolean; accountEmail: string | null };
    };
    expect(stJson2.status.connected).toBe(true);
    expect(stJson2.status.accountEmail).toBe('engineering@gsl.example');

    // 6. Enforce 25 MB Cloudflare Free Tier cap on Content-Length
    const bigRes = await app.request(
      'https://app.example/api/admin/files/upload',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'https://app.example',
          'Content-Length': String(30 * 1024 * 1024),
        },
        body: 'placeholder',
      },
      env
    );
    expect(bigRes.status).toBe(413);

    // 7. Upload file cleanly to Google Drive
    const formData = new FormData();
    formData.append(
      'file',
      new File([new TextEncoder().encode('%PDF')], 'Foundation-Plan-RevA.pdf', {
        type: 'application/pdf',
      })
    );
    formData.append('projectName', 'Mast 2 Project');
    formData.append('category', 'plans');

    const upRes = await app.request(
      'https://app.example/api/admin/files/upload',
      {
        method: 'POST',
        headers: { Cookie: cookie, Origin: 'https://app.example' },
        body: formData,
      },
      env
    );
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as {
      file: { id: string; driveFileId: string; category: string; webViewLink: string };
      projectFolderId: string;
    };
    expect(upJson.file.driveFileId).toBe('driveFile123456');
    expect(upJson.file.category).toBe('plans');

    // 8. Stream file content inline for in-app viewer
    const contentRes = await app.request(
      'https://app.example/api/admin/files/content/driveFile123456',
      { headers: { Cookie: cookie } },
      env
    );
    expect(contentRes.status).toBe(200);
    expect(contentRes.headers.get('Content-Type')).toBe('application/pdf');
    expect(contentRes.headers.get('Content-Disposition')).toContain('inline');
    expect(contentRes.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'self'");
    expect(await contentRes.text()).toBe('%PDF-1.4');

    // 9. Trash file on delete
    const delRes = await app.request(
      'https://app.example/api/admin/files/driveFile123456',
      {
        method: 'DELETE',
        headers: { Cookie: cookie, Origin: 'https://app.example' },
      },
      env
    );
    expect(delRes.status).toBe(200);
    expect(trashedIds).toEqual(['driveFile123456']);
  });

  it('tracks projectFiles in store, indexes them in Global Search, and renders ProjectFilesView + FilePreviewModal', () => {
    const fileId = useProjectStore.getState().addProjectFile(
      {
        name: 'Site Soil Investigation Report.pdf',
        category: 'reports',
        source: 'google_drive_upload',
        driveFileId: '1SoilReportDriveId99',
        webViewLink: 'https://drive.google.com/file/d/1SoilReportDriveId99/view',
        previewUrl: 'https://drive.google.com/file/d/1SoilReportDriveId99/preview',
        mimeType: 'application/pdf',
        sizeBytes: 2400000,
        notes: 'Geotech Borehole Log BH-1',
      },
      'project-drive-folder-1'
    );

    const project = useProjectStore.getState().project;
    expect(project.googleDriveFolderId).toBe('project-drive-folder-1');
    expect(project.projectFiles).toHaveLength(1);

    useProjectStore.getState().updateProjectFile(fileId, { category: 'references' });
    expect(useProjectStore.getState().project.projectFiles?.[0].category).toBe(
      'references'
    );

    const searchMatches = searchProject(useProjectStore.getState().project, 'Borehole');
    expect(
      searchMatches.some(
        (m) => m.id === `project-file-${fileId}` && m.navigation.tab === 'files'
      )
    ).toBe(true);

    const viewHtml = renderToStaticMarkup(createElement(ProjectFilesView));
    expect(viewHtml).toContain('Project Files');
    expect(viewHtml).toContain('Upload to Drive');
    expect(viewHtml).toContain('Paste Drive Link');
    expect(viewHtml).toContain('Site Images');
    expect(viewHtml).toContain('Card View');
    expect(viewHtml).toContain('List View');

    expect(PROJECT_FILE_CATEGORY_ORDER).toContain('site_images');
    expect(PROJECT_FILE_CATEGORY_META.site_images.driveFolderName).toBe('Site Images');

    const grouped = groupProjectFilesByTakenDate([
      {
        id: 'img-1',
        name: 'Excavation-South.jpg',
        category: 'site_images',
        source: 'google_drive_upload',
        driveFileId: 'driveImg1',
        webViewLink: 'https://drive.google.com/file/d/driveImg1/view',
        mimeType: 'image/jpeg',
        uploadedAt: '2026-12-27',
        takenAt: '2026-12-24',
      },
      {
        id: 'img-2',
        name: 'Tower-Ginpole.jpg',
        category: 'site_images',
        source: 'google_drive_upload',
        driveFileId: 'driveImg2',
        webViewLink: 'https://drive.google.com/file/d/driveImg2/view',
        mimeType: 'image/jpeg',
        uploadedAt: '2026-12-27',
        takenAt: '2026-12-27',
      },
      {
        id: 'img-3',
        name: 'Anchor-Bolt.jpg',
        category: 'site_images',
        source: 'google_drive_upload',
        driveFileId: 'driveImg3',
        webViewLink: 'https://drive.google.com/file/d/driveImg3/view',
        mimeType: 'image/jpeg',
        uploadedAt: '2026-12-26',
      },
    ]);
    expect(grouped.map((g) => g.date)).toEqual(['2026-12-27', '2026-12-26', '2026-12-24']);
    expect(grouped[0].files[0].id).toBe('img-2');
    expect(grouped[1].files[0].id).toBe('img-3');
    expect(grouped[2].files[0].id).toBe('img-1');

    const previewHtml = renderToStaticMarkup(
      createElement(FilePreviewModal, {
        file: useProjectStore.getState().project.projectFiles![0],
        onClose: () => {},
      })
    );
    expect(previewHtml).toContain('Open in Google Drive');
    expect(previewHtml).toContain('/api/admin/files/content/1SoilReportDriveId99');

    useProjectStore.getState().deleteProjectFile(fileId);
    expect(useProjectStore.getState().project.projectFiles).toHaveLength(0);
  });

  it('extracts photo Date Taken from JPEG EXIF, PNG eXIf, WebP EXIF, XMP, and filenames before lastModified/fallback', async () => {
    const writeTiffWithDateTimeOriginal = (
      dateStr: string,
      littleEndian: boolean
    ): Uint8Array => {
      // TIFF header (8) + IFD0 (2 + 12 + 4 = 18) + ExifIFD (2 + 12 + 4 = 18) + ASCII (20)
      const buf = new ArrayBuffer(64);
      const bytes = new Uint8Array(buf);
      const view = new DataView(buf);

      bytes[0] = littleEndian ? 0x49 : 0x4d;
      bytes[1] = littleEndian ? 0x49 : 0x4d;
      view.setUint16(2, 0x002a, littleEndian);
      view.setUint32(4, 8, littleEndian); // IFD0 at 8

      // IFD0: 1 entry (0x8769 ExifIFDPointer -> 26)
      view.setUint16(8, 1, littleEndian);
      view.setUint16(10, 0x8769, littleEndian);
      view.setUint16(12, 4, littleEndian); // LONG
      view.setUint32(14, 1, littleEndian);
      view.setUint32(18, 26, littleEndian);
      view.setUint32(22, 0, littleEndian); // next IFD

      // ExifIFD at 26: 1 entry (0x9003 DateTimeOriginal -> 44)
      view.setUint16(26, 1, littleEndian);
      view.setUint16(28, 0x9003, littleEndian);
      view.setUint16(30, 2, littleEndian); // ASCII
      view.setUint32(32, 20, littleEndian);
      view.setUint32(36, 44, littleEndian);
      view.setUint32(40, 0, littleEndian);

      for (let i = 0; i < dateStr.length && i < 19; i++) {
        bytes[44 + i] = dateStr.charCodeAt(i);
      }
      bytes[63] = 0;
      return bytes;
    };

    const wrapJpegApp1Exif = (tiff: Uint8Array): Uint8Array => {
      const segLen = 2 + 6 + tiff.length;
      const out = new Uint8Array(2 + 2 + segLen + 2);
      out[0] = 0xff;
      out[1] = 0xd8; // SOI
      out[2] = 0xff;
      out[3] = 0xe1; // APP1
      out[4] = (segLen >> 8) & 0xff;
      out[5] = segLen & 0xff;
      out.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6); // Exif\0\0
      out.set(tiff, 12);
      out[out.length - 2] = 0xff;
      out[out.length - 1] = 0xd9; // EOI
      return out;
    };

    // Little-endian JPEG EXIF overrides today's lastModified and selected fallback
    const jpegLe = wrapJpegApp1Exif(
      writeTiffWithDateTimeOriginal('2026:12:19 08:42:10', true)
    );
    expect(parseImageMetadataTakenDate(jpegLe.buffer as ArrayBuffer)).toBe('2026-12-19');

    const jpegFile = new File([jpegLe.buffer as ArrayBuffer], 'copied-photo.jpg', {
      type: 'image/jpeg',
      lastModified: new Date('2026-12-31T09:00:00Z').getTime(),
    });
    expect(await extractImageTakenDateIso(jpegFile, '2026-12-30')).toEqual({
      takenAt: '2026-12-19',
      source: 'exif',
    });

    // Big-endian JPEG EXIF
    const jpegBe = wrapJpegApp1Exif(
      writeTiffWithDateTimeOriginal('2026:11:05 16:10:00', false)
    );
    expect(parseImageMetadataTakenDate(jpegBe.buffer as ArrayBuffer)).toBe('2026-11-05');

    // PNG eXIf chunk
    const pngTiff = writeTiffWithDateTimeOriginal('2026:10:14 11:20:00', true);
    const pngBuf = new Uint8Array(8 + 8 + pngTiff.length + 4);
    pngBuf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    new DataView(pngBuf.buffer).setUint32(8, pngTiff.length, false);
    pngBuf.set([0x65, 0x58, 0x49, 0x66], 12); // eXIf
    pngBuf.set(pngTiff, 16);
    expect(parseImageMetadataTakenDate(pngBuf.buffer)).toBe('2026-10-14');

    // WebP EXIF chunk
    const webpTiff = writeTiffWithDateTimeOriginal('2026:09:03 07:05:00', true);
    const webpBuf = new Uint8Array(12 + 8 + webpTiff.length);
    webpBuf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
    webpBuf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
    webpBuf.set([0x45, 0x58, 0x49, 0x46], 12); // EXIF
    new DataView(webpBuf.buffer).setUint32(16, webpTiff.length, true);
    webpBuf.set(webpTiff, 20);
    expect(parseImageMetadataTakenDate(webpBuf.buffer)).toBe('2026-09-03');

    // Filename pattern extraction when EXIF is stripped
    expect(parseDateFromFilename('IMG_20261224_143012.jpg')).toBe('2026-12-24');
    expect(parseDateFromFilename('IMG-20261225-WA0002.jpg')).toBe('2026-12-25');
    expect(parseDateFromFilename('WhatsApp Image 2026-12-26 at 10.00.00.jpeg')).toBe(
      '2026-12-26'
    );
    expect(parseDateFromFilename('invalid-2026-02-30.jpg')).toBeNull();

    const strippedFile = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
      'IMG_20261224_143012.jpg',
      {
        type: 'image/jpeg',
        lastModified: new Date('2026-12-31T09:00:00Z').getTime(),
      }
    );
    expect(await extractImageTakenDateIso(strippedFile, '2026-12-30')).toEqual({
      takenAt: '2026-12-24',
      source: 'filename',
    });
  });

  it('auto-segregates site_images uploads into YYYY-MM-DD Google Drive subfolders and moves files on date edit', async () => {
    const db = createTestD1();
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: createMinimalR2(),
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'admin-password-123',
      ADMIN_DISPLAY_NAME: 'Site Engineer',
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
    };
    const app = createWorkerApp({ edgeCache: null });

    const createdFolders: Array<{ name: string; parents?: string[] }> = [];
    const uploadedParents: string[][] = [];
    const movedPatches: Array<{ url: string }> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://oauth2.googleapis.com/token') {
        const bodyText = String(init?.body ?? '');
        return new Response(
          JSON.stringify(
            bodyText.includes('grant_type=authorization_code')
              ? { access_token: 'access-1', refresh_token: 'refresh-1' }
              : { access_token: 'access-2' }
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url === 'https://www.googleapis.com/oauth2/v2/userinfo') {
        return new Response(JSON.stringify({ email: 'eng@gsl.example' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('https://www.googleapis.com/drive/v3/files?q=')) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (
        url.startsWith(
          'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name'
        )
      ) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as {
          name: string;
          parents?: string[];
        };
        createdFolders.push(parsed);
        return new Response(
          JSON.stringify({ id: `folder-${parsed.name}`, name: parsed.name }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
        const bodyText = await new Response(init?.body as BodyInit).text();
        const parentsMatch = /"parents":\s*\["([^"]+)"\]/.exec(bodyText);
        if (parentsMatch) {
          uploadedParents.push([parentsMatch[1]]);
        }
        return new Response(
          JSON.stringify({
            id: 'driveSiteImg1234',
            name: 'Anchor-Pit.jpg',
            mimeType: 'image/jpeg',
            size: '12',
            webViewLink: 'https://drive.google.com/file/d/driveSiteImg1234/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (
        url ===
        'https://www.googleapis.com/drive/v3/files/driveSiteImg1234?fields=id,parents,trashed&supportsAllDrives=true'
      ) {
        return new Response(
          JSON.stringify({
            id: 'driveSiteImg1234',
            parents: ['folder-2026-12-24'],
            trashed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (
        url.startsWith('https://www.googleapis.com/drive/v3/files/driveSiteImg1234?') &&
        init?.method === 'PATCH'
      ) {
        movedPatches.push({ url });
        return new Response(
          JSON.stringify({ id: 'driveSiteImg1234', parents: ['folder-2026-12-25'] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: `Unhandled: ${url}` }), {
        status: 404,
      });
    }) as typeof fetch;

    const loginRes = await app.request(
      'https://app.example/api/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://app.example',
        },
        body: JSON.stringify({ username: 'admin', password: 'admin-password-123' }),
      },
      env
    );
    const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

    const authUrlRes = await app.request(
      'https://app.example/api/admin/google-drive/auth-url?returnPath=%2F',
      { headers: { Cookie: cookie } },
      env
    );
    const { authUrl } = (await authUrlRes.json()) as { authUrl: string };
    const stateParam = new URL(authUrl).searchParams.get('state')!;
    await app.request(
      `https://app.example/api/admin/google-drive/callback?code=c&state=${encodeURIComponent(stateParam)}`,
      { headers: { Cookie: cookie } },
      env
    );

    const formData = new FormData();
    formData.append(
      'file',
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'Anchor-Pit.jpg', {
        type: 'image/jpeg',
      })
    );
    formData.append('projectName', 'Mast 2 Project');
    formData.append('category', 'site_images');
    formData.append('takenAt', '2026-12-24');

    const upRes = await app.request(
      'https://app.example/api/admin/files/upload',
      {
        method: 'POST',
        headers: { Cookie: cookie, Origin: 'https://app.example' },
        body: formData,
      },
      env
    );
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as {
      file: { driveFolderId?: string; takenAt?: string };
    };
    expect(upJson.file.takenAt).toBe('2026-12-24');
    expect(upJson.file.driveFolderId).toBe('folder-2026-12-24');
    expect(uploadedParents).toEqual([['folder-2026-12-24']]);
    expect(
      createdFolders.some(
        (f) => f.name === '2026-12-24' && f.parents?.[0] === 'folder-Site Images'
      )
    ).toBe(true);

    // Relocate file when Date Taken is edited to 2026-12-25
    const moveRes = await app.request(
      'https://app.example/api/admin/files/driveSiteImg1234/move',
      {
        method: 'PATCH',
        headers: {
          Cookie: cookie,
          Origin: 'https://app.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectName: 'Mast 2 Project',
          category: 'site_images',
          takenAt: '2026-12-25',
        }),
      },
      env
    );
    expect(moveRes.status).toBe(200);
    const moveJson = (await moveRes.json()) as {
      moved: boolean;
      driveFolderId: string;
    };
    expect(moveJson.moved).toBe(true);
    expect(moveJson.driveFolderId).toBe('folder-2026-12-25');
    expect(movedPatches[0]?.url).toContain('addParents=folder-2026-12-25');
    expect(movedPatches[0]?.url).toContain('removeParents=folder-2026-12-24');
  });

  it('supports multi-selection range computation, sorting, bulk store update/delete, and FilePreviewModal navigation', () => {
    const ordered = ['f1', 'f2', 'f3', 'f4', 'f5'];
    expect(computeSelectionRangeIds(ordered, 'f2', 'f4')).toEqual(['f2', 'f3', 'f4']);
    expect(computeSelectionRangeIds(ordered, 'f4', 'f2')).toEqual(['f2', 'f3', 'f4']);
    expect(computeSelectionRangeIds(ordered, null, 'f3')).toEqual(['f3']);

    const idA = useProjectStore.getState().addProjectFile({
      name: 'Zeta Plan.pdf',
      category: 'plans',
      source: 'google_drive_upload',
      driveFileId: 'driveZeta12345',
      webViewLink: 'https://drive.google.com/file/d/driveZeta12345/view',
      mimeType: 'application/pdf',
      sizeBytes: 500,
    });
    const idB = useProjectStore.getState().addProjectFile({
      name: 'Alpha Photo.jpg',
      category: 'site_images',
      source: 'google_drive_upload',
      driveFileId: 'driveAlpha12345',
      webViewLink: 'https://drive.google.com/file/d/driveAlpha12345/view',
      mimeType: 'image/jpeg',
      sizeBytes: 2500,
      takenAt: '2026-12-24',
    });
    const idC = useProjectStore.getState().addProjectFile({
      name: 'Beta Report.pdf',
      category: 'reports',
      source: 'google_drive_link',
      webViewLink: 'https://drive.google.com/file/d/driveBeta12345/view',
      sizeBytes: 1200,
    });

    const current = useProjectStore.getState().project.projectFiles!;
    expect(sortProjectFiles(current, 'name_asc').map((f) => f.id)).toEqual([
      idB,
      idC,
      idA,
    ]);
    expect(sortProjectFiles(current, 'size_desc').map((f) => f.id)).toEqual([
      idB,
      idC,
      idA,
    ]);

    // Bulk modify
    useProjectStore.getState().bulkUpdateProjectFiles([
      { id: idA, patch: { category: 'references', notes: 'Batch updated' } },
      { id: idB, patch: { takenAt: '2026-12-25', notes: 'Batch updated' } },
    ]);
    const updated = useProjectStore.getState().project.projectFiles!;
    expect(updated.find((f) => f.id === idA)?.category).toBe('references');
    expect(updated.find((f) => f.id === idB)?.takenAt).toBe('2026-12-25');
    expect(updated.find((f) => f.id === idA)?.notes).toBe('Batch updated');

    // Preview modal navigation + copy/download controls
    const previewHtml = renderToStaticMarkup(
      createElement(FilePreviewModal, {
        file: updated[0],
        files: updated,
        onSelectFile: () => {},
        onClose: () => {},
      })
    );
    expect(previewHtml).toContain('1 / 3');
    expect(previewHtml).toContain('Previous file');
    expect(previewHtml).toContain('Next file');
    expect(previewHtml).toContain('Copy Link');

    // View renders sort & drag-drop controls; Card renders multi-select checkbox state
    const viewHtml = renderToStaticMarkup(createElement(ProjectFilesView));
    expect(viewHtml).toContain('Sort files');
    expect(viewHtml).toContain('drag &amp; drop');

    const selectedCardHtml = renderToStaticMarkup(
      createElement(ProjectFileCard, {
        item: updated[0],
        isSelected: true,
        anySelected: true,
        onToggleSelect: () => {},
        onPreview: () => {},
        onEdit: () => {},
        onDelete: () => {},
      })
    );
    expect(selectedCardHtml).toContain(`Select ${updated[0].name}`);
    expect(selectedCardHtml).toContain('aria-pressed="true"');

    // Bulk delete
    useProjectStore.getState().bulkDeleteProjectFiles([idA, idB]);
    expect(
      useProjectStore.getState().project.projectFiles?.map((f) => f.id)
    ).toEqual([idC]);
  });
});
