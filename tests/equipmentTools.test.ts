import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeEquipmentToolsSummary } from '@/entities/project/equipmentTools';
import { groupHaulingLogsByTrip } from '@/entities/project/haulingInventory';
import { createCleanBaselineProject } from '@/entities/project/mast2Baseline';
import { searchProject } from '@/shared/search/globalProjectSearch';
import { useProjectStore } from '@/shared/state/projectStore';
import { HaulingInventoryView } from '@/widgets/hauling/HaulingInventoryView';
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
});
