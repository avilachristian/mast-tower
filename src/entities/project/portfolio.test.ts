import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicPortfolioResponse,
  filterPortfolioProjects,
  isPortfolioEligibleProjectType,
  sanitizeFirmPortfolioSettings,
} from './portfolio.ts';
import { resolveClientShowcaseSettings } from './clientProjection.ts';
import type { ClientProjectShowcaseDto, SavedProjectRecord } from './types.ts';

function makeDto(
  overrides: Partial<ClientProjectShowcaseDto> & { id: string }
): ClientProjectShowcaseDto {
  return {
    id: overrides.id,
    slug: overrides.slug ?? overrides.id,
    featured: overrides.featured ?? false,
    updatedAt: overrides.updatedAt ?? '2026-12-20T00:00:00Z',
    lastUpdated: overrides.lastUpdated ?? '2026-12-20',
    projectName: overrides.projectName ?? 'Sample Mast Project',
    location: overrides.location ?? 'Bukidnon Ridge',
    clientName: overrides.clientName ?? 'Wind Energy Corp',
    contractor: overrides.contractor ?? 'GSL Utility Builders',
    referenceNo: overrides.referenceNo ?? 'REF-001',
    towerHeightM: overrides.towerHeightM ?? 120,
    projectType: overrides.projectType ?? 'foundation',
    settings: {
      enabled: true,
      featured: overrides.featured ?? false,
      phaseMode: 'foundation',
      showPhotos: true,
      showReports: true,
      show3DModel: true,
      ...overrides.settings,
    },
    foundations: overrides.foundations ?? [
      {
        id: 'PF-0',
        code: 'PF-0',
        name: 'Principal',
        type: 'principal',
        sector: 'CENTER',
        radiusM: 0,
        angleDeg: 0,
        xM: 0,
        zM: 0,
        status: 'completed',
      },
    ],
    verticalMastSummary: overrides.verticalMastSummary,
    lidarSummary: overrides.lidarSummary,
    highlights: overrides.highlights ?? [],
    logos: overrides.logos,
  };
}

describe('Firm Portfolio pure logic', () => {
  it('excludes safety_officer and site_survey from eligible portfolio types', () => {
    assert.equal(isPortfolioEligibleProjectType('foundation'), true);
    assert.equal(isPortfolioEligibleProjectType('vertical_mast'), true);
    assert.equal(isPortfolioEligibleProjectType('lidar'), true);
    assert.equal(isPortfolioEligibleProjectType('safety_officer'), false);
    assert.equal(isPortfolioEligibleProjectType('site_survey'), false);
  });

  it('orders projects by explicit projectOrder, computes aggregate stats, and resolves cover photos', () => {
    const mastDone = makeDto({
      id: 'mast-1',
      projectName: 'Mt. Kitanglad 120m Mast',
      towerHeightM: 120,
      featured: true,
      highlights: [
        {
          id: 'h1',
          date: '2026-12-18',
          dayNumber: 12,
          weather: 'Sunny',
          preparedBy: 'Engr. A',
          totalWorkers: 8,
          foundationsWorked: ['PF-0'],
          activitiesSummary: 'Completed pour',
          safetyLogs: [],
          equipment: [],
          delays: [],
          photos: [
            { id: 'p1', url: '/api/media/mast-1/daily_log/pic1.jpg', description: 'Ridge mast' },
          ],
        },
      ],
    });

    const lidarActive = makeDto({
      id: 'lidar-1',
      projectName: 'Ilocos PV LiDAR Station',
      projectType: 'lidar',
      towerHeightM: 0,
      settings: {
        enabled: true,
        featured: false,
        phaseMode: 'lidar',
        showPhotos: true,
        showReports: true,
        coverPhotoUrl: '/api/media/lidar-1/custom/cover.jpg',
        portfolioSummary: 'Autonomous solar-powered wind measurement station.',
      },
      foundations: [],
      lidarSummary: {
        footings: [
          { id: 'f1', code: 'F1', name: 'Footing 1', status: 'completed', notes: '' } as never,
          { id: 'f2', code: 'F2', name: 'Footing 2', status: 'not_started', notes: '' } as never,
        ],
        subsystems: [
          { id: 's1', code: 'S1', name: 'PV Array', status: 'erected_mounted', notes: '' } as never,
        ],
      },
    });

    const privateSafety = makeDto({
      id: 'safety-secret',
      projectType: 'safety_officer',
    });

    const res = buildPublicPortfolioResponse(
      [mastDone, lidarActive, privateSafety],
      {
        firmName: 'GSL Utility Builders',
        projectOrder: ['lidar-1', 'mast-1'],
      }
    );

    assert.equal(res.projects.length, 2);
    assert.equal(res.projects[0].id, 'lidar-1');
    assert.equal(res.projects[1].id, 'mast-1');
    assert.equal(res.spotlightId, 'mast-1');
    assert.equal(res.projects[0].coverPhotoUrl, '/api/media/lidar-1/custom/cover.jpg');
    assert.equal(res.projects[1].coverPhotoUrl, '/api/media/mast-1/daily_log/pic1.jpg');
    assert.equal(res.stats.totalProjects, 2);
    assert.equal(res.stats.completedProjects, 1);
    assert.equal(res.stats.inProgressProjects, 1);
    assert.equal(res.stats.totalTowerHeightM, 120);
    assert.equal(res.stats.lidarStationCount, 1);
    assert.equal(res.stats.totalDailyLogs, 1);
    assert.equal(res.stats.totalFieldPhotos, 1);
  });

  it('sanitizes unsafe URLs in FirmPortfolioSettings', () => {
    const clean = sanitizeFirmPortfolioSettings({
      firmName: 'Apex Engineering',
      logoUrl: 'javascript:alert(1)',
      heroImageUrl: '/api/media/firm/hero.jpg',
      websiteUrl: 'javascript:alert(2)',
      projectOrder: ['a', 'a', 'b'],
    });
    assert.equal(clean.logoUrl, undefined);
    assert.equal(clean.heroImageUrl, '/api/media/firm/hero.jpg');
    assert.equal(clean.websiteUrl, undefined);
    assert.deepEqual(clean.projectOrder, ['a', 'b']);

    const withDomain = sanitizeFirmPortfolioSettings({
      websiteUrl: 'gslbuilders.ph',
    });
    assert.equal(withDomain.websiteUrl, 'https://gslbuilders.ph');
  });

  it('filters portfolio projects cleanly by discipline, status, and search query', () => {
    const res = buildPublicPortfolioResponse([
      makeDto({
        id: 'm1',
        projectName: 'Camiguin Met Mast',
        location: 'Camiguin',
        projectType: 'foundation',
      }),
      makeDto({
        id: 'l1',
        projectName: 'Bohol LiDAR',
        location: 'Bohol',
        projectType: 'lidar',
        settings: {
          enabled: true,
          featured: false,
          phaseMode: 'lidar',
          showPhotos: true,
          showReports: true,
        },
        lidarSummary: {
          footings: [{ id: 'f1', code: 'F1', name: 'F1', status: 'not_started', notes: '' } as never],
          subsystems: [],
        },
      }),
    ]);

    assert.equal(
      filterPortfolioProjects(res.projects, { discipline: 'lidar', status: 'all', query: '' }).length,
      1
    );
    assert.equal(
      filterPortfolioProjects(res.projects, { discipline: 'all', status: 'completed', query: '' }).length,
      1
    );
    assert.equal(
      filterPortfolioProjects(res.projects, { discipline: 'all', status: 'all', query: 'camiguin' }).length,
      1
    );
  });

  it('sanitizes showcaseGallery and presentation fields in resolveClientShowcaseSettings', () => {
    const record = {
      id: 'proj-pres-1',
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
      state: {
        projectName: 'Mt. Apo 120m Mast',
        projectType: 'foundation',
      },
      clientSettings: {
        enabled: true,
        featured: false,
        phaseMode: 'both',
        showPhotos: true,
        showReports: false,
        showcaseGallery: [
          { id: 'g1', url: '/api/images/proj-pres-1/portfolio/a.jpg', caption: '  Tower assembly  ' },
          { id: 'g2', url: '/api/images/proj-pres-1/portfolio/a.jpg', caption: 'Duplicate URL' },
          { id: 'g3', url: 'javascript:alert(1)', caption: 'Unsafe URL' },
          { id: 'g4', url: '/api/images/proj-pres-1/daily_log/b.jpg', caption: '' },
        ],
        presentation: {
          subtitle: '  120m Guyed Meteorological Mast  ',
          overview: '  Full civil and vertical erection delivery. ',
          scopeOfWork: '  Foundations and guy tensioning. ',
          projectTimeline: ' Q4 2026 ',
          siteConditions: '  1,600m ASL Ridge ',
          engineeringNotes: '  ',
          highlights: ['  Zero LTI  ', '', '  13 Pads Completed '],
          keySpecs: [
            { label: ' Concrete Grade ', value: ' 28 MPa ' },
            { label: 'Incomplete', value: '   ' },
          ],
        },
      },
    } as unknown as SavedProjectRecord;

    const resolved = resolveClientShowcaseSettings(record);
    assert.equal(resolved.showcaseGallery?.length, 2);
    assert.equal(resolved.showcaseGallery?.[0].caption, 'Tower assembly');
    assert.equal(resolved.showcaseGallery?.[1].url, '/api/images/proj-pres-1/daily_log/b.jpg');
    assert.equal(resolved.presentation?.subtitle, '120m Guyed Meteorological Mast');
    assert.equal(resolved.presentation?.engineeringNotes, undefined);
    assert.deepEqual(resolved.presentation?.highlights, ['Zero LTI', '13 Pads Completed']);
    assert.deepEqual(resolved.presentation?.keySpecs, [
      { label: 'Concrete Grade', value: '28 MPa' },
    ]);
  });

  it('prefers coverPhotoUrl then first showcaseGallery photo and counts curated gallery items', () => {
    const curatedProject = makeDto({
      id: 'curated-1',
      projectName: 'Leyte Ridge Mast',
      settings: {
        enabled: true,
        featured: false,
        phaseMode: 'both',
        showPhotos: true,
        showReports: false,
        showcaseGallery: [
          { id: 'sg-1', url: '/api/images/curated-1/portfolio/first.jpg', caption: 'Lead view' },
          { id: 'sg-2', url: '/api/images/curated-1/daily_log/second.jpg', caption: 'Anchors' },
        ],
        presentation: {
          subtitle: 'High-altitude lattice mast installation',
        },
      },
    });

    const res = buildPublicPortfolioResponse([curatedProject]);
    assert.equal(res.projects[0].coverPhotoUrl, '/api/images/curated-1/portfolio/first.jpg');
    assert.equal(res.projects[0].photoCount, 2);
    assert.equal(res.projects[0].summary, 'High-altitude lattice mast installation');
  });
});
