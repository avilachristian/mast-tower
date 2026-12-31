import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  Lock,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  DEFAULT_FIRM_PORTFOLIO_SETTINGS,
  filterPortfolioProjects,
} from '@/entities/project/portfolio';
import type {
  PortfolioDisciplineCategory,
  PortfolioProjectCardDto,
  PortfolioProjectStatus,
  PublicPortfolioResponseDto,
} from '@/entities/project/types';
import { apiClient, ApiError } from '@/shared/api/client';
import { navigateTo } from '@/shared/lib/router';
import { idbGet, idbSet } from '@/shared/storage/indexedDb';

const PORTFOLIO_CACHE_KEY = 'mast2-firm-portfolio-cache-v1';
const DEFAULT_HERO_FALLBACK_URL = '/images/portfolio-hero-mast.jpg';

interface CachedPortfolioSnapshot {
  updatedAt: string;
  data: PublicPortfolioResponseDto;
}

function ArchitecturalSchematicFallback({
  discipline,
  towerHeightM,
  projectName,
}: {
  discipline: PortfolioDisciplineCategory;
  towerHeightM: number;
  projectName: string;
}) {
  return (
    <div
      className="w-full h-full bg-stone-100 flex flex-col items-center justify-center p-6 text-neutral-700 select-none relative overflow-hidden"
      role="img"
      aria-label={`${projectName} engineering schematic`}
    >
      <svg
        viewBox="0 0 360 210"
        className="w-full max-w-[280px] h-auto text-neutral-800"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle blueprint grid lines */}
        <g stroke="#D6D3D1" strokeWidth="0.75">
          <line x1="20" y1="180" x2="340" y2="180" />
          <line x1="20" y1="140" x2="340" y2="140" strokeDasharray="3 3" />
          <line x1="20" y1="100" x2="340" y2="100" strokeDasharray="3 3" />
          <line x1="20" y1="60" x2="340" y2="60" strokeDasharray="3 3" />
        </g>

        {discipline === 'lidar' ? (
          <g stroke="currentColor" strokeWidth="1.5">
            {/* Fenced 6x4m LiDAR enclosure isometric/elevation schematic */}
            <rect x="95" y="128" width="170" height="52" fill="#FFFFFF" stroke="#171717" />
            <line x1="125" y1="128" x2="125" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="155" y1="128" x2="155" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="205" y1="128" x2="205" y2="180" stroke="#737373" strokeWidth="1" />
            <line x1="235" y1="128" x2="235" y2="180" stroke="#737373" strokeWidth="1" />
            {/* Solar PV array angled */}
            <polygon points="118,128 168,94 218,94 168,128" fill="#E7E5E4" stroke="#171717" />
            <line x1="143" y1="111" x2="193" y2="111" stroke="#525252" strokeWidth="1" />
            {/* LiDAR sensor head & mast pole */}
            <line x1="226" y1="128" x2="226" y2="66" stroke="#171717" strokeWidth="2.5" />
            <rect x="216" y="54" width="20" height="14" fill="#171717" />
            {/* Vertical laser scan beams */}
            <line x1="226" y1="54" x2="204" y2="22" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
            <line x1="226" y1="54" x2="226" y2="18" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
            <line x1="226" y1="54" x2="248" y2="22" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="3 3" />
          </g>
        ) : (
          <g stroke="currentColor">
            {/* Guyed lattice meteorological mast elevation schematic */}
            {/* Principal concrete pad */}
            <rect x="164" y="172" width="32" height="8" fill="#171717" />
            {/* Outer anchor pads */}
            <rect x="46" y="175" width="12" height="5" fill="#525252" />
            <rect x="94" y="175" width="12" height="5" fill="#525252" />
            <rect x="254" y="175" width="12" height="5" fill="#525252" />
            <rect x="302" y="175" width="12" height="5" fill="#525252" />
            {/* Lattice column */}
            <line x1="175" y1="24" x2="175" y2="172" stroke="#171717" strokeWidth="1.75" />
            <line x1="185" y1="24" x2="185" y2="172" stroke="#171717" strokeWidth="1.75" />
            {[36, 56, 76, 96, 116, 136, 156].map((y) => (
              <g key={y} stroke="#171717" strokeWidth="1">
                <line x1="175" y1={y} x2="185" y2={y + 16} />
                <line x1="185" y1={y} x2="175" y2={y + 16} />
              </g>
            ))}
            {/* Guy wires */}
            <line x1="175" y1="36" x2="52" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="185" y1="36" x2="308" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="175" y1="84" x2="100" y2="175" stroke="#525252" strokeWidth="0.9" />
            <line x1="185" y1="84" x2="260" y2="175" stroke="#525252" strokeWidth="0.9" />
            {/* Top anemometer boom */}
            <line x1="162" y1="28" x2="198" y2="28" stroke="#171717" strokeWidth="1.5" />
            <line x1="180" y1="14" x2="180" y2="24" stroke="#171717" strokeWidth="1.5" />
          </g>
        )}
      </svg>
      <div className="mt-2 font-mono text-[10px] tracking-widest uppercase text-neutral-500">
        {discipline === 'lidar'
          ? '6×4m PV LiDAR Station Schematic'
          : `${towerHeightM || 120}m Guyed Lattice Mast Schematic`}
      </div>
    </div>
  );
}

function ProjectCoverImage({
  card,
  className = '',
}: {
  card: PortfolioProjectCardDto;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!card.coverPhotoUrl || imgFailed) {
    return (
      <div className={`w-full min-w-0 ${className}`}>
        <ArchitecturalSchematicFallback
          discipline={card.discipline}
          towerHeightM={card.towerHeightM}
          projectName={card.projectName}
        />
      </div>
    );
  }

  return (
    <div className={`w-full min-w-0 overflow-hidden bg-stone-200 ${className}`}>
      <img
        src={card.coverPhotoUrl}
        alt={`${card.projectName} site cover photograph`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
  );
}

function formatDisciplineLabel(card: PortfolioProjectCardDto): string {
  if (card.discipline === 'general_construction') {
    return card.scopeSummary?.trim() || 'General Construction';
  }
  if (card.discipline === 'lidar') return 'PV LiDAR Station';
  if (card.phaseMode === 'foundation') return 'Mast Civil Foundations';
  if (card.phaseMode === 'vertical_mast') return 'Vertical Mast Erection';
  return `${card.towerHeightM}m Guyed Met Mast`;
}

function formatPhaseBreakdown(card: PortfolioProjectCardDto): string {
  if (card.discipline === 'general_construction') {
    return `Scope Progress ${card.generalConstructionPct ?? card.completionPct}%`;
  }
  if (card.discipline === 'lidar') {
    return `Station Readiness ${card.lidarPct ?? card.completionPct}%`;
  }
  const parts: string[] = [];
  if (card.foundationPct !== undefined) {
    parts.push(`Foundations ${card.foundationPct}%`);
  }
  if (card.verticalMastPct !== undefined) {
    parts.push(`Vertical Mast ${card.verticalMastPct}%`);
  }
  return parts.join(' · ') || `Overall ${card.completionPct}%`;
}

function formatDossierCapabilities(card: PortfolioProjectCardDto): string {
  const caps = [
    card.discipline === 'general_construction'
      ? 'Work Packages'
      : card.discipline === 'lidar'
        ? '2D Station Plan'
        : '2D Plans',
  ];
  if (card.discipline === 'mast' && card.show3DModel) caps.push('3D Model');
  if (card.showPhotos && card.photoCount > 0) {
    caps.push(
      `${card.photoCount} ${card.photoCount === 1 ? 'Photo' : 'Photos'}`
    );
  }
  return caps.join(' · ');
}

export function FirmPortfolioView() {
  const [data, setData] = useState<PublicPortfolioResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usingCache, setUsingCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  // Interactive filter state
  const [disciplineFilter, setDisciplineFilter] = useState<
    'all' | PortfolioDisciplineCategory
  >('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | PortfolioProjectStatus
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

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

  const loadPortfolio = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const fresh = await apiClient.fetchClientPortfolio();
      setData(fresh);
      setUsingCache(false);
      setCachedAt(null);
      setHeroImgFailed(false);
      setLogoImgFailed(false);
      await idbSet<CachedPortfolioSnapshot>(PORTFOLIO_CACHE_KEY, {
        updatedAt: new Date().toISOString(),
        data: fresh,
      }).catch(() => undefined);
    } catch (err) {
      const cached = await idbGet<CachedPortfolioSnapshot>(
        PORTFOLIO_CACHE_KEY
      ).catch(() => null);
      if (cached?.data) {
        setData(cached.data);
        setUsingCache(true);
        setCachedAt(cached.updatedAt);
      } else {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Unable to load the firm portfolio right now. Please check your connection and try again.';
        setError(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPortfolio(false);
  }, [loadPortfolio]);

  const openProjectDossier = useCallback((slug: string) => {
    navigateTo(`/p/${encodeURIComponent(slug)}`);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const firm = data?.firm ?? DEFAULT_FIRM_PORTFOLIO_SETTINGS;
  const stats = data?.stats;
  const allProjects = useMemo(() => data?.projects ?? [], [data?.projects]);

  const isFiltered =
    disciplineFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const filteredProjects = useMemo(
    () =>
      filterPortfolioProjects(allProjects, {
        discipline: disciplineFilter,
        status: statusFilter,
        query: searchQuery,
      }),
    [allProjects, disciplineFilter, statusFilter, searchQuery]
  );

  const spotlightProject = useMemo(() => {
    if (!data?.spotlightId) return allProjects[0] ?? null;
    return (
      allProjects.find((p) => p.id === data.spotlightId) ??
      allProjects[0] ??
      null
    );
  }, [allProjects, data?.spotlightId]);

  const gridProjects = useMemo(() => {
    if (isFiltered || !spotlightProject) return filteredProjects;
    return filteredProjects.filter((p) => p.id !== spotlightProject.id);
  }, [filteredProjects, isFiltered, spotlightProject]);

  const resolvedHeroImage =
    firm.heroImageUrl ||
    spotlightProject?.coverPhotoUrl ||
    DEFAULT_HERO_FALLBACK_URL;

  const resetFilters = () => {
    setDisciplineFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  if (loading && !data) {
    return (
      <div className="min-h-dvh bg-[#F5F4F0] text-neutral-950">
        <header className="border-b border-stone-300 bg-white">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
            <div className="h-5 w-48 bg-stone-200 animate-pulse" />
            <div className="h-8 w-28 bg-stone-200 animate-pulse" />
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-6 sm:px-10 py-14 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-6 space-y-4">
              <div className="h-4 w-32 bg-stone-200 animate-pulse" />
              <div className="h-12 w-full bg-stone-200 animate-pulse" />
              <div className="h-12 w-3/4 bg-stone-200 animate-pulse" />
              <div className="h-20 w-full bg-stone-200 animate-pulse" />
            </div>
            <div className="lg:col-span-6 h-80 bg-stone-200 animate-pulse" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-white border border-stone-300 p-5 animate-pulse" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-dvh bg-[#F5F4F0] text-neutral-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-300 p-8 space-y-5">
          <div className="font-mono text-xs text-neutral-500">
            Portfolio Unavailable
          </div>
          <h1 className="text-xl font-bold tracking-tight text-neutral-950">
            Unable to load selected projects
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed">{error}</p>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void loadPortfolio(true)}
              className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/admin')}
              className="px-4 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-800 text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Admin Sign In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F5F4F0] text-neutral-950 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-300">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-3 text-base sm:text-lg font-bold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 min-w-0"
          >
            {firm.logoUrl && !logoImgFailed && (
              <img
                src={firm.logoUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="h-7 w-auto max-w-[110px] object-contain shrink-0"
              />
            )}
            <span className="truncate max-w-[210px] sm:max-w-[360px] lg:max-w-[440px]">
              {firm.firmName}
            </span>
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Portfolio sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600"
          >
            <a
              href="#overview"
              className="hover:text-neutral-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#impact"
              className="hover:text-neutral-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Track Record
            </a>
            <a
              href="#selected-works"
              className="hover:text-neutral-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Selected Works
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('/admin')}
              className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Admin Sign In</span>
            </button>
          </div>
        </div>
      </header>

      {/* Offline / Cached Snapshot Banner (only when needed) */}
      {(usingCache || !isOnline) && (
        <div className="border-b border-stone-300 bg-stone-200/80 text-neutral-800">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                Showing cached portfolio snapshot
                {cachedAt
                  ? ` · Saved ${formatDateWithWeekday(cachedAt.slice(0, 10))}`
                  : ''}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void loadPortfolio(true)}
              disabled={refreshing}
              className="underline underline-offset-4 hover:text-neutral-950 disabled:opacity-50 cursor-pointer"
            >
              {refreshing ? 'Refreshing...' : 'Retry live sync'}
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Split Editorial Hero */}
        <section
          id="overview"
          className="max-w-7xl mx-auto px-6 sm:px-10 py-10 sm:py-14 lg:py-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-8 lg:gap-12">
            {/* Left Column: Typographic Hierarchy */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-1">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 font-mono">
                  <span>{firm.locationLabel || 'Engineering Portfolio'}</span>
                  {allProjects.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {allProjects.length}{' '}
                        {allProjects.length === 1 ? 'Selected Project' : 'Selected Projects'}
                      </span>
                    </>
                  )}
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.08] text-neutral-950 [text-wrap:balance]">
                  {firm.headline}
                </h1>

                <p className="text-[15px] sm:text-base leading-relaxed text-neutral-700 max-w-xl">
                  {firm.tagline}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <a
                  href="#selected-works"
                  className="px-5 py-3 bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-medium inline-flex items-center gap-2.5 transition-colors whitespace-nowrap"
                >
                  <span>Browse Selected Works</span>
                  <ArrowDownRight className="w-4 h-4 shrink-0" />
                </a>
                {spotlightProject && (
                  <button
                    type="button"
                    onClick={() => openProjectDossier(spotlightProject.slug)}
                    className="text-sm font-medium text-neutral-800 hover:text-neutral-950 underline underline-offset-4 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Open Featured Dossier</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Matching-Height Editorial Photograph */}
            <div className="lg:col-span-6 flex flex-col">
              <div className="flex-1 min-h-[260px] sm:min-h-[340px] lg:min-h-[380px] border border-stone-300 bg-stone-200 overflow-hidden relative">
                {!heroImgFailed ? (
                  <img
                    src={resolvedHeroImage}
                    alt={`${firm.firmName} engineering installation overview`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ArchitecturalSchematicFallback
                    discipline={spotlightProject?.discipline ?? 'mast'}
                    towerHeightM={spotlightProject?.towerHeightM ?? 120}
                    projectName={firm.firmName}
                  />
                )}
              </div>
              {spotlightProject && !firm.heroImageUrl && spotlightProject.coverPhotoUrl && (
                <div className="pt-2.5 flex items-center justify-between gap-4 text-xs text-neutral-600">
                  <span className="truncate">
                    Featured site: {spotlightProject.projectName}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {spotlightProject.completionPct}% complete
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-Width Aggregate Firm Impact Strip (below hero split) */}
        {stats && allProjects.length > 0 && (
          <section
            id="impact"
            aria-label="Aggregate firm portfolio metrics"
            className="border-y border-stone-300 bg-white"
          >
            <div className="max-w-7xl mx-auto px-6 sm:px-10">
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-stone-300">
                <div className="py-6 sm:px-6 first:sm:pl-0 last:sm:pr-0">
                  <div className="text-xs text-neutral-500">
                    Published Projects
                  </div>
                  <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-neutral-950">
                    {stats.totalProjects}
                  </div>
                  <div className="mt-1 text-xs text-neutral-600 tabular-nums">
                    {stats.completedProjects} completed · {stats.inProgressProjects} active
                  </div>
                </div>

                <div className="py-6 sm:px-6">
                  <div className="text-xs text-neutral-500">
                    Installed Scope
                  </div>
                  <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-neutral-950">
                    {stats.totalTowerHeightM > 0
                      ? `${stats.totalTowerHeightM.toLocaleString()} m`
                      : `${stats.lidarStationCount} ${stats.lidarStationCount === 1 ? 'Station' : 'Stations'}`}
                  </div>
                  <div className="mt-1 text-xs text-neutral-600 tabular-nums">
                    {stats.mastProjectCount > 0 && stats.lidarStationCount > 0
                      ? `${stats.mastProjectCount} met ${stats.mastProjectCount === 1 ? 'mast' : 'masts'} · ${stats.lidarStationCount} PV LiDAR`
                      : stats.mastProjectCount > 0
                        ? `Across ${stats.mastProjectCount} guyed ${stats.mastProjectCount === 1 ? 'mast' : 'masts'}`
                        : 'Autonomous PV LiDAR installations'}
                  </div>
                </div>

                <div className="py-6 sm:px-6">
                  <div className="text-xs text-neutral-500">
                    Average Progress
                  </div>
                  <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-neutral-950">
                    {stats.averageCompletionPct}%
                  </div>
                  <div className="mt-1 text-xs text-neutral-600">
                    Weighted across active engineering phases
                  </div>
                </div>

                <div className="py-6 sm:px-6 last:sm:pr-0">
                  <div className="text-xs text-neutral-500">
                    Field Documentation
                  </div>
                  <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-neutral-950">
                    {stats.totalDailyLogs.toLocaleString()}
                  </div>
                  <div className="mt-1 text-xs text-neutral-600 tabular-nums">
                    Daily logs · {stats.totalFieldPhotos.toLocaleString()} site photos
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Selected Works Directory */}
        <section
          id="selected-works"
          className="max-w-7xl mx-auto px-6 sm:px-10 py-12 sm:py-16 space-y-8"
        >
          {/* Section Header & Filter Controls */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-300 pb-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950">
                  01. Selected Works
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Select any project to inspect interactive 2D drawings, 3D tower views, field photo logs, and printable status reports.
                </p>
              </div>
              {allProjects.length > 0 && (
                <div className="text-xs font-mono tabular-nums text-neutral-600">
                  Showing {filteredProjects.length} of {allProjects.length}{' '}
                  {allProjects.length === 1 ? 'project' : 'projects'}
                </div>
              )}
            </div>

            {allProjects.length > 0 && (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Discipline segmented control */}
                  <div
                    role="group"
                    aria-label="Filter by project type"
                    className="inline-flex items-center p-1 bg-stone-200/80 border border-stone-300"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Types' },
                        { id: 'mast', label: 'Mast & Foundation' },
                        { id: 'lidar', label: 'PV LiDAR' },
                        { id: 'general_construction', label: 'General Construction' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDisciplineFilter(opt.id)}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          disciplineFilter === opt.id
                            ? 'bg-neutral-950 text-white'
                            : 'text-neutral-700 hover:text-neutral-950'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Status segmented control */}
                  <div
                    role="group"
                    aria-label="Filter by completion status"
                    className="inline-flex items-center p-1 bg-stone-200/80 border border-stone-300"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Status' },
                        { id: 'completed', label: 'Completed' },
                        { id: 'in_progress', label: 'In Progress' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          statusFilter === opt.id
                            ? 'bg-neutral-950 text-white'
                            : 'text-neutral-700 hover:text-neutral-950'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search Box */}
                <div className="relative w-full lg:w-72">
                  <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search site, location, client..."
                    aria-label="Search portfolio projects"
                    className="w-full h-9 pl-8 pr-8 bg-white border border-stone-300 focus:border-neutral-950 focus:outline-none text-xs text-neutral-950 placeholder:text-neutral-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Empty Portfolio State */}
          {allProjects.length === 0 ? (
            <div className="border border-stone-300 bg-white p-10 sm:p-14 text-center space-y-4">
              <h3 className="text-xl font-bold text-neutral-950">
                Portfolio Projects Are Being Curated
              </h3>
              <p className="text-sm text-neutral-600 max-w-md mx-auto leading-relaxed">
                No engineering projects have been published to the firm portfolio yet. Administrators can publish and order selected projects from Admin Settings.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigateTo('/admin')}
                  className="px-5 py-2.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Open Admin Workspace</span>
                </button>
              </div>
            </div>
          ) : filteredProjects.length === 0 ? (
            /* Empty Filter Match State */
            <div className="border border-stone-300 bg-white p-10 text-center space-y-4">
              <h3 className="text-base font-bold text-neutral-950">
                No matching portfolio projects
              </h3>
              <p className="text-sm text-neutral-600">
                No published sites match your current filter selection.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Spotlight Featured Project Card (Wide Editorial Split when unfiltered) */}
              {!isFiltered && spotlightProject && (
                <article
                  onClick={() => openProjectDossier(spotlightProject.slug)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openProjectDossier(spotlightProject.slug);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open featured project dossier: ${spotlightProject.projectName}`}
                  className="grid grid-cols-1 lg:grid-cols-12 items-stretch border border-stone-300 hover:border-neutral-950 bg-white overflow-hidden transition-colors duration-200 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
                >
                  <ProjectCoverImage
                    card={spotlightProject}
                    className="lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[300px]"
                  />

                  <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-stone-300">
                    <div className="space-y-4">
                      {/* Unboxed Metadata Line */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-neutral-600">
                        <span className="font-semibold text-neutral-950">
                          Featured Work
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDisciplineLabel(spotlightProject)}</span>
                        {spotlightProject.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{spotlightProject.location}</span>
                          </>
                        )}
                      </div>

                      <h3 className="text-2xl font-bold tracking-tight text-neutral-950 group-hover:underline underline-offset-4">
                        {spotlightProject.projectName}
                      </h3>

                      <p className="text-sm text-neutral-600 leading-relaxed line-clamp-3">
                        {spotlightProject.summary}
                      </p>

                      {(spotlightProject.clientName || spotlightProject.referenceNo) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 pt-1">
                          {spotlightProject.clientName && (
                            <span>Client: {spotlightProject.clientName}</span>
                          )}
                          {spotlightProject.clientName && spotlightProject.referenceNo && (
                            <span aria-hidden="true">·</span>
                          )}
                          {spotlightProject.referenceNo && (
                            <span className="font-mono">
                              Ref. {spotlightProject.referenceNo}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-4 pt-4 border-t border-stone-200">
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span
                            className={`font-medium ${
                              spotlightProject.status === 'completed'
                                ? 'text-emerald-800'
                                : 'text-neutral-800'
                            }`}
                          >
                            {spotlightProject.status === 'completed'
                              ? 'Completed'
                              : 'In Progress'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-neutral-950">
                            {spotlightProject.completionPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-stone-200 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              spotlightProject.status === 'completed'
                                ? 'bg-emerald-700'
                                : 'bg-neutral-950'
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, spotlightProject.completionPct))}%`,
                            }}
                          />
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-neutral-500">
                          {formatPhaseBreakdown(spotlightProject)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 pt-2 border-t border-stone-200">
                        <span className="text-[11px] text-neutral-500 truncate">
                          {formatDossierCapabilities(spotlightProject)}
                        </span>
                        <span className="text-xs font-semibold text-neutral-950 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                          <span>Open Presentation</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* Remaining Selected Works Grid */}
              {gridProjects.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
                  {gridProjects.map((card, index) => (
                    <article
                      key={card.id}
                      onClick={() => openProjectDossier(card.slug)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProjectDossier(card.slug);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open project dossier: ${card.projectName}`}
                      className="border border-stone-300 hover:border-neutral-950 bg-white flex flex-col transition-colors duration-200 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
                    >
                      <ProjectCoverImage
                        card={card}
                        className="aspect-[16/10] w-full border-b border-stone-200"
                      />

                      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-neutral-600">
                            <span className="tabular-nums text-neutral-400">
                              {String(
                                (!isFiltered && spotlightProject ? index + 2 : index + 1)
                              ).padStart(2, '0')}.
                            </span>
                            <span>{formatDisciplineLabel(card)}</span>
                            {card.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[200px]">
                                  {card.location}
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-950 group-hover:underline underline-offset-4">
                            {card.projectName}
                          </h3>

                          <p className="text-sm text-neutral-600 leading-relaxed line-clamp-2">
                            {card.summary}
                          </p>

                          {(card.clientName || card.lastUpdated) && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                              {card.clientName && <span>{card.clientName}</span>}
                              {card.clientName && card.lastUpdated && (
                                <span aria-hidden="true">·</span>
                              )}
                              {card.lastUpdated && (
                                <span>Updated {card.lastUpdated}</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 pt-4 border-t border-stone-200">
                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span
                                className={`font-medium ${
                                  card.status === 'completed'
                                    ? 'text-emerald-800'
                                    : 'text-neutral-800'
                                }`}
                              >
                                {card.status === 'completed'
                                  ? 'Completed'
                                  : 'In Progress'}
                              </span>
                              <span className="font-mono font-bold tabular-nums text-neutral-950">
                                {card.completionPct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-stone-200 overflow-hidden">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  card.status === 'completed'
                                    ? 'bg-emerald-700'
                                    : 'bg-neutral-950'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, card.completionPct))}%`,
                                }}
                              />
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-neutral-500">
                              {formatPhaseBreakdown(card)}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4 pt-2 border-t border-stone-200">
                            <span className="text-[11px] text-neutral-500 truncate">
                              {formatDossierCapabilities(card)}
                            </span>
                            <span className="text-xs font-semibold text-neutral-950 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                              <span>Open Presentation</span>
                              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Quiet Minimal Editorial Footer */}
      <footer className="border-t border-stone-300 bg-white">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-neutral-600">
          <div className="space-y-1">
            <div className="font-semibold text-neutral-950">
              {firm.firmName}
              {firm.locationLabel ? ` · ${firm.locationLabel}` : ''}
            </div>
            {(firm.contactEmail || firm.contactPhone || firm.websiteUrl) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-neutral-600">
                {firm.contactEmail && (
                  <a
                    href={`mailto:${firm.contactEmail}`}
                    className="hover:text-neutral-950 underline underline-offset-4"
                  >
                    {firm.contactEmail}
                  </a>
                )}
                {firm.contactPhone && <span>{firm.contactPhone}</span>}
                {firm.websiteUrl && (
                  <a
                    href={firm.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-neutral-950 underline underline-offset-4"
                  >
                    {firm.websiteUrl.replace(/^https?:\/\//i, '')}
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <button
              type="button"
              onClick={() => void loadPortfolio(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 hover:text-neutral-950 underline underline-offset-4 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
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
      </footer>
    </div>
  );
}
