import { describe, expect, it } from 'vitest';
import {
  buildCentralizedDailyLogMaterials,
  computeHaulerCreditLedgers,
} from './haulingInventory';
import { createCleanBaselineProject } from './mast2Baseline';
import {
  applyMaterialsTrackingToLatestWeeklyReport,
  buildUnifiedHaulingMaterialOptions,
  resolveProjectMaterialsTracking,
  syncMaterialsTrackingFromSavedWeeklyReport,
} from './materialsTracking';
import type { MastProjectState, WeeklyProgressReportEntry } from './types';
import { createDefaultWeeklyReportDraft } from './weeklyReport';

function makeWeeklyReport(
  overrides: Partial<WeeklyProgressReportEntry> & {
    id: string;
    weekNumber: number;
  }
): WeeklyProgressReportEntry {
  return {
    title: `Week ${overrides.weekNumber} Progress Report`,
    weekStartDate: '2026-11-02',
    weekEndDate: '2026-11-07',
    activities: [],
    centralMaterialPool: [],
    materialDeliveryItems: [],
    documentationItems: [],
    createdAt: '2026-11-07T08:00:00.000Z',
    updatedAt: '2026-11-07T08:00:00.000Z',
    ...overrides,
  };
}

describe('Consolidated materialsTracking', () => {
  it('migrates from the latest Weekly Report over stale centralMaterials while preserving hauling options', () => {
    const base = createCleanBaselineProject();
    const project: MastProjectState = {
      ...base,
      centralMaterials: [
        {
          id: 'mat-cement',
          name: 'Portland Cement',
          category: 'foundation',
          unit: 'bags',
          haulingMaterialKey: 'cement',
          defaultKgPerUnit: 40,
          targetQty: 999, // Stale target
          stockYardTotalQty: 500, // Stale stockyard
          onSiteOpeningQty: 10,
        },
        {
          id: 'mat-custom-wire',
          name: 'Guy Grip',
          category: 'vertical_mast',
          unit: 'pcs',
          haulingMaterialKey: 'tower_accessory',
          defaultKgPerUnit: 2.5,
          targetQty: 20,
          stockYardTotalQty: 10,
        },
      ],
      weeklyReports: [
        makeWeeklyReport({
          id: 'wk-1',
          weekNumber: 1,
          weekStartDate: '2026-11-02',
          weekEndDate: '2026-11-07',
          centralMaterialPool: [
            {
              id: 'wpool-wk1-cement',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 100,
              stockyardQty: 80,
              siteQty: 20,
            },
          ],
        }),
        makeWeeklyReport({
          id: 'wk-2',
          weekNumber: 2,
          weekStartDate: '2026-11-09',
          weekEndDate: '2026-11-14',
          centralMaterialPool: [
            {
              id: 'wpool-wk2-cement',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 120,
              stockyardQty: 35,
              siteQty: 85,
            },
          ],
          materialDeliveryItems: [
            {
              id: 'wmat-pf0-cement',
              foundationId: 'PF-0',
              sourceMaterialId: 'wpool-wk2-cement',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 45,
              stockyardQty: 5,
              siteQty: 40,
            },
          ],
        }),
      ],
    };

    const resolved = resolveProjectMaterialsTracking(project);
    expect(resolved.seededFromWeeklyReportId).toBe('wk-2');
    expect(resolved.centralPool).toHaveLength(1);
    expect(resolved.centralPool[0].stockyardQty).toBe(35);
    expect(resolved.centralPool[0].siteQty).toBe(85);
    expect(resolved.centralPool[0].defaultKgPerUnit).toBe(40); // enriched hint
    expect(resolved.foundationItems).toHaveLength(1);
    expect(resolved.foundationItems[0].foundationId).toBe('PF-0');

    // Hauling options still expose unified pool first plus legacy/custom presets for payroll & trips
    const haulingOptions = buildUnifiedHaulingMaterialOptions(project);
    expect(haulingOptions[0].id).toBe('wpool-wk2-cement');
    expect(haulingOptions.some((o) => o.name === 'Guy Grip')).toBe(true);
  });

  it('bi-directionally syncs between Inventory and the latest Weekly Report while preserving older snapshots', () => {
    const base = createCleanBaselineProject();
    const initial: MastProjectState = {
      ...base,
      weeklyReports: [
        makeWeeklyReport({
          id: 'wk-1',
          weekNumber: 1,
          weekStartDate: '2026-11-02',
          weekEndDate: '2026-11-07',
          centralMaterialPool: [
            {
              id: 'wpool-1',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 100,
              stockyardQty: 70,
              siteQty: 30,
            },
          ],
        }),
        makeWeeklyReport({
          id: 'wk-2',
          weekNumber: 2,
          weekStartDate: '2026-11-09',
          weekEndDate: '2026-11-14',
          centralMaterialPool: [
            {
              id: 'wpool-2',
              materialName: 'Portland Cement',
              unit: 'bags',
              estimatedRequiredQty: 100,
              stockyardQty: 40,
              siteQty: 60,
            },
          ],
        }),
      ],
    };

    // 1. Edit from Inventory -> mirrors to wk-2 (latest) only, leaving wk-1 snapshot intact
    const afterInventoryEdit = applyMaterialsTrackingToLatestWeeklyReport(
      initial,
      {
        centralPool: [
          {
            id: 'wpool-2',
            materialName: 'Portland Cement',
            unit: 'bags',
            estimatedRequiredQty: 100,
            stockyardQty: 15,
            siteQty: 85,
          },
        ],
        foundationItems: [],
      }
    );

    expect(afterInventoryEdit.materialsTracking?.centralPool[0].siteQty).toBe(85);
    expect(
      afterInventoryEdit.weeklyReports?.find((r) => r.id === 'wk-2')
        ?.centralMaterialPool?.[0].siteQty
    ).toBe(85);
    expect(
      afterInventoryEdit.weeklyReports?.find((r) => r.id === 'wk-1')
        ?.centralMaterialPool?.[0].siteQty
    ).toBe(30);

    // 2. Editing an older report (wk-1) leaves live materialsTracking untouched
    const withEditedWk1: MastProjectState = {
      ...afterInventoryEdit,
      weeklyReports: afterInventoryEdit.weeklyReports!.map((r) =>
        r.id === 'wk-1'
          ? {
              ...r,
              centralMaterialPool: [
                {
                  id: 'wpool-1',
                  materialName: 'Portland Cement',
                  unit: 'bags',
                  estimatedRequiredQty: 100,
                  stockyardQty: 50,
                  siteQty: 50,
                },
              ],
            }
          : r
      ),
    };
    const afterOldSync = syncMaterialsTrackingFromSavedWeeklyReport(
      withEditedWk1,
      'wk-1'
    );
    expect(afterOldSync.materialsTracking?.centralPool[0].siteQty).toBe(85);

    // 3. New Weekly Report draft seeds directly from materialsTracking
    const wk3Draft = createDefaultWeeklyReportDraft(afterOldSync, '2026-11-16');
    expect(wk3Draft.centralMaterialPool?.[0].siteQty).toBe(85);
  });

  it('keeps hauling payroll independent from centralPool quantities and seeds Daily Logs from centralPool', () => {
    const base = createCleanBaselineProject();
    const project: MastProjectState = {
      ...base,
      materialsTracking: {
        centralPool: [
          {
            id: 'wpool-cement',
            materialName: 'Portland Cement',
            unit: 'bags',
            estimatedRequiredQty: 100,
            stockyardQty: 40,
            siteQty: 60,
            category: 'foundation',
            haulingMaterialKey: 'cement',
            defaultKgPerUnit: 40,
          },
        ],
        foundationItems: [],
      },
      haulingLogs: [
        {
          id: 'h-1',
          date: '2026-11-16',
          haulerName: 'Mang Ben',
          tripNumber: 1,
          materialId: 'wpool-cement',
          itemLabel: 'Portland Cement',
          horsesUsed: 1,
          tripsCount: 1,
          material: 'cement',
          unitLabel: 'bags',
          quantity: 3,
          kgPerUnit: 40,
          totalKg: 120,
          equivalentCuM: 0,
          destinationFoundationId: 'STOCKPILE',
          weather: 'Sunny',
          remarks: '',
        },
      ],
    };

    const options = buildUnifiedHaulingMaterialOptions(project);
    const ledgers = computeHaulerCreditLedgers(
      project.haulingLogs,
      [],
      options,
      { creditBlockKg: 120, ratePerBlockPhp: 1100 }
    );
    expect(ledgers.totalHauledKg).toBe(120);
    expect(ledgers.totalCredits).toBe(1);
    expect(ledgers.totalEarnedPhp).toBe(1100);
    // Stockyard & Site quantities remain manually controlled by Weekly Report / Inventory
    expect(project.materialsTracking!.centralPool[0].stockyardQty).toBe(40);
    expect(project.materialsTracking!.centralPool[0].siteQty).toBe(60);

    // Daily log rows seed from unified centralPool
    const dlRows = buildCentralizedDailyLogMaterials(
      project,
      null,
      '2026-11-16',
      (r) =>
        Math.max(
          0,
          (Number(r.onSiteQty) || 0) +
            (Number(r.deliveredQty) || 0) -
            (Number(r.usedTodayQty) || 0)
        )
    );
    expect(dlRows).toHaveLength(1);
    expect(dlRows[0].name).toBe('Portland Cement');
    expect(dlRows[0].onSiteQty).toBe(60);
    expect(dlRows[0].deliveredQty).toBe(3);
    expect(dlRows[0].remainingQty).toBe(63);
  });
});
