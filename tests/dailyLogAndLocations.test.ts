import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ACTIVITY_ROUTE_LOCATIONS,
  normalizeCustomActivityLocations,
} from '@/entities/project/activityLocations';
import { useProjectStore } from '@/shared/state/projectStore';
import { ActivityLocationSelect } from '@/shared/ui/ActivityLocationSelect';
import { DailyLogsView } from '@/widgets/daily-logs/DailyLogsView';

describe('Daily Logs cleanup, tabs, and saveable custom activity locations', () => {
  beforeEach(() => {
    useProjectStore.getState().resetCleanBaseline();
  });

  it('persists and deduplicates saveable custom activity locations alongside Access Path and Hauling Path', () => {
    expect(DEFAULT_ACTIVITY_ROUTE_LOCATIONS).toEqual([
      'Access Path',
      'Hauling Path',
    ]);

    const normalized = normalizeCustomActivityLocations([
      '  Staging Yard  ',
      'access path',
      'Ridge Helipad',
      'staging yard',
      '',
    ]);
    expect(normalized).toEqual(['Staging Yard', 'Ridge Helipad']);

    const store = useProjectStore.getState();
    store.addCustomActivityLocation('Main Access Gate');
    store.addCustomActivityLocation('Access Path'); // built-in preset ignored
    store.addCustomActivityLocation('main access gate'); // case-insensitive dedupe
    store.addCustomActivityLocation('Upper Stockyard');

    expect(useProjectStore.getState().project.customActivityLocations).toEqual([
      'Main Access Gate',
      'Upper Stockyard',
    ]);

    useProjectStore.getState().removeCustomActivityLocation('MAIN ACCESS GATE');
    expect(useProjectStore.getState().project.customActivityLocations).toEqual([
      'Upper Stockyard',
    ]);
  });

  it('renders DailyLogsView with unified tabs, without Material/Safety logs, and with route & custom locations', () => {
    useProjectStore.getState().addCustomActivityLocation('Lower Trail Crossing');
    const project = useProjectStore.getState().project;

    const html = renderToStaticMarkup(
      createElement(DailyLogsView, {
        project,
        foundations: project.foundations,
      })
    );

    // Unified tab controls (Input + Saved Logs)
    expect(html).toContain('+ Daily Log Input');
    expect(html).toContain('Saved Logs (0)');
    expect(html).not.toContain('xl:hidden flex items-center justify-between');

    // Materials On Site & Safety Log sections removed from Daily Log entry
    expect(html).not.toContain('Materials On Site');
    expect(html).not.toContain('Safety Log &amp; Inspection');
    expect(html).not.toContain('Copy Last Crew/Materials');

    // Location presets + saved custom location rendered in Daily Log activities
    expect(html).toContain('Access Path');
    expect(html).toContain('Hauling Path');
    expect(html).toContain('Lower Trail Crossing');
    expect(html).toContain('+ Custom Location...');
  });

  it('renders built-in path presets and saved custom locations in ActivityLocationSelect for weekly reports', () => {
    useProjectStore.getState().addCustomActivityLocation('Tower Access Spur');
    const updatedProject = useProjectStore.getState().project;

    const selectHtml = renderToStaticMarkup(
      createElement(ActivityLocationSelect, {
        value: 'Hauling Path',
        onChange: () => {},
        foundations: updatedProject.foundations,
        customLocations: updatedProject.customActivityLocations,
        emptyLabel: 'Site Wide',
      })
    );

    expect(selectHtml).toContain('Site Wide');
    expect(selectHtml).toContain('Access Path');
    expect(selectHtml).toContain('Hauling Path');
    expect(selectHtml).toContain('Tower Access Spur');
    expect(selectHtml).toContain('+ Custom Location...');
  });
});
