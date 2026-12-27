import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BarChart3, ClipboardCheck, ClipboardList, Layers, Truck, Users } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { R2Bucket } from '../worker/cloudflareTypes';
import { createWorkerApp } from '../worker/index';
import type { Env } from '../worker/types';
import {
  selectMobileBottomNavItems,
  type MobileNavItemDescriptor,
} from '@/app/AdminWorkspace';
import { createSampleMast2Project } from '@/entities/project/mast2Baseline';
import {
  canAccess,
  canAccessAnyInventorySubTab,
  canAccessAnyManpowerSubTab,
  type AccessUser,
} from '@/shared/api/access';
import { ProjectStatusView } from '@/widgets/project-status/ProjectStatusView';
import { createTestD1 } from './helpers/d1';

async function setupScopedEnv() {
  const db = createTestD1();
  const app = createWorkerApp({ edgeCache: null });
  const env: Env = {
    DB: db,
    IMAGES_BUCKET: {
      list: async () => ({ objects: [], truncated: false }),
      delete: async () => {},
    } as unknown as R2Bucket,
    ADMIN_USERNAME: 'owner',
    ADMIN_PASSWORD: 'OwnerPassword123',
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
          'Content-Type': 'application/json',
        },
        ...(body && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
      },
      env
    );

  const login = async (username: string, password: string) => {
    const res = await call('/api/auth/login', 'POST', { username, password });
    expect(res.status).toBe(200);
    return res.headers.get('set-cookie')!.split(';')[0];
  };

  const owner = await login('owner', 'OwnerPassword123');
  const state = createSampleMast2Project();
  state.manpowerRoster = [
    {
      id: 'w1',
      name: 'Roberto Santos',
      category: 'civil_works',
      position: 'Steelman',
      dailyRatePhp: 950,
      active: true,
      employeeIdNo: 'GSL-101',
    },
  ];
  state.dailyLogs = [
    {
      id: 'log-1',
      date: '2026-12-20',
      dayNumber: 1,
      weather: 'Sunny',
      activitiesSummary: 'Confidential Engineer Log',
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 4,
      totalManHours: 32,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
    },
  ];

  const created = await call(
    '/api/admin/projects',
    'POST',
    { id: 'proj-scoped', state },
    owner
  );
  expect(created.status).toBe(201);

  return { call, login, owner, state };
}

describe('Granular module-scoped access accounts', () => {
  it('redacts unpermitted slices and rejects unauthorized scoped-save patches', async () => {
    const { call, login, owner } = await setupScopedEnv();

    // Hauling-only account
    const createHaulerRes = await call(
      '/api/admin/users',
      'POST',
      {
        username: 'hauling.clerk',
        displayName: 'Hauling Clerk',
        password: 'Password123',
        permissions: ['hauling', 'reports_hub'],
        projectIds: ['proj-scoped'],
      },
      owner
    );
    expect(createHaulerRes.status).toBe(201);
    const haulerCookie = await login('hauling.clerk', 'Password123');

    const stateRes = await call(
      '/api/admin/staff/projects/proj-scoped/state',
      'GET',
      undefined,
      haulerCookie
    );
    expect(stateRes.status).toBe(200);
    const rawText = await stateRes.text();
    const body = JSON.parse(rawText);
    expect(body.project.state.dailyLogs).toEqual([]);
    expect(body.project.state.equipmentTools).toBeUndefined();
    expect(body.project.state.civilAttendance).toBeUndefined();
    expect(rawText).not.toContain('Confidential Engineer Log');
    expect(rawText).not.toContain('950');

    // Attempt to overwrite equipmentTools -> 403
    const forbiddenSave = await call(
      '/api/admin/staff/projects/proj-scoped/scoped-save',
      'PUT',
      {
        expectedVersion: body.project.version,
        patch: {
          equipmentTools: [
            {
              id: 'eq-1',
              name: 'Hack Saw',
              category: 'hand_tools',
              unit: 'pcs',
              quantity: 1,
              status: 'operational',
            },
          ],
        },
      },
      haulerCookie
    );
    expect(forbiddenSave.status).toBe(403);

    // Allowed save to haulingLogs -> 200 and increments version
    const allowedSave = await call(
      '/api/admin/staff/projects/proj-scoped/scoped-save',
      'PUT',
      {
        expectedVersion: body.project.version,
        patch: {
          haulingLogs: [
            {
              id: 'hl-1',
              date: '2026-12-27',
              haulerName: 'Juan Hauler',
              tripNumber: 1,
              material: 'cement',
              itemLabel: 'Cement',
              unitLabel: 'bags',
              quantity: 3,
              kgPerUnit: 40,
              totalKg: 120,
              equivalentCuM: 0,
            },
          ],
        },
      },
      haulerCookie
    );
    expect(allowedSave.status).toBe(200);
    const allowedJson = (await allowedSave.json()) as { version: number };
    expect(allowedJson.version).toBe(body.project.version + 1);
  });

  it('allows manpower_roster without payroll while preserving existing wage rates on server', async () => {
    const { call, login, owner } = await setupScopedEnv();

    const createRosterRes = await call(
      '/api/admin/users',
      'POST',
      {
        username: 'id.admin',
        displayName: 'ID Card Clerk',
        password: 'Password123',
        permissions: ['manpower_roster'],
        projectIds: ['proj-scoped'],
      },
      owner
    );
    expect(createRosterRes.status).toBe(201);
    const rosterCookie = await login('id.admin', 'Password123');

    const getRes = await call(
      '/api/admin/staff/projects/proj-scoped/state',
      'GET',
      undefined,
      rosterCookie
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      project: {
        version: number;
        state: { manpowerRoster: Array<{ id: string; dailyRatePhp: number }> };
      };
    };
    // Sensitive dailyRatePhp redacted to 0
    expect(getJson.project.state.manpowerRoster[0].dailyRatePhp).toBe(0);

    // Update worker ID badge metadata; server preserves original ₱950 rate!
    const saveRes = await call(
      '/api/admin/staff/projects/proj-scoped/scoped-save',
      'PUT',
      {
        expectedVersion: getJson.project.version,
        patch: {
          manpowerRoster: [
            {
              id: 'w1',
              name: 'Roberto Santos',
              category: 'civil_works',
              position: 'Steelman',
              dailyRatePhp: 1,
              active: true,
              employeeIdNo: 'GSL-101-UPDATED',
              idExpirationDate: '2027-12-31',
            },
          ],
          manpowerIdConfig: {
            idPrefix: 'GSL-',
            defaultExpirationDate: '2027-12-31',
          },
        },
      },
      rosterCookie
    );
    expect(saveRes.status).toBe(200);

    // Confirm owner still sees original dailyRatePhp = 950 alongside updated ID info
    const ownerCheck = await call(
      '/api/admin/projects/proj-scoped',
      'GET',
      undefined,
      owner
    );
    expect(ownerCheck.status).toBe(200);
    const ownerProject = (await ownerCheck.json()) as {
      project: {
        state: {
          manpowerRoster: Array<{
            dailyRatePhp: number;
            employeeIdNo?: string;
            idExpirationDate?: string;
          }>;
        };
      };
    };
    expect(ownerProject.project.state.manpowerRoster[0].dailyRatePhp).toBe(950);
    expect(ownerProject.project.state.manpowerRoster[0].employeeIdNo).toBe(
      'GSL-101-UPDATED'
    );
  });

  it('supports owner account deletion via DELETE /api/admin/users/:id', async () => {
    const { call, login, owner } = await setupScopedEnv();

    const createRes = await call(
      '/api/admin/users',
      'POST',
      {
        username: 'temp.user',
        displayName: 'Temp User',
        password: 'Password123',
        permissions: ['equipment_inventory'],
        projectIds: ['proj-scoped'],
      },
      owner
    );
    expect(createRes.status).toBe(201);
    const { user } = (await createRes.json()) as { user: { id: string } };

    // Confirm login works before delete
    await login('temp.user', 'Password123');

    const delRes = await call(
      `/api/admin/users/${user.id}`,
      'DELETE',
      undefined,
      owner
    );
    expect(delRes.status).toBe(200);

    const loginAfter = await call('/api/auth/login', 'POST', {
      username: 'temp.user',
      password: 'Password123',
    });
    expect(loginAfter.status).toBe(401);
  });

  it('places permitted tabs directly on mobile bottom nav for limited-access accounts and wraps long Stage Breakdown lists cleanly', () => {
    const project = createSampleMast2Project();
    // Put 12 foundations into lean_concrete so the ID list wraps cleanly instead of overflowing
    for (let i = 1; i < project.foundations.length; i++) {
      project.foundations[i] = {
        ...project.foundations[i],
        status: 'lean_concrete',
      };
    }

    const statusHtml = renderToStaticMarkup(
      createElement(ProjectStatusView, { project })
    );
    expect(statusHtml).toContain('3. Lean Concrete Poured');
    expect(statusHtml).toContain('break-words');
    expect(statusHtml).toContain('I-C1, I-B1');

    const allTabs: MobileNavItemDescriptor[] = [
      { id: 'project_status', mobileShortLabel: 'Status', mobileTitle: 'Project Status', Icon: BarChart3 },
      { id: 'activity', mobileShortLabel: 'Plan', mobileTitle: '2D Activity', Icon: Layers },
      { id: 'inspection', mobileShortLabel: 'Inspect', mobileTitle: 'Inspection', Icon: ClipboardCheck },
      { id: 'hauling_inventory', mobileShortLabel: 'Hauling', mobileTitle: 'Hauling', Icon: Truck },
      { id: 'daily_logs', mobileShortLabel: 'Logs', mobileTitle: 'Daily Logs', Icon: ClipboardList },
      { id: 'manpower', mobileShortLabel: 'Crew', mobileTitle: 'Manpower', Icon: Users },
    ];

    // 1. Hauling + Manpower + Reports Hub user -> all 3 shown directly in bottom nav
    const limitedUser: AccessUser = {
      id: 'u-limited',
      username: 'limited.user',
      displayName: 'Limited User',
      role: 'staff',
      permissions: ['hauling', 'manpower_roster', 'reports_hub'],
      projectIds: ['proj-limited'],
      isActive: true,
    };
    const filteredForLimited = allTabs.filter((tab) =>
      tab.id === 'hauling_inventory'
        ? canAccessAnyInventorySubTab(limitedUser)
        : tab.id === 'manpower'
          ? canAccessAnyManpowerSubTab(limitedUser)
          : tab.id === 'reports'
            ? canAccess(limitedUser, 'reports_hub')
            : canAccess(limitedUser, tab.id)
    );
    const mobileLimited = selectMobileBottomNavItems({
      progressTabs: filteredForLimited,
      canSeeFiles: canAccess(limitedUser, 'files'),
      canSeeReportsHub: canAccess(limitedUser, 'reports_hub'),
      projectFilesCount: 0,
    });
    expect(mobileLimited.map((t) => t.id)).toEqual([
      'hauling_inventory',
      'manpower',
      'reports',
    ]);

    // 2. Full Super Admin keeps standard 4 direct tabs + More
    const mobileFull = selectMobileBottomNavItems({
      progressTabs: allTabs,
      canSeeFiles: true,
      canSeeReportsHub: true,
      projectFilesCount: 2,
    });
    expect(mobileFull.map((t) => t.id)).toEqual([
      'project_status',
      'activity',
      'daily_logs',
      'reports',
    ]);
  });
});
