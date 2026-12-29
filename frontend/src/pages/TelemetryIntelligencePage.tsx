import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  CloudDownload,
  Code2,
  Database,
  Download,
  ExternalLink,
  Info,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { DataQualityInsightsPanel } from '../components/telemetry/DataQualityInsightsPanel';
import { ImportDatasetModal } from '../components/telemetry/ImportDatasetModal';
import { RawTelemetryDrawer } from '../components/telemetry/RawTelemetryDrawer';
import { SubsystemAnalysisPanels } from '../components/telemetry/SubsystemAnalysisPanels';
import { TelemetryChannelTree } from '../components/telemetry/TelemetryChannelTree';
import { TelemetryOverviewChart } from '../components/telemetry/TelemetryOverviewChart';
import { TelemetryRecordsTable } from '../components/telemetry/TelemetryRecordsTable';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { missionService } from '../services/missionService';
import { telemetryApi } from '../services/telemetryApi';
import type { MissionAlert } from '../types/mission';
import type {
  DataQualityMetrics,
  DownloadJobStatus,
  NormalizedTelemetryRecord,
  TelemetryChannelSchema,
  TelemetryDatasetDefinition,
  TelemetryQuickInsight,
  TelemetryRangeKey,
  TelemetryRecordsResponse,
  TelemetrySeriesResponse,
  TelemetrySubsystem,
  TelemetrySummaryResponse,
  ZenodoFileMeta,
} from '../types/telemetry';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function MetricSparkline({
  values,
  color,
  gradId,
}: {
  values: number[];
  color: string;
  gradId: string;
}) {
  const data = useMemo(
    () => (values.length > 1 ? values : [0, 0, 0, 0]).map((v, idx) => ({ idx, v })),
    [values]
  );

  return (
    <div className="mt-2 h-7 w-full opacity-90">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.6}
            fill={`url(#${gradId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TelemetryIntelligencePage() {
  const [searchParams] = useSearchParams();
  const initialDatasetParam = searchParams.get('datasetId');
  const initialChannelParam = searchParams.get('channel');

  const [datasets, setDatasets] = useState<TelemetryDatasetDefinition[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState(
    initialDatasetParam || 'opssat-ad-15108715'
  );
  const [selectedMission, setSelectedMission] = useState('');
  const [selectedSpacecraft, setSelectedSpacecraft] = useState('');
  const [channels, setChannels] = useState<TelemetryChannelSchema[]>([]);
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>(
    initialChannelParam ? [initialChannelParam] : []
  );

  const [timeRange, setTimeRange] = useState<TelemetryRangeKey>('24h');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [timezone, setTimezone] = useState<'UTC' | 'IST' | 'Local'>('UTC');

  const [summary, setSummary] = useState<TelemetrySummaryResponse | null>(null);
  const [series, setSeries] = useState<TelemetrySeriesResponse | null>(null);
  const [quality, setQuality] = useState<DataQualityMetrics | null>(null);
  const [qualitySource, setQualitySource] = useState('');
  const [insights, setInsights] = useState<TelemetryQuickInsight[]>([]);
  const [recordsData, setRecordsData] = useState<TelemetryRecordsResponse | null>(null);

  const [downloadStatus, setDownloadStatus] = useState<DownloadJobStatus | null>(null);
  const [pendingLargeConfirm, setPendingLargeConfirm] = useState<{
    file: ZenodoFileMeta;
    availableDiskBytes: number | null;
  } | null>(null);

  const [recordSearch, setRecordSearch] = useState('');
  const [debouncedRecordSearch, setDebouncedRecordSearch] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState('all');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [rawInspectRecord, setRawInspectRecord] =
    useState<NormalizedTelemetryRecord | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [showFullRecordsTable, setShowFullRecordsTable] = useState(false);
  const autoAttemptedOpsSatRef = useRef(false);
  const fullTableRef = useRef<HTMLDivElement>(null);

  const [alerts, setAlerts] = useState<MissionAlert[]>([]);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSyncingZenodo, setIsSyncingZenodo] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRecordSearch(recordSearch);
      setPage(1);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [recordSearch]);

  const loadDatasetsAndSchema = useCallback(async (dsId: string) => {
    setIsLoadingMeta(true);
    setApiError(null);
    try {
      const [dsListRes, detailsRes, alertsRes] = await Promise.all([
        telemetryApi.getDatasets(),
        telemetryApi.getDatasetDetails(dsId),
        missionService.getAlerts().catch(() => ({ alerts: [] as MissionAlert[] })),
      ]);
      setDatasets(dsListRes.datasets);
      setAlerts(alertsRes.alerts);
      setChannels(detailsRes.channels);
      setDownloadStatus(detailsRes.dataset.downloadStatus ?? null);
      setSelectedMission(detailsRes.dataset.missions[0] ?? detailsRes.dataset.missionId);
      setSelectedSpacecraft(detailsRes.dataset.spacecrafts[0] ?? '');

      const availableIds = detailsRes.channels
        .filter((c) => c.available)
        .map((c) => c.channelId);

      setSelectedChannelIds((prev) => {
        const stillValid = prev.filter((id) => availableIds.includes(id));
        if (stillValid.length > 0) return stillValid;
        return availableIds.slice(0, 3);
      });
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to load telemetry dataset catalog.'
      );
    } finally {
      setIsLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    void loadDatasetsAndSchema(selectedDatasetId);
  }, [loadDatasetsAndSchema, selectedDatasetId]);

  const loadTelemetryWorkspace = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingData(true);
    setApiError(null);

    const commonOpts = {
      datasetId: selectedDatasetId,
      channels: selectedChannelIds.length > 0 ? selectedChannelIds : undefined,
      range: timeRange,
      start: timeRange === 'custom' && customStart ? new Date(customStart).toISOString() : undefined,
      end: timeRange === 'custom' && customEnd ? new Date(customEnd).toISOString() : undefined,
    };

    try {
      const [summaryRes, seriesRes, qualityRes, insightsRes, recordsRes] =
        await Promise.all([
          telemetryApi.getSummary(commonOpts, controller.signal),
          telemetryApi.getSeries(commonOpts, controller.signal),
          telemetryApi.getDataQuality(commonOpts, controller.signal),
          telemetryApi.getInsights(commonOpts, controller.signal),
          telemetryApi.getRecords(
            {
              ...commonOpts,
              subsystem: subsystemFilter,
              classification: classificationFilter,
              q: debouncedRecordSearch || globalSearch,
              sortDir,
              page,
              limit: 8,
            },
            controller.signal
          ),
        ]);

      setSummary(summaryRes);
      setSeries(seriesRes);
      setQuality(qualityRes.quality);
      setQualitySource(qualityRes.source);
      setInsights(insightsRes.insights);
      setRecordsData(recordsRes);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setApiError(
        err instanceof Error ? err.message : 'Unable to load telemetry analytics.'
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [
    selectedDatasetId,
    selectedChannelIds,
    timeRange,
    customStart,
    customEnd,
    subsystemFilter,
    classificationFilter,
    debouncedRecordSearch,
    globalSearch,
    sortDir,
    page,
  ]);

  useEffect(() => {
    if (!isLoadingMeta) {
      void loadTelemetryWorkspace();
    }
  }, [isLoadingMeta, loadTelemetryWorkspace]);

  const isJobRunning =
    downloadStatus?.phase === 'downloading' ||
    downloadStatus?.phase === 'verifying' ||
    downloadStatus?.phase === 'ingesting';

  useEffect(() => {
    if (!isJobRunning) return;
    const id = window.setInterval(() => {
      void telemetryApi.getDownloadStatus(selectedDatasetId).then((res) => {
        setDownloadStatus(res.status);
        if (
          res.status.phase === 'completed' ||
          res.status.phase === 'failed' ||
          res.status.phase === 'cancelled'
        ) {
          void loadDatasetsAndSchema(selectedDatasetId);
        }
      });
    }, 600);
    return () => window.clearInterval(id);
  }, [isJobRunning, selectedDatasetId, loadDatasetsAndSchema]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.datasetId === selectedDatasetId) ?? datasets[0] ?? null,
    [datasets, selectedDatasetId]
  );

  useEffect(() => {
    if (
      selectedDatasetId === 'opssat-ad-15108715' &&
      activeDataset?.availability === 'schema_only' &&
      !autoAttemptedOpsSatRef.current &&
      !isLoadingMeta
    ) {
      autoAttemptedOpsSatRef.current = true;
      void telemetryApi
        .startDatasetDownload('opssat-ad-15108715', { confirmLargeDownload: false })
        .then((res) => {
          setDownloadStatus(res.status);
          if (res.requiresConfirmation) {
            setPendingLargeConfirm({
              file: res.file,
              availableDiskBytes: res.availableDiskBytes,
            });
          } else if (res.status.phase === 'completed') {
            void loadDatasetsAndSchema('opssat-ad-15108715');
          }
        })
        .catch((err) => {
          setApiError(
            err instanceof Error
              ? `Auto-fetch of Zenodo OPS-SAT failed: ${err.message}`
              : 'Auto-fetch of Zenodo OPS-SAT failed.'
          );
        });
    }
  }, [selectedDatasetId, activeDataset, isLoadingMeta, loadDatasetsAndSchema]);

  const primarySparkValues = useMemo(() => {
    const chId = selectedChannelIds[0];
    if (!series || !chId) return [];
    return series.points
      .map((p) => p[chId])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .slice(-18);
  }, [series, selectedChannelIds]);

  const secondarySparkValues = useMemo(() => {
    const chId = selectedChannelIds[1] ?? selectedChannelIds[0];
    if (!series || !chId) return [];
    return series.points
      .map((p) => p[chId])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .slice(-18);
  }, [series, selectedChannelIds]);

  const primaryChannelStat = useMemo(() => {
    const chId = selectedChannelIds[0];
    const ch = channels.find((c) => c.channelId === chId);
    if (!series || !chId || !ch) return null;
    const nums = series.points
      .map((p) => p[chId])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (nums.length === 0) return null;
    const avg = nums.reduce((s, n) => s + n, 0) / nums.length;
    return { name: ch.channelName, avg: Number(avg.toFixed(2)), unit: ch.unit };
  }, [series, channels, selectedChannelIds]);

  const secondaryChannelStat = useMemo(() => {
    const chId = selectedChannelIds[1] ?? selectedChannelIds[0];
    const ch = channels.find((c) => c.channelId === chId);
    if (!series || !chId || !ch) return null;
    const nums = series.points
      .map((p) => p[chId])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (nums.length === 0) return null;
    const avg = nums.reduce((s, n) => s + n, 0) / nums.length;
    return { name: ch.channelName, avg: Number(avg.toFixed(2)), unit: ch.unit };
  }, [series, channels, selectedChannelIds]);

  const handleToggleChannel = (chId: string) => {
    setSelectedChannelIds((prev) =>
      prev.includes(chId) ? prev.filter((id) => id !== chId) : [...prev, chId]
    );
    setPage(1);
  };

  const handleSelectCategory = (sub: TelemetrySubsystem) => {
    const subIds = channels
      .filter((c) => c.subsystem === sub && c.available)
      .map((c) => c.channelId);
    if (subIds.length === 0) return;
    setSelectedChannelIds((prev) => Array.from(new Set([...prev, ...subIds])));
    setPage(1);
  };

  const handleSyncZenodo = async () => {
    if (!activeDataset?.recordUrl) return;
    setIsSyncingZenodo(true);
    setApiError(null);
    try {
      const synced = await telemetryApi.syncZenodoMetadata(activeDataset.datasetId);
      setDatasets((prev) =>
        prev.map((d) => (d.datasetId === synced.dataset.datasetId ? synced.dataset : d))
      );
      setDetailsModalOpen(true);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to sync Zenodo archive metadata.'
      );
    } finally {
      setIsSyncingZenodo(false);
    }
  };

  const handleStartDownload = async (options?: {
    fileKey?: string;
    confirmLargeDownload?: boolean;
  }) => {
    setApiError(null);
    try {
      const res = await telemetryApi.startDatasetDownload(selectedDatasetId, options);
      setDownloadStatus(res.status);
      if (res.requiresConfirmation) {
        setPendingLargeConfirm({
          file: res.file,
          availableDiskBytes: res.availableDiskBytes,
        });
        return;
      }
      setPendingLargeConfirm(null);
      if (res.status.phase === 'completed') {
        await loadDatasetsAndSchema(selectedDatasetId);
      }
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Failed to start Zenodo dataset download.'
      );
    }
  };

  const handleExport = async (format: 'csv' | 'json') => {
    setExportMenuOpen(false);
    try {
      await telemetryApi.downloadExport({
        datasetId: selectedDatasetId,
        channels: selectedChannelIds.length > 0 ? selectedChannelIds : undefined,
        range: timeRange,
        start:
          timeRange === 'custom' && customStart
            ? new Date(customStart).toISOString()
            : undefined,
        end:
          timeRange === 'custom' && customEnd
            ? new Date(customEnd).toISOString()
            : undefined,
        format,
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Telemetry export failed.');
    }
  };

  const firstRecord = recordsData?.records[0] ?? null;

  return (
    <DashboardLayout
      searchQuery={globalSearch}
      onSearchChange={(q) => {
        setGlobalSearch(q);
        setPage(1);
      }}
      connectionStatus={apiError ? 'error' : isLoadingData ? 'loading' : 'connected'}
      lastUpdated={summary?.processedAt}
      onRefresh={() => void loadTelemetryWorkspace()}
      isRefreshing={isLoadingData}
      alerts={alerts}
    >
      <div className="relative mx-auto max-w-[1600px] space-y-3 overflow-hidden rounded-2xl pb-2">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl"
        >
          <img
            src="/telemetry-earth-bg.jpg"
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="h-full w-full object-cover object-bottom opacity-65 select-none"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(2,7,19,0.94) 0%, rgba(2,7,19,0.72) 40%, rgba(2,7,19,0.42) 76%, rgba(2,7,19,0.68) 100%)',
            }}
          />
        </div>

        {apiError && (
          <div
            role="alert"
            className="relative z-10 flex items-center justify-between gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />
              {apiError}
            </span>
            <button
              type="button"
              onClick={() => void loadTelemetryWorkspace()}
              className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-3 py-1 font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-[#EEF6FF] sm:text-xl">
                  Telemetry Intelligence
                </h1>
                {activeDataset && (
                  <DataClassificationBadge classification={activeDataset.classification} />
                )}
                {activeDataset?.isDemoMode && (
                  <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    DEMO MODE (SYNTHETIC)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#91A9C1]">
                Analyze and explore spacecraft telemetry data.
                {activeDataset?.version && (
                  <span className="ml-2 font-mono text-[#7AD6FF]">
                    {activeDataset.version}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <select
              aria-label="Select dataset"
              value={selectedDatasetId}
              onChange={(e) => {
                setSelectedDatasetId(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 text-xs font-medium text-[#EEF6FF]"
            >
              {(datasets.length > 0
                ? datasets
                : [
                    {
                      datasetId: 'opssat-ad-15108715',
                      shortName: 'OPS-SAT (Zenodo 15108715)',
                    },
                  ]
              ).map((ds) => (
                <option key={ds.datasetId} value={ds.datasetId}>
                  {ds.shortName}
                </option>
              ))}
            </select>

            {activeDataset && activeDataset.missions.length > 0 && (
              <select
                aria-label="Select mission"
                value={selectedMission}
                onChange={(e) => setSelectedMission(e.target.value)}
                className="h-8 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 text-xs text-[#EEF6FF]"
              >
                {activeDataset.missions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}

            {activeDataset && activeDataset.spacecrafts.length > 0 && (
              <select
                aria-label="Select spacecraft"
                value={selectedSpacecraft}
                onChange={(e) => setSelectedSpacecraft(e.target.value)}
                className="hidden h-8 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 text-xs text-[#EEF6FF] sm:block"
              >
                {activeDataset.spacecrafts.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Select timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value as 'UTC' | 'IST' | 'Local')}
              className="h-8 rounded-xl border border-[#153E63] bg-[#040E1F] px-2 font-mono text-[11px] text-[#7AD6FF]"
            >
              <option value="UTC">UTC</option>
              <option value="IST">IST</option>
              <option value="Local">Local</option>
            </select>

            <span
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold ${
                activeDataset?.availability === 'available'
                  ? activeDataset.isDemoMode
                    ? 'border-amber-400/40 bg-amber-500/12 text-amber-200'
                    : 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-500/12 text-amber-200'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeDataset?.availability === 'available'
                    ? activeDataset.isDemoMode
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                    : 'bg-amber-400'
                }`}
              />
              <span>
                {activeDataset?.availability === 'available'
                  ? activeDataset.isDemoMode
                    ? 'Demo Mode Active'
                    : 'Data Available'
                  : 'Schema Only'}
              </span>
            </span>

            {activeDataset?.recordUrl && (
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                disabled={isJobRunning}
                className="sg-primary-btn inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-semibold text-[#EEF6FF] disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isJobRunning ? 'Downloading...' : 'Download Dataset'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 text-[11px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              <Upload className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setDetailsModalOpen(true)}
              title="Dataset provenance and Zenodo files"
              aria-label="Dataset details"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 text-[11px] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Zenodo Files</span>
            </button>

            <button
              type="button"
              onClick={() => void loadTelemetryWorkspace()}
              title="Refresh telemetry data"
              aria-label="Refresh telemetry data"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#153E63] bg-[#040E1F] text-[#7AD6FF] hover:border-[#13AAFF]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {downloadStatus && downloadStatus.phase !== 'idle' && (
          <div className="relative z-10 rounded-2xl border border-[#13AAFF]/45 bg-[#061830]/90 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {downloadStatus.phase === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : downloadStatus.phase === 'failed' ? (
                  <AlertCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />
                ) : (
                  <CloudDownload className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                )}
                <span className="font-semibold text-[#EEF6FF]">
                  {downloadStatus.fileKey ?? selectedDatasetId} · {downloadStatus.phase.toUpperCase()}
                </span>
                {downloadStatus.totalBytes > 0 && (
                  <span className="font-mono text-[11px] text-[#7AD6FF]">
                    {formatBytes(downloadStatus.downloadedBytes)} /{' '}
                    {formatBytes(downloadStatus.totalBytes)} ({downloadStatus.progressPct}%)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                <span
                  className={`rounded-full border px-2 py-0.5 ${
                    downloadStatus.validationStatus === 'verified'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : downloadStatus.validationStatus === 'failed'
                        ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                        : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1]'
                  }`}
                >
                  Validation: {downloadStatus.validationStatus}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 ${
                    downloadStatus.ingestionStatus === 'ingested'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1]'
                  }`}
                >
                  Ingestion: {downloadStatus.ingestionStatus}
                  {downloadStatus.ingestedRecords > 0
                    ? ` (${downloadStatus.ingestedRecords} rows)`
                    : ''}
                </span>
                {downloadStatus.duplicateSkipped && (
                  <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-sky-200">
                    Duplicate Verified (Skipped)
                  </span>
                )}
                {isJobRunning && (
                  <button
                    type="button"
                    onClick={() => void telemetryApi.cancelDatasetDownload(selectedDatasetId)}
                    className="rounded-lg border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-rose-200"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {isJobRunning && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#040E1F]">
                <div
                  className="h-full bg-[#13AAFF] transition-all duration-200"
                  style={{ width: `${Math.max(4, downloadStatus.progressPct)}%` }}
                />
              </div>
            )}

            {downloadStatus.computedChecksum && (
              <p className="mt-1 font-mono text-[10px] text-[#91A9C1]">
                {downloadStatus.checksumAlgorithm?.toUpperCase()} Checksum:{' '}
                <span className="text-emerald-300">{downloadStatus.computedChecksum}</span>
              </p>
            )}
            {downloadStatus.error && (
              <p className="mt-1 text-[11px] text-rose-200">{downloadStatus.error}</p>
            )}
          </div>
        )}

        {activeDataset?.isDemoMode && (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs">
            <span className="text-amber-100">
              <strong>Demo Mode Active:</strong> Displaying synthetic multi-subsystem curves (
              <code className="font-mono">SIMULATED_DATA</code>) — not live or historical flight telemetry.
            </span>
            <button
              type="button"
              onClick={() => setSelectedDatasetId('opssat-ad-15108715')}
              className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF]"
            >
              Switch to Genuine OPS-SAT Dataset
            </button>
          </div>
        )}

        {activeDataset?.availability === 'schema_only' && !isJobRunning && (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="text-[#EEF6FF]">
                <strong>{activeDataset.shortName}:</strong> Real schema loaded ({channels.length} channels), local CSV not yet downloaded.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSyncZenodo}
                disabled={isSyncingZenodo}
                className="rounded-xl border border-[#153E63] bg-[#040E1F] px-2.5 py-1 text-[11px] font-semibold text-[#7AD6FF] hover:border-[#13AAFF]"
              >
                {isSyncingZenodo ? 'Checking...' : 'Sync Zenodo'}
              </button>
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                className="sg-primary-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF]"
              >
                <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Real Data</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDatasetId('satguard-benchmark-sim')}
                className="rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Open Demo Mode
              </button>
            </div>
          </div>
        )}

        <div className="relative z-10 flex items-center justify-between xl:hidden">
          <button
            type="button"
            onClick={() => setMobileChannelsOpen(true)}
            className="sg-secondary-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#EEF6FF]"
          >
            <Sliders className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
            <span>Telemetry Channels ({selectedChannelIds.length})</span>
          </button>
          <span className="font-mono text-[10px] text-[#91A9C1]">
            Window: {timeRange.toUpperCase()} ({timezone})
          </span>
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-3 xl:grid-cols-[265px_minmax(0,1fr)_295px]">
          <div className="hidden xl:block">
            <TelemetryChannelTree
              channels={channels}
              selectedChannelIds={selectedChannelIds}
              onToggleChannel={handleToggleChannel}
              onSelectCategory={handleSelectCategory}
              onClearSelection={() => setSelectedChannelIds([])}
              onCompareSelected={() => void loadTelemetryWorkspace()}
            />
          </div>

          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3 backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-[#13AAFF]/65">
                <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
                  <span className="truncate font-medium">
                    {summary?.metrics.avgTemperature.value !== null &&
                    summary?.metrics.avgTemperature.value !== undefined
                      ? 'Avg Temperature'
                      : primaryChannelStat?.name ?? 'Primary Channel Mean'}
                  </span>
                  <Database className="h-3.5 w-3.5 shrink-0 text-[#13AAFF]" aria-hidden="true" />
                </div>
                <p className="mt-1 truncate font-mono text-lg font-bold text-[#EEF6FF] sm:text-xl">
                  {summary?.metrics.avgTemperature.value !== null &&
                  summary?.metrics.avgTemperature.value !== undefined
                    ? `${summary.metrics.avgTemperature.value} ${summary.metrics.avgTemperature.unit}`
                    : primaryChannelStat
                      ? `${primaryChannelStat.avg} ${primaryChannelStat.unit}`
                      : 'Unavailable'}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#7AD6FF]">
                  {summary ? `${summary.metrics.totalRecords.toLocaleString()} observations` : 'No data'}
                </p>
                <MetricSparkline values={primarySparkValues} color="#13AAFF" gradId="sgTelSpk1" />
              </div>

              <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3 backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-[#13AAFF]/65">
                <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
                  <span className="truncate font-medium">
                    {summary?.metrics.avgPower.value !== null &&
                    summary?.metrics.avgPower.value !== undefined
                      ? 'Avg Power'
                      : secondaryChannelStat?.name ?? 'Secondary Channel Mean'}
                  </span>
                  <Layers className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                </div>
                <p className="mt-1 truncate font-mono text-lg font-bold text-[#EEF6FF] sm:text-xl">
                  {summary?.metrics.avgPower.value !== null &&
                  summary?.metrics.avgPower.value !== undefined
                    ? `${summary.metrics.avgPower.value} ${summary.metrics.avgPower.unit}`
                    : secondaryChannelStat
                      ? `${secondaryChannelStat.avg} ${secondaryChannelStat.unit}`
                      : 'Unavailable'}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#91A9C1]">
                  {summary
                    ? `${summary.metrics.activeChannels} / ${summary.metrics.totalSchemaChannels} active channels`
                    : 'Schema inactive'}
                </p>
                <MetricSparkline values={secondarySparkValues} color="#F59E0B" gradId="sgTelSpk2" />
              </div>

              <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3 backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/60">
                <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
                  <span className="font-medium">Data Completeness</span>
                  <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-300 sm:text-xl">
                  {summary?.metrics.completenessPct !== null &&
                  summary?.metrics.completenessPct !== undefined
                    ? `${summary.metrics.completenessPct}%`
                    : 'Unavailable'}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#91A9C1]">
                  {summary?.metrics.avgBatterySoc.value !== null &&
                  summary?.metrics.avgBatterySoc.value !== undefined
                    ? `Battery: ${summary.metrics.avgBatterySoc.value} ${summary.metrics.avgBatterySoc.unit}`
                    : 'Verified non-null ratio'}
                </p>
                <MetricSparkline values={primarySparkValues} color="#10B981" gradId="sgTelSpk3" />
              </div>

              <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3 backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-violet-400/60">
                <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
                  <span className="font-medium">Anomaly Events</span>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-violet-400" aria-hidden="true" />
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-amber-300 sm:text-xl">
                  {summary ? summary.metrics.anomalyCount : 'Unavailable'}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#91A9C1]">
                  {summary?.metrics.avgSignalStrength.value !== null &&
                  summary?.metrics.avgSignalStrength.value !== undefined
                    ? `Signal: ${summary.metrics.avgSignalStrength.value} ${summary.metrics.avgSignalStrength.unit}`
                    : 'Dataset / threshold flags'}
                </p>
                <MetricSparkline values={secondarySparkValues} color="#A78BFA" gradId="sgTelSpk4" />
              </div>
            </div>

            <TelemetryOverviewChart
              series={series}
              timeRange={timeRange}
              availableRanges={activeDataset?.availableRanges ?? []}
              timezone={timezone}
              customStart={customStart}
              customEnd={customEnd}
              isLoading={isLoadingData}
              onChangeRange={(rng) => {
                setTimeRange(rng);
                setPage(1);
              }}
              onChangeCustomDates={(s, e) => {
                setCustomStart(s);
                setCustomEnd(e);
              }}
              onExportChartData={() => void handleExport('csv')}
              onJumpToTimestamp={(ts) => {
                setRecordSearch(ts.slice(0, 16));
                setShowFullRecordsTable(true);
              }}
            />

            <SubsystemAnalysisPanels
              channels={channels}
              series={series}
              recentRecords={recordsData?.records ?? []}
              isTableExpanded={showFullRecordsTable}
              onInspectRecord={setRawInspectRecord}
              onToggleExpandRecords={() => {
                setShowFullRecordsTable((prev) => {
                  const next = !prev;
                  if (next) {
                    window.setTimeout(() => {
                      fullTableRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }, 60);
                  }
                  return next;
                });
              }}
            />

            {showFullRecordsTable && (
              <div ref={fullTableRef}>
                <TelemetryRecordsTable
                  records={recordsData?.records ?? []}
                  pagination={
                    recordsData?.pagination ?? { page: 1, limit: 8, total: 0, totalPages: 1 }
                  }
                  sortDir={sortDir}
                  searchQuery={recordSearch}
                  subsystemFilter={subsystemFilter}
                  classificationFilter={classificationFilter}
                  isLoading={isLoadingData}
                  onChangeSearch={setRecordSearch}
                  onChangeSubsystem={(sub) => {
                    setSubsystemFilter(sub);
                    setPage(1);
                  }}
                  onChangeClassification={(cls) => {
                    setClassificationFilter(cls);
                    setPage(1);
                  }}
                  onToggleSort={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  onPageChange={setPage}
                  onInspectRecord={setRawInspectRecord}
                  onCollapse={() => setShowFullRecordsTable(false)}
                />
              </div>
            )}
          </div>

          <div>
            <DataQualityInsightsPanel
              quality={quality}
              insights={insights}
              source={qualitySource || activeDataset?.sourceName || 'Unavailable'}
              classification={activeDataset?.classification ?? 'UNAVAILABLE_DATA'}
              onSelectChannel={(chId) => {
                if (!selectedChannelIds.includes(chId)) {
                  setSelectedChannelIds((prev) => [...prev, chId]);
                }
                setRecordSearch(chId);
              }}
            />
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-end gap-2 pt-1 text-[11px]">
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#153E63] bg-[#040E1F] px-3.5 py-2 font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              <Download className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
              <span>Export Data</span>
            </button>

            {exportMenuOpen && (
              <div className="absolute bottom-11 right-0 z-30 w-44 rounded-xl border border-[#153E63] bg-[#040E1F] p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => void handleExport('csv')}
                  className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-[#EEF6FF] hover:bg-[#07264D]"
                >
                  Export Filtered CSV
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('json')}
                  className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-[#EEF6FF] hover:bg-[#07264D]"
                >
                  Export Filtered JSON
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!firstRecord}
            onClick={() => {
              if (firstRecord) setRawInspectRecord(firstRecord);
            }}
            className="sg-primary-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold text-[#EEF6FF] disabled:opacity-45"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Raw Data</span>
          </button>
        </div>

        {mobileChannelsOpen && (
          <div className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm xl:hidden">
            <div className="h-full w-80 max-w-[90vw] p-3">
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileChannelsOpen(false)}
                  aria-label="Close channel drawer"
                  className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#EEF6FF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <TelemetryChannelTree
                channels={channels}
                selectedChannelIds={selectedChannelIds}
                onToggleChannel={handleToggleChannel}
                onSelectCategory={handleSelectCategory}
                onClearSelection={() => setSelectedChannelIds([])}
                onCompareSelected={() => {
                  setMobileChannelsOpen(false);
                  void loadTelemetryWorkspace();
                }}
              />
            </div>
          </div>
        )}

        <RawTelemetryDrawer
          record={rawInspectRecord}
          onClose={() => setRawInspectRecord(null)}
        />

        <ImportDatasetModal
          isOpen={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          onImport={async (payload) => {
            const res = await telemetryApi.importCsvDataset(payload);
            setSelectedDatasetId(res.dataset.datasetId);
            await loadDatasetsAndSchema(res.dataset.datasetId);
          }}
        />

        {pendingLargeConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Large Dataset Download Confirmation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="sg-glass-panel w-full max-w-lg rounded-2xl border border-amber-400/50 p-5 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-[#153E63]/70 pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-bold text-[#EEF6FF]">
                      Confirm Large Archive Download
                    </h2>
                    <p className="font-mono text-[11px] text-amber-200">
                      {pendingLargeConfirm.file.key}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingLargeConfirm(null)}
                  aria-label="Cancel confirmation"
                  className="rounded-lg border border-[#153E63] p-1 text-[#91A9C1] hover:text-[#EEF6FF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 space-y-2 text-[#DCE9F7]">
                <p>
                  This official Zenodo archive exceeds 100 MB and requires explicit confirmation before downloading to <code className="font-mono text-[#7AD6FF]">datasets/</code>:
                </p>
                <dl className="grid grid-cols-2 gap-2 rounded-xl border border-[#153E63] bg-[#040E1F] p-3 font-mono text-[11px]">
                  <div>
                    <dt className="text-[#91A9C1]">File Size</dt>
                    <dd className="font-bold text-amber-300">
                      {formatBytes(pendingLargeConfirm.file.sizeBytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#91A9C1]">Available Disk Space</dt>
                    <dd className="font-bold text-emerald-300">
                      {pendingLargeConfirm.availableDiskBytes !== null
                        ? formatBytes(pendingLargeConfirm.availableDiskBytes)
                        : 'Unknown'}
                    </dd>
                  </div>
                  {pendingLargeConfirm.file.checksum && (
                    <div className="col-span-2">
                      <dt className="text-[#91A9C1]">Expected Checksum</dt>
                      <dd className="truncate text-[#7AD6FF]">
                        {pendingLargeConfirm.file.checksum}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingLargeConfirm(null)}
                  className="rounded-xl border border-[#153E63] px-3.5 py-1.5 font-semibold text-[#91A9C1] hover:text-[#EEF6FF]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleStartDownload({
                      fileKey: pendingLargeConfirm.file.key,
                      confirmLargeDownload: true,
                    })
                  }
                  className="sg-primary-btn rounded-xl px-4 py-1.5 font-semibold text-[#EEF6FF]"
                >
                  Confirm & Download ({formatBytes(pendingLargeConfirm.file.sizeBytes)})
                </button>
              </div>
            </div>
          </div>
        )}

        {detailsModalOpen && activeDataset && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Dataset Provenance and Zenodo Files"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="sg-glass-panel w-full max-w-2xl rounded-2xl border border-[#153E63] p-5 text-xs">
              <div className="flex items-center justify-between border-b border-[#153E63]/70 pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#EEF6FF]">
                    {activeDataset.name}
                  </h2>
                  <p className="text-[11px] text-[#7AD6FF]">
                    {activeDataset.license} · {activeDataset.sourceName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsModalOpen(false)}
                  aria-label="Close dataset details"
                  className="rounded-lg border border-[#153E63] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <p className="leading-relaxed text-[#DCE9F7]">{activeDataset.schemaSummary}</p>

                {activeDataset.recordUrl && (
                  <div className="flex items-center justify-between rounded-xl border border-[#153E63]/70 bg-[#040E1F]/85 p-3">
                    <a
                      href={activeDataset.recordUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#13AAFF] hover:underline"
                    >
                      <span>Open Official Zenodo Record</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={handleSyncZenodo}
                      disabled={isSyncingZenodo}
                      className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF]"
                    >
                      {isSyncingZenodo ? 'Querying Zenodo...' : 'Sync Zenodo Metadata'}
                    </button>
                  </div>
                )}

                {activeDataset.zenodoFiles && activeDataset.zenodoFiles.length > 0 && (
                  <div className="rounded-xl border border-[#153E63]/70 bg-[#040E1F]/85 p-3">
                    <p className="mb-2 font-semibold text-[#EEF6FF]">
                      Zenodo Downloadable Files ({activeDataset.zenodoFiles.length})
                    </p>
                    <ul className="max-h-40 space-y-1.5 overflow-y-auto text-[11px]">
                      {activeDataset.zenodoFiles.map((f) => (
                        <li
                          key={f.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#153E63]/55 bg-[#020713]/80 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <span className="block truncate font-mono font-semibold text-[#EEF6FF]">
                              {f.key}
                            </span>
                            <span className="font-mono text-[9px] text-[#91A9C1]">
                              {formatBytes(f.sizeBytes)}
                              {f.checksum ? ` · ${f.checksum}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDetailsModalOpen(false);
                              void handleStartDownload({ fileKey: f.key });
                            }}
                            className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[10px] font-semibold text-[#EEF6FF] hover:border-[#13AAFF]"
                          >
                            {f.isLargeFile ? 'Download (Confirm Size)' : 'Download & Ingest'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeDataset.downloadedFiles && activeDataset.downloadedFiles.length > 0 && (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3">
                    <p className="mb-1 font-semibold text-emerald-300">
                      Locally Verified Files in datasets/{activeDataset.datasetId}/
                    </p>
                    <ul className="space-y-1 font-mono text-[10px] text-[#EEF6FF]">
                      {activeDataset.downloadedFiles.map((df) => (
                        <li key={df.fileKey} className="flex justify-between gap-2">
                          <span>
                            {df.fileKey} ({formatBytes(df.sizeBytes)})
                          </span>
                          <span className="text-emerald-300">
                            {df.checksumVerified ? `Verified (${df.computedChecksum})` : 'Stored'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3">
                  <p className="font-semibold text-amber-200">Schema & Data Limitations</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-[#EEF6FF]">
                    {activeDataset.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
