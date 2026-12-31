import type {
  FoundationRecord,
  GuyLayerRecord,
  MastProjectState,
  TowerSectionRecord,
} from './types';
import { getGeneralConstructionLocationOptions } from './generalConstruction';
import { getLidarLocationOptions } from './lidarCalculations';

export const DEFAULT_ACTIVITY_ROUTE_LOCATIONS = [
  'Access Path',
  'Hauling Path',
] as const;

const BUILT_IN_LOWER_SET = new Set<string>(
  DEFAULT_ACTIVITY_ROUTE_LOCATIONS.map((loc) => loc.toLowerCase())
);

/**
 * Normalizes and deduplicates saved custom activity locations case-insensitively,
 * excluding empty strings and built-in path presets.
 */
export function normalizeCustomActivityLocations(
  locations: readonly string[] | undefined,
  extraExcluded: readonly string[] = []
): string[] {
  if (!locations || locations.length === 0) return [];
  const seen = new Set<string>(BUILT_IN_LOWER_SET);
  for (const ex of extraExcluded) {
    const clean = ex.trim().toLowerCase();
    if (clean) seen.add(clean);
  }
  const result: string[] = [];
  for (const raw of locations) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function buildActivityLocationOptionsSet({
  foundations,
  isVerticalMast,
  isLidarProject,
  isGeneralConstruction,
  lidarLocations = [],
  generalConstructionLocations = [],
  verticalMastSections = [],
  verticalMastGuyLayers = [],
  customLocations = [],
  extraPresets = [],
}: {
  foundations?: readonly FoundationRecord[];
  isVerticalMast?: boolean;
  isLidarProject?: boolean;
  isGeneralConstruction?: boolean;
  lidarLocations?: ReadonlyArray<{ id: string; label?: string }>;
  generalConstructionLocations?: ReadonlyArray<{ id: string; label?: string }>;
  verticalMastSections?: ReadonlyArray<TowerSectionRecord>;
  verticalMastGuyLayers?: ReadonlyArray<GuyLayerRecord>;
  customLocations?: readonly string[];
  extraPresets?: readonly string[];
}): Set<string> {
  const known = new Set<string>(DEFAULT_ACTIVITY_ROUTE_LOCATIONS);
  for (const preset of extraPresets) {
    const trimmed = preset.trim();
    if (trimmed) known.add(trimmed);
  }
  for (const loc of normalizeCustomActivityLocations(customLocations)) {
    known.add(loc);
  }
  if (isGeneralConstruction) {
    for (const loc of generalConstructionLocations) {
      known.add(loc.id);
    }
  }
  if (isLidarProject) {
    for (const loc of lidarLocations) {
      known.add(loc.id);
    }
  }
  if (isVerticalMast) {
    for (const g of verticalMastGuyLayers) {
      known.add(g.id);
    }
    for (const s of verticalMastSections) {
      known.add(s.id);
    }
  }
  for (const f of foundations ?? []) {
    known.add(f.id);
  }
  return known;
}

export function collectProjectActivityLocationSet(
  project: Pick<
    MastProjectState,
    | 'projectType'
    | 'foundations'
    | 'verticalMast'
    | 'lidar'
    | 'generalConstruction'
    | 'customActivityLocations'
  >
): Set<string> {
  const isLidarProject = project.projectType === 'lidar';
  const isGeneralConstruction = project.projectType === 'general_construction';
  const lidarLocations = isLidarProject ? getLidarLocationOptions(project) : [];
  const generalConstructionLocations = isGeneralConstruction
    ? getGeneralConstructionLocationOptions(project)
    : [];
  return buildActivityLocationOptionsSet({
    foundations: project.foundations,
    isVerticalMast: project.projectType === 'vertical_mast',
    isLidarProject,
    isGeneralConstruction,
    lidarLocations,
    generalConstructionLocations,
    verticalMastGuyLayers: project.verticalMast?.guyLayers,
    verticalMastSections: project.verticalMast?.sections,
    customLocations: project.customActivityLocations,
  });
}
