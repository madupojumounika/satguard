import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Flame,
  Layers,
  Rocket,
  Satellite,
} from 'lucide-react';
import { ExplorerCatalogTable, type CatalogViewTab } from '../components/explorer/ExplorerCatalogTable';
import { ExplorerDetailsPanel } from '../components/explorer/ExplorerDetailsPanel';
import {
  ExplorerFiltersPanel,
  type ExplorerSortKey,
} from '../components/explorer/ExplorerFiltersPanel';
import { ExplorerScatterPanel } from '../components/explorer/ExplorerScatterPanel';
import { ExplorerTracksPanel } from '../components/explorer/ExplorerTracksPanel';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { SatelliteCategoriesPanel } from '../components/orbital/SatelliteCategoriesPanel';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { missionService } from '../services/missionService';
import { orbitalService } from '../services/orbitalService';
import type { MissionAlert, PropagatedSatellite, SatelliteCategory } from '../types/mission';
import type {
  CategoryFilter,
  ObjectTypeFilter,
  OrbitalCatalogResponse,
} from '../types/orbital';

const FAVORITES_STORAGE_KEY = 'satguard_favorite_norad_ids';
const RECENT_STORAGE_KEY = 'satguard_explorer_recent_norad_ids';
const PAGE_SIZE = 8;

function buildAltitudeBins(items: PropagatedSatellite[]): number[] {
  const buckets = [0, 0, 0, 0, 0, 0];
  for (const s of items) {
    if (s.altitudeKm < 450) buckets[0] += 1;
    else if (s.altitudeKm < 650) buckets[1] += 1;
    else if (s.altitudeKm < 900) buckets[2] += 1;
    else if (s.altitudeKm < 2000) buckets[3] += 1;
    else if (s.altitudeKm < 22000) buckets[4] += 1;
    else buckets[5] += 1;
  }
  const peak = Math.max(1, ...buckets);
  return buckets.map((b) => Math.round((b / peak) * 100));
}

function MetricSparkline({
  bins,
  strokeColor,
  gradientId,
}: {
  bins: number[];
  strokeColor: string;
  gradientId: string;
}) {
  const coords = bins.map((v, i) => ({
    x: i * 20,
    y: 34 - Math.round((v / 100) * 26),
  }));
  const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L 100 38 L 0 38 Z`;

  return (
    <svg viewBox="0 0 100 38" className="h-9 w-24 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.42" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SatelliteExplorerPage() {
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState<OrbitalCatalogResponse | null>(null);
  const [alerts, setAlerts] = useState<MissionAlert[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [objectTypeFilter, setObjectTypeFilter] = useState<ObjectTypeFilter>('ALL');
  const [operatorFilter, setOperatorFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<ExplorerSortKey>('nameAsc');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [activeView, setActiveView] = useState<CatalogViewTab>('all');
  const [page, setPage] = useState(1);

  const [selectedNoradId, setSelectedNoradId] = useState<number | null>(null);
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
    } catch {
      return [];
    }
  });
  const [recentIds, setRecentIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
    } catch {
      return [];
    }
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadCatalog = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setApiError(null);

    try {
      const [catalogRes, alertsRes, favRes] = await Promise.all([
        orbitalService.getCatalog({ refresh }),
        missionService.getAlerts().catch(() => ({ alerts: [] as MissionAlert[] })),
        orbitalService.getFavorites().catch(() => null),
      ]);

      setCatalog((prev) => {
        if (catalogRes.status === 'ok' || !prev || prev.satellites.length === 0) {
          return catalogRes;
        }
        return {
          ...prev,
          error: catalogRes.error ?? 'Refresh failed; showing previously loaded catalog.',
          errorKind: catalogRes.errorKind,
        };
      });

      setAlerts(alertsRes.alerts);
      if (favRes && Array.isArray(favRes.favoriteNoradIds)) {
        setFavorites(favRes.favoriteNoradIds);
        try {
          localStorage.setItem(
            FAVORITES_STORAGE_KEY,
            JSON.stringify(favRes.favoriteNoradIds)
          );
        } catch {
          return;
        }
      }

      setSelectedNoradId((prev) => {
        if (
          prev !== null &&
          catalogRes.satellites.some((s) => s.noradId === prev)
        ) {
          return prev;
        }
        return catalogRes.satellites[0]?.noradId ?? prev;
      });
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve satellite catalog from backend.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  const allSatellites = catalog?.satellites ?? [];

  const availableOperators = useMemo(() => {
    const ops = new Set<string>();
    for (const sat of allSatellites) {
      if (sat.operator) ops.add(sat.operator);
    }
    return Array.from(ops).sort((a, b) => a.localeCompare(b));
  }, [allSatellites]);

  const counts = useMemo(() => {
    let payload = 0;
    let debris = 0;
    let rocketBody = 0;
    let unknown = 0;
    for (const sat of allSatellites) {
      if (sat.objectType === 'PAYLOAD') payload += 1;
      else if (sat.objectType === 'DEBRIS') debris += 1;
      else if (sat.objectType === 'ROCKET BODY') rocketBody += 1;
      else unknown += 1;
    }
    return {
      total: allSatellites.length,
      payload,
      debris,
      rocketBody,
      unknown,
    };
  }, [allSatellites]);

  const computedCategories = useMemo(() => {
    if (allSatellites.length === 0) return [];
    const map = new Map<SatelliteCategory, number>();
    for (const sat of allSatellites) {
      map.set(sat.category, (map.get(sat.category) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({
        category,
        count,
        percentage: Number(((count / allSatellites.length) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count);
  }, [allSatellites]);

  const handleToggleFavorite = (noradId: number) => {
    setFavorites((prev) => {
      const next = prev.includes(noradId)
        ? prev.filter((id) => id !== noradId)
        : [...prev, noradId];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
    void orbitalService
      .toggleFavorite(noradId)
      .then((res) => {
        if (Array.isArray(res.favoriteNoradIds)) {
          setFavorites(res.favoriteNoradIds);
          try {
            localStorage.setItem(
              FAVORITES_STORAGE_KEY,
              JSON.stringify(res.favoriteNoradIds)
            );
          } catch {
            return;
          }
        }
      })
      .catch(() => {});
  };

  const handleSelectSatellite = (noradId: number) => {
    setSelectedNoradId(noradId);
    setRecentIds((prev) => {
      const next = [noradId, ...prev.filter((id) => id !== noradId)].slice(0, 12);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setObjectTypeFilter('ALL');
    setOperatorFilter('ALL');
    setFavoritesOnly(false);
    setActiveView('all');
    setPage(1);
  };

  const filteredSatellites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = allSatellites.filter((sat) => {
      if (activeView === 'favorites' && !favorites.includes(sat.noradId)) {
        return false;
      }
      if (activeView === 'recent' && !recentIds.includes(sat.noradId)) {
        return false;
      }
      if (favoritesOnly && !favorites.includes(sat.noradId)) {
        return false;
      }
      if (
        q &&
        !sat.name.toLowerCase().includes(q) &&
        !String(sat.noradId).includes(q) &&
        !sat.intlDesignator.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (categoryFilter !== 'ALL' && sat.category !== categoryFilter) {
        return false;
      }
      if (objectTypeFilter !== 'ALL' && sat.objectType !== objectTypeFilter) {
        return false;
      }
      if (operatorFilter === 'UNVERIFIED' && sat.operator !== null) {
        return false;
      }
      if (
        operatorFilter !== 'ALL' &&
        operatorFilter !== 'UNVERIFIED' &&
        sat.operator !== operatorFilter
      ) {
        return false;
      }
      return true;
    });

    if (activeView === 'recent') {
      return [...filtered].sort(
        (a, b) => recentIds.indexOf(a.noradId) - recentIds.indexOf(b.noradId)
      );
    }

    return [...filtered].sort((a: PropagatedSatellite, b: PropagatedSatellite) => {
      if (sortKey === 'nameAsc') return a.name.localeCompare(b.name);
      if (sortKey === 'nameDesc') return b.name.localeCompare(a.name);
      if (sortKey === 'noradId') return a.noradId - b.noradId;
      if (sortKey === 'altitudeDesc') return b.altitudeKm - a.altitudeKm;
      if (sortKey === 'altitudeAsc') return a.altitudeKm - b.altitudeKm;
      if (sortKey === 'inclination') return a.inclinationDeg - b.inclinationDeg;
      if (sortKey === 'period') return a.orbitalPeriodMin - b.orbitalPeriodMin;
      return a.epochAgeHours - b.epochAgeHours;
    });
  }, [
    allSatellites,
    activeView,
    favorites,
    recentIds,
    favoritesOnly,
    searchQuery,
    categoryFilter,
    objectTypeFilter,
    operatorFilter,
    sortKey,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredSatellites.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [
    searchQuery,
    categoryFilter,
    objectTypeFilter,
    operatorFilter,
    favoritesOnly,
    activeView,
    sortKey,
  ]);

  const paginatedSatellites = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSatellites.slice(start, start + PAGE_SIZE);
  }, [filteredSatellites, safePage]);

  const selectedSatellite =
    allSatellites.find((s) => s.noradId === selectedNoradId) ??
    filteredSatellites[0] ??
    null;

  const isStaleFallback = catalog?.diagnostics?.cacheState === 'stale_fallback';
  const connectionStatus = apiError
    ? 'error'
    : isLoading || isRefreshing
      ? 'loading'
      : 'connected';

  const altitudeDistribution = useMemo(() => {
    const payloads = allSatellites.filter((s) => s.objectType === 'PAYLOAD');
    const debris = allSatellites.filter((s) => s.objectType === 'DEBRIS');
    const rockets = allSatellites.filter((s) => s.objectType === 'ROCKET BODY');
    return {
      total: buildAltitudeBins(allSatellites),
      payloads: buildAltitudeBins(payloads),
      debris: buildAltitudeBins(debris),
      rockets: buildAltitudeBins(rockets),
    };
  }, [allSatellites]);

  return (
    <DashboardLayout
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      satellites={allSatellites}
      onSelectSatellite={handleSelectSatellite}
      connectionStatus={connectionStatus}
      lastUpdated={catalog?.fetchedAt}
      onRefresh={() => void loadCatalog(true)}
      isRefreshing={isRefreshing}
      alerts={alerts}
    >
      <div className="relative mx-auto max-w-[1440px] space-y-3.5">
        <div
          className="pointer-events-none absolute -top-5 right-0 h-44 w-full max-w-3xl overflow-hidden opacity-45"
          style={{
            maskImage:
              'radial-gradient(ellipse 85% 95% at 75% 15%, rgba(0,0,0,1) 25%, rgba(0,0,0,0) 78%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 95% at 75% 15%, rgba(0,0,0,1) 25%, rgba(0,0,0,0) 78%)',
          }}
          aria-hidden="true"
        >
          <img
            src="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg"
            alt=""
            draggable={false}
            className="h-56 w-full object-cover object-top brightness-95 saturate-75 select-none"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 75% 0%, rgba(19,170,255,0.28) 0%, rgba(2,7,19,0.75) 75%)',
            }}
          />
        </div>

        {apiError && (
          <div
            role="alert"
            className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>
                <strong>Catalog Sync Error:</strong> {apiError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog(true)}
              className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 py-1 font-semibold hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {(isStaleFallback || (catalog?.error && allSatellites.length > 0)) && !apiError && (
          <div
            role="status"
            className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/10 px-4 py-2 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                <strong>Cached / Stale Data:</strong> {catalog?.error}
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">
              Retrieved: {catalog?.fetchedAt.slice(0, 19).replace('T', ' ')} UTC
            </span>
          </div>
        )}

        <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="sg-icon-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#13AAFF]">
              <Satellite className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-[26px]">
                Satellite Explorer
              </h1>
              <p className="text-xs text-[#91A9C1] sm:text-sm">
                Discover, explore and analyze satellites from the global catalog
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DataClassificationBadge
              classification={catalog?.classification ?? 'UNAVAILABLE_DATA'}
            />
            {catalog?.fetchedAt && (
              <span className="rounded-full border border-[#153E63] bg-[#061326]/90 px-3 py-1 font-mono text-[11px] text-[#7AD6FF] backdrop-blur-sm">
                {catalog.source}
              </span>
            )}
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sg-glass-card flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                <Satellite className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] text-[#91A9C1]">Total Satellites</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl font-bold text-[#EEF6FF]">
                    {catalog?.status === 'unavailable' && counts.total === 0
                      ? 'Unavailable'
                      : counts.total}
                  </span>
                  {counts.total > 0 && (
                    <span className="font-mono text-[10px] text-[#7AD6FF]">100%</span>
                  )}
                </div>
              </div>
            </div>
            <MetricSparkline
              bins={altitudeDistribution.total}
              strokeColor="#13AAFF"
              gradientId="sgSparkTotal"
            />
          </div>

          <div className="sg-glass-card flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] text-[#91A9C1]">Active Payloads</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl font-bold text-[#EEF6FF]">
                    {counts.total === 0 ? '--' : counts.payload}
                  </span>
                  {counts.total > 0 && (
                    <span className="font-mono text-[10px] text-violet-300">
                      {((counts.payload / counts.total) * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
            <MetricSparkline
              bins={altitudeDistribution.payloads}
              strokeColor="#8B5CF6"
              gradientId="sgSparkPayload"
            />
          </div>

          <div className="sg-glass-card flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                <Flame className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] text-[#91A9C1]">Debris Objects</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl font-bold text-[#EEF6FF]">
                    {counts.total === 0 ? '--' : counts.debris}
                  </span>
                  {counts.total > 0 && (
                    <span className="font-mono text-[10px] text-amber-300">
                      {((counts.debris / counts.total) * 100).toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
            <MetricSparkline
              bins={altitudeDistribution.debris}
              strokeColor="#F59E0B"
              gradientId="sgSparkDebris"
            />
          </div>

          <div className="sg-glass-card flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                <Rocket className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] text-[#91A9C1]">Rocket Bodies</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl font-bold text-[#EEF6FF]">
                    {counts.total === 0 ? '--' : counts.rocketBody}
                  </span>
                  {counts.unknown > 0 && (
                    <span className="font-mono text-[10px] text-emerald-300">
                      +{counts.unknown} unk
                    </span>
                  )}
                </div>
              </div>
            </div>
            <MetricSparkline
              bins={altitudeDistribution.rockets}
              strokeColor="#10B981"
              gradientId="sgSparkRockets"
            />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-3 xl:grid-cols-[235px_minmax(0,1fr)_310px]">
          <div>
            <ExplorerFiltersPanel
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              categoryFilter={categoryFilter}
              onChangeCategory={setCategoryFilter}
              objectTypeFilter={objectTypeFilter}
              onChangeObjectType={setObjectTypeFilter}
              operatorFilter={operatorFilter}
              onChangeOperator={setOperatorFilter}
              availableOperators={availableOperators}
              sortKey={sortKey}
              onChangeSortKey={setSortKey}
              favoritesOnly={favoritesOnly}
              onToggleFavoritesOnly={() => setFavoritesOnly((prev) => !prev)}
              onResetAll={handleResetFilters}
              onRefresh={() => void loadCatalog(true)}
              isRefreshing={isRefreshing}
            />
          </div>

          <div className="min-w-0">
            <ExplorerCatalogTable
              activeView={activeView}
              onChangeView={setActiveView}
              totalCatalogCount={allSatellites.length}
              favoritesCount={favorites.filter((id) =>
                allSatellites.some((s) => s.noradId === id)
              ).length}
              recentCount={recentIds.filter((id) =>
                allSatellites.some((s) => s.noradId === id)
              ).length}
              paginatedSatellites={paginatedSatellites}
              totalFilteredCount={filteredSatellites.length}
              selectedNoradId={selectedSatellite?.noradId ?? null}
              favorites={favorites}
              page={safePage}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              onChangePage={setPage}
              onSelectSatellite={handleSelectSatellite}
              onToggleFavorite={handleToggleFavorite}
              onOpenDetails={(noradId) => navigate(`/orbital-intelligence?noradId=${noradId}`)}
              isLoading={isLoading}
              isUnavailable={catalog?.status === 'unavailable'}
              onResetFilters={handleResetFilters}
              onRetry={() => void loadCatalog(true)}
            />
          </div>

          <div>
            <ExplorerDetailsPanel
              satellite={selectedSatellite}
              fetchedAt={catalog?.fetchedAt}
              isFavorite={
                selectedSatellite ? favorites.includes(selectedSatellite.noradId) : false
              }
              onToggleFavorite={handleToggleFavorite}
            />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-3">
            <SatelliteCategoriesPanel
              categories={computedCategories}
              totalCount={allSatellites.length}
              activeCategory={categoryFilter}
              onSelectCategory={setCategoryFilter}
            />
          </div>

          <div className="xl:col-span-5">
            <ExplorerTracksPanel
              satellites={filteredSatellites}
              selectedSatellite={selectedSatellite}
              onSelectSatellite={handleSelectSatellite}
            />
          </div>

          <div className="md:col-span-2 xl:col-span-4">
            <ExplorerScatterPanel
              satellites={filteredSatellites}
              onSelectSatellite={handleSelectSatellite}
            />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
