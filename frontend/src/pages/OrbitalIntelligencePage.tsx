import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Calendar,
  Compass,
  Crosshair,
  Database,
  Globe,
  Play,
  RefreshCw,
  Satellite,
} from 'lucide-react';
import { GlobalOrbitalTracksPanel } from '../components/orbital/GlobalOrbitalTracksPanel';
import { OrbitalAnalysisTab } from '../components/orbital/OrbitalAnalysisTab';
import { OrbitalEarthPanel } from '../components/orbital/OrbitalEarthPanel';
import { OrbitalParametersPanel } from '../components/orbital/OrbitalParametersPanel';
import { OrbitPredictionPanel } from '../components/orbital/OrbitPredictionPanel';
import { OrbitSimulatorTab } from '../components/orbital/OrbitSimulatorTab';
import { SatelliteCategoriesPanel } from '../components/orbital/SatelliteCategoriesPanel';
import { SatelliteTrackingTab } from '../components/orbital/SatelliteTrackingTab';
import { SelectedSatellitePanel } from '../components/orbital/SelectedSatellitePanel';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { missionService } from '../services/missionService';
import { orbitalService, TIME_HORIZON_HOURS } from '../services/orbitalService';
import type { MissionAlert, PropagatedSatellite, SatelliteCategory } from '../types/mission';
import type {
  CatalogSortKey,
  CategoryFilter,
  ObjectTypeFilter,
  OrbitalCatalogResponse,
  OrbitalTabId,
  OrbitPropagationResponse,
  TimeHorizonKey,
} from '../types/orbital';

const FAVORITES_STORAGE_KEY = 'satguard_favorite_norad_ids';
const TIME_HORIZONS: TimeHorizonKey[] = ['1h', '6h', '24h', '7d', '30d'];

const TABS: Array<{ id: OrbitalTabId; label: string; icon: typeof Globe }> = [
  { id: '3d', label: '3D Visualization', icon: Globe },
  { id: 'analysis', label: 'Orbital Analysis', icon: Activity },
  { id: 'tracking', label: 'Satellite Tracking', icon: Crosshair },
  { id: 'simulator', label: 'Orbit Simulator', icon: Play },
];

function toDatetimeLocalUtc(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  return d.toISOString().slice(0, 16);
}

export function OrbitalIntelligencePage() {
  const [searchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<OrbitalCatalogResponse | null>(null);
  const [alerts, setAlerts] = useState<MissionAlert[]>([]);
  const [activeTab, setActiveTab] = useState<OrbitalTabId>('3d');
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizonKey>('24h');
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);

  const [selectedNoradId, setSelectedNoradId] = useState<number | null>(() => {
    const param = Number(searchParams.get('noradId'));
    return Number.isInteger(param) && param > 0 ? param : null;
  });
  const [invalidSelectionError, setInvalidSelectionError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [objectTypeFilter, setObjectTypeFilter] = useState<ObjectTypeFilter>('ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortKey, setSortKey] = useState<CatalogSortKey>('name');
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
    } catch {
      return [];
    }
  });

  const [propagation, setPropagation] = useState<OrbitPropagationResponse | null>(null);
  const [predictionIndex, setPredictionIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(5);
  const [targetTimestampLocal, setTargetTimestampLocal] = useState(() => toDatetimeLocalUtc());
  const [appliedTimestampIso, setAppliedTimestampIso] = useState<string | undefined>(undefined);
  const [observerLat, setObserverLat] = useState('');
  const [observerLon, setObserverLon] = useState('');
  const [submittedObserver, setSubmittedObserver] = useState<{ lat: string; lon: string }>({
    lat: '',
    lon: '',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPropagating, setIsPropagating] = useState(false);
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

      setCatalog(catalogRes);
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
        if (prev !== null) {
          if (catalogRes.satellites.some((s) => s.noradId === prev)) {
            setInvalidSelectionError(null);
            return prev;
          }
          setInvalidSelectionError(`Requested NORAD ID ${prev} is not in the active catalog.`);
        }
        return catalogRes.satellites[0]?.noradId ?? null;
      });
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to reach Orbital Intelligence API.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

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

  const filteredSatellites = useMemo(() => {
    const all = catalog?.satellites ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = all.filter((sat) => {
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
      if (favoritesOnly && !favorites.includes(sat.noradId)) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a: PropagatedSatellite, b: PropagatedSatellite) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name);
      return a[sortKey] - b[sortKey];
    });
  }, [catalog?.satellites, searchQuery, categoryFilter, objectTypeFilter, favoritesOnly, favorites, sortKey]);

  const computedCategories = useMemo(() => {
    const base = catalog?.satellites ?? [];
    if (base.length === 0) return [];
    const counts = new Map<SatelliteCategory, number>();
    for (const sat of base) {
      counts.set(sat.category, (counts.get(sat.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({
        category,
        count,
        percentage: Number(((count / base.length) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count);
  }, [catalog?.satellites]);

  const selectedSatellite = useMemo(() => {
    const all = catalog?.satellites ?? [];
    if (selectedNoradId === null) return null;
    return all.find((s) => s.noradId === selectedNoradId) ?? null;
  }, [catalog?.satellites, selectedNoradId]);

  useEffect(() => {
    if (!selectedNoradId || !catalog || catalog.status !== 'ok') {
      setPropagation(null);
      return;
    }

    let active = true;
    setIsPropagating(true);
    const parsedLat = submittedObserver.lat.trim() !== '' ? Number(submittedObserver.lat) : null;
    const parsedLon = submittedObserver.lon.trim() !== '' ? Number(submittedObserver.lon) : null;

    orbitalService
      .propagate({
        noradId: selectedNoradId,
        timestamp: appliedTimestampIso,
        horizonHours: TIME_HORIZON_HOURS[timeHorizon],
        observerLat: parsedLat,
        observerLon: parsedLon,
      })
      .then((res) => {
        if (!active) return;
        setPropagation(res);
        setPredictionIndex(0);
        if (res.status === 'invalid') {
          setInvalidSelectionError(res.error ?? 'Invalid satellite selection.');
        } else {
          setInvalidSelectionError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setApiError(
          err instanceof Error ? err.message : 'Unable to propagate orbital trajectory.'
        );
      })
      .finally(() => {
        if (active) setIsPropagating(false);
      });

    return () => {
      active = false;
    };
  }, [selectedNoradId, catalog, timeHorizon, appliedTimestampIso, submittedObserver]);

  const predictionPoints = propagation?.predictionPoints ?? [];
  const activePredictionPoint =
    isPlaying || predictionIndex > 0 || Boolean(appliedTimestampIso)
      ? (predictionPoints[Math.min(predictionIndex, Math.max(0, predictionPoints.length - 1))] ?? null)
      : null;

  useEffect(() => {
    if (!isPlaying || predictionPoints.length < 2) return;
    const intervalMs = Math.max(60, Math.round(900 / playbackSpeed));
    const id = window.setInterval(() => {
      setPredictionIndex((prev) => (prev + 1) % predictionPoints.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, playbackSpeed, predictionPoints.length]);

  const handleSelectSatellite = (noradId: number) => {
    setInvalidSelectionError(null);
    setSelectedNoradId(noradId);
    setPredictionIndex(0);
  };

  const handleApplyTimestamp = () => {
    if (!targetTimestampLocal) return;
    const iso = `${targetTimestampLocal}:00.000Z`;
    if (!Number.isNaN(Date.parse(iso))) {
      setIsPlaying(false);
      setAppliedTimestampIso(iso);
    }
  };

  const handleResetToNow = () => {
    setIsPlaying(false);
    setPredictionIndex(0);
    setAppliedTimestampIso(undefined);
    setTargetTimestampLocal(toDatetimeLocalUtc());
  };

  const connectionStatus = apiError
    ? 'error'
    : isLoading || isRefreshing
      ? 'loading'
      : 'connected';

  return (
    <DashboardLayout
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      satellites={catalog?.satellites ?? []}
      onSelectSatellite={handleSelectSatellite}
      connectionStatus={connectionStatus}
      lastUpdated={catalog?.fetchedAt}
      onRefresh={() => void loadCatalog(true)}
      isRefreshing={isRefreshing}
      alerts={alerts}
    >
      <div className="mx-auto max-w-[1440px] space-y-3">
        {apiError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>
                <strong>Orbital API Error:</strong> {apiError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {catalog?.diagnostics?.cacheState === 'stale_fallback' && !apiError && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                <strong>Stale Cached Catalog:</strong> {catalog.error}
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">
              Cached UTC: {catalog.fetchedAt.slice(0, 19).replace('T', ' ')}
            </span>
          </div>
        )}

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="sg-icon-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#13AAFF]">
              <Compass className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-[26px]">
                Orbital Intelligence
              </h1>
              <p className="text-xs text-[#91A9C1] sm:text-sm">
                Explore satellite orbits, track trajectories and analyze orbital dynamics
              </p>
            </div>
          </div>

          <div className="relative flex items-center gap-1.5 self-start rounded-full border border-[#153E63]/85 bg-[#061326]/90 p-1 md:self-auto">
            {TIME_HORIZONS.map((horizon) => (
              <button
                key={horizon}
                type="button"
                onClick={() => setTimeHorizon(horizon)}
                className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition ${
                  timeHorizon === horizon
                    ? 'bg-gradient-to-r from-[#0755DB] to-[#13AAFF] text-[#EEF6FF] shadow-[0_0_14px_rgba(19,170,255,0.45)]'
                    : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                }`}
              >
                {horizon}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowCustomDatePicker((prev) => !prev)}
              aria-label="Toggle custom propagation UTC timestamp"
              title="Custom propagation date & time"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition ${
                showCustomDatePicker
                  ? 'border-[#13AAFF] bg-[#13AAFF]/20 text-[#EEF6FF]'
                  : 'border-transparent text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {showCustomDatePicker && (
              <div className="absolute right-0 top-11 z-30 flex items-center gap-2 rounded-xl border border-[#153E63] bg-[#07182B] p-2.5 shadow-2xl">
                <input
                  type="datetime-local"
                  value={targetTimestampLocal}
                  onChange={(e) => setTargetTimestampLocal(e.target.value)}
                  className="h-8 rounded-lg border border-[#153E63] bg-[#020713] px-2 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                />
                <button
                  type="button"
                  onClick={() => {
                    handleApplyTimestamp();
                    setShowCustomDatePicker(false);
                  }}
                  className="h-8 rounded-lg bg-[#0755DB] px-3 text-xs font-semibold text-[#EEF6FF] hover:bg-[#13AAFF]"
                >
                  Apply
                </button>
              </div>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Orbital Intelligence Views"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-[13px] ${
                    isActive
                      ? 'border-[#13AAFF]/80 bg-gradient-to-r from-[#0755DB]/90 to-[#13AAFF]/75 text-[#EEF6FF] shadow-[0_0_20px_rgba(19,170,255,0.3)]'
                      : 'border-[#153E63]/80 bg-[#061326]/85 text-[#91A9C1] hover:border-[#13AAFF]/50 hover:text-[#EEF6FF]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {catalog?.diagnostics && (
              <div className="hidden items-center gap-2 rounded-full border border-[#153E63]/80 bg-[#061326]/90 px-3 py-1 text-[11px] text-[#91A9C1] xl:flex">
                <Satellite className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                <span>
                  <strong className="text-[#EEF6FF]">
                    {catalog.diagnostics.validRecordsParsed}
                  </strong>{' '}
                  Tracked
                </span>
                <span className="text-[#153E63]">|</span>
                <Database className="h-3 w-3 text-[#7AD6FF]" aria-hidden="true" />
                <span>
                  SGP4:{' '}
                  <strong className="text-[#EEF6FF]">
                    {catalog.diagnostics.propagatedSuccessCount}
                  </strong>{' '}
                  ok / {catalog.diagnostics.propagatedFailureCount} fail
                </span>
                <span className="text-[#153E63]">|</span>
                <span className="font-mono text-[10px] text-[#7AD6FF]">
                  {catalog.diagnostics.cacheState.toUpperCase()}
                </span>
              </div>
            )}

            {categoryFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className="rounded-full border border-[#13AAFF]/50 bg-[#07182B] px-3 py-1 text-[11px] font-medium text-[#7AD6FF] hover:bg-[#13AAFF]/15"
              >
                Filter: {categoryFilter} ×
              </button>
            )}
          </div>
        </div>

        {activeTab === '3d' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start">
            <div className="flex flex-col gap-3 lg:col-span-8">
              <OrbitalEarthPanel
                catalog={catalog}
                satellites={filteredSatellites}
                selectedSatellite={selectedSatellite}
                predictionPoints={predictionPoints}
                activePredictionPoint={activePredictionPoint}
                invalidSelectionError={invalidSelectionError}
                isLoading={isLoading}
                error={apiError}
                onSelectSatellite={handleSelectSatellite}
                onRetry={() => void loadCatalog(true)}
              />

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-5">
                  <OrbitalParametersPanel satellite={selectedSatellite} />
                </div>

                <div className="md:col-span-7">
                  <GlobalOrbitalTracksPanel
                    satellites={filteredSatellites}
                    selectedSatellite={selectedSatellite}
                    predictionPoints={predictionPoints}
                    activePredictionPoint={activePredictionPoint}
                    categoryFilter={categoryFilter}
                    onChangeCategoryFilter={setCategoryFilter}
                    onSelectSatellite={handleSelectSatellite}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:col-span-4">
              <SelectedSatellitePanel
                satellite={selectedSatellite}
                fetchedAt={catalog?.fetchedAt}
                isFavorite={
                  selectedSatellite ? favorites.includes(selectedSatellite.noradId) : false
                }
                onToggleFavorite={handleToggleFavorite}
                onOpenCatalog={() => setActiveTab('tracking')}
              />

              <OrbitPredictionPanel
                satellite={selectedSatellite}
                propagation={propagation}
                predictionIndex={predictionIndex}
                onChangePredictionIndex={(idx) => {
                  setIsPlaying(false);
                  setPredictionIndex(idx);
                }}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                playbackSpeed={playbackSpeed}
                onChangeSpeed={setPlaybackSpeed}
                targetTimestampLocal={targetTimestampLocal}
                onChangeTargetTimestamp={setTargetTimestampLocal}
                onApplyTimestamp={handleApplyTimestamp}
                onResetToNow={handleResetToNow}
                observerLat={observerLat}
                observerLon={observerLon}
                onChangeObserver={(lat, lon) => {
                  setObserverLat(lat);
                  setObserverLon(lon);
                  if (lat === '' && lon === '') {
                    setSubmittedObserver({ lat: '', lon: '' });
                  }
                }}
                onCalculatePass={() =>
                  setSubmittedObserver({ lat: observerLat, lon: observerLon })
                }
                isPropagating={isPropagating}
              />

              <SatelliteCategoriesPanel
                categories={computedCategories}
                totalCount={catalog?.satellites.length ?? 0}
                activeCategory={categoryFilter}
                onSelectCategory={setCategoryFilter}
              />
            </div>
          </div>
        )}

        {activeTab === 'analysis' && (
          <OrbitalAnalysisTab
            satellites={filteredSatellites}
            selectedSatellite={selectedSatellite}
            predictionPoints={predictionPoints}
            horizonHours={TIME_HORIZON_HOURS[timeHorizon]}
            onSelectSatellite={handleSelectSatellite}
          />
        )}

        {activeTab === 'tracking' && (
          <SatelliteTrackingTab
            satellites={filteredSatellites}
            selectedNoradId={selectedNoradId}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            categoryFilter={categoryFilter}
            onChangeCategoryFilter={setCategoryFilter}
            objectTypeFilter={objectTypeFilter}
            onChangeObjectTypeFilter={setObjectTypeFilter}
            favorites={favorites}
            favoritesOnly={favoritesOnly}
            onToggleFavoritesOnly={() => setFavoritesOnly((prev) => !prev)}
            onToggleFavorite={handleToggleFavorite}
            sortKey={sortKey}
            onChangeSortKey={setSortKey}
            onRefresh={() => void loadCatalog(true)}
            isRefreshing={isRefreshing}
            onInspectIn3D={(id) => {
              handleSelectSatellite(id);
              setActiveTab('3d');
            }}
            onSendToSimulator={(id) => {
              handleSelectSatellite(id);
              setActiveTab('simulator');
            }}
          />
        )}

        {activeTab === 'simulator' && (
          <OrbitSimulatorTab selectedSatellite={selectedSatellite} />
        )}
      </div>
    </DashboardLayout>
  );
}
