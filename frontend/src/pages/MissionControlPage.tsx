import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Database,
  Globe,
  RefreshCw,
  Satellite,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { missionService } from '../services/missionService';
import type {
  MissionOverviewResponse,
  TelemetryChannel,
  TelemetryFeedResponse,
  TimeRangeKey,
} from '../types/mission';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { DigitalTwinShortcutPanel } from '../components/dashboard/DigitalTwinShortcutPanel';
import { MissionEarthPanel } from '../components/dashboard/MissionEarthPanel';
import { MissionWorkflowPanel } from '../components/dashboard/MissionWorkflowPanel';
import { OrbitalPathsPanel } from '../components/dashboard/OrbitalPathsPanel';
import { RecentAlertsPanel } from '../components/dashboard/RecentAlertsPanel';
import { SatelliteHealthPanel } from '../components/dashboard/SatelliteHealthPanel';
import { TelemetryPanel } from '../components/dashboard/TelemetryPanel';

export function MissionControlPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<MissionOverviewResponse | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryFeedResponse | null>(null);
  const [selectedNoradId, setSelectedNoradId] = useState<number | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<TelemetryChannel>('temperature');
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('60m');
  const [healthMode, setHealthMode] = useState<'available' | 'unavailable'>('available');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTelemetryLoading, setIsTelemetryLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (refresh = false, mode: 'available' | 'unavailable' = healthMode) => {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setApiError(null);

      try {
        const data = await missionService.getOverview({ refresh, healthMode: mode });
        setOverview(data);
        setTelemetry(data.telemetry);
        setSelectedNoradId((prev) => {
          if (
            prev !== null &&
            data.orbitalFeed.satellites.some((s) => s.noradId === prev)
          ) {
            return prev;
          }
          return data.orbitalFeed.satellites[0]?.noradId ?? null;
        });
      } catch (err) {
        setApiError(
          err instanceof Error ? err.message : 'Unable to reach Mission Control API.'
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [healthMode]
  );

  useEffect(() => {
    void loadOverview(false, healthMode);
  }, [loadOverview, healthMode]);

  const handleTimeRangeChange = async (nextRange: TimeRangeKey) => {
    setTimeRange(nextRange);
    setIsTelemetryLoading(true);
    try {
      const selectedSat = overview?.orbitalFeed.satellites.find(
        (s) => s.noradId === selectedNoradId
      );
      const data = await missionService.getTelemetry({
        range: nextRange,
        satellite: selectedSat?.name,
      });
      setTelemetry(data);
    } catch {
      setApiError((prev) => prev ?? 'Unable to refresh telemetry series.');
    } finally {
      setIsTelemetryLoading(false);
    }
  };

  const handleSelectSatellite = (noradId: number) => {
    setSelectedNoradId(noradId);
  };

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || 'Operator';
  const allSatellites = overview?.orbitalFeed.satellites ?? [];
  const trimmedSearch = searchQuery.trim().toLowerCase();

  const filteredSatellites = trimmedSearch
    ? allSatellites.filter(
        (s) =>
          s.name.toLowerCase().includes(trimmedSearch) ||
          String(s.noradId).includes(trimmedSearch)
      )
    : allSatellites;

  const displayedAlerts = trimmedSearch
    ? (overview?.alerts.alerts ?? []).filter(
        (a) =>
          a.title.toLowerCase().includes(trimmedSearch) ||
          a.affectedTarget.toLowerCase().includes(trimmedSearch)
      )
    : (overview?.alerts.alerts ?? []);

  const filteredOrbitalFeed = overview?.orbitalFeed
    ? { ...overview.orbitalFeed, satellites: filteredSatellites }
    : null;

  const connectionStatus = apiError
    ? 'error'
    : isLoading || isRefreshing
      ? 'loading'
      : 'connected';

  const earthMetric = overview?.metrics.earthObservation;
  const satMetric = overview?.metrics.satellitesTracked;
  const sourceMetric = overview?.metrics.dataSources;

  return (
    <DashboardLayout
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      satellites={allSatellites}
      onSelectSatellite={handleSelectSatellite}
      connectionStatus={connectionStatus}
      lastUpdated={overview?.lastUpdated}
      onRefresh={() => void loadOverview(true, healthMode)}
      isRefreshing={isRefreshing}
      alerts={overview?.alerts.alerts ?? []}
    >
      <div className="mx-auto max-w-[1440px] space-y-5">
        {apiError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>
                <strong>Backend Connection Error:</strong> {apiError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(true, healthMode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Sync</span>
            </button>
          </div>
        )}

        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-[26px]">
              Welcome back, {firstName}!
            </h1>
            <p className="mt-1 text-xs text-[#91A9C1] sm:text-sm">
              Explore, monitor and protect spacecraft with SatGuard AI
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sg-glass-card flex items-center gap-3 rounded-2xl px-4 py-3">
              <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                <Globe className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#91A9C1]">Earth Observation Data</p>
                {isLoading && !earthMetric ? (
                  <div className="mt-1 h-4 w-28 animate-pulse rounded bg-[#153E63]/60" />
                ) : (
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="truncate font-display text-sm font-bold text-[#EEF6FF]">
                      {earthMetric?.label ?? 'Unavailable'}
                    </span>
                    <DataClassificationBadge
                      classification={earthMetric?.classification ?? 'UNAVAILABLE_DATA'}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="sg-glass-card flex items-center gap-3 rounded-2xl px-4 py-3">
              <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                <Satellite className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#91A9C1]">Satellites Tracked</p>
                {isLoading && !satMetric ? (
                  <div className="mt-1 h-4 w-24 animate-pulse rounded bg-[#153E63]/60" />
                ) : (
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#EEF6FF]">
                      {satMetric?.status === 'ok'
                        ? `${satMetric.count} (CelesTrak)`
                        : 'Unavailable'}
                    </span>
                    <DataClassificationBadge
                      classification={satMetric?.classification ?? 'UNAVAILABLE_DATA'}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="sg-glass-card flex items-center gap-3 rounded-2xl px-4 py-3">
              <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#91A9C1]">Available Data Sources</p>
                {isLoading && !sourceMetric ? (
                  <div className="mt-1 h-4 w-20 animate-pulse rounded bg-[#153E63]/60" />
                ) : (
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#EEF6FF]">
                      {sourceMetric
                        ? `${sourceMetric.count} / ${sourceMetric.totalConfigured} Active`
                        : 'Unavailable'}
                    </span>
                    <DataClassificationBadge
                      classification={sourceMetric?.classification ?? 'UNAVAILABLE_DATA'}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <MissionEarthPanel
              orbitalFeed={filteredOrbitalFeed}
              selectedNoradId={selectedNoradId}
              onSelectSatellite={handleSelectSatellite}
              isLoading={isLoading}
              error={apiError}
              onRetry={() => void loadOverview(true, healthMode)}
            />
          </div>

          <div className="lg:col-span-4">
            <SatelliteHealthPanel
              health={overview?.health ?? null}
              healthMode={healthMode}
              onToggleHealthMode={(mode) => setHealthMode(mode)}
              isLoading={isLoading}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <TelemetryPanel
              telemetry={telemetry}
              selectedChannel={selectedChannel}
              onSelectChannel={setSelectedChannel}
              timeRange={timeRange}
              onChangeTimeRange={(r) => void handleTimeRangeChange(r)}
              isLoading={isLoading || isTelemetryLoading}
            />
          </div>

          <div className="lg:col-span-3">
            <OrbitalPathsPanel
              orbitalFeed={filteredOrbitalFeed}
              selectedNoradId={selectedNoradId}
              onSelectSatellite={handleSelectSatellite}
            />
          </div>

          <div className="lg:col-span-4">
            <RecentAlertsPanel alerts={displayedAlerts} isLoading={isLoading} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <MissionWorkflowPanel />
          </div>

          <div className="lg:col-span-4">
            <DigitalTwinShortcutPanel />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
