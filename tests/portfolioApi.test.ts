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

    // Save firm portfolio settings & order LiDAR first, Mast second (and try sneaking safety project in)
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
