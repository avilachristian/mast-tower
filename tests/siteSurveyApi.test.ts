import { describe, expect, it } from 'vitest';
import type { R2Bucket } from '../worker/cloudflareTypes';
import { createTestD1 } from './helpers/d1';
import { createWorkerApp } from '../worker/index';
import { extractMediaKeysFromProjectState } from '../worker/r2Service';
import { createCleanSiteSurveyProject } from '../src/entities/project/siteSurvey';
import type { Env } from '../worker/types';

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
      const bytes =
        value instanceof Uint8Array ? value : new Uint8Array(value);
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
        httpMetadata: { contentType: found.contentType },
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

describe('Site Survey Worker API & Admin-Only Access Isolation', () => {
  it('allows super_admin to create site_survey projects and upload site_survey photos while blocking safety_officer access', async () => {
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
      SAFETY_OFFICER_DISPLAY_NAME: 'Engr. Reyes (SO3)',
    };

    const call = (
      path: string,
      method = 'GET',
      body?: unknown,
      cookie?: string
    ) =>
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
            ? {
                body: body instanceof FormData ? body : JSON.stringify(body),
              }
            : {}),
        },
        env
      );

    const ownerLogin = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    expect(ownerLogin.status).toBe(200);
    const ownerCookie = ownerLogin.headers.get('set-cookie')!.split(';')[0];

    const safetyLogin = await call('/api/auth/login', 'POST', {
      username: 'safety_lead',
      password: 'SafetyPassword123!',
    });
    expect(safetyLogin.status).toBe(200);
    const safetyCookie = safetyLogin.headers.get('set-cookie')!.split(';')[0];

    const surveyState = createCleanSiteSurveyProject({
      projectName: 'Bohol Proposed Met Mast Site Survey',
      location: 'Alicia, Bohol',
      contractor: 'Apex Builders',
      preparedBy: 'Engr. Carlo Mendoza',
    });

    const createRes = await call(
      '/api/admin/projects',
      'POST',
      {
        name: surveyState.projectName,
        projectType: 'site_survey',
        state: surveyState,
      },
      ownerCookie
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      project: {
        id: string;
        clientSettings: { enabled: boolean; featured: boolean };
        state: { projectType: string };
      };
    };
    expect(created.project.state.projectType).toBe('site_survey');
    expect(created.project.clientSettings.enabled).toBe(false);
    expect(created.project.clientSettings.featured).toBe(false);

    // Admin summary list exposes projectType='site_survey' from D1 column
    const adminListRes = await call(
      '/api/admin/projects?summary=1',
      'GET',
      undefined,
      ownerCookie
    );
    expect(adminListRes.status).toBe(200);
    const adminList = (await adminListRes.json()) as {
      projects: Array<{ id: string; projectType: string; clientVisible: boolean }>;
    };
    const listed = adminList.projects.find((p) => p.id === created.project.id);
    expect(listed?.projectType).toBe('site_survey');
    expect(listed?.clientVisible).toBe(false);

    // Admin can upload three distinct site_survey assets (sketch, hazard, gallery)
    const uploadAsset = async (filename: string) => {
      const form = new FormData();
      form.append(
        'file',
        new File([PNG_1X1_BYTES], filename, { type: 'image/png' })
      );
      form.append('projectId', created.project.id);
      form.append('category', 'site_survey');

      const uploadRes = await call(
        '/api/admin/images/upload',
        'POST',
        form,
        ownerCookie
      );
      expect(uploadRes.status).toBe(201);
      return (await uploadRes.json()) as {
        url: string;
        objectKey: string;
      };
    };

    const uploadedSketch = await uploadAsset('site-sketch.png');
    const uploadedHazard = await uploadAsset('hazard-slope.png');
    const uploadedGallery = await uploadAsset('access-road.png');
    expect(uploadedSketch.objectKey).toContain('/site_survey/');
    expect(uploadedHazard.objectKey).not.toBe(uploadedSketch.objectKey);
    expect(uploadedGallery.objectKey).not.toBe(uploadedHazard.objectKey);

    // Orphan tracker recognizes distinct site_survey photo URLs across sketch, hazards, and gallery
    surveyState.siteSurveyData!.reports[0].siteSketchDataUrl = uploadedSketch.url;
    surveyState.siteSurveyData!.reports[0].hazards.push({
      id: 'haz-1',
      hazardTitle: 'Steep cut slope',
      category: 'Geotechnical / Slope',
      locationArea: 'West cut',
      severity: 'Critical',
      mitigationControl: 'Install shoring',
      remarks: 'Monitor after rain',
      photoDataUrl: uploadedHazard.url,
      photoName: 'hazard-slope.png',
    });
    surveyState.siteSurveyData!.reports[0].photos.push({
      id: 'pho-1',
      caption: 'Access road clearing',
      photoDataUrl: uploadedGallery.url,
      photoName: 'access-road.png',
    });
    const referencedKeys = extractMediaKeysFromProjectState(surveyState);
    expect(referencedKeys.has(uploadedSketch.objectKey)).toBe(true);
    expect(referencedKeys.has(uploadedHazard.objectKey)).toBe(true);
    expect(referencedKeys.has(uploadedGallery.objectKey)).toBe(true);

    // Safety Officer cannot list or fetch site_survey projects
    const safetyAdminList = await call(
      '/api/admin/projects',
      'GET',
      undefined,
      safetyCookie
    );
    expect(safetyAdminList.status).toBe(403);

    const safetyList = await call(
      '/api/admin/safety/projects',
      'GET',
      undefined,
      safetyCookie
    );
    expect(safetyList.status).toBe(200);
    const safetyListJson = (await safetyList.json()) as {
      projects: Array<{ id: string }>;
    };
    expect(
      safetyListJson.projects.some((p) => p.id === created.project.id)
    ).toBe(false);

    const safetyGetSurvey = await call(
      `/api/admin/safety/projects/${created.project.id}`,
      'GET',
      undefined,
      safetyCookie
    );
    expect(safetyGetSurvey.status).toBe(404);
  });
});
