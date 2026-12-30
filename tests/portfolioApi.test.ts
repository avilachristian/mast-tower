import { describe, expect, it } from 'vitest';
import type { R2Bucket } from '../worker/cloudflareTypes';
import { createTestD1 } from './helpers/d1';
import { createWorkerApp } from '../worker/index';
import { createSampleMast2Project } from '../src/entities/project/mast2Baseline';
import { createCleanLidarProject } from '../src/entities/project/lidarBaseline';
import { createCleanSafetyOfficerProject } from '../src/entities/project/safetyReports';
import type { Env } from '../worker/types';
import type { PublicPortfolioResponseDto } from '../src/entities/project/types';

const PNG_1X1_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function createMemoryR2() {
  const objects = new Map<string, { body: Uint8Array; contentType: string }>();
  const bucket = {
    put: async (
      key: string,
      value: ArrayBuffer | Uint8Array,
      opts?: { httpMetadata?: { contentType?: string } }
    ) => {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
      objects.set(key, {
        body: bytes,
        contentType: opts?.httpMetadata?.contentType ?? 'application/octet-stream',
      });
    },
    get: async (key: string) => {
      const found = objects.get(key);
      if (!found) return null;
      return {
        body: found.body,
        size: found.body.byteLength,
        httpEtag: `"${key}"`,
        httpMetadata: { contentType: found.contentType },
        writeHttpMetadata: (headers: Headers) => {
          headers.set('Content-Type', found.contentType);
        },
      };
    },
    delete: async (key: string | string[]) => {
      const keys = Array.isArray(key) ? key : [key];
      keys.forEach((k) => objects.delete(k));
    },
    list: async () => ({
      objects: [...objects.entries()].map(([key, item]) => ({
        key,
        size: item.body.byteLength,
      })),
      truncated: false,
    }),
  } as unknown as R2Bucket;
  return { bucket, objects };
}

describe('Multi-Project Firm Portfolio Worker API', () => {
  it('persists firm portfolio settings, curates/orders eligible projects, serves public portfolio assets, and excludes internal projects', async () => {
    const db = createTestD1();
    const { bucket } = createMemoryR2();
    const app = createWorkerApp({ edgeCache: null });
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: bucket,
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'OwnerPassword123',
      SAFETY_OFFICER_USERNAME: 'safety_lead',
      SAFETY_OFFICER_PASSWORD: 'SafetyPassword123!',
    };

    const call = (path: string, method = 'GET', body?: unknown, cookie?: string) =>
      app.request(
        path,
        {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(body !== undefined && !(body instanceof FormData)
              ? { 'Content-Type': 'application/json' }
              : {}),
          },
          ...(body !== undefined && method !== 'GET'
            ? { body: body instanceof FormData ? body : JSON.stringify(body) }
            : {}),
        },
        env
      );

    const loginRes = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers.get('set-cookie')!.split(';')[0];

    // Create 1 Mast Tower project, 1 PV LiDAR project, and 1 internal Safety Officer project
    const mastState = createSampleMast2Project();
    mastState.projectName = 'Bukidnon 120m Met Mast';
    const mastRes = await call(
      '/api/admin/projects',
      'POST',
      { id: 'proj-mast-1', state: mastState },
      cookie
    );
    expect(mastRes.status).toBe(201);

    const lidarState = createCleanLidarProject();
    lidarState.projectName = 'Ilocos Norte PV LiDAR';
    lidarState.location = 'Burgos, Ilocos Norte';
    const lidarRes = await call(
      '/api/admin/projects',
      'POST',
      { id: 'proj-lidar-1', state: lidarState },
      cookie
    );
    expect(lidarRes.status).toBe(201);

    const safetyState = createCleanSafetyOfficerProject({
      projectName: 'Internal OSH Audit',
    });
    const safetyRes = await call(
      '/api/admin/projects',
      'POST',
      { id: 'proj-safety-1', state: safetyState },
      cookie
    );
    expect(safetyRes.status).toBe(201);

    // Upload a firm hero asset under category='portfolio' and verify it is publicly fetchable without auth
    const form = new FormData();
    form.append('file', new File([PNG_1X1_BYTES], 'firm-hero.png', { type: 'image/png' }));
    form.append('projectId', 'firm-portfolio');
    form.append('category', 'portfolio');
    const uploadRes = await call('/api/admin/images/upload', 'POST', form, cookie);
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { url: string };
    expect(uploaded.url).toMatch(/^\/api\/images\//);

    const publicImageRes = await call(uploaded.url, 'GET');
    expect(publicImageRes.status).toBe(200);

    // Upload an engineering daily_log photo and an internal safety_report photo to verify R2 media browser scoping
    const dailyForm = new FormData();
    dailyForm.append('file', new File([PNG_1X1_BYTES], 'mast-erection.png', { type: 'image/png' }));
    dailyForm.append('projectId', 'proj-mast-1');
    dailyForm.append('category', 'daily_log');
    const dailyUploadRes = await call('/api/admin/images/upload', 'POST', dailyForm, cookie);
    expect(dailyUploadRes.status).toBe(201);
    const dailyUploaded = (await dailyUploadRes.json()) as { url: string };

    const safetyForm = new FormData();
    safetyForm.append('file', new File([PNG_1X1_BYTES], 'osh-private.png', { type: 'image/png' }));
    safetyForm.append('projectId', 'proj-safety-1');
    safetyForm.append('category', 'safety_report');
    const safetyUploadRes = await call('/api/admin/images/upload', 'POST', safetyForm, cookie);
    expect(safetyUploadRes.status).toBe(201);
    const safetyUploaded = (await safetyUploadRes.json()) as { url: string };

    // Admin R2 media browser lists public-safe engineering & portfolio images, excluding safety_report / safety_officer
    const unauthMediaRes = await call('/api/admin/media', 'GET');
    expect(unauthMediaRes.status).toBe(401);

    const mediaRes = await call('/api/admin/media', 'GET', undefined, cookie);
    expect(mediaRes.status).toBe(200);
    const mediaPayload = (await mediaRes.json()) as {
      items: Array<{ url: string; category: string; projectId: string | null }>;
    };
    const returnedUrls = mediaPayload.items.map((item) => item.url);
    expect(returnedUrls).toContain(uploaded.url);
    expect(returnedUrls).toContain(dailyUploaded.url);
    expect(returnedUrls).not.toContain(safetyUploaded.url);

    // Save firm portfolio settings, curated R2 showcaseGallery, and presentation fields
    const saveRes = await call(
      '/api/admin/portfolio-settings',
      'PUT',
      {
        firm: {
          firmName: 'GSL Utility Builders',
          headline: 'Precision Wind Measurement & Civil Works',
          tagline: 'Engineering meteorological masts and autonomous PV LiDAR stations.',
          heroImageUrl: uploaded.url,
          contactEmail: 'projects@gslbuilders.ph',
          projectOrder: ['proj-lidar-1', 'proj-mast-1', 'proj-safety-1'],
        },
        projectUpdates: [
          {
            id: 'proj-lidar-1',
            enabled: true,
            featured: false,
            portfolioOrder: 0,
            portfolioSummary: 'Solar-powered LiDAR wind station.',
          },
          {
            id: 'proj-mast-1',
            enabled: true,
            featured: true,
            portfolioOrder: 1,
            portfolioSummary: '120m guyed lattice meteorological mast.',
            coverPhotoUrl: dailyUploaded.url,
            showcaseGallery: [
              {
                id: 'sg-1',
                url: dailyUploaded.url,
                caption: 'Completed 120m mast assembly along ridge',
              },
            ],
            presentation: {
              subtitle: '120m Guyed Lattice Meteorological Mast',
              overview: 'Turnkey civil foundations and vertical erection.',
              scopeOfWork: '13 reinforced concrete pads and 16-layer guyed mast.',
              projectTimeline: 'Q4 2026 · 62 Field Days',
              siteConditions: '1,420m ASL Highland Ridge',
              highlights: ['Zero LTI across civil and rigging scopes'],
              keySpecs: [{ label: 'Concrete Grade', value: '28 MPa Ready-Mix' }],
            },
          },
          {
            id: 'proj-safety-1',
            enabled: true,
            featured: false,
            portfolioOrder: 2,
          },
        ],
      },
      cookie
    );
    expect(saveRes.status).toBe(200);

    // Curated R2 daily_log image chosen for published project is now publicly servable, while safety photo remains blocked
    const curatedImgRes = await call(dailyUploaded.url, 'GET');
    expect(curatedImgRes.status).toBe(200);
    const blockedSafetyImgRes = await call(safetyUploaded.url, 'GET');
    expect(blockedSafetyImgRes.status).toBe(401);

    // Public project showcase DTO returns curated gallery and presentation details
    const pubProjRes = await call('/api/client/projects/proj-mast-1', 'GET');
    expect(pubProjRes.status).toBe(200);
    const pubProj = (await pubProjRes.json()) as {
      project: {
        settings: {
          showcaseGallery?: Array<{ url: string; caption?: string }>;
          presentation?: {
            subtitle?: string;
            scopeOfWork?: string;
            keySpecs?: Array<{ label: string; value: string }>;
          };
        };
      };
    };
    expect(pubProj.project.settings.showcaseGallery).toHaveLength(1);
    expect(pubProj.project.settings.showcaseGallery?.[0].url).toBe(dailyUploaded.url);
    expect(pubProj.project.settings.presentation?.subtitle).toBe(
      '120m Guyed Lattice Meteorological Mast'
    );
    expect(pubProj.project.settings.presentation?.keySpecs).toEqual([
      { label: 'Concrete Grade', value: '28 MPa Ready-Mix' },
    ]);

    // Public portfolio endpoint returns firm settings, ordered eligible projects, and aggregate stats
    const pubRes = await call('/api/client/portfolio', 'GET');
    expect(pubRes.status).toBe(200);
    const portfolio = (await pubRes.json()) as PublicPortfolioResponseDto;
    expect(portfolio.firm.firmName).toBe('GSL Utility Builders');
    expect(portfolio.firm.heroImageUrl).toBe(uploaded.url);
    expect(portfolio.projects.map((p) => p.id)).toEqual(['proj-lidar-1', 'proj-mast-1']);
    expect(portfolio.spotlightId).toBe('proj-mast-1');
    expect(portfolio.stats.totalProjects).toBe(2);
    expect(portfolio.stats.lidarStationCount).toBe(1);
    expect(portfolio.stats.mastProjectCount).toBe(1);

    // Unauthenticated users cannot write portfolio settings
    const unauthPut = await call('/api/admin/portfolio-settings', 'PUT', {
      firm: { firmName: 'Hacked' },
    });
    expect(unauthPut.status).toBe(401);
  });
});
