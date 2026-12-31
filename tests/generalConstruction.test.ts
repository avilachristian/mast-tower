import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { collectProjectActivityLocationSet } from '@/entities/project/activityLocations';
import { createDefaultDailyLogMaterials } from '@/entities/project/calculations';
import { buildClientShowcaseDto } from '@/entities/project/clientProjection';
import { toClientRenderProjectState } from '@/entities/project/clientRender';
import {
  appendScopePackToWorkPackages,
  computeGeneralConstructionMetrics,
  computeWorkPackageProgressPct,
  createCleanGeneralConstructionProject,
  createCustomWorkPackage,
} from '@/entities/project/generalConstruction';
import {
  buildPublicPortfolioResponse,
  filterPortfolioProjects,
  isPortfolioEligibleProjectType,
} from '@/entities/project/portfolio';
import {
  isProjectModuleEnabled,
  resolveProjectEnabledModules,
} from '@/entities/project/projectModules';
import { searchProject } from '@/shared/search/globalProjectSearch';
import { useProjectStore } from '@/shared/state/projectStore';
import { GanttScheduleView } from '@/widgets/general-construction/GanttScheduleView';
import { GeneralConstructionActivityView } from '@/widgets/general-construction/GeneralConstructionActivityView';
import { GeneralConstructionInspectionView } from '@/widgets/general-construction/GeneralConstructionInspectionView';
import { GeneralConstructionStatusView } from '@/widgets/general-construction/GeneralConstructionStatusView';
import { ProjectLauncherView } from '@/widgets/projects/ProjectLauncherView';
import { createWorkerApp } from '../worker/index';
import type { R2Bucket } from '../worker/cloudflareTypes';
import {
  applyScopedStatePatch,
  buildRedactedProjectState,
} from '../worker/scopedProjectState';
import type { AdminSessionUser, Env } from '../worker/types';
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

describe('General Construction & Composable Modular Workspace', () => {
  beforeEach(() => {
    useProjectStore.getState().resetCleanBaseline();
  });

  it('preserves legacy default modules and builds flexible Building & Custom templates', () => {
    // Legacy project without enabledModules keeps exact default modules (including hauling)
    const legacy = useProjectStore.getState().project;
    expect(isProjectModuleEnabled(legacy, 'hauling')).toBe(true);
    expect(isProjectModuleEnabled(legacy, 'inventory_materials')).toBe(true);
    expect(isProjectModuleEnabled(legacy, 'work_packages')).toBe(true);
    expect(isProjectModuleEnabled(legacy, 'gantt_schedule')).toBe(false);

    // Building starter defaults: inventory & gantt ON, hauling OFF by default
    const building = createCleanGeneralConstructionProject({
      template: 'building',
      projectName: '3-Storey Admin Building',
      includeStarterData: true,
    });
    expect(building.projectType).toBe('general_construction');
    expect(building.foundations).toEqual([]);
    expect(building.generalConstruction?.workPackages.length).toBeGreaterThan(0);
    expect(isProjectModuleEnabled(building, 'inventory_materials')).toBe(true);
    expect(isProjectModuleEnabled(building, 'gantt_schedule')).toBe(true);
    expect(isProjectModuleEnabled(building, 'hauling')).toBe(false);

    // Custom project with explicit minimal modules
    const custom = createCleanGeneralConstructionProject({
      template: 'custom',
      projectName: 'Custom Drainage & Paving',
      initialScopePacks: ['drainage_stormwater', 'road_access_paving'],
      enabledModules: ['work_packages', 'gantt_schedule', 'daily_logs', 'files'],
    });
    const customMods = resolveProjectEnabledModules(custom);
    expect(Array.from(customMods)).toEqual([
      'work_packages',
      'gantt_schedule',
      'daily_logs',
      'files',
    ]);
    expect(custom.generalConstruction?.appliedScopePacks).toEqual([
      'Drainage',
      'Roadwork',
    ]);
    expect(
      createDefaultDailyLogMaterials('general_construction').length
    ).toBeGreaterThan(0);
  });

  it('supports mixing scope packs (e.g. Drainage onto Building) and weighted status + quantity metrics', () => {
    const building = createCleanGeneralConstructionProject({
      template: 'building',
      projectName: 'Warehouse & Drainage',
    });
    const initialCount = building.generalConstruction!.workPackages.length;
    const withDrainage = appendScopePackToWorkPackages(
      building.generalConstruction!.workPackages,
      'drainage_stormwater',
      '2026-12-01'
    );
    expect(withDrainage.length).toBe(initialCount + 3);
    expect(withDrainage.some((w) => w.code === 'DRN-01')).toBe(true);

    const qtyPkg = createCustomWorkPackage({
      code: 'DRN-99',
      name: 'Storm Line Installation',
      plannedQty: 200,
      unit: 'lm',
      progressMode: 'quantity',
      weightPct: 20,
      startDate: '2026-12-01',
      targetDate: '2026-12-10',
    });
    qtyPkg.status = 'in_progress';
    qtyPkg.completedQty = 100;
    expect(computeWorkPackageProgressPct(qtyPkg)).toBe(50);

    const metrics = computeGeneralConstructionMetrics(
      {
        generalConstruction: {
          template: 'custom',
          appliedScopePacks: ['Drainage'],
          workPackages: [
            qtyPkg,
            {
              ...createCustomWorkPackage({
                code: 'BLD-99',
                name: 'Slab Pouring',
                weightPct: 20,
                startDate: '2026-12-01',
                targetDate: '2026-12-20',
              }),
              status: 'completed',
              completedQty: 1,
            },
          ],
        },
      },
      '2026-12-15'
    );
    expect(metrics.totalPackages).toBe(2);
    expect(metrics.completedPackages).toBe(1);
    expect(metrics.overduePackages).toBe(1);
    expect(metrics.overallProgressPct).toBe(75);
  });

  it('supports store CRUD, module toggling, activity locations, search, showcase DTO, and portfolio', () => {
    const projectId = useProjectStore.getState().createProject({
      projectType: 'general_construction',
      generalConstructionTemplate: 'building',
      projectName: 'GSL Office Annex',
      location: 'Makati City',
      scopeSummary: '2-Storey Office Building',
      initialScopePacks: ['building_core'],
      enabledModules: [
        'project_status',
        'work_packages',
        'gantt_schedule',
        'qa_inspection',
        'inventory_materials',
        'daily_logs',
        'manpower',
        'files',
        'reports_hub',
      ],
    });
    expect(projectId).toBeTruthy();

    // Add Drainage scope pack onto Building project
    const added = useProjectStore
      .getState()
      .addGeneralConstructionScopePack('drainage_stormwater');
    expect(added).toBe(3);

    // Toggle modules dynamically (add safety_osh, keep hauling off)
    useProjectStore
      .getState()
      .setProjectEnabledModules([
        'project_status',
        'work_packages',
        'gantt_schedule',
        'safety_osh',
        'inventory_materials',
        'daily_logs',
        'files',
      ]);
    const active = useProjectStore.getState().project;
    expect(isProjectModuleEnabled(active, 'safety_osh')).toBe(true);
    expect(isProjectModuleEnabled(active, 'hauling')).toBe(false);

    // Custom package CRUD & inspection
    const customId = useProjectStore.getState().addConstructionWorkPackage(
      createCustomWorkPackage({
        code: 'BLD-CUSTOM',
        name: 'Elevator Shaft Core',
        zoneOrLocation: 'Central Core',
      })
    );
    useProjectStore.getState().updateConstructionWorkPackage(customId, {
      status: 'in_progress',
      notes: 'Wall rebar ongoing',
    });
    useProjectStore.getState().addWorkPackageInspectionItem(customId, {
      description: 'Vertical plumbness check',
      planMeasurement: '±5 mm',
      status: 'Passed',
    });
    useProjectStore.getState().reorderConstructionWorkPackages([customId]);
    expect(
      useProjectStore.getState().project.generalConstruction?.workPackages[0].id
    ).toBe(customId);

    // Activity locations & search
    const locs = collectProjectActivityLocationSet(
      useProjectStore.getState().project
    );
    expect(locs.has('BLD-CUSTOM')).toBe(true);
    expect(locs.has('DRN-01')).toBe(true);

    const searchHits = searchProject(
      useProjectStore.getState().project,
      'Elevator Shaft'
    );
    expect(searchHits.some((h) => h.id === `wp-${customId}`)).toBe(true);

    // Client Showcase DTO & Portfolio
    expect(isPortfolioEligibleProjectType('general_construction')).toBe(true);
    const activeRec = useProjectStore
      .getState()
      .projects.find((p) => p.id === projectId)!;
    const dto = buildClientShowcaseDto({
      ...activeRec,
      clientSettings: {
        enabled: true,
        featured: true,
        phaseMode: 'general_construction',
        showPhotos: true,
        showReports: true,
      },
    });
    expect(dto.projectType).toBe('general_construction');
    expect(dto.generalConstructionSummary?.workPackages.length).toBeGreaterThan(0);
    expect(
      dto.generalConstructionSummary?.workPackages.find((w) => w.id === customId)
        ?.notes
    ).toBe('');

    const renderedShell = toClientRenderProjectState(dto);
    expect(renderedShell.generalConstruction?.workPackages.length).toBeGreaterThan(0);

    const portfolio = buildPublicPortfolioResponse([dto]);
    expect(portfolio.stats.generalConstructionCount).toBe(1);
    expect(
      filterPortfolioProjects(portfolio.projects, {
        discipline: 'general_construction',
        status: 'all',
        query: '',
      }).length
    ).toBe(1);

    // Render all new views cleanly
    expect(renderToStaticMarkup(createElement(GanttScheduleView))).toContain(
      'Gantt Chart Schedule'
    );
    expect(
      renderToStaticMarkup(createElement(GeneralConstructionStatusView))
    ).toContain('Weighted Overall Progress');
    expect(
      renderToStaticMarkup(createElement(GeneralConstructionActivityView))
    ).toContain('Work Packages');
    expect(
      renderToStaticMarkup(createElement(GeneralConstructionInspectionView))
    ).toContain('Work Packages');
    expect(
      renderToStaticMarkup(createElement(ProjectLauncherView, { onClose: () => {} }))
    ).toContain('Project Browser');

    useProjectStore.getState().deleteConstructionWorkPackage(customId);
  });

  it('persists general_construction projects in Worker API and respects scoped staff permissions', async () => {
    const db = createTestD1();
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: createMinimalR2(),
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'admin-password-123',
      ADMIN_DISPLAY_NAME: 'Site Engineer',
    };
    const app = createWorkerApp({ edgeCache: null });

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

    const gcState = createCleanGeneralConstructionProject({
      template: 'building',
      projectName: 'Commercial Plaza Bldg A',
      location: 'Cebu',
      initialScopePacks: ['building_core', 'drainage_stormwater'],
    });

    const saveRes = await app.request(
      'https://app.example/api/admin/projects',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'https://app.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: 'proj-gc-1',
          createdAt: '2026-12-31T00:00:00Z',
          updatedAt: '2026-12-31T00:00:00Z',
          state: gcState,
        }),
      },
      env
    );
    expect(saveRes.status).toBe(201);

    const getRes = await app.request(
      'https://app.example/api/admin/projects/proj-gc-1',
      { headers: { Cookie: cookie } },
      env
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as {
      project: { state: { projectType: string; generalConstruction?: { workPackages: unknown[] } } };
    };
    expect(fetched.project.state.projectType).toBe('general_construction');
    expect(
      fetched.project.state.generalConstruction?.workPackages.length
    ).toBeGreaterThan(6);

    // Scoped staff with 'activity' permission receives and can update generalConstruction
    const staffUser: AdminSessionUser = {
      id: 'staff-1',
      username: 'engineer',
      displayName: 'Field Eng',
      role: 'staff',
      permissions: ['activity'],
      projectIds: ['proj-gc-1'],
      isActive: true,
    };
    const sanitized = buildRedactedProjectState(gcState, staffUser);
    expect(sanitized.generalConstruction?.workPackages.length).toBeGreaterThan(0);

    const patched = applyScopedStatePatch(
      gcState,
      {
        generalConstruction: {
          ...gcState.generalConstruction!,
          scopeSummary: 'Updated Building Scope',
        },
      },
      staffUser
    );
    expect(patched.generalConstruction?.scopeSummary).toBe(
      'Updated Building Scope'
    );
  });
});
