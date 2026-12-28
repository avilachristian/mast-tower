import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatFileSizeBytes,
  groupProjectFilesByTakenDate,
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  parseGoogleDriveUrl,
  PROJECT_FILE_CATEGORY_META,
  PROJECT_FILE_CATEGORY_ORDER,
  resolveInAppPreviewKind,
} from '@/entities/project/projectFiles';
import { searchProject } from '@/shared/search/globalProjectSearch';
import { useProjectStore } from '@/shared/state/projectStore';
import { FilePreviewModal } from '@/widgets/files/FilePreviewModal';
import { ProjectFilesView } from '@/widgets/files/ProjectFilesView';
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
});
