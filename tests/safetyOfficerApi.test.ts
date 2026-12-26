import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { R2Bucket } from '../worker/cloudflareTypes';
import { createTestD1 } from './helpers/d1';
import { createWorkerApp } from '../worker/index';
import { createSampleMast2Project } from '../src/entities/project/mast2Baseline';
import { createCleanSafetyOfficerProject } from '../src/entities/project/safetyReports';
import type { Env } from '../worker/types';

// Minimal valid 1x1 PNG binary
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

async function setupSafetyTestEnv() {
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

  const login = async (username: string, password: string) => {
    const res = await call('/api/auth/login', 'POST', { username, password });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      authenticated: boolean;
      user: { id: string; username: string; displayName: string; role: string };
    };
    return {
      cookie: res.headers.get('set-cookie')!.split(';')[0],
      user: json.user,
    };
  };

  const owner = await login('owner', 'OwnerPassword123');
  const safety = await login('safety_lead', 'SafetyPassword123!');

  // Create a civil project as owner
  const civilState = createSampleMast2Project();
  const civilCreate = await call(
    '/api/admin/projects',
    'POST',
    { id: 'civil-1', state: civilState },
    owner.cookie
  );
  expect(civilCreate.status).toBe(201);

  // Create a staff account as owner
  const staffCreate = await call(
    '/api/admin/users',
    'POST',
    {
      username: 'field_staff',
      displayName: 'Field Staff',
      password: 'StaffPassword123',
      permissions: ['manpower_payroll'],
      projectIds: ['civil-1'],
    },
    owner.cookie
  );
  expect(staffCreate.status).toBe(201);
  const staff = await login('field_staff', 'StaffPassword123');

  return { db, app, env, call, login, owner, safety, staff };
}

describe('Safety Officer role, migration, CRUD, and RBAC isolation', () => {
  it('upgrades a pre-populated database with 0004_safety_officer_role.sql without dropping existing sessions', async () => {
    const { readdirSync } = await import('node:fs');
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON');
    const preMigrations = readdirSync(resolve('migrations'))
      .filter((f) => f.endsWith('.sql') && f < '0004_')
      .sort();
    for (const file of preMigrations) {
      sqlite.exec(readFileSync(resolve('migrations', file), 'utf8'));
    }

    const now = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT INTO projects (id, name, state_json, created_at, updated_at)
         VALUES ('p1', 'Proj 1', '{}', ?, ?)`
      )
      .run(now, now);
    sqlite
      .prepare(
        `INSERT INTO admin_users (id, username, display_name, password_hash, created_at, updated_at, role)
         VALUES ('u1', 'owner', 'Site Engineer', 'hash1', ?, ?, 'super_admin')`
      )
      .run(now, now);
    sqlite
      .prepare(
        `INSERT INTO admin_sessions (token_hash, user_id, expires_at, created_at)
         VALUES ('tokhash1', 'u1', ?, ?)`
      )
      .run(now, now);
    sqlite
      .prepare(
        `INSERT INTO admin_user_projects (user_id, project_id)
         VALUES ('u1', 'p1')`
      )
      .run();

    // Apply 0004 with foreign_keys enabled (matching production D1)
    sqlite.exec(
      readFileSync(resolve('migrations', '0004_safety_officer_role.sql'), 'utf8')
    );

    const fkErrors = sqlite.prepare('PRAGMA foreign_key_check').all();
    expect(fkErrors).toEqual([]);

    const existingSession = sqlite
      .prepare('SELECT token_hash, user_id FROM admin_sessions WHERE token_hash = ?')
      .get('tokhash1') as { token_hash: string; user_id: string } | undefined;
    expect(existingSession).toEqual({ token_hash: 'tokhash1', user_id: 'u1' });

    const existingAssign = sqlite
      .prepare('SELECT user_id, project_id FROM admin_user_projects WHERE user_id = ?')
      .get('u1') as { user_id: string; project_id: string } | undefined;
    expect(existingAssign).toEqual({ user_id: 'u1', project_id: 'p1' });

    // Confirm safety_officer role is now accepted by CHECK constraint
    sqlite
      .prepare(
        `INSERT INTO admin_users (id, username, display_name, password_hash, created_at, updated_at, role)
         VALUES ('u2', 'so1', 'Safety Officer', 'hash2', ?, ?, 'safety_officer')`
      )
      .run(now, now);
    const safetyRow = sqlite
      .prepare('SELECT role FROM admin_users WHERE id = ?')
      .get('u2') as { role: string };
    expect(safetyRow.role).toBe('safety_officer');
  });

  it('authenticates Safety Officer from env secrets and syncs password rotation cleanly', async () => {
    const { env, call, safety } = await setupSafetyTestEnv();
    expect(safety.user.role).toBe('safety_officer');
    expect(safety.user.username).toBe('safety_lead');
    expect(safety.user.displayName).toBe('Engr. Reyes (SO3)');

    // Session endpoint preserves safety_officer role
    const sessionRes = await call('/api/auth/me', 'GET', undefined, safety.cookie);
    expect(sessionRes.status).toBe(200);
    const sessionJson = (await sessionRes.json()) as {
      authenticated: boolean;
      user: { role: string };
    };
    expect(sessionJson.authenticated).toBe(true);
    expect(sessionJson.user.role).toBe('safety_officer');

    // Rotate secret password in env
    env.SAFETY_OFFICER_PASSWORD = 'RotatedSafetyPassword456!';
    const oldLogin = await call('/api/auth/login', 'POST', {
      username: 'safety_lead',
      password: 'SafetyPassword123!',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await call('/api/auth/login', 'POST', {
      username: 'safety_lead',
      password: 'RotatedSafetyPassword456!',
    });
    expect(newLogin.status).toBe(200);

    // Owner login remains untouched
    const ownerStillWorks = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    expect(ownerStillWorks.status).toBe(200);
  });

  it('supports full safety project CRUD, Project Info updates, optimistic locking, and safe image upload', async () => {
    const { call, safety } = await setupSafetyTestEnv();

    const safetyState = createCleanSafetyOfficerProject({
      projectName: 'Site B OSH Compliance',
      location: 'Cebu Tower Site',
      contractor: 'Apex Erectors',
    });

    // Create safety project
    const createRes = await call(
      '/api/admin/safety/projects',
      'POST',
      { id: 'osh-1', state: safetyState },
      safety.cookie
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      project: { id: string; state: { projectType: string }; version: number };
    };
    expect(created.project.id).toBe('osh-1');
    expect(created.project.state.projectType).toBe('safety_officer');
    expect(created.project.version).toBe(1);

    // List only returns safety_officer projects (never civil-1)
    const listRes = await call('/api/admin/safety/projects', 'GET', undefined, safety.cookie);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      projects: Array<{ id: string; state: { projectType: string } }>;
    };
    expect(listJson.projects.map((p) => p.id)).toEqual(['osh-1']);

    // Update Project Info + HIRAC data with expectedVersion
    const updatedState = {
      ...safetyState,
      reportDetails: {
        ...safetyState.reportDetails,
        projectName: 'Site B OSH Compliance Rev 2',
        safetyOfficerName: 'Engr. M. Reyes, SO3',
      },
    };
    const putRes = await call(
      '/api/admin/safety/projects/osh-1',
      'PUT',
      { state: updatedState, expectedVersion: 1 },
      safety.cookie
    );
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as {
      project: { version: number; state: { reportDetails: { safetyOfficerName: string } } };
    };
    expect(putJson.project.version).toBe(2);
    expect(putJson.project.state.reportDetails.safetyOfficerName).toBe(
      'Engr. M. Reyes, SO3'
    );

    // Stale expectedVersion triggers 409 conflict
    const staleRes = await call(
      '/api/admin/safety/projects/osh-1',
      'PUT',
      { state: updatedState, expectedVersion: 1 },
      safety.cookie
    );
    expect(staleRes.status).toBe(409);

    // Concurrent optimistic lock PUTs return one 200 and one 409
    const [raceA, raceB] = await Promise.all([
      call(
        '/api/admin/safety/projects/osh-1',
        'PUT',
        { state: { ...updatedState, location: 'Race A' }, expectedVersion: 2 },
        safety.cookie
      ),
      call(
        '/api/admin/safety/projects/osh-1',
        'PUT',
        { state: { ...updatedState, location: 'Race B' }, expectedVersion: 2 },
        safety.cookie
      ),
    ]);
    expect([raceA.status, raceB.status].sort()).toEqual([200, 409]);

    // Valid PNG upload via safety image endpoint succeeds
    const validForm = new FormData();
    validForm.append('projectId', 'osh-1');
    validForm.append('category', 'safety_report');
    validForm.append(
      'file',
      new File([PNG_1X1_BYTES], 'ppe-check.png', { type: 'image/png' })
    );
    const uploadRes = await call(
      '/api/admin/safety/images/upload',
      'POST',
      validForm,
      safety.cookie
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as { url: string; key: string };
    expect(uploadJson.url).toContain('/api/images/');

    // Non-image payload rejected with 415
    const invalidForm = new FormData();
    invalidForm.append('projectId', 'osh-1');
    invalidForm.append('category', 'safety_report');
    invalidForm.append(
      'file',
      new File([new TextEncoder().encode('<script>alert(1)</script>')], 'evil.png', {
        type: 'image/png',
      })
    );
    const badUpload = await call(
      '/api/admin/safety/images/upload',
      'POST',
      invalidForm,
      safety.cookie
    );
    expect(badUpload.status).toBe(415);

    // Delete safety project
    const delRes = await call(
      '/api/admin/safety/projects/osh-1',
      'DELETE',
      undefined,
      safety.cookie
    );
    expect(delRes.status).toBe(200);
  });

  it('enforces strict RBAC boundaries across safety_officer, staff, and super_admin', async () => {
    const { call, owner, safety, staff } = await setupSafetyTestEnv();

    // Safety Officer blocked from owner-only endpoints
    expect(
      (await call('/api/admin/projects', 'GET', undefined, safety.cookie)).status
    ).toBe(403);
    expect(
      (await call('/api/admin/users', 'GET', undefined, safety.cookie)).status
    ).toBe(403);
    expect(
      (await call('/api/admin/audit', 'GET', undefined, safety.cookie)).status
    ).toBe(403);

    // Safety Officer cannot read, mutate, delete, or upload to civil-1 via safety routes
    expect([403, 404]).toContain(
      (await call('/api/admin/safety/projects/civil-1', 'GET', undefined, safety.cookie))
        .status
    );
    expect([403, 404]).toContain(
      (
        await call(
          '/api/admin/safety/projects/civil-1',
          'DELETE',
          undefined,
          safety.cookie
        )
      ).status
    );
    expect(
      (
        await call(
          '/api/admin/safety/projects',
          'POST',
          { id: 'sneaky-civil', state: createSampleMast2Project() },
          safety.cookie
        )
      ).status
    ).toBe(400);

    const civilUploadForm = new FormData();
    civilUploadForm.append('projectId', 'civil-1');
    civilUploadForm.append('category', 'safety_report');
    civilUploadForm.append(
      'file',
      new File([PNG_1X1_BYTES], 'sneaky.png', { type: 'image/png' })
    );
    expect([403, 404]).toContain(
      (
        await call(
          '/api/admin/safety/images/upload',
          'POST',
          civilUploadForm,
          safety.cookie
        )
      ).status
    );

    // Staff blocked from safety routes
    expect(
      (await call('/api/admin/safety/projects', 'GET', undefined, staff.cookie)).status
    ).toBe(403);

    // Owner CAN create a safety_officer project via /api/admin/projects AND view via /api/admin/safety/projects
    const safetyState = createCleanSafetyOfficerProject({
      projectName: 'Owner Created OSH',
    });
    const ownerCreateSafety = await call(
      '/api/admin/projects',
      'POST',
      { id: 'osh-owner', state: safetyState },
      owner.cookie
    );
    expect(ownerCreateSafety.status).toBe(201);

    const ownerReadSafety = await call(
      '/api/admin/safety/projects/osh-owner',
      'GET',
      undefined,
      owner.cookie
    );
    expect(ownerReadSafety.status).toBe(200);

    // Env-managed safety_officer account is protected from staff-panel mutation/password reset
    const patchSafetyUser = await call(
      `/api/admin/users/${safety.user.id}`,
      'PATCH',
      { isActive: false },
      owner.cookie
    );
    expect(patchSafetyUser.status).toBe(403);

    const resetSafetyPw = await call(
      `/api/admin/users/${safety.user.id}/reset-password`,
      'POST',
      { password: 'AttemptedOverride999!' },
      owner.cookie
    );
    expect(resetSafetyPw.status).toBe(403);
  });

  it('works automatically on unmigrated Cloudflare D1 (0003-only schema without 0004), normalizes trailing newlines, revokes sessions on rotation, and blocks marker forgery', async () => {
    const db = createTestD1({ maxMigration: '0003_staff_access_and_audit.sql' });
    const { bucket } = createMemoryR2();
    const app = createWorkerApp({ edgeCache: null });
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: bucket,
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'OwnerPassword123',
      // Simulate accidental whitespace/trailing CRLF from pasting secrets in Cloudflare Dashboard
      SAFETY_OFFICER_USERNAME: '  Safety_Cloud  ',
      SAFETY_OFFICER_PASSWORD: 'CloudSafetyPass123!\r\n',
      SAFETY_OFFICER_DISPLAY_NAME: 'Engr. Cruz (SO2)',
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
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body !== undefined && method !== 'GET'
            ? { body: JSON.stringify(body) }
            : {}),
        },
        env
      );

    // 1. Safety Officer signs in immediately on 0003-only D1 (no 0004 migration!)
    const loginRes = await call('/api/auth/login', 'POST', {
      username: 'safety_cloud',
      password: 'CloudSafetyPass123!',
    });
    expect(loginRes.status).toBe(200);
    const loginJson = (await loginRes.json()) as {
      authenticated: boolean;
      user: {
        id: string;
        username: string;
        displayName: string;
        role: string;
        permissions: string[];
      };
    };
    expect(loginJson.authenticated).toBe(true);
    expect(loginJson.user.role).toBe('safety_officer');
    expect(loginJson.user.permissions).toEqual([]);
    const safetyCookie = loginRes.headers.get('set-cookie')!.split(';')[0];

    // 2. Session endpoint keeps role = safety_officer
    const meRes = await call('/api/auth/me', 'GET', undefined, safetyCookie);
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as {
      authenticated: boolean;
      user: { role: string };
    };
    expect(meJson.authenticated).toBe(true);
    expect(meJson.user.role).toBe('safety_officer');

    // 3. Full safety project creation works in compat mode
    const createSafety = await call(
      '/api/admin/safety/projects',
      'POST',
      {
        id: 'osh-compat-1',
        state: createCleanSafetyOfficerProject({
          projectName: 'Cloudflare Compat OSH',
        }),
      },
      safetyCookie
    );
    expect(createSafety.status).toBe(201);

    // 4. Strict RBAC in compat mode: blocked from owner AND staff routes
    expect(
      (await call('/api/admin/projects', 'GET', undefined, safetyCookie)).status
    ).toBe(403);
    expect(
      (await call('/api/admin/users', 'GET', undefined, safetyCookie)).status
    ).toBe(403);
    expect(
      (await call('/api/admin/staff/projects', 'GET', undefined, safetyCookie))
        .status
    ).toBe(403);

    // 5. Site Engineer sees compat status + Safety Officer role + cannot mutate or forge marker
    const ownerLogin = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    expect(ownerLogin.status).toBe(200);
    const ownerCookie = ownerLogin.headers.get('set-cookie')!.split(';')[0];

    const usersRes = await call('/api/admin/users', 'GET', undefined, ownerCookie);
    expect(usersRes.status).toBe(200);
    const usersJson = (await usersRes.json()) as {
      users: Array<{ id: string; username: string; role: string }>;
      safetyOfficerStatus: {
        configured: boolean;
        hasUsername: boolean;
        hasPassword: boolean;
        provisioned: boolean;
        schemaMode: string;
        usernameCollision: boolean;
      };
    };
    expect(usersJson.safetyOfficerStatus).toEqual({
      configured: true,
      hasUsername: true,
      hasPassword: true,
      provisioned: true,
      schemaMode: 'compat',
      usernameCollision: false,
    });
    expect(
      usersJson.users.find((u) => u.username === 'safety_cloud')?.role
    ).toBe('safety_officer');

    // Compat-mode safety_officer row is protected from staff PATCH & password reset
    expect(
      (
        await call(
          `/api/admin/users/${loginJson.user.id}`,
          'PATCH',
          { isActive: false },
          ownerCookie
        )
      ).status
    ).toBe(403);
    expect(
      (
        await call(
          `/api/admin/users/${loginJson.user.id}/reset-password`,
          'POST',
          { password: 'OverrideAttempt123!' },
          ownerCookie
        )
      ).status
    ).toBe(403);

    // Attempting to forge internal marker via staff creation is rejected (400)
    const forgeRes = await call(
      '/api/admin/users',
      'POST',
      {
        username: 'forged_so',
        displayName: 'Forged',
        password: 'StaffPassword123',
        permissions: ['__safety_officer__'],
        projectIds: [],
      },
      ownerCookie
    );
    expect(forgeRes.status).toBe(400);

    // 6. Password rotation revokes previous Safety Officer session and accepts new password
    env.SAFETY_OFFICER_PASSWORD = 'NewCloudSafetyPass999!';
    const rotatedLogin = await call('/api/auth/login', 'POST', {
      username: 'safety_cloud',
      password: 'NewCloudSafetyPass999!',
    });
    expect(rotatedLogin.status).toBe(200);

    // Previous session cookie is now invalidated
    const oldSessionCheck = await call('/api/auth/me', 'GET', undefined, safetyCookie);
    const oldSessionJson = (await oldSessionCheck.json()) as {
      authenticated: boolean;
    };
    expect(oldSessionJson.authenticated).toBe(false);
  });

  it('reports missing secrets and username collisions cleanly to Site Engineer without leaking secret values', async () => {
    const db = createTestD1({ maxMigration: '0003_staff_access_and_audit.sql' });
    const { bucket } = createMemoryR2();
    const app = createWorkerApp({ edgeCache: null });
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: bucket,
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'OwnerPassword123',
      // No SAFETY_OFFICER_* secrets bound yet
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
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body !== undefined && method !== 'GET'
            ? { body: JSON.stringify(body) }
            : {}),
        },
        env
      );

    const ownerLogin = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie')!.split(';')[0];

    const unconfiguredRes = await call(
      '/api/admin/users',
      'GET',
      undefined,
      ownerCookie
    );
    const unconfiguredJson = (await unconfiguredRes.json()) as {
      safetyOfficerStatus: {
        configured: boolean;
        hasUsername: boolean;
        hasPassword: boolean;
        provisioned: boolean;
        schemaMode: string;
        usernameCollision: boolean;
      };
    };
    expect(unconfiguredJson.safetyOfficerStatus).toEqual({
      configured: false,
      hasUsername: false,
      hasPassword: false,
      provisioned: false,
      schemaMode: 'unprovisioned',
      usernameCollision: false,
    });

    // Simulate username collision with Site Engineer username
    env.SAFETY_OFFICER_USERNAME = 'owner';
    env.SAFETY_OFFICER_PASSWORD = 'SecretPassword123!';
    const collisionRes = await call(
      '/api/admin/users',
      'GET',
      undefined,
      ownerCookie
    );
    const collisionText = await collisionRes.text();
    expect(collisionText).not.toContain('SecretPassword123!');
    const collisionJson = JSON.parse(collisionText) as {
      safetyOfficerStatus: { usernameCollision: boolean; configured: boolean };
    };
    expect(collisionJson.safetyOfficerStatus.configured).toBe(true);
    expect(collisionJson.safetyOfficerStatus.usernameCollision).toBe(true);
  });
});
