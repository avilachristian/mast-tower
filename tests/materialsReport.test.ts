import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createCleanBaselineProject } from '../src/entities/project/mast2Baseline';
import { MaterialsReportSheet } from '../src/widgets/hauling/MaterialsReportSheet';
import { resolveReportDetails } from '../src/widgets/report/ReportLetterhead';
import {
  applySignoffOverridesToDetails,
  ReportSignoffOverrideProvider,
} from '../src/widgets/report/ReportSignoffOverrideContext';

describe('MaterialsReportSheet', () => {
  it('renders consolidated Central Source and Per-Foundation allocations seeded from Weekly Report with hauling weight summary', () => {
    const base = createCleanBaselineProject();
    const project = {
      ...base,
      projectType: 'foundation' as const,
      // Stale centralMaterials should be overridden by authoritative latest Weekly Report data
      centralMaterials: [
        {
          id: 'mat-cement',
          name: 'Stale Cement',
          category: 'foundation' as const,
          unit: 'bags',
          haulingMaterialKey: 'cement' as const,
          targetQty: 999,
          stockYardTotalQty: 999,
          onSiteOpeningQty: 0,
        },
      ],
      weeklyReports: [
        {
          id: 'wk-latest',
          weekNumber: 2,
          title: 'Week 2 Progress Report',
          weekStartDate: '2026-11-16',
          weekEndDate: '2026-11-21',
          activities: [],
          centralMaterialPool: [
            {
              id: 'wpool-cement',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 100,
              stockyardQty: 40,
              siteQty: 60,
              remarks: '40 kg/bag Portland cement',
              category: 'foundation' as const,
            },
            {
              id: 'wpool-sand',
              materialName: 'Washed Sand',
              unit: 'bags',
              estimatedRequiredQty: 72,
              stockyardQty: 0,
              siteQty: 72,
              category: 'foundation' as const,
            },
            {
              id: 'wpool-tower-sec',
              materialName: 'Modular Tower Section (3.0m)',
              unit: 'sec',
              estimatedRequiredQty: 41,
              stockyardQty: 41,
              siteQty: 0,
              category: 'vertical_mast' as const,
            },
          ],
          materialDeliveryItems: [
            {
              id: 'wmat-pf0-cement',
              foundationId: 'PF-0',
              sourceMaterialId: 'wpool-cement',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 50,
              stockyardQty: 10,
              siteQty: 40,
              remarks: 'First batch delivered',
            },
          ],
          documentationItems: [],
          createdAt: '2026-11-21T10:00:00.000Z',
          updatedAt: '2026-11-21T10:00:00.000Z',
        },
      ],
      haulingLogs: [
        {
          id: 'haul-1',
          date: '2026-11-16',
          haulerName: 'Mang Ben',
          tripNumber: 1,
          materialId: 'wpool-cement',
          itemLabel: 'Portland Cement',
          horsesUsed: 2,
          tripsCount: 1,
          material: 'cement' as const,
          unitLabel: 'bags',
          quantity: 30,
          kgPerUnit: 40,
          totalKg: 1200,
          equivalentCuM: 0,
          destinationFoundationId: 'STOCKPILE',
          weather: 'Sunny',
          remarks: '',
        },
        {
          id: 'haul-2',
          date: '2026-11-16',
          haulerName: 'Mang Ben',
          tripNumber: 2,
          materialId: 'wpool-sand',
          itemLabel: 'Washed Sand',
          horsesUsed: 2,
          tripsCount: 1,
          material: 'sand' as const,
          unitLabel: 'bags',
          quantity: 72,
          kgPerUnit: 40,
          totalKg: 2880,
          equivalentCuM: 2,
          destinationFoundationId: 'STOCKPILE',
          weather: 'Sunny',
          remarks: '',
        },
      ],
      dailyLogs: [],
    };

    const activeHtml = renderToStaticMarkup(
      createElement(MaterialsReportSheet, { project, phaseScope: 'active' })
    );

    expect(activeHtml).toContain('MATERIALS INVENTORY REPORT');
    expect(activeHtml).toContain('1. Central Sitewide Material Source');
    expect(activeHtml).toContain(
      '2. Per-Foundation Material Allocation &amp; Delivery Breakdown'
    );
    expect(activeHtml).toContain('Portland Cement');
    expect(activeHtml).toContain('Washed Sand');
    expect(activeHtml).toContain('PF-0');
    expect(activeHtml).toContain('80%');
    expect(activeHtml).toContain('4,080 kg');
    // Authoritative Weekly Report pool overrides stale centralMaterials
    expect(activeHtml).not.toContain('Stale Cement');
    // Vertical mast item omitted in active foundation phase
    expect(activeHtml).not.toContain('Modular Tower Section (3.0m)');

    const allHtml = renderToStaticMarkup(
      createElement(MaterialsReportSheet, { project, phaseScope: 'all' })
    );
    expect(allHtml).toContain('Modular Tower Section (3.0m)');
    expect(allHtml).toContain('All Project Materials');
  });

  it('renders empty state cleanly when unified materialsTracking has no items', () => {
    const base = createCleanBaselineProject();
    const emptyProject = {
      ...base,
      materialsTracking: { centralPool: [], foundationItems: [] },
      centralMaterials: [],
      weeklyReports: [],
      haulingLogs: [],
      dailyLogs: [],
    };

    const html = renderToStaticMarkup(
      createElement(MaterialsReportSheet, { project: emptyProject, phaseScope: 'active' })
    );

    expect(html).toContain('MATERIALS INVENTORY REPORT');
    expect(html).toContain('No central sitewide materials configured yet');
    expect(html).toContain('No per-foundation material allocations recorded');
  });

  it('omits Safety Officer signatory by default on MaterialsReportSheet and shows it when overridden on', () => {
    const base = createCleanBaselineProject();
    const project = {
      ...base,
      reportDetails: {
        ...base.reportDetails,
        preparedBy: 'Engr. Avila',
        safetyOfficerBy: 'Flordeliza Manjares',
        safetyOfficerSignatureUrl: 'data:image/png;base64,SOSIGMAT',
      },
    };

    const defaultHtml = renderToStaticMarkup(
      createElement(ReportSignoffOverrideProvider, {
        project,
        children: createElement(MaterialsReportSheet, { project }),
      })
    );
    expect(defaultHtml).not.toContain('Flordeliza Manjares');
    expect(defaultHtml).not.toContain('SOSIGMAT');

    const overriddenDetails = applySignoffOverridesToDetails(
      resolveReportDetails(project),
      { includeSafetyOfficer: true }
    );
    expect(overriddenDetails?.safetyOfficerBy).toBe('Flordeliza Manjares');
    expect(overriddenDetails?.safetyOfficerSignatureUrl).toBe('data:image/png;base64,SOSIGMAT');
  });
});
