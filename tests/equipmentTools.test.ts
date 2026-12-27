import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeEquipmentToolsSummary } from '@/entities/project/equipmentTools';
import { groupHaulingLogsByTrip } from '@/entities/project/haulingInventory';
import { buildHaulingReportProjection } from '@/entities/project/haulingReport';
import { stepPayrollAnchorDate } from '@/entities/project/manpowerPayroll';
import { createCleanBaselineProject } from '@/entities/project/mast2Baseline';
import { searchProject } from '@/shared/search/globalProjectSearch';
import { useProjectStore } from '@/shared/state/projectStore';
import { EquipmentToolsReportSheet } from '@/widgets/hauling/EquipmentToolsReportSheet';
import { HaulingInventoryView } from '@/widgets/hauling/HaulingInventoryView';
import { HaulingReportSheet } from '@/widgets/hauling/HaulingReportSheet';
import { HaulingTripModal } from '@/widgets/hauling/HaulingTripModal';
import { HaulerPayrollPanel } from '@/widgets/manpower/HaulerPayrollPanel';
import { UnifiedMaterialsBoard } from '@/widgets/materials/UnifiedMaterialsBoard';

describe('Company equipment & tools inventory and hauling/materials separation', () => {
  beforeEach(() => {
    useProjectStore.getState().resetCleanBaseline();
  });

  it('tracks company equipment & tools via store actions, summary stats, and global search', () => {
    const store = useProjectStore.getState();

    const addedCount = store.addStandardEquipmentTools();
    expect(addedCount).toBeGreaterThanOrEqual(8);
    expect(store.addStandardEquipmentTools()).toBe(0);

    const mixerId = useProjectStore.getState().addEquipmentTool({
      name: 'Backup Portable Pump',
      category: 'heavy_equipment',
      serialNo: 'GSL-PUMP-02',
      unit: 'unit',
      quantity: 2,
      status: 'needs_repair',
      location: 'Stockyard',
      custodian: 'Foreman Alex',
      remarks: 'Impeller seal check due',
    });

    let items = useProjectStore.getState().project.equipmentTools ?? [];
    let summary = computeEquipmentToolsSummary(items);
    expect(summary.itemCount).toBe(addedCount + 1);
    expect(summary.attentionItems).toBe(1);

    useProjectStore.getState().updateEquipmentTool(mixerId, {
      status: 'operational',
      location: 'PF-0',
    });

    items = useProjectStore.getState().project.equipmentTools ?? [];
    summary = computeEquipmentToolsSummary(items);
    expect(summary.attentionItems).toBe(0);
    expect(summary.operationalItems).toBe(addedCount + 1);

    const searchResults = searchProject(useProjectStore.getState().project, 'Impeller');
    expect(
      searchResults.some(
        (r) =>
          r.id === `equipment-tool-${mixerId}` &&
          r.navigation.tab === 'hauling_inventory' &&
          r.navigation.haulingSubTab === 'equipment'
      )
    ).toBe(true);

    useProjectStore.getState().deleteEquipmentTool(mixerId);
    expect(
      (useProjectStore.getState().project.equipmentTools ?? []).some(
        (i) => i.id === mixerId
      )
    ).toBe(false);
  });

  it('separates Central Material Pool and Individual Foundation tabs cleanly without All Configured', () => {
    const base = createCleanBaselineProject();
    const html = renderToStaticMarkup(
      createElement(UnifiedMaterialsBoard, {
        foundations: base.foundations,
        pool: [
          {
            id: 'pool-cement',
            materialName: 'Portland Cement',
            unit: 'bags',
            estimatedRequiredQty: 120,
            stockyardQty: 40,
            siteQty: 80,
          },
        ],
        items: [],
        onChange: () => {},
      })
    );

    expect(html).toContain('Central Material Pool');
    expect(html).toContain('Individual Foundation Materials');
    expect(html).not.toContain('All Configured');
  });

  it('removes rate, credit blocks, and carried excess from Hauling & Inventory while keeping them on Hauler Payroll', () => {
    const base = createCleanBaselineProject();
    useProjectStore.getState().addHaulingTrip({
      date: '2026-12-27',
      haulerName: 'Juan Dela Cruz',
      tripNumber: 1,
      items: [
        {
          itemLabel: 'Portland Cement',
          material: 'cement',
          unitLabel: 'bags',
          quantity: 4,
          totalKg: 160,
        },
      ],
    });
    const trips = groupHaulingLogsByTrip(
      useProjectStore.getState().project.haulingLogs,
      'desc'
    );
    expect(trips).toHaveLength(1);
    expect(trips[0].haulerName).toBe('Juan Dela Cruz');
    expect(trips[0].totalKg).toBe(160);

    const haulingHtml = renderToStaticMarkup(
      createElement(HaulingInventoryView, { initialSubTab: 'hauling' })
    );
    expect(haulingHtml).toContain('Trips Logged');
    expect(haulingHtml).toContain('Total Weight Hauled');
    expect(haulingHtml).not.toContain('Carried Excess Pool');
    expect(haulingHtml).not.toContain('Hauler Credits Earned');
    expect(haulingHtml).not.toContain('Prior Excess');
    expect(haulingHtml).not.toContain('Edit Rate');

    const tripModalHtml = renderToStaticMarkup(
      createElement(HaulingTripModal, {
        open: true,
        project: useProjectStore.getState().project,
        editingTrip: trips[0],
        knownHaulers: ['Juan Dela Cruz'],
        onClose: () => {},
        onSave: () => {},
      })
    );
    expect(tripModalHtml).toContain('Trip Weight Summary');
    expect(tripModalHtml).not.toContain('Live Credit Preview');
    expect(tripModalHtml).not.toContain('Carried Excess');

    const equipHtml = renderToStaticMarkup(
      createElement(HaulingInventoryView, { initialSubTab: 'equipment' })
    );
    expect(equipHtml).toContain('Tracked Items');
    expect(equipHtml).toContain('Operational');

    const payrollHtml = renderToStaticMarkup(
      createElement(HaulerPayrollPanel, {
        project: {
          ...base,
          haulingLogs: useProjectStore.getState().project.haulingLogs,
        },
        roster: [],
        onPrintSheet: () => {},
      })
    );
    expect(payrollHtml).toContain('Individual Hauler Payroll');
    expect(payrollHtml).toContain('Edit Rate');
    expect(payrollHtml).toContain('Ending Excess');
    expect(payrollHtml).toContain('1,100 PHP / 120 kg');
  });

  it('keeps EquipmentToolsPanel snapshot stable when project.equipmentTools is undefined (guards React error #185)', () => {
    const baseline = createCleanBaselineProject();
    expect(baseline.equipmentTools).toBeUndefined();
    const firstRender = renderToStaticMarkup(
      createElement(HaulingInventoryView, { initialSubTab: 'equipment' })
    );
    const secondRender = renderToStaticMarkup(
      createElement(HaulingInventoryView, { initialSubTab: 'equipment' })
    );
    expect(firstRender).toBe(secondRender);
    expect(firstRender).toContain('No company equipment or tools tracked yet');
  });

  it('builds hauling report projections for daily, weekly, monthly, and all-time scopes without rates or excess', () => {
    const store = useProjectStore.getState();
    store.addHaulingTrip({
      date: '2026-06-10',
      haulerName: 'Juan Dela Cruz',
      tripNumber: 1,
      remarks: 'Morning haul',
      items: [
        {
          material: 'cement',
          itemLabel: 'Cement',
          unitLabel: 'bags',
          quantity: 3,
          totalKg: 120,
        },
        {
          material: 'main_bar_a',
          itemLabel: '16mm RSB',
          unitLabel: 'pcs',
          quantity: 4,
          totalKg: 38,
        },
      ],
    });
    store.addHaulingTrip({
      date: '2026-06-12',
      haulerName: 'Pedro Santos',
      tripNumber: 1,
      items: [
        {
          material: 'cement',
          itemLabel: 'Cement',
          unitLabel: 'bags',
          quantity: 2,
          totalKg: 80,
        },
      ],
    });
    store.addHaulingTrip({
      date: '2026-07-02',
      haulerName: 'Juan Dela Cruz',
      tripNumber: 1,
      items: [
        {
          material: 'gravel',
          itemLabel: 'Gravel',
          unitLabel: 'sacks',
          quantity: 5,
          totalKg: 125,
        },
      ],
    });

    const project = useProjectStore.getState().project;

    const daily = buildHaulingReportProjection(project, {
      periodType: 'daily',
      anchorDate: '2026-06-10',
    });
    expect(daily.tripCount).toBe(1);
    expect(daily.totalKg).toBe(158);
    expect(daily.byMaterial).toHaveLength(2);
    expect(daily.distinctHaulers).toEqual(['Juan Dela Cruz', 'Pedro Santos']);

    const weekly = buildHaulingReportProjection(project, {
      periodType: 'weekly',
      anchorDate: '2026-06-10',
    });
    expect(weekly.tripCount).toBe(2);
    expect(weekly.totalKg).toBe(238);
    expect(weekly.activeHaulersCount).toBe(2);

    const monthly = buildHaulingReportProjection(project, {
      periodType: 'monthly',
      anchorDate: '2026-06-10',
    });
    expect(monthly.tripCount).toBe(2);
    expect(monthly.totalKg).toBe(238);

    const overall = buildHaulingReportProjection(project, {
      periodType: 'overall',
    });
    expect(overall.tripCount).toBe(3);
    expect(overall.totalKg).toBe(363);

    const juanOnly = buildHaulingReportProjection(project, {
      periodType: 'overall',
      haulerFilter: 'Juan Dela Cruz',
    });
    expect(juanOnly.tripCount).toBe(2);
    expect(juanOnly.totalKg).toBe(283);

    expect(stepPayrollAnchorDate('daily', '2026-06-10', 1)).toBe('2026-06-11');
    expect(stepPayrollAnchorDate('weekly', '2026-06-10', -1)).toBe('2026-06-03');
    expect(stepPayrollAnchorDate('monthly', '2026-06-10', 1)).toBe('2026-07-01');

    const haulingSheetHtml = renderToStaticMarkup(
      createElement(HaulingReportSheet, {
        project,
        periodType: 'weekly',
        anchorDate: '2026-06-10',
      })
    );
    expect(haulingSheetHtml).toContain('MATERIAL HAULING LOG &amp; WEIGHT REPORT');
    expect(haulingSheetHtml).toContain('238 kg');
    expect(haulingSheetHtml).toContain('Juan Dela Cruz');
    expect(haulingSheetHtml).toContain('Pedro Santos');
    expect(haulingSheetHtml).toContain('Morning haul');
    expect(haulingSheetHtml).not.toContain('Credit');
    expect(haulingSheetHtml).not.toContain('Excess');
    expect(haulingSheetHtml).not.toContain('PHP');
    expect(haulingSheetHtml).not.toContain('₱');
  });

  it('renders printable EquipmentToolsReportSheet with category and status filters', () => {
    const store = useProjectStore.getState();
    store.addEquipmentTool({
      name: 'Portable Bar Cutter',
      category: 'power_tools',
      serialNo: 'GSL-CUT-01',
      unit: 'unit',
      quantity: 2,
      status: 'operational',
      location: 'Mast 2 Pad A',
      custodian: 'Foreman Alex',
      lastCheckedDate: '2026-06-10',
    });
    store.addEquipmentTool({
      name: 'Submersible Pump',
      category: 'heavy_equipment',
      serialNo: 'GSL-PUMP-09',
      unit: 'unit',
      quantity: 1,
      status: 'needs_repair',
      location: 'Yard',
      custodian: 'Warehouse',
      lastCheckedDate: '2026-06-11',
    });

    const project = useProjectStore.getState().project;
    const fullHtml = renderToStaticMarkup(
      createElement(EquipmentToolsReportSheet, { project })
    );
    expect(fullHtml).toContain('COMPANY EQUIPMENT &amp; TOOLS INVENTORY REPORT');
    expect(fullHtml).toContain('Portable Bar Cutter');
    expect(fullHtml).toContain('Submersible Pump');
    expect(fullHtml).toContain('Total (2 line items)');

    const filteredHtml = renderToStaticMarkup(
      createElement(EquipmentToolsReportSheet, {
        project,
        categoryFilter: 'heavy_equipment',
        statusFilter: 'needs_repair',
      })
    );
    expect(filteredHtml).not.toContain('Portable Bar Cutter');
    expect(filteredHtml).toContain('Submersible Pump');
    expect(filteredHtml).toContain('Total (1 line items)');
  });
});
