import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  buildActivityLocationOptionsSet,
  DEFAULT_ACTIVITY_ROUTE_LOCATIONS,
  normalizeCustomActivityLocations,
} from '@/entities/project/activityLocations';
import { getGeneralConstructionLocationOptions } from '@/entities/project/generalConstruction';
import { getLidarLocationOptions } from '@/entities/project/lidarCalculations';
import type {
  FoundationRecord,
  GuyLayerRecord,
  TowerSectionRecord,
} from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';

const CUSTOM_SENTINEL = '__custom_location__';

export interface ActivityLocationSelectProps {
  value?: string;
  onChange: (nextLocation: string) => void;
  emptyLabel?: string;
  ariaLabel?: string;
  className?: string;
  foundations?: readonly FoundationRecord[];
  isVerticalMast?: boolean;
  isLidarProject?: boolean;
  lidarLocations?: ReadonlyArray<{ id: string; label?: string }>;
  verticalMastSections?: ReadonlyArray<TowerSectionRecord>;
  verticalMastGuyLayers?: ReadonlyArray<GuyLayerRecord>;
  customLocations?: readonly string[];
  extraPresets?: readonly string[];
}

/**
 * Shared location selector used across Daily Logs and Weekly Reports.
 * Always includes built-in Access Path & Hauling Path presets, saved project
 * custom locations, structural elements/foundations, and inline custom entry.
 */
export function ActivityLocationSelect({
  value = '',
  onChange,
  emptyLabel = 'Site Wide',
  ariaLabel = 'Activity location',
  className = '',
  foundations,
  isVerticalMast,
  isLidarProject,
  lidarLocations = [],
  verticalMastSections = [],
  verticalMastGuyLayers = [],
  customLocations,
  extraPresets = [],
}: ActivityLocationSelectProps) {
  const project = useProjectStore((s) => s.project);
  const addCustomActivityLocation = useProjectStore(
    (s) => s.addCustomActivityLocation
  );

  const [addingCustom, setAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState('');

  const resolvedFoundations = foundations ?? project.foundations;
  const resolvedIsVerticalMast =
    isVerticalMast ?? project.projectType === 'vertical_mast';
  const resolvedIsLidar = isLidarProject ?? project.projectType === 'lidar';
  const resolvedIsGeneralConstruction =
    project.projectType === 'general_construction';
  const resolvedLidarLocations = useMemo(
    () =>
      lidarLocations.length > 0
        ? lidarLocations
        : resolvedIsLidar
          ? getLidarLocationOptions(project)
          : [],
    [lidarLocations, resolvedIsLidar, project]
  );
  const resolvedGeneralLocations = useMemo(
    () =>
      resolvedIsGeneralConstruction
        ? getGeneralConstructionLocationOptions(project)
        : [],
    [resolvedIsGeneralConstruction, project]
  );
  const resolvedGuyLayers =
    verticalMastGuyLayers.length > 0
      ? verticalMastGuyLayers
      : project.verticalMast?.guyLayers ?? [];
  const resolvedSections =
    verticalMastSections.length > 0
      ? verticalMastSections
      : project.verticalMast?.sections ?? [];

  const rawCustomLocations = customLocations ?? project.customActivityLocations;
  const savedCustomLocations = useMemo(
    () =>
      normalizeCustomActivityLocations(rawCustomLocations, [
        ...extraPresets,
        ...resolvedFoundations.map((f) => f.id),
      ]),
    [rawCustomLocations, extraPresets, resolvedFoundations]
  );

  const dedupedExtraPresets = useMemo(
    () =>
      normalizeCustomActivityLocations(extraPresets, [
        ...resolvedFoundations.map((f) => f.id),
      ]),
    [extraPresets, resolvedFoundations]
  );

  const knownLocations = useMemo(
    () =>
      buildActivityLocationOptionsSet({
        foundations: resolvedFoundations,
        isVerticalMast: resolvedIsVerticalMast,
        isLidarProject: resolvedIsLidar,
        isGeneralConstruction: resolvedIsGeneralConstruction,
        lidarLocations: resolvedLidarLocations,
        generalConstructionLocations: resolvedGeneralLocations,
        verticalMastSections: resolvedSections,
        verticalMastGuyLayers: resolvedGuyLayers,
        customLocations: savedCustomLocations,
        extraPresets: dedupedExtraPresets,
      }),
    [
      resolvedFoundations,
      resolvedIsVerticalMast,
      resolvedIsLidar,
      resolvedIsGeneralConstruction,
      resolvedLidarLocations,
      resolvedGeneralLocations,
      resolvedSections,
      resolvedGuyLayers,
      savedCustomLocations,
      dedupedExtraPresets,
    ]
  );

  const commitCustomLocation = () => {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    addCustomActivityLocation(trimmed);
    onChange(trimmed);
    setCustomDraft('');
    setAddingCustom(false);
  };

  if (addingCustom) {
    return (
      <div className="flex items-center gap-1 min-w-[130px] w-full">
        <input
          type="text"
          autoFocus
          aria-label="New custom location name"
          value={customDraft}
          onChange={(e) => setCustomDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCustomLocation();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setAddingCustom(false);
              setCustomDraft('');
            }
          }}
          placeholder="Custom location..."
          className="flex-1 min-w-0 h-8 rounded-md border border-sky-400 bg-white px-2 text-[11px] font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
        <button
          type="button"
          onClick={commitCustomLocation}
          disabled={!customDraft.trim()}
          title="Save custom location"
          aria-label="Save custom location"
          className="h-8 w-7 inline-flex items-center justify-center rounded-md bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setAddingCustom(false);
            setCustomDraft('');
          }}
          title="Cancel"
          aria-label="Cancel custom location"
          className="h-8 w-7 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => {
        if (e.target.value === CUSTOM_SENTINEL) {
          setCustomDraft('');
          setAddingCustom(true);
          return;
        }
        onChange(e.target.value);
      }}
      className={className}
    >
      <option value="">{emptyLabel}</option>
      {value && !knownLocations.has(value) && (
        <option value={value}>{value}</option>
      )}
      <optgroup label="Paths & Corridors">
        {DEFAULT_ACTIVITY_ROUTE_LOCATIONS.map((loc) => (
          <option key={loc} value={loc}>
            {loc}
          </option>
        ))}
        {dedupedExtraPresets.map((loc) => (
          <option key={loc} value={loc}>
            {loc}
          </option>
        ))}
      </optgroup>
      {savedCustomLocations.length > 0 && (
        <optgroup label="Custom Saved Locations">
          {savedCustomLocations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </optgroup>
      )}
      {resolvedIsGeneralConstruction && resolvedGeneralLocations.length > 0 ? (
        <optgroup label="Work Packages">
          {resolvedGeneralLocations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.label}
            </option>
          ))}
        </optgroup>
      ) : resolvedIsLidar && resolvedLidarLocations.length > 0 ? (
        <optgroup label="PV LiDAR Station">
          {resolvedLidarLocations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.id}
            </option>
          ))}
        </optgroup>
      ) : resolvedIsVerticalMast ? (
        <>
          {resolvedGuyLayers.length > 0 && (
            <optgroup label="Guy Layers">
              {resolvedGuyLayers.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.id} (+{g.elevationM}m)
                </option>
              ))}
            </optgroup>
          )}
          {resolvedSections.length > 0 && (
            <optgroup label="Tower Sections">
              {resolvedSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} ({s.elevationFromM}–{s.elevationToM}m)
                </option>
              ))}
            </optgroup>
          )}
          {resolvedFoundations.length > 0 && (
            <optgroup label="Ground Anchors">
              {resolvedFoundations.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id}
                </option>
              ))}
            </optgroup>
          )}
        </>
      ) : (
        resolvedFoundations.length > 0 && (
          <optgroup label="Foundations">
            {resolvedFoundations.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id}
              </option>
            ))}
          </optgroup>
        )
      )}
      <option value={CUSTOM_SENTINEL}>+ Custom Location...</option>
    </select>
  );
}
