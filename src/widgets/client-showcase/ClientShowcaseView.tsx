import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Expand,
  Lock,
  RefreshCw,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildOverallProjectStatusReportData,
  formatDateWithWeekday,
} from '@/entities/project/calculations';
import { toClientRenderProjectState } from '@/entities/project/clientRender';
import { STATUS_META } from '@/entities/project/mast2Baseline';
import { sanitizeSafePublicMediaUrl } from '@/entities/project/portfolio';
import type {
  ClientProjectShowcaseDto,
  PublicProjectSummary,
} from '@/entities/project/types';
import {
  ANCHOR_GUY_STAGE_META,
  GUY_LAYER_STATUS_META,
  TOWER_SECTION_STATUS_META,
} from '@/entities/project/verticalMastBaseline';
import { buildVerticalMastOverviewData } from '@/entities/project/verticalMastCalculations';
import {
  computeGeneralConstructionMetrics,
  computeWorkPackageProgressPct,
  WORK_PACKAGE_STATUS_META,
} from '@/entities/project/generalConstruction';
import { buildLidarOverviewData } from '@/entities/project/lidarCalculations';
import { LIDAR_SUBSYSTEM_STATUS_META } from '@/entities/project/lidarBaseline';
import { apiClient, ApiError } from '@/shared/api/client';
import { resolveReportLogos } from '@/shared/assets/defaultLogos';
import { navigateTo } from '@/shared/lib/router';
import type {
  LidarSelectionTarget,
  MastSelectionTarget,
} from '@/shared/state/uiStore';
import { idbGet, idbSet } from '@/shared/storage/indexedDb';
import { GroundAnchorPlan2D } from '@/widgets/layout-plan/GroundAnchorPlan2D';
import { VerticalMastElevation2D } from '@/widgets/mast-tower/VerticalMastElevation2D';
import { LidarPlan2D } from '@/widgets/lidar/LidarPlan2D';
import type { Tower3DSelectionTarget } from './tower3dGeometry';

const LazyMastTower3DShowcase = lazy(() =>
  import('./MastTower3DShowcase').then((m) => ({
    default: m.MastTower3DShowcase,
  }))
);

const CLIENT_SHOWCASE_CACHE_KEY = 'mast2-client-showcase-cache-v1';
const SILENT_REFRESH_MIN_INTERVAL_MS = 120_000;

interface CachedShowcaseSnapshot {
  updatedAt: string;
  projects: ClientProjectShowcaseDto[];
  availableProjects?: PublicProjectSummary[];
}

interface LightboxPhotoItem {
  id: string;
  url: string;
  caption: string;
}

function getClientSectionStatusLabel(
  status: keyof typeof TOWER_SECTION_STATUS_META
): {
  label: string;
  pct: number;
  bgClass: string;
  textClass: string;
  color: string;
} {
  if (status === 'plumbed_verified') {
    return {
      label: 'Erected & Verified',
      pct: 100,
      bgClass: 'bg-emerald-50 border-emerald-300',
      textClass: 'text-emerald-800',
      color: '#10b981',
    };
  }
  const meta = TOWER_SECTION_STATUS_META[status];
  if (status === 'not_started') {
    return {
      label: 'Scheduled',
      pct: meta.pct,
      bgClass: meta.bgClass,
      textClass: meta.textClass,
      color: meta.color,
    };
  }
  return {
    label: 'In Progress',
    pct: meta.pct,
    bgClass: meta.bgClass,
    textClass: meta.textClass,
    color: meta.color,
  };
}

function PresentationSchematicFallback({
  isLidar,
  towerHeightM,
  projectName,
}: {
  isLidar: boolean;
  towerHeightM: number;
  projectName: string;
}) {
  return (
    <div
      className="w-full h-full min-h-[280px] bg-stone-100 flex flex-col items-center justify-center p-8 text-neutral-700 select-none"
      role="img"
      aria-label={`${projectName} architectural schematic`}
    >
      <svg
        viewBox="0 0 360 210"
        className="w-full max-w-[300px] h-auto text-neutral-800"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g stroke="#D6D3D1" strokeWidth="0.75">
          <line x1="20" y1="180" x2="340" y2="180" />
          <line x1="20" y1="140" x2="340" y2="140" strokeDasharray="3 3" />
          <line x1="20" y1="100" x2="340" y2="100" strokeDasharray="3 3" />
          <line x1="20" y1="60" x2="340" y2="60" strokeDasharray="3 3" />
        </g>

        {isLidar ? (
          <g stroke="currentColor" strokeWidth="1.5">
            <rect
              x="95"
              y="128"
              width="170"
              height="52"
              fill="#FFFFFF"
              stroke="#171717"
            />
            <line x1="125" y1="128" x2="125" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="155" y1="128" x2="155" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="205" y1="128" x2="205" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="235" y1="128" x2="235" y2="180" stroke="#737373" strokeWidth="1" />
            <polygon
              points="118,128 168,94 218,94 168,128"
              fill="#E7E5E4"
              stroke="#171717"
            />
            <line x1="143" y1="111" x2="193" y2="111" stroke="#525252" strokeWidth="1" />
            <line x1="226" y1="128" x2="226" y2="66" stroke="#171717" strokeWidth="2.5" />
            <rect x="216" y="54" width="20" height="14" fill="#171717" />
            <line x1="226" y1="54" x2="204" y2="22" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
            <line x1="226" y1="54" x2="226" y2="18" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
            <line x1="226" y1="54" x2="248" y2="22" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
          </g>
        ) : (
          <g stroke="currentColor">
            <rect x="164" y="172" width="32" height="8" fill="#171717" />
            <rect x="46" y="175" width="12" height="5" fill="#525252" />
            <rect x="94" y="175" width="12" height="5" fill="#525252" />
            <rect x="254" y="175" width="12" height="5" fill="#525252" />
            <rect x="302" y="175" width="12" height="5" fill="#525252" />
            <line x1="175" y1="24" x2="175" y2="172" stroke="#171717" strokeWidth="1.75" />
            <line x1="185" y1="24" x2="185" y2="172" stroke="#171717" strokeWidth="1.75" />
            {[36, 56, 76, 96, 116, 136, 156].map((y) => (
              <g key={y} stroke="#171717" strokeWidth="1">
                <line x1="175" y1={y} x2="185" y2={y + 16} />
                <line x1="185" y1={y} x2="175" y2={y + 16} />
              </g>
            ))}
            <line x1="175" y1="36" x2="52" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="185" y1="36" x2="308" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="175" y1="84" x2="100" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="185" y1="84" x2="260" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="162" y1="28" x2="198" y2="28" stroke="#171717" strokeWidth="1.5" />
            <line x1="180" y1="14" x2="180" y2="24" stroke="#171717" strokeWidth="1.5" />
          </g>
        )}
      </svg>
      <div className="mt-3 font-mono text-[10px] tracking-widest uppercase text-neutral-500">
        {isLidar
          ? '6×4m PV LiDAR Station Elevation'
          : `${towerHeightM || 120}m Guyed Lattice Mast Elevation`}
      </div>
    </div>
  );
}

export function ClientShowcaseView({ slug }: { slug?: string }) {
  const [projects, setProjects] = useState<ClientProjectShowcaseDto[]>([]);
  const [availableProjects, setAvailableProjects] = useState<
    PublicProjectSummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usingCachedSnapshot, setUsingCachedSnapshot] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  // Interactive engineering diagram selection state (read-only)
  const [diagramMode, setDiagramMode] = useState<
    'foundation' | 'vertical_mast' | '3d_model' | 'lidar'
  >('foundation');
  const [selectedFoundationId, setSelectedFoundationId] =
    useState<string>('PF-0');
  const [selectedMastTarget, setSelectedMastTarget] =
    useState<MastSelectionTarget>({
      kind: 'section',
      id: 'S01',
    });
  const [selectedLidarTarget, setSelectedLidarTarget] =
    useState<LidarSelectionTarget>({
      kind: 'footing',
      id: 'PV-F1',
    });
  const [selectedGuyAnchorId, setSelectedGuyAnchorId] = useState<
    string | undefined
  >(undefined);
  const [selected3DTarget, setSelected3DTarget] =
    useState<Tower3DSelectionTarget | null>({
      kind: 'foundation',
      foundationId: 'PF-0',
    });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const lastFetchAtRef = useRef<number>(0);
  const fetchSeqRef = useRef<number>(0);
  const lastCachedSigRef = useRef<string | null>(null);
  const lastSyncedDiagramRef = useRef<{
    id: string;
    phaseMode: string;
    show3DModel: boolean;
  } | null>(null);

  const loadProjects = useCallback(
    async (isManualRefresh = false, silent = false) => {
      const reqSeq = ++fetchSeqRef.current;
      lastFetchAtRef.current = Date.now();
      if (!silent) {
        if (isManualRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      }
      setError(null);

      const cacheKey = slug
        ? `${CLIENT_SHOWCASE_CACHE_KEY}:slug:${slug}`
        : `${CLIENT_SHOWCASE_CACHE_KEY}:root`;

      try {
        let list: ClientProjectShowcaseDto[] = [];
        let avail: PublicProjectSummary[] = [];

        if (slug) {
          const response = await apiClient.fetchClientProject(slug);
          list = response.project ? [response.project] : [];
          avail =
            Array.isArray(response.availableProjects) &&
            response.availableProjects.length > 0
              ? response.availableProjects
              : list.map((p) => ({
                  id: p.id,
                  slug: p.slug,
                  projectName: p.projectName,
                  location: p.location,
                  featured: p.featured,
                }));
        } else {
          const response = await apiClient.fetchClientProjects();
          list = Array.isArray(response.projects) ? response.projects : [];
          avail = list.map((p) => ({
            id: p.id,
            slug: p.slug,
            projectName: p.projectName,
            location: p.location,
            featured: p.featured,
          }));
        }

        if (reqSeq !== fetchSeqRef.current) return;

        setProjects(list);
        setAvailableProjects(avail);
        setUsingCachedSnapshot(false);
        setCachedAt(null);
        setCoverImgFailed(false);

        const nextSig = `${list.map((p) => `${p.id}:${p.updatedAt}`).join('|')}::${avail.map((a) => `${a.id}:${a.slug}:${a.featured}`).join(',')}`;
        if (nextSig !== lastCachedSigRef.current) {
          lastCachedSigRef.current = nextSig;
          void idbSet<CachedShowcaseSnapshot>(cacheKey, {
            updatedAt: new Date().toISOString(),
            projects: list,
            availableProjects: avail,
          }).catch(() => undefined);
        }
      } catch (err) {
        if (reqSeq !== fetchSeqRef.current) return;
        let cached: CachedShowcaseSnapshot | undefined;
        try {
          cached =
            (await idbGet<CachedShowcaseSnapshot>(cacheKey)) ??
            (slug
              ? await idbGet<CachedShowcaseSnapshot>(
                  `${CLIENT_SHOWCASE_CACHE_KEY}:root`
                )
              : undefined);
        } catch {
          cached = undefined;
        }
        if (reqSeq !== fetchSeqRef.current) return;
        const cachedList = Array.isArray(cached?.projects)
          ? cached.projects
          : [];
        const matchedList =
          slug && cachedList.length > 0
            ? cachedList.filter((p) => p.slug === slug || p.id === slug)
            : cachedList;

        if (matchedList.length > 0) {
          setProjects(matchedList);
          setAvailableProjects(
            cached?.availableProjects && cached.availableProjects.length > 0
              ? cached.availableProjects
              : cachedList.map((p) => ({
                  id: p.id,
                  slug: p.slug,
                  projectName: p.projectName,
                  location: p.location,
                  featured: p.featured,
                }))
          );
          setUsingCachedSnapshot(true);
          setCachedAt(cached?.updatedAt ?? null);
        } else if (!silent) {
          setProjects([]);
          const message =
            err instanceof ApiError
              ? err.message
              : 'Unable to connect to the live project server right now.';
          setError(message);
        }
      } finally {
        if (reqSeq === fetchSeqRef.current && !silent) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [slug]
  );

  useEffect(() => {
    void loadProjects(false);
  }, [loadProjects]);

  useEffect(() => {
    const maybeSilentRefresh = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      if (
        Date.now() - lastFetchAtRef.current <
        SILENT_REFRESH_MIN_INTERVAL_MS
      ) {
        return;
      }
      void loadProjects(false, true);
    };
    document.addEventListener('visibilitychange', maybeSilentRefresh);
    return () => {
      document.removeEventListener('visibilitychange', maybeSilentRefresh);
    };
  }, [loadProjects]);

  const activeDto = useMemo(() => {
    if (projects.length === 0) return null;
    if (slug) {
      const matched = projects.find((p) => p.slug === slug || p.id === slug);
      if (matched) return matched;
    }
    return projects.find((p) => p.featured) ?? projects[0];
  }, [projects, slug]);

  const show3DModel =
    activeDto?.projectType !== 'lidar' &&
    activeDto?.projectType !== 'general_construction' &&
    activeDto?.settings.show3DModel !== false;

  useEffect(() => {
    if (!activeDto) return;

    const allow3D =
      activeDto.projectType !== 'lidar' &&
      activeDto.projectType !== 'general_construction' &&
      activeDto?.settings.show3DModel !== false;

    const resolveDefaultMode = (
      dto: ClientProjectShowcaseDto
    ): 'foundation' | 'vertical_mast' | 'lidar' => {
      if (dto.projectType === 'lidar' || dto.settings.phaseMode === 'lidar') {
        return 'lidar';
      }
      if (dto.settings.phaseMode === 'vertical_mast') {
        return 'vertical_mast';
      }
      if (dto.settings.phaseMode === 'foundation') {
        return 'foundation';
      }
      const hasErectionProgress = Boolean(
        dto.verticalMastSummary?.sections.some(
          (s) => s.status !== 'not_started'
        ) ||
          dto.verticalMastSummary?.guyLayers.some(
            (l) => l.status !== 'not_started'
          )
      );
      return hasErectionProgress ? 'vertical_mast' : 'foundation';
    };

    const prev = lastSyncedDiagramRef.current;
    const isNewProject = !prev || prev.id !== activeDto.id;
    const phaseChanged =
      !prev || prev.phaseMode !== activeDto.settings.phaseMode;

    if (isNewProject) {
      setDiagramMode(resolveDefaultMode(activeDto));
      const firstFoundation = activeDto.foundations[0]?.id ?? 'PF-0';
      const defaultMastAnchor =
        activeDto.foundations.find((f) => f.id === 'PF-0')?.id ??
        firstFoundation;
      setSelectedFoundationId(firstFoundation);
      setSelectedMastTarget({ kind: 'section', id: 'S01' });
      setSelectedGuyAnchorId(defaultMastAnchor);
      setSelected3DTarget({
        kind: 'foundation',
        foundationId: firstFoundation,
      });
      setLightboxIndex(null);
      setCoverImgFailed(false);
    } else if (phaseChanged || !allow3D) {
      setDiagramMode((current) => {
        if (current === '3d_model') {
          return allow3D ? '3d_model' : resolveDefaultMode(activeDto);
        }
        return phaseChanged ? resolveDefaultMode(activeDto) : current;
      });
    }

    lastSyncedDiagramRef.current = {
      id: activeDto.id,
      phaseMode: activeDto.settings.phaseMode,
      show3DModel: allow3D,
    };
  }, [activeDto]);

  const renderProject = useMemo(
    () => (activeDto ? toClientRenderProjectState(activeDto) : null),
    [activeDto]
  );

  const civilOverview = useMemo(
    () =>
      renderProject ? buildOverallProjectStatusReportData(renderProject) : null,
    [renderProject]
  );

  const vmOverview = useMemo(
    () => (renderProject ? buildVerticalMastOverviewData(renderProject) : null),
    [renderProject]
  );

  const lidarOverview = useMemo(
    () =>
      renderProject && activeDto?.projectType === 'lidar'
        ? buildLidarOverviewData(renderProject)
        : null,
    [renderProject, activeDto?.projectType]
  );

  const gcOverview = useMemo(
    () =>
      renderProject && activeDto?.projectType === 'general_construction'
        ? computeGeneralConstructionMetrics(renderProject)
        : null,
    [renderProject, activeDto?.projectType]
  );

  const logoItems = useMemo(() => {
    const resolved = resolveReportLogos(activeDto?.logos);
    return [resolved.left, resolved.center, resolved.right].filter(
      (item): item is NonNullable<typeof item> => Boolean(item?.dataUrl)
    );
  }, [activeDto?.logos]);

  // Curated R2 Showcase Gallery (no raw daily log dump)
  const curatedGallery = useMemo<LightboxPhotoItem[]>(() => {
    if (!activeDto || activeDto.settings.showPhotos === false) return [];
    const items = activeDto.settings.showcaseGallery ?? [];
    const out: LightboxPhotoItem[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const safe = sanitizeSafePublicMediaUrl(item.url);
      if (!safe || seen.has(safe)) continue;
      seen.add(safe);
      out.push({
        id: item.id,
        url: safe,
        caption: item.caption?.trim() || '',
      });
    }
    return out;
  }, [activeDto]);

  // Hero cover photo: explicit coverPhotoUrl -> first curated gallery photo -> null (schematic fallback)
  const heroCoverUrl = useMemo(() => {
    if (!activeDto) return null;
    const explicit = sanitizeSafePublicMediaUrl(
      activeDto.settings.coverPhotoUrl
    );
    if (explicit) return explicit;
    if (curatedGallery.length > 0) return curatedGallery[0].url;
    return null;
  }, [activeDto, curatedGallery]);

  // Combined lightbox list (gallery items, or hero cover if clicked while gallery is empty)
  const lightboxPhotos = useMemo<LightboxPhotoItem[]>(() => {
    if (curatedGallery.length > 0) {
      if (
        heroCoverUrl &&
        !curatedGallery.some((item) => item.url === heroCoverUrl)
      ) {
        return [
          {
            id: 'hero-cover',
            url: heroCoverUrl,
            caption: activeDto?.projectName || 'Project Cover',
          },
          ...curatedGallery,
        ];
      }
      return curatedGallery;
    }
    if (heroCoverUrl) {
      return [
        {
          id: 'hero-cover',
          url: heroCoverUrl,
          caption: activeDto?.projectName || 'Project Cover',
        },
      ];
    }
    return [];
  }, [curatedGallery, heroCoverUrl, activeDto?.projectName]);

  const openLightboxForUrl = useCallback(
    (url: string) => {
      const idx = lightboxPhotos.findIndex((item) => item.url === url);
      if (idx >= 0) {
        setLightboxIndex(idx);
      }
    },
    [lightboxPhotos]
  );

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxIndex(null);
      if (event.key === 'ArrowRight' && lightboxPhotos.length > 0) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % lightboxPhotos.length
        );
      }
      if (event.key === 'ArrowLeft' && lightboxPhotos.length > 0) {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + lightboxPhotos.length) % lightboxPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, lightboxPhotos]);

  const selectedFoundation = useMemo(
    () =>
      activeDto?.foundations.find((f) => f.id === selectedFoundationId) ??
      activeDto?.foundations[0] ??
      null,
    [activeDto, selectedFoundationId]
  );

  const selectedTowerSection = useMemo(() => {
    if (!vmOverview || selectedMastTarget.kind !== 'section') return null;
    return (
      vmOverview.vm.sections.find((s) => s.id === selectedMastTarget.id) ??
      vmOverview.vm.sections[0] ??
      null
    );
  }, [vmOverview, selectedMastTarget]);

  const selectedGuyLayer = useMemo(() => {
    if (!vmOverview || selectedMastTarget.kind !== 'guy_layer') return null;
    return (
      vmOverview.vm.guyLayers.find((l) => l.id === selectedMastTarget.id) ??
      vmOverview.vm.guyLayers[0] ??
      null
    );
  }, [vmOverview, selectedMastTarget]);

  const selectedGuyAnchor = useMemo(() => {
    if (!activeDto || !selectedGuyAnchorId) return null;
    return (
      activeDto.foundations.find((f) => f.id === selectedGuyAnchorId) ?? null
    );
  }, [activeDto, selectedGuyAnchorId]);

  const highlightedAnchorIds = useMemo(() => {
    if (selectedGuyLayer) {
      return Object.values(selectedGuyLayer.anchorIds);
    }
    if (selectedTowerSection && vmOverview) {
      if (selectedTowerSection.guyLayerIds.length > 0) {
        const anchors = new Set<string>();
        for (const layerId of selectedTowerSection.guyLayerIds) {
          const layer = vmOverview.vm.guyLayers.find((g) => g.id === layerId);
          if (layer) {
            Object.values(layer.anchorIds).forEach((aid) => anchors.add(aid));
          }
        }
        if (anchors.size > 0) return Array.from(anchors);
      }
      return ['PF-0'];
    }
    return [];
  }, [selectedGuyLayer, selectedTowerSection, vmOverview]);

  const handleSelectMastTarget = useCallback(
    (target: MastSelectionTarget) => {
      setSelectedMastTarget(target);
      if (target.kind === 'section') {
        setSelected3DTarget({ kind: 'section', sectionId: target.id });
        if (vmOverview) {
          const sec = vmOverview.vm.sections.find((s) => s.id === target.id);
          const linkedLayers = (sec?.guyLayerIds ?? [])
            .map((layerId) =>
              vmOverview.vm.guyLayers.find((l) => l.id === layerId)
            )
            .filter((l): l is NonNullable<typeof l> => Boolean(l));
          const linkedAnchorIds = linkedLayers.flatMap((l) =>
            Object.values(l.anchorIds)
          );
          if (linkedAnchorIds.length > 0) {
            setSelectedGuyAnchorId((prev) =>
              prev && linkedAnchorIds.includes(prev)
                ? prev
                : linkedLayers[0].anchorIds.I
            );
          } else {
            setSelectedGuyAnchorId('PF-0');
          }
        }
      } else if (target.kind === 'guy_layer') {
        setSelected3DTarget({ kind: 'guy_layer', guyLayerId: target.id });
        const layer = vmOverview?.vm.guyLayers.find((l) => l.id === target.id);
        if (layer) {
          const layerAnchorIds = Object.values(layer.anchorIds);
          setSelectedGuyAnchorId((prev) =>
            prev && layerAnchorIds.includes(prev) ? prev : layer.anchorIds.I
          );
        }
      }
    },
    [vmOverview]
  );

  const handleSelectMastAnchor = useCallback(
    (foundationId: string) => {
      setSelectedGuyAnchorId(foundationId);
      setSelectedFoundationId(foundationId);

      if (foundationId === 'PF-0') {
        setSelectedMastTarget({ kind: 'section', id: 'S01' });
        setSelected3DTarget({ kind: 'foundation', foundationId: 'PF-0' });
        return;
      }

      if (!vmOverview) return;
      const matchingLayers = vmOverview.vm.guyLayers.filter((g) =>
        Object.values(g.anchorIds).includes(foundationId)
      );
      if (matchingLayers.length === 0) {
        setSelected3DTarget({ kind: 'foundation', foundationId });
        return;
      }

      let chosenLayer = matchingLayers[0];
      if (selectedMastTarget.kind === 'guy_layer') {
        const currentIdx = matchingLayers.findIndex(
          (g) => g.id === selectedMastTarget.id
        );
        if (currentIdx >= 0) {
          chosenLayer =
            selectedGuyAnchorId === foundationId
              ? matchingLayers[(currentIdx + 1) % matchingLayers.length]
              : matchingLayers[currentIdx];
        }
      } else if (selectedMastTarget.kind === 'section') {
        const sec = vmOverview.vm.sections.find(
          (s) => s.id === selectedMastTarget.id
        );
        const linkedMatch = sec
          ? matchingLayers.find((g) => sec.guyLayerIds.includes(g.id))
          : undefined;
        if (linkedMatch) chosenLayer = linkedMatch;
      }

      setSelectedMastTarget({ kind: 'guy_layer', id: chosenLayer.id });
      const matchedSector = (['I', 'II', 'III'] as const).find(
        (sec) => chosenLayer.anchorIds[sec] === foundationId
      );
      setSelected3DTarget({
        kind: 'guy_layer',
        guyLayerId: chosenLayer.id,
        sector: matchedSector,
      });
    },
    [vmOverview, selectedMastTarget, selectedGuyAnchorId]
  );

  const handleSelect3D = useCallback(
    (target: Tower3DSelectionTarget | null) => {
      setSelected3DTarget(target);
      if (!target) return;
      if (target.kind === 'foundation') {
        setSelectedFoundationId(target.foundationId);
        setSelectedGuyAnchorId(target.foundationId);
      } else if (target.kind === 'section') {
        setSelectedMastTarget({ kind: 'section', id: target.sectionId });
      } else if (target.kind === 'guy_layer') {
        setSelectedMastTarget({ kind: 'guy_layer', id: target.guyLayerId });
        const matchedLayer = vmOverview?.vm.guyLayers.find(
          (l) => l.id === target.guyLayerId
        );
        if (matchedLayer) {
          setSelectedGuyAnchorId(
            target.sector
              ? matchedLayer.anchorIds[target.sector]
              : matchedLayer.anchorIds.I
          );
        }
      }
    },
    [vmOverview]
  );

  const headlineProgressPct = useMemo(() => {
    if (!activeDto) return 0;
    if (activeDto.projectType === 'general_construction' && gcOverview) {
      return gcOverview.overallProgressPct;
    }
    if (activeDto.projectType === 'lidar' && lidarOverview) {
      return lidarOverview.metrics.overallProgressPct;
    }
    if (!civilOverview || !vmOverview) return 0;
    const mode = activeDto.settings.phaseMode;
    if (mode === 'foundation') return civilOverview.metrics.overallProgressPct;
    if (mode === 'vertical_mast') return vmOverview.metrics.overallProgressPct;
    return Math.round(
      (civilOverview.metrics.overallProgressPct +
        vmOverview.metrics.overallProgressPct) /
        2
    );
  }, [activeDto, civilOverview, vmOverview, lidarOverview, gcOverview]);

  const presentation = activeDto?.settings.presentation;

  const disciplineLabel = useMemo(() => {
    if (!activeDto) return '';
    if (activeDto.projectType === 'general_construction') {
      return activeDto.generalConstructionSummary?.template === 'building'
        ? 'Building Construction'
        : 'General Construction';
    }
    if (activeDto.projectType === 'lidar') return 'PV LiDAR Station';
    return `${activeDto.towerHeightM || 120}m Meteorological Mast`;
  }, [activeDto]);

  const overviewNarrative = useMemo(() => {
    if (!activeDto) return '';
    return (
      presentation?.overview?.trim() ||
      activeDto.settings.portfolioSummary?.trim() ||
      activeDto.settings.welcomeNote?.trim() ||
      ''
    );
  }, [activeDto, presentation]);

  // Technical specification sheet entries (core specs + admin-entered custom specs, blank fields omitted)
  const specificationRows = useMemo(() => {
    if (!activeDto) return [];
    const rows: Array<{ label: string; value: string }> = [];

    rows.push({
      label: 'Project Scope',
      value:
        activeDto.projectType === 'general_construction'
          ? activeDto.generalConstructionSummary?.scopeSummary ||
            'Modular Civil & Building Construction'
          : activeDto.projectType === 'lidar'
            ? '6×4m Fenced PV LiDAR Station (2.8m Pole)'
            : `${activeDto.towerHeightM || 120}m Guyed Lattice Meteorological Mast`,
    });

    if (activeDto.projectType === 'general_construction' && gcOverview) {
      rows.push({
        label: 'Work Packages',
        value: `${gcOverview.completedPackages} / ${gcOverview.totalPackages} Completed (${gcOverview.overallProgressPct}%)`,
      });
      if (activeDto.generalConstructionSummary?.appliedScopePacks.length) {
        rows.push({
          label: 'Scope Packs',
          value: activeDto.generalConstructionSummary.appliedScopePacks.join(' · '),
        });
      }
    } else if (activeDto.projectType === 'lidar' && lidarOverview) {
      rows.push({
        label: 'Compound Footings',
        value: `${lidarOverview.metrics.totalFootings} Reinforced Footings (${lidarOverview.metrics.totalConcreteCuM} m³)`,
      });
      rows.push({
        label: 'Enclosure Layout',
        value: `${lidarOverview.metrics.layoutLabel} · 1.8m Perimeter Fence`,
      });
    } else if (civilOverview && vmOverview) {
      rows.push({
        label: 'Foundation System',
        value: `${civilOverview.metrics.totalFoundations} Concrete Pads (${civilOverview.metrics.totalConcreteCuM.toFixed(1)} m³ Design Volume)`,
      });
      rows.push({
        label: 'Vertical Configuration',
        value: `${vmOverview.metrics.totalSections} Mast Sections · ${vmOverview.metrics.totalGuyLayers} Guy Levels (${vmOverview.metrics.totalStrands} Strands)`,
      });
    }

    if (activeDto.location?.trim()) {
      rows.push({ label: 'Site Location', value: activeDto.location.trim() });
    }
    if (activeDto.clientName?.trim()) {
      rows.push({ label: 'Client', value: activeDto.clientName.trim() });
    }
    if (activeDto.contractor?.trim()) {
      rows.push({
        label: 'Engineering Contractor',
        value: activeDto.contractor.trim(),
      });
    }
    if (presentation?.projectTimeline?.trim()) {
      rows.push({
        label: 'Project Timeline',
        value: presentation.projectTimeline.trim(),
      });
    }
    if (presentation?.siteConditions?.trim()) {
      rows.push({
        label: 'Site & Terrain Conditions',
        value: presentation.siteConditions.trim(),
      });
    }
    if (activeDto.referenceNo?.trim()) {
      rows.push({
        label: 'Project Reference',
        value: activeDto.referenceNo.trim(),
      });
    }

    for (const custom of presentation?.keySpecs ?? []) {
      const label = custom.label?.trim();
      const value = custom.value?.trim();
      if (label && value) {
        rows.push({ label, value });
      }
    }

    return rows;
  }, [activeDto, civilOverview, vmOverview, lidarOverview, presentation]);

  const hasCustomNarrativeDetails = Boolean(
    presentation?.scopeOfWork?.trim() ||
      (presentation?.highlights && presentation.highlights.length > 0) ||
      presentation?.engineeringNotes?.trim()
  );

  const otherPublishedProjects = useMemo(() => {
    if (!activeDto) return [];
    return availableProjects.filter((p) => p.id !== activeDto.id);
  }, [availableProjects, activeDto]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#F5F4F0] text-neutral-900">
      {/* Slim Offline / Stale Snapshot Banner */}
      {(!isOnline || usingCachedSnapshot) && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 sm:px-8 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {!isOnline
                ? 'Offline mode — displaying the last synchronized project snapshot.'
                : 'Live server unreachable — displaying the most recent saved snapshot.'}
            </span>
          </div>
          {cachedAt && (
            <span className="text-[11px] font-mono text-amber-800">
              Cached: {new Date(cachedAt).toLocaleString()}
            </span>
          )}
        </div>
      )}

      {/* Strict 3-Zone Sticky Presentation Header */}
      <header className="sticky top-0 z-30 border-b border-stone-300 bg-[#F5F4F0]/95 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Back to Portfolio */}
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>All Portfolio Projects</span>
          </button>

          {/* Zone 2: Section Anchors (Desktop) */}
          {!loading && !error && activeDto && (
            <nav
              aria-label="Project presentation sections"
              className="hidden md:flex items-center gap-6 text-xs font-mono uppercase tracking-wider text-neutral-600"
            >
              <a
                href="#overview"
                className="hover:text-neutral-950 transition-colors whitespace-nowrap"
              >
                Overview
              </a>
              <a
                href="#specifications"
                className="hover:text-neutral-950 transition-colors whitespace-nowrap"
              >
                Specifications
              </a>
              <a
                href="#diagrams"
                className="hover:text-neutral-950 transition-colors whitespace-nowrap"
              >
                Diagrams
              </a>
              {curatedGallery.length > 0 && (
                <a
                  href="#gallery"
                  className="hover:text-neutral-950 transition-colors whitespace-nowrap"
                >
                  Gallery
                </a>
              )}
            </nav>
          )}

          {/* Zone 3: Admin Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('/admin')}
              className="px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3 h-3 shrink-0" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* Loading / Error / Empty States */}
      {(loading || error || !activeDto) && (
        <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-20 flex items-center justify-center">
          {loading && (
            <div className="text-center space-y-4">
              <RefreshCw className="w-6 h-6 text-neutral-800 animate-spin mx-auto" />
              <div className="text-xs font-mono uppercase tracking-widest text-neutral-600">
                Loading Project Presentation…
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="w-full border-t border-b border-stone-400 py-10 text-center space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-widest text-rose-700">
                Connection Notice
              </div>
              <h1 className="text-xl font-bold tracking-tight text-neutral-950">
                Unable to Load Project Presentation
              </h1>
              <p className="text-sm text-neutral-600 max-w-md mx-auto">
                {error}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigateTo('/')}
                  className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Firm Portfolio</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadProjects(true)}
                  className="px-4 py-2 border border-stone-400 hover:border-neutral-950 text-neutral-800 text-xs font-mono uppercase tracking-wider cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {!loading && !error && !activeDto && (
            <div className="w-full border-t border-b border-stone-400 py-12 text-center space-y-4">
              <Compass className="w-6 h-6 text-neutral-800 mx-auto" />
              <div className="space-y-1.5 max-w-md mx-auto">
                <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                  Not Published
                </div>
                <h1 className="text-xl font-bold tracking-tight text-neutral-950">
                  Project Presentation Not Found
                </h1>
                <p className="text-sm text-neutral-600">
                  This project may be private or no longer published. Return to
                  the firm portfolio to explore active featured works.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo('/')}
                  className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Portfolio Projects</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin')}
                  className="px-4 py-2 border border-stone-400 hover:border-neutral-950 text-neutral-800 text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Admin Workspace</span>
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* Swiss Editorial Project Presentation Content */}
      {!loading &&
        !error &&
        activeDto &&
        renderProject &&
        civilOverview &&
        vmOverview && (
          <main className="flex-1 w-full">
            {/* HERO SPLIT (#overview) */}
            <section
              id="overview"
              className="scroll-mt-16 border-b border-stone-300 bg-white"
            >
              <div className="max-w-7xl mx-auto px-6 sm:px-10 py-10 sm:py-14 lg:py-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  {/* Left Editorial Typography & Summary */}
                  <div className="lg:col-span-6 flex flex-col justify-between gap-8">
                    <div className="space-y-5">
                      {/* Unboxed Metadata Line */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-neutral-600">
                        <span className="font-semibold text-neutral-950">
                          {disciplineLabel}
                        </span>
                        {activeDto.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{activeDto.location}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            headlineProgressPct >= 100
                              ? 'text-emerald-800 font-semibold'
                              : 'text-neutral-700'
                          }
                        >
                          {headlineProgressPct >= 100
                            ? 'Completed'
                            : 'In Progress'}
                        </span>
                      </div>

                      <div className="space-y-3">
                        <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-neutral-950 leading-[1.1] [text-wrap:balance]">
                          {activeDto.projectName}
                        </h1>
                        {presentation?.subtitle?.trim() && (
                          <p className="text-base sm:text-lg font-medium text-neutral-700 leading-snug">
                            {presentation.subtitle.trim()}
                          </p>
                        )}
                      </div>

                      {overviewNarrative && (
                        <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-xl whitespace-pre-line">
                          {overviewNarrative}
                        </p>
                      )}
                    </div>

                    {/* Completion Rule & Credits */}
                    <div className="space-y-5 pt-6 border-t border-stone-200">
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-3 text-xs">
                          <span className="font-mono uppercase tracking-wider text-neutral-500">
                            Overall Delivery Progress
                          </span>
                          <span className="font-mono text-sm font-bold text-neutral-950 tabular-nums">
                            {headlineProgressPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-stone-200 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              headlineProgressPct >= 100
                                ? 'bg-emerald-700'
                                : 'bg-neutral-950'
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, headlineProgressPct))}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-600">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {activeDto.clientName && (
                            <span>
                              Client:{' '}
                              <strong className="font-semibold text-neutral-950">
                                {activeDto.clientName}
                              </strong>
                            </span>
                          )}
                          {activeDto.clientName && activeDto.contractor && (
                            <span aria-hidden="true">·</span>
                          )}
                          {activeDto.contractor && (
                            <span>{activeDto.contractor}</span>
                          )}
                          {(activeDto.clientName || activeDto.contractor) &&
                            presentation?.projectTimeline && (
                              <span aria-hidden="true">·</span>
                            )}
                          {presentation?.projectTimeline && (
                            <span className="font-mono">
                              {presentation.projectTimeline}
                            </span>
                          )}
                        </div>

                        {logoItems.length > 0 && (
                          <div className="flex items-center gap-3">
                            {logoItems.map((logo, idx) => (
                              <img
                                key={`${logo.caption ?? 'logo'}-${idx}`}
                                src={logo.dataUrl}
                                alt={logo.caption || 'Partner Logo'}
                                referrerPolicy="no-referrer"
                                className="h-6 w-auto object-contain opacity-90"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Hero Cover Photograph or Architectural Schematic */}
                  <div className="lg:col-span-6 flex">
                    <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:min-h-[360px] border border-stone-300 bg-stone-100 overflow-hidden group">
                      {heroCoverUrl && !coverImgFailed ? (
                        <>
                          <img
                            src={heroCoverUrl}
                            alt={activeDto.projectName}
                            referrerPolicy="no-referrer"
                            onError={() => setCoverImgFailed(true)}
                            onClick={() => openLightboxForUrl(heroCoverUrl)}
                            className="w-full h-full object-cover cursor-zoom-in transition-transform duration-500 group-hover:scale-[1.015]"
                          />
                          <button
                            type="button"
                            onClick={() => openLightboxForUrl(heroCoverUrl)}
                            aria-label="Inspect cover photograph fullscreen"
                            className="absolute bottom-3 right-3 px-2.5 py-1.5 bg-neutral-950/80 hover:bg-neutral-950 text-white text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Expand className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                        </>
                      ) : (
                        <PresentationSchematicFallback
                          isLidar={activeDto.projectType === 'lidar'}
                          towerHeightM={activeDto.towerHeightM}
                          projectName={activeDto.projectName}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* FULL-WIDTH 4-COLUMN KEY ENGINEERING METRICS STRIP */}
            <section className="border-b border-stone-300 bg-[#F5F4F0]">
              <div className="max-w-7xl mx-auto px-6 sm:px-10 py-8">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
                  {activeDto.projectType === 'general_construction' && gcOverview ? (
                    <>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Overall Completion
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {gcOverview.overallProgressPct}%
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          Weighted across {gcOverview.totalPackages} packages
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Work Packages
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {gcOverview.completedPackages}/{gcOverview.totalPackages}
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          {gcOverview.inProgressPackages} active ·{' '}
                          {gcOverview.pendingInspectionPackages} QA check
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Scope Modules
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {gcOverview.scopePackSummaries.length}
                        </div>
                        <div className="text-xs text-neutral-600 truncate">
                          {activeDto.generalConstructionSummary?.appliedScopePacks.join(
                            ' · '
                          ) || 'Custom Scope'}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Scheduled Tasks
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {gcOverview.scheduledPackages}
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          {activeDto.highlights.length} field logs
                        </div>
                      </div>
                    </>
                  ) : activeDto.projectType === 'lidar' && lidarOverview ? (
                    <>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Station Completion
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {lidarOverview.metrics.overallProgressPct}%
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          Civil {lidarOverview.metrics.civilProgressPct}% ·
                          Systems {lidarOverview.metrics.subsystemProgressPct}%
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Concrete Footings
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {lidarOverview.metrics.completedFootings}/
                          {lidarOverview.metrics.totalFootings}
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          {lidarOverview.metrics.pouredConcreteCuM}/
                          {lidarOverview.metrics.totalConcreteCuM} m³ poured
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          PV &amp; LiDAR Systems
                        </div>
                        <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          {lidarOverview.metrics.commissionedSubsystems}/
                          {lidarOverview.metrics.totalSubsystems}
                        </div>
                        <div className="text-xs text-neutral-600 tabular-nums">
                          {lidarOverview.metrics.erectedOrBeyondSubsystems}/
                          {lidarOverview.metrics.totalSubsystems} mounted
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                          Compound Footprint
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                          6×4m
                        </div>
                        <div className="text-xs text-neutral-600">
                          {lidarOverview.metrics.layoutLabel} · 1.8m Fence
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {activeDto.settings.phaseMode !== 'vertical_mast' && (
                        <>
                          <div className="space-y-1">
                            <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                              Civil Works
                            </div>
                            <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                              {civilOverview.metrics.overallProgressPct}%
                            </div>
                            <div className="text-xs text-neutral-600 tabular-nums">
                              {civilOverview.metrics.completedCount} /{' '}
                              {civilOverview.metrics.totalFoundations} pads
                              completed
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                              Concrete Placed
                            </div>
                            <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                              {civilOverview.metrics.pouredConcreteCuM.toFixed(
                                1
                              )}
                              m³
                            </div>
                            <div className="text-xs text-neutral-600 tabular-nums">
                              {civilOverview.metrics.pouredOrBeyondCount}/
                              {civilOverview.metrics.totalFoundations} pads ·{' '}
                              {civilOverview.metrics.totalConcreteCuM.toFixed(1)}{' '}
                              m³ design
                            </div>
                          </div>
                        </>
                      )}

                      {activeDto.settings.phaseMode !== 'foundation' && (
                        <>
                          <div className="space-y-1">
                            <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                              Mast Erected
                            </div>
                            <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                              {vmOverview.metrics.erectedHeightM}m
                            </div>
                            <div className="text-xs text-neutral-600 tabular-nums">
                              {vmOverview.metrics.verifiedSections}/
                              {vmOverview.metrics.totalSections} sections ·{' '}
                              {vmOverview.metrics.totalHeightM}m target
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                              Guy Strands
                            </div>
                            <div className="text-3xl font-bold tracking-tight text-neutral-950 tabular-nums">
                              {vmOverview.metrics.tensionedStrands}/
                              {vmOverview.metrics.totalStrands}
                            </div>
                            <div className="text-xs text-neutral-600 tabular-nums">
                              {vmOverview.metrics.tensionedGuyLayers}/
                              {vmOverview.metrics.totalGuyLayers} levels
                              tensioned
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* 01 · SCOPE & TECHNICAL SPECIFICATIONS (#specifications) */}
            <section
              id="specifications"
              className="scroll-mt-16 border-b border-stone-300 bg-white"
            >
              <div className="max-w-7xl mx-auto px-6 sm:px-10 py-12 sm:py-16 space-y-8">
                <div className="border-b border-neutral-950 pb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                      01 · Project Brief
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 mt-1">
                      Scope &amp; Technical Specifications
                    </h2>
                  </div>
                  {activeDto.lastUpdated && (
                    <div className="text-xs font-mono text-neutral-500">
                      Updated {formatDateWithWeekday(activeDto.lastUpdated)}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                  {/* Left: Scope, Highlights, Engineering Notes */}
                  <div className="lg:col-span-6 space-y-8">
                    {presentation?.scopeOfWork?.trim() && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                          Scope of Work
                        </h3>
                        <p className="text-sm sm:text-[15px] text-neutral-800 leading-relaxed whitespace-pre-line">
                          {presentation.scopeOfWork.trim()}
                        </p>
                      </div>
                    )}

                    {presentation?.highlights &&
                      presentation.highlights.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                            Key Deliverables &amp; Highlights
                          </h3>
                          <ul className="divide-y divide-stone-200 border-t border-b border-stone-200">
                            {presentation.highlights.map((item, idx) => (
                              <li
                                key={`${idx}-${item}`}
                                className="py-3 flex items-baseline gap-3 text-sm text-neutral-900"
                              >
                                <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="leading-relaxed">{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {presentation?.engineeringNotes?.trim() && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                          Engineering Notes
                        </h3>
                        <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                          {presentation.engineeringNotes.trim()}
                        </p>
                      </div>
                    )}

                    {!hasCustomNarrativeDetails && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
                          Engineering Overview
                        </h3>
                        <p className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed">
                          {activeDto.projectType === 'lidar'
                            ? `Turnkey civil foundation, perimeter enclosure, solar PV power array, and remote-sensing LiDAR installation engineered for continuous wind resource measurement${activeDto.location ? ` in ${activeDto.location}` : ''}.`
                            : `Full-scope structural foundation works and ${activeDto.towerHeightM || 120}m guyed meteorological mast installation, engineered with radial anchor geometry and multi-level tensioned guying${activeDto.location ? ` in ${activeDto.location}` : ''}.`}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right: Clean Hairline Technical Specification Table */}
                  <div className="lg:col-span-6">
                    <div className="border-t border-neutral-950">
                      <dl className="divide-y divide-stone-200 border-b border-stone-200">
                        {specificationRows.map((row) => (
                          <div
                            key={`${row.label}-${row.value}`}
                            className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 text-xs sm:text-sm"
                          >
                            <dt className="sm:col-span-5 font-mono text-[11px] uppercase tracking-wider text-neutral-500 pt-0.5">
                              {row.label}
                            </dt>
                            <dd className="sm:col-span-7 font-medium text-neutral-950">
                              {row.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 02 · INTERACTIVE ENGINEERING DIAGRAMS (#diagrams) */}
            <section
              id="diagrams"
              className="scroll-mt-16 border-b border-stone-300 bg-[#F5F4F0]"
            >
              <div className="max-w-7xl mx-auto px-6 sm:px-10 py-12 sm:py-16 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-950 pb-3">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                      02 · Interactive Engineering Models
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 mt-1">
                      {activeDto.projectType === 'general_construction'
                        ? 'Work Breakdown & Scope Progress'
                        : show3DModel
                          ? 'Interactive 2D Drawings & 3D Structural Model'
                          : 'Interactive 2D Engineering Drawings'}
                    </h2>
                    <p className="text-xs text-neutral-600 mt-1">
                      {activeDto.projectType === 'general_construction'
                        ? 'Live status and progress breakdown across each project work package.'
                        : 'Select any foundation pad, mast section, or guy cable level to inspect live structural progress.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeDto.projectType === 'general_construction' ? (
                      <span className="px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider bg-neutral-950 text-white">
                        Work Packages Overview
                      </span>
                    ) : activeDto.projectType === 'lidar' ? (
                      <span className="px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider bg-neutral-950 text-white">
                        PV LiDAR 2D Compound Plan
                      </span>
                    ) : (
                      <>
                        {(activeDto.settings.phaseMode === 'foundation' ||
                          activeDto.settings.phaseMode === 'both') && (
                          <button
                            type="button"
                            onClick={() => setDiagramMode('foundation')}
                            className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                              diagramMode === 'foundation'
                                ? 'bg-neutral-950 text-white'
                                : 'border border-stone-300 bg-white text-neutral-700 hover:text-neutral-950 hover:border-neutral-950'
                            }`}
                          >
                            Foundation &amp; Anchors
                          </button>
                        )}
                        {(activeDto.settings.phaseMode === 'vertical_mast' ||
                          activeDto.settings.phaseMode === 'both') && (
                          <button
                            type="button"
                            onClick={() => setDiagramMode('vertical_mast')}
                            className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                              diagramMode === 'vertical_mast'
                                ? 'bg-neutral-950 text-white'
                                : 'border border-stone-300 bg-white text-neutral-700 hover:text-neutral-950 hover:border-neutral-950'
                            }`}
                          >
                            Mast &amp; Guying
                          </button>
                        )}
                        {show3DModel && (
                          <button
                            type="button"
                            onClick={() => setDiagramMode('3d_model')}
                            className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                              diagramMode === '3d_model'
                                ? 'bg-neutral-950 text-white'
                                : 'border border-stone-300 bg-white text-neutral-700 hover:text-neutral-950 hover:border-neutral-950'
                            }`}
                          >
                            3D Model
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {activeDto.projectType === 'general_construction' &&
                renderProject?.generalConstruction ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {renderProject.generalConstruction.workPackages.map((wp) => {
                      const pct = computeWorkPackageProgressPct(wp);
                      const meta =
                        WORK_PACKAGE_STATUS_META[wp.status] ??
                        WORK_PACKAGE_STATUS_META.not_started;
                      return (
                        <div
                          key={wp.id}
                          className="border border-stone-300 bg-white p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-1.5 py-0.5 bg-neutral-950 text-white text-[10px] font-mono font-bold">
                              {wp.code}
                            </span>
                            <span
                              className={`px-2 py-0.5 border text-[10px] font-mono uppercase ${meta.badgeClass}`}
                            >
                              {meta.shortLabel} · {pct}%
                            </span>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-neutral-950">
                              {wp.name}
                            </div>
                            <div className="text-xs text-neutral-500">
                              {wp.scopePackTag} · {wp.zoneOrLocation}
                            </div>
                          </div>
                          <div className="h-1.5 bg-stone-200">
                            <div
                              className="h-full bg-neutral-950"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : activeDto.projectType === 'lidar' && lidarOverview ? (
                  <div className="space-y-6">
                    <div className="border border-stone-300 bg-white p-2 sm:p-4">
                      <LidarPlan2D
                        frameless
                        lidar={lidarOverview.lidar}
                        selectedTarget={selectedLidarTarget}
                        onSelectTarget={setSelectedLidarTarget}
                      />
                    </div>

                    {(() => {
                      const selFooting =
                        selectedLidarTarget.kind === 'footing'
                          ? lidarOverview.lidar.footings.find(
                              (f) => f.id === selectedLidarTarget.id
                            )
                          : undefined;
                      const selSub =
                        selectedLidarTarget.kind === 'subsystem'
                          ? lidarOverview.lidar.subsystems.find(
                              (s) => s.id === selectedLidarTarget.id
                            )
                          : undefined;
                      const activeLabel = selFooting
                        ? `${selFooting.id} — ${selFooting.name}`
                        : selSub
                          ? `${selSub.id} — ${selSub.name}`
                          : selectedLidarTarget.id;
                      const activeStage = selFooting
                        ? STATUS_META[selFooting.status].label
                        : selSub
                          ? LIDAR_SUBSYSTEM_STATUS_META[selSub.status].label
                          : 'Pending';
                      const activePct = selFooting
                        ? STATUS_META[selFooting.status].pct
                        : selSub
                          ? LIDAR_SUBSYSTEM_STATUS_META[selSub.status].pct
                          : 0;
                      return (
                        <div className="border-t border-neutral-950 pt-3 space-y-2 max-w-xl">
                          <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                            Selected Station Component
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-bold text-neutral-950">
                              {activeLabel}
                            </div>
                            <span className="text-[11px] font-mono font-bold uppercase text-neutral-900 tabular-nums">
                              {activeStage} ({activePct}%)
                            </span>
                          </div>
                          <div className="h-1 bg-stone-200">
                            <div
                              className="h-full bg-neutral-950 transition-all"
                              style={{ width: `${activePct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ) : show3DModel && diagramMode === '3d_model' ? (
                  <div className="space-y-6">
                    <Suspense
                      fallback={
                        <div className="border border-stone-300 bg-white h-[380px] sm:h-[480px] lg:h-[540px] flex items-center justify-center text-xs font-mono uppercase tracking-widest text-neutral-500">
                          Initializing 3D Viewport…
                        </div>
                      }
                    >
                      <LazyMastTower3DShowcase
                        foundations={activeDto.foundations}
                        verticalMast={vmOverview.vm}
                        phaseMode={
                          activeDto.settings.phaseMode === 'lidar' ||
                          activeDto.settings.phaseMode === 'general_construction'
                            ? 'both'
                            : activeDto.settings.phaseMode
                        }
                        selection={selected3DTarget}
                        onSelect={handleSelect3D}
                      />
                    </Suspense>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                      {selectedFoundation && (
                        <div className="border-t border-neutral-950 pt-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                Foundation · Sector {selectedFoundation.sector}
                              </div>
                              <div className="text-sm font-bold text-neutral-950 mt-0.5">
                                {selectedFoundation.code} —{' '}
                                {selectedFoundation.name}
                              </div>
                              <div className="text-xs text-neutral-600 tabular-nums">
                                Radius {selectedFoundation.radiusM}m
                                {selectedFoundation.resolvedDims
                                  ? ` · ${selectedFoundation.resolvedDims.lengthM}×${selectedFoundation.resolvedDims.widthM}×${selectedFoundation.resolvedDims.thicknessM}m`
                                  : ''}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase shrink-0 ${STATUS_META[selectedFoundation.status].textClass}`}
                            >
                              {STATUS_META[selectedFoundation.status].shortLabel}
                            </span>
                          </div>
                          <div className="h-1 bg-stone-200">
                            <div
                              className="h-full"
                              style={{
                                width: `${STATUS_META[selectedFoundation.status].pct}%`,
                                backgroundColor:
                                  STATUS_META[selectedFoundation.status].color,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {selectedTowerSection ? (
                        <div className="border-t border-neutral-950 pt-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                Mast Section Selected
                              </div>
                              <div className="text-sm font-bold text-neutral-950 mt-0.5 tabular-nums">
                                {selectedTowerSection.id} ·{' '}
                                {selectedTowerSection.elevationFromM}m –{' '}
                                {selectedTowerSection.elevationToM}m
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase shrink-0 ${
                                getClientSectionStatusLabel(
                                  selectedTowerSection.status
                                ).textClass
                              }`}
                            >
                              {
                                getClientSectionStatusLabel(
                                  selectedTowerSection.status
                                ).label
                              }
                            </span>
                          </div>
                          <div className="text-xs text-neutral-600">
                            Installed:{' '}
                            <strong className="text-neutral-900">
                              {selectedTowerSection.installedDate
                                ? formatDateWithWeekday(
                                    selectedTowerSection.installedDate
                                  )
                                : 'Scheduled'}
                            </strong>
                          </div>
                        </div>
                      ) : selectedGuyLayer ? (
                        <div className="border-t border-neutral-950 pt-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                Guy Cable Layer Selected
                              </div>
                              <div className="text-sm font-bold text-neutral-950 mt-0.5 tabular-nums">
                                {selectedGuyLayer.id} · Elev.{' '}
                                {selectedGuyLayer.elevationM}m
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase shrink-0 ${GUY_LAYER_STATUS_META[selectedGuyLayer.status].textClass}`}
                            >
                              {
                                GUY_LAYER_STATUS_META[selectedGuyLayer.status]
                                  .shortLabel
                              }
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px] pt-1 border-t border-stone-200">
                            {(['I', 'II', 'III'] as const).map((sec) => {
                              const secProg = selectedGuyLayer.sectors[sec];
                              return (
                                <div key={sec}>
                                  <div className="font-mono font-bold text-neutral-900">
                                    Sec {sec} ({selectedGuyLayer.anchorIds[sec]}
                                    )
                                  </div>
                                  <div className="text-[10px] text-neutral-600">
                                    {secProg.tensioned
                                      ? 'Tensioned'
                                      : secProg.terminated
                                        ? 'Anchored'
                                        : secProg.pulled
                                          ? 'Pulled'
                                          : 'Pending'}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="border-t border-stone-300 pt-3 text-xs text-neutral-500">
                          Select any mast section or guy strand in the 3D scene
                          to inspect elevation details.
                        </div>
                      )}

                      <div className="border-t border-stone-300 pt-3 space-y-2">
                        <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                          3D Navigation
                        </div>
                        <p className="text-xs text-neutral-600 leading-relaxed">
                          Drag to orbit, scroll to zoom, and click any concrete
                          footing, lattice section, or tension cable to inspect
                          structural status.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : diagramMode === 'foundation' ? (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                    <div className="xl:col-span-8 border border-stone-300 bg-white p-3 sm:p-5">
                      <GroundAnchorPlan2D
                        frameless
                        foundations={renderProject.foundations}
                        selectedId={selectedFoundation?.id}
                        onSelect={(id) => {
                          setSelectedFoundationId(id);
                          setSelected3DTarget({
                            kind: 'foundation',
                            foundationId: id,
                          });
                        }}
                        title="2D Foundation & Anchor Layout Plan"
                        subtitle="Select any foundation pad to inspect completion stage"
                      />
                    </div>

                    <div className="xl:col-span-4 space-y-6">
                      {selectedFoundation && (
                        <div className="border-t border-neutral-950 bg-white border-x border-b border-stone-300 p-5 space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                Selected Pad · Sector{' '}
                                {selectedFoundation.sector}
                              </div>
                              <h3 className="text-base font-bold text-neutral-950 mt-0.5">
                                {selectedFoundation.code} —{' '}
                                {selectedFoundation.name}
                              </h3>
                              <p className="text-xs text-neutral-600 mt-0.5 tabular-nums">
                                Radius from mast center:{' '}
                                {selectedFoundation.radiusM}m
                              </p>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-bold uppercase shrink-0 ${STATUS_META[selectedFoundation.status].textClass}`}
                            >
                              {STATUS_META[selectedFoundation.status].shortLabel}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-mono text-neutral-600">
                              <span>STAGE PROGRESS</span>
                              <span className="font-bold text-neutral-950 tabular-nums">
                                {STATUS_META[selectedFoundation.status].pct}%
                              </span>
                            </div>
                            <div className="h-1 bg-stone-200">
                              <div
                                className="h-full transition-all"
                                style={{
                                  width: `${STATUS_META[selectedFoundation.status].pct}%`,
                                  backgroundColor:
                                    STATUS_META[selectedFoundation.status].color,
                                }}
                              />
                            </div>
                          </div>

                          <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-stone-200 text-xs">
                            <div>
                              <dt className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                                Concrete Pour
                              </dt>
                              <dd className="font-semibold text-neutral-900 mt-0.5">
                                {selectedFoundation.pourDate
                                  ? formatDateWithWeekday(
                                      selectedFoundation.pourDate
                                    )
                                  : 'Scheduled'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                                Completion
                              </dt>
                              <dd className="font-semibold text-neutral-900 mt-0.5">
                                {selectedFoundation.completedDate
                                  ? formatDateWithWeekday(
                                      selectedFoundation.completedDate
                                    )
                                  : 'Pending'}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      )}

                      <div className="border border-stone-300 bg-white p-5 space-y-2.5">
                        <h3 className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                          Progress by Sector
                        </h3>
                        <div className="divide-y divide-stone-200">
                          {civilOverview.sectorSummaries.map((sector) => (
                            <div
                              key={sector.sector}
                              className="py-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-neutral-800">
                                  {sector.label}
                                </span>
                                <span className="font-mono text-neutral-600 tabular-nums">
                                  {sector.completedCount}/
                                  {sector.foundationCount} ·{' '}
                                  <strong className="text-neutral-950">
                                    {sector.avgProgressPct}%
                                  </strong>
                                </span>
                              </div>
                              <div className="h-0.5 bg-stone-200">
                                <div
                                  className="h-full bg-neutral-900"
                                  style={{ width: `${sector.avgProgressPct}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                    <div className="xl:col-span-6 border border-stone-300 bg-white p-3 sm:p-5">
                      <VerticalMastElevation2D
                        frameless
                        verticalMast={vmOverview.vm}
                        selectedTarget={selectedMastTarget}
                        onSelectTarget={handleSelectMastTarget}
                        title="Vertical Mast & 16-Layer Guying Elevation"
                        subtitle="Click any tower section (S01–S41) or guy layer (L01–L16)"
                        enableVerticalScale
                        defaultVerticalScale={1.5}
                        scaleOptions={[1.5, 2]}
                      />
                    </div>

                    <div className="xl:col-span-6 space-y-6">
                      <div className="border border-stone-300 bg-white p-3 sm:p-5">
                        <GroundAnchorPlan2D
                          frameless
                          foundations={renderProject.foundations}
                          anchorGuyStates={vmOverview.anchorGuyStates}
                          selectedId={
                            selectedGuyAnchorId ??
                            highlightedAnchorIds[0] ??
                            'PF-0'
                          }
                          highlightedIds={highlightedAnchorIds}
                          onSelect={handleSelectMastAnchor}
                          calloutTitle="GUY ANCHOR"
                          title="Ground Anchor Guying Connectivity Plan"
                          subtitle="Click any anchor pad to inspect linked guy levels & mast section"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {selectedTowerSection && (
                          <div className="border border-stone-300 border-t-neutral-950 bg-white p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                  Tower Section
                                </div>
                                <div className="text-sm font-bold text-neutral-950 mt-0.5 tabular-nums">
                                  {selectedTowerSection.id} ·{' '}
                                  {selectedTowerSection.elevationFromM}m –{' '}
                                  {selectedTowerSection.elevationToM}m
                                </div>
                              </div>
                              {(() => {
                                const st = getClientSectionStatusLabel(
                                  selectedTowerSection.status
                                );
                                return (
                                  <span
                                    className={`text-[10px] font-mono font-bold uppercase shrink-0 ${st.textClass}`}
                                  >
                                    {st.label}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="text-xs text-neutral-600 flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-stone-200">
                              <span>
                                Installed:{' '}
                                <strong className="text-neutral-900">
                                  {selectedTowerSection.installedDate
                                    ? formatDateWithWeekday(
                                        selectedTowerSection.installedDate
                                      )
                                    : 'Scheduled'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        )}

                        {selectedGuyLayer && (
                          <div className="border border-stone-300 border-t-neutral-950 bg-white p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                  Guy Cable Layer
                                </div>
                                <div className="text-sm font-bold text-neutral-950 mt-0.5 tabular-nums">
                                  {selectedGuyLayer.id} · Elev.{' '}
                                  {selectedGuyLayer.elevationM}m
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-mono font-bold uppercase shrink-0 ${GUY_LAYER_STATUS_META[selectedGuyLayer.status].textClass}`}
                              >
                                {
                                  GUY_LAYER_STATUS_META[selectedGuyLayer.status]
                                    .shortLabel
                                }
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-[11px] pt-2 border-t border-stone-200">
                              {(['I', 'II', 'III'] as const).map((sec) => {
                                const secProg = selectedGuyLayer.sectors[sec];
                                const anchorCode =
                                  selectedGuyLayer.anchorIds[sec];
                                return (
                                  <div key={sec}>
                                    <div className="font-mono font-bold text-neutral-900">
                                      Sec {sec} ({anchorCode})
                                    </div>
                                    <div className="text-[10px] text-neutral-600">
                                      {secProg.tensioned
                                        ? 'Tensioned'
                                        : secProg.terminated
                                          ? 'Anchored'
                                          : secProg.pulled
                                            ? 'Pulled'
                                            : 'Pending'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {selectedGuyAnchor && (
                          <div className="sm:col-span-2 border border-stone-300 bg-white p-4 flex flex-wrap items-baseline justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                                Anchor Pad Selected
                              </div>
                              <div className="text-sm font-bold text-neutral-950 mt-0.5">
                                {selectedGuyAnchor.code} (Sector{' '}
                                {selectedGuyAnchor.sector})
                              </div>
                              <div className="text-xs text-neutral-600 mt-0.5">
                                {vmOverview.anchorGuyStates[
                                  selectedGuyAnchor.id
                                ]?.totalGuys
                                  ? `${vmOverview.anchorGuyStates[selectedGuyAnchor.id].anchoredCount} anchored / ${vmOverview.anchorGuyStates[selectedGuyAnchor.id].tensionedCount} tensioned of ${vmOverview.anchorGuyStates[selectedGuyAnchor.id].totalGuys} guy cables`
                                  : 'Center Mast Base Pedestal'}
                              </div>
                            </div>
                            {vmOverview.anchorGuyStates[
                              selectedGuyAnchor.id
                            ] && (
                              <span className="text-[11px] font-mono font-bold uppercase text-sky-700">
                                {
                                  ANCHOR_GUY_STAGE_META[
                                    vmOverview.anchorGuyStates[
                                      selectedGuyAnchor.id
                                    ].stage
                                  ].shortLabel
                                }
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 03 · CURATED R2 SHOWCASE GALLERY (#gallery) */}
            {curatedGallery.length > 0 && (
              <section
                id="gallery"
                className="scroll-mt-16 border-b border-stone-300 bg-white"
              >
                <div className="max-w-7xl mx-auto px-6 sm:px-10 py-12 sm:py-16 space-y-8">
                  <div className="border-b border-neutral-950 pb-3 flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                        03 · Photography
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 mt-1">
                        Project Gallery
                      </h2>
                    </div>
                    <span className="text-xs font-mono text-neutral-500 tabular-nums">
                      {curatedGallery.length}{' '}
                      {curatedGallery.length === 1 ? 'Photograph' : 'Photographs'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                    {curatedGallery.map((photo, index) => (
                      <figure
                        key={photo.id}
                        className="group flex flex-col border border-stone-300 bg-white overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => openLightboxForUrl(photo.url)}
                          className="relative w-full aspect-[16/10] overflow-hidden bg-stone-200 cursor-zoom-in focus:outline-none"
                        >
                          <img
                            src={photo.url}
                            alt={
                              photo.caption ||
                              `${activeDto.projectName} photograph ${index + 1}`
                            }
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                          />
                          <span className="absolute top-3 left-3 px-2 py-0.5 bg-neutral-950/75 text-white text-[10px] font-mono tabular-nums">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                        </button>
                        {photo.caption && (
                          <figcaption className="px-4 py-3 bg-white border-t border-stone-200 text-xs text-neutral-700 leading-relaxed">
                            {photo.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* QUIET FOOTER & NEXT PROJECT LINKS */}
            <footer className="bg-[#F5F4F0]">
              <div className="max-w-7xl mx-auto px-6 sm:px-10 py-10 space-y-6">
                {otherPublishedProjects.length > 0 && (
                  <div className="pb-6 border-b border-stone-300 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                      More Portfolio Projects
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {otherPublishedProjects.slice(0, 4).map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() =>
                            navigateTo(`/p/${encodeURIComponent(proj.slug)}`)
                          }
                          className="text-xs font-semibold text-neutral-800 hover:text-neutral-950 hover:underline underline-offset-4 cursor-pointer"
                        >
                          {proj.projectName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-neutral-600">
                  <button
                    type="button"
                    onClick={() => navigateTo('/')}
                    className="inline-flex items-center gap-1.5 text-neutral-800 hover:text-neutral-950 underline underline-offset-4 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Firm Portfolio</span>
                  </button>

                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => void loadProjects(true)}
                      disabled={refreshing}
                      className="inline-flex items-center gap-1.5 hover:text-neutral-950 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/admin')}
                      className="hover:text-neutral-950 underline underline-offset-4 cursor-pointer"
                    >
                      Admin Sign In
                    </button>
                  </div>
                </div>
              </div>
            </footer>
          </main>
        )}

      {/* High-Contrast Fullscreen Lightbox */}
      {lightboxIndex !== null && lightboxPhotos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/95 text-white flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen project photograph"
          onClick={() => setLightboxIndex(null)}
        >
          <div className="flex items-center justify-between px-5 sm:px-8 py-4 border-b border-white/10">
            <div className="text-xs font-mono text-neutral-300 tabular-nums">
              {String(lightboxIndex + 1).padStart(2, '0')} /{' '}
              {String(lightboxPhotos.length).padStart(2, '0')}
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close fullscreen photograph"
              className="p-2 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex-1 relative flex items-center justify-center p-4 sm:p-10 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + lightboxPhotos.length) %
                      lightboxPhotos.length
                  )
                }
                aria-label="Previous photograph"
                className="absolute left-3 sm:left-6 p-3 bg-neutral-900/80 hover:bg-neutral-800 border border-white/15 text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={lightboxPhotos[lightboxIndex].url}
              alt={
                lightboxPhotos[lightboxIndex].caption ||
                activeDto?.projectName ||
                'Project photograph'
              }
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain select-none"
            />

            {lightboxPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % lightboxPhotos.length)
                }
                aria-label="Next photograph"
                className="absolute right-3 sm:right-6 p-3 bg-neutral-900/80 hover:bg-neutral-800 border border-white/15 text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {lightboxPhotos[lightboxIndex].caption && (
            <div className="px-6 py-4 border-t border-white/10 text-center text-xs sm:text-sm text-neutral-200">
              {lightboxPhotos[lightboxIndex].caption}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
