import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  History,
  Play,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { AnomalyDistributionPanel } from '../components/anomaly/AnomalyDistributionPanel';
import { AnomalyEvidencePanel } from '../components/anomaly/AnomalyEvidencePanel';
import { AnomalyTimelineChart } from '../components/anomaly/AnomalyTimelineChart';
import { DetectedAnomaliesTable } from '../components/anomaly/DetectedAnomaliesTable';
import { DetectionConfigPanel } from '../components/anomaly/DetectionConfigPanel';
import { ModelPerformancePanel } from '../components/anomaly/ModelPerformancePanel';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { anomalyApi } from '../services/anomalyApi';
import { missionService } from '../services/missionService';
import { telemetryApi } from '../services/telemetryApi';
import type {
  AnomalyDetectionRun,
  DetectionHistorySummary,
  DetectionParameters,
  InvestigationStatus,
} from '../types/anomaly';
import type { MissionAlert } from '../types/mission';
import type {
  TelemetryChannelSchema,
  TelemetryDatasetDefinition,
  TelemetryRangeKey,
} from '../types/telemetry';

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

const DEFAULT_PARAMS: DetectionParameters = {
  model: 'isolation_forest',
  nEstimators: 150,
  contamination: 0.05,
  randomSeed: 42,
  zThreshold: 3.0,
  rollingWindow: 12,
  minSamples: 4,
  trainSplitRatio: 0.7,
  includeAnnotations: true,
};

export function AnomalyDetectionPage() {
  const [searchParams] = useSearchParams();
  const initialDataset = searchParams.get('datasetId');

  const [datasets, setDatasets] = useState<TelemetryDatasetDefinition[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    initialDataset || 'opssat-ad-15108715'
  );
  const [channels, setChannels] = useState<TelemetryChannelSchema[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [range, setRange] = useState<TelemetryRangeKey>('24h');
  const [parameters, setParameters] = useState<DetectionParameters>(DEFAULT_PARAMS);

  const [runData, setRunData] = useState<AnomalyDetectionRun | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [history, setHistory] = useState<DetectionHistorySummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [alerts, setAlerts] = useState<MissionAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [dsRes, overviewRes] = await Promise.all([
          telemetryApi.getDatasets(),
          missionService.getOverview().catch(() => null),
        ]);
        setDatasets(dsRes.datasets);
        if (overviewRes?.alerts?.alerts) {
          setAlerts(overviewRes.alerts.alerts);
        }
        if (
          initialDataset &&
          dsRes.datasets.some((d: TelemetryDatasetDefinition) => d.datasetId === initialDataset)
        ) {
          setSelectedDatasetId(initialDataset);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load dataset list.'
        );
      }
    })();
  }, [initialDataset]);

  const loadDatasetContextAndResults = useCallback(
    async (datasetId: string, timeRange: TelemetryRangeKey) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [chRes, resData, histRes] = await Promise.all([
          telemetryApi.getDatasetDetails(datasetId),
          anomalyApi.getResults(datasetId, timeRange),
          anomalyApi.getHistory(datasetId).catch(() => ({ runs: [] })),
        ]);
        setChannels(chRes.channels);
        const avail = chRes.channels
          .filter((c: TelemetryChannelSchema) => c.available)
          .map((c: TelemetryChannelSchema) => c.channelId);
        setSelectedChannels(
          resData.selectedChannels.length > 0
            ? resData.selectedChannels
            : avail.slice(0, 6)
        );
        setRunData(resData);
        setSelectedEventId(resData.events[0]?.id ?? null);
        setHistory(histRes.runs);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to load anomaly analysis.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadDatasetContextAndResults(selectedDatasetId, range);
  }, [selectedDatasetId, range, loadDatasetContextAndResults]);

  const handleRunDetection = async (overrideRange?: TelemetryRangeKey) => {
    const activeRange = overrideRange ?? range;
    setIsRunning(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const ds = datasets.find((d) => d.datasetId === selectedDatasetId);
      const next = await anomalyApi.runDetection({
        datasetId: selectedDatasetId,
        missionId: ds?.missionId,
        spacecraftId: ds?.spacecrafts[0],
        channels: selectedChannels.length > 0 ? selectedChannels : undefined,
        range: activeRange,
        parameters,
      });
      setRunData(next);
      setSelectedEventId(next.events[0]?.id ?? null);
      const histRes = await anomalyApi.getHistory(selectedDatasetId).catch(() => ({ runs: [] }));
      setHistory(histRes.runs);
      if (next.status === 'ok') {
        setStatusBanner(
          `Analysis finished in ${next.durationMs} ms via ${next.engineInfo.engineLabel}.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to execute anomaly detection.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleToggleChannel = (channelId: string) => {
    setSelectedChannels((prev) =>
      prev.includes(channelId)
        ? prev.filter((id) => id !== channelId)
        : [...prev, channelId]
    );
  };

  const handleSaveInvestigation = async (
    eventId: string,
    status: InvestigationStatus,
    note: string
  ) => {
    if (!runData) return;
    const res = await anomalyApi.saveInvestigationNote(runData.runId, eventId, {
      status,
      note,
    });
    setRunData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        events: prev.events.map((e) => (e.id === eventId ? res.event : e)),
      };
    });
    setStatusBanner('Investigation classification and note saved.');
  };

  const handlePromoteAlert = async (eventId: string) => {
    if (!runData) return;
    const res = await anomalyApi.promoteToAlert(runData.runId, eventId);
    setRunData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId ? { ...e, promotedAlertId: res.alert.id } : e
        ),
      };
    });
    setStatusBanner(
      res.duplicate
        ? 'Alert already promoted in Alert Center.'
        : 'Anomaly promoted cleanly to Alert Center.'
    );
  };

  const handleExportRun = () => {
    if (!runData) return;
    const blob = new Blob([JSON.stringify(runData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${runData.datasetId}-${runData.runId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadHistoryRun = async (runId: string) => {
    try {
      const loaded = await anomalyApi.getResultById(runId);
      setRunData(loaded);
      setSelectedEventId(loaded.events[0]?.id ?? null);
      setParameters(loaded.parameters);
      setStatusBanner(`Loaded historical run ${loaded.runId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load historical run.');
    }
  };

  const activeDataset = useMemo(
    () => datasets.find((d) => d.datasetId === selectedDatasetId),
    [datasets, selectedDatasetId]
  );

  const selectedEvent = useMemo(
    () =>
      runData?.events.find((e) => e.id === selectedEventId) ??
      runData?.events[0] ??
      null,
    [runData, selectedEventId]
  );

  const timelineScores = useMemo(
    () => (runData?.timeline ?? []).slice(-18).map((p) => p.anomalyScore),
    [runData]
  );

  const primaryChannelLabel = useMemo(() => {
    const chId = runData?.events[0]?.channelId ?? selectedChannels[0];
    return channels.find((c) => c.channelId === chId)?.channelName ?? chId ?? 'Primary';
  }, [channels, runData, selectedChannels]);

  return (
    <DashboardLayout
      searchQuery=""
      onSearchChange={() => undefined}
      connectionStatus={errorMsg ? 'error' : loading ? 'loading' : 'connected'}
      lastUpdated={runData?.createdAt ?? null}
      alerts={alerts}
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#184B7A]/60 bg-[#020814] p-4 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-bottom bg-no-repeat opacity-85"
          style={{ backgroundImage: 'url(/telemetry-earth-bg.jpg)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020917]/82 via-[#020917]/55 to-[#020917]/75"
        />

        <div className="relative z-10 space-y-4">
          <header className="flex flex-col gap-3 rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 px-4 py-3 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#13AAFF]/50 bg-[#072449]/80 text-[#13AAFF]">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-lg font-bold tracking-tight text-[#EEF6FF]">
                    Anomaly Detection
                  </h1>
                  <DataClassificationBadge
                    classification={
                      runData?.datasetClassification ??
                      activeDataset?.classification ??
                      'UNAVAILABLE_DATA'
                    }
                  />
                  {runData && (
                    <span className="rounded-md border border-[#1D5486] bg-[#040E1F]/80 px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
                      {runData.engineInfo.engineLabel}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#91A9C1]">
                  Identify, analyze and investigate unusual patterns in spacecraft telemetry.
                  {runData?.createdAt
                    ? ` Last analysis: ${runData.createdAt.slice(0, 19).replace('T', ' ')} UTC`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select Dataset"
                value={selectedDatasetId}
                onChange={(e) => setSelectedDatasetId(e.target.value)}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                {datasets.map((ds) => (
                  <option key={ds.datasetId} value={ds.datasetId}>
                    {ds.shortName}
                    {ds.availability === 'schema_only' ? ' (Not Downloaded)' : ''}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Mission Scope"
                value={selectedChannels.length === 1 ? selectedChannels[0] : 'all'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'all') {
                    setSelectedChannels(
                      channels.filter((c) => c.available).slice(0, 6).map((c) => c.channelId)
                    );
                  } else {
                    setSelectedChannels([val]);
                  }
                }}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                <option value="all">All Selected Channels ({selectedChannels.length})</option>
                {channels
                  .filter((c) => c.available)
                  .map((c) => (
                    <option key={c.channelId} value={c.channelId}>
                      {c.channelName} ({c.channelId})
                    </option>
                  ))}
              </select>

              <select
                aria-label="Select Analysis Window"
                value={range}
                onChange={(e) => setRange(e.target.value as TelemetryRangeKey)}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                <option value="1h">Last 1 Hour</option>
                <option value="6h">Last 6 Hours</option>
                <option value="12h">Last 12 Hours</option>
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
              </select>

              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#B7CCE0] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>History ({history.length})</span>
              </button>

              <button
                type="button"
                onClick={() => void handleRunDetection()}
                disabled={isRunning || activeDataset?.availability === 'schema_only'}
                className="sg-primary-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{isRunning ? 'Running...' : 'Run Detection'}</span>
              </button>
            </div>
          </header>

          {activeDataset?.isDemoMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs text-amber-100 backdrop-blur-md">
              <span>
                <strong>Demo Mode Active:</strong> Detecting anomalies on{' '}
                <code className="font-mono">SIMULATED_DATA</code> curves (not live spacecraft telemetry).
              </span>
              <button
                type="button"
                onClick={() => setSelectedDatasetId('opssat-ad-15108715')}
                className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF]"
              >
                Switch to Genuine OPS-SAT
              </button>
            </div>
          )}

          {runData?.status === 'unavailable' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>{runData.warningMessage}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to={`/telemetry-intelligence?datasetId=${encodeURIComponent(selectedDatasetId)}`}
                  className="sg-primary-btn rounded-lg px-3 py-1 text-[11px] font-semibold text-[#EEF6FF]"
                >
                  Open Telemetry Download
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedDatasetId('satguard-benchmark-sim')}
                  className="rounded-lg border border-amber-400/50 bg-[#040E1F]/80 px-3 py-1 text-[11px] font-semibold text-amber-200"
                >
                  Test Demo Mode
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-4 py-2 text-xs text-rose-100">
              {errorMsg}
            </div>
          )}
          {statusBanner && !errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <span>{statusBanner}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#13AAFF]/40 bg-[#07264D] text-[#13AAFF]">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Total Records</p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xl font-bold text-[#EEF6FF]">
                      {(runData?.summary.analyzedRecords ?? 0).toLocaleString()}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-300">
                      {runData?.summary.channelsAnalyzed ?? 0} ch
                    </span>
                  </div>
                </div>
              </div>
              <MetricSparkline
                values={timelineScores.map((s) => 1 - s * 0.4)}
                color="#13AAFF"
                gradId="anom-kpi-rec"
              />
            </div>

            <div className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-300">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Detected Anomalies</p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xl font-bold text-[#EEF6FF]">
                      {runData?.summary.detectedAnomalies ?? 0}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-300">
                      {runData ? `${runData.summary.anomalyRatePct.toFixed(1)}% rate` : '0.0%'}
                    </span>
                  </div>
                </div>
              </div>
              <MetricSparkline
                values={timelineScores}
                color="#EF4444"
                gradId="anom-kpi-det"
              />
            </div>

            <div className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
                  <Target className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Precision</p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xl font-bold text-[#EEF6FF]">
                      {runData?.evaluation.available &&
                      runData.evaluation.precision !== null
                        ? `${runData.evaluation.precision.toFixed(1)}%`
                        : 'Unvalidated'}
                    </span>
                    <span className="text-[10px] text-[#8EA7C0]">
                      {runData?.summary.annotationCoveragePct !== null &&
                      runData?.summary.annotationCoveragePct !== undefined
                        ? `${runData.summary.groundTruthPositiveCount} GT pos (${runData.summary.annotationCoveragePct}%)`
                        : 'No ground truth'}
                    </span>
                  </div>
                </div>
              </div>
              <MetricSparkline
                values={timelineScores.map((s) => 0.4 + s * 0.5)}
                color="#22C55E"
                gradId="anom-kpi-prec"
              />
            </div>

            <div className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-purple-400/40 bg-purple-500/15 text-purple-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Recall</p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-xl font-bold text-[#EEF6FF]">
                      {runData?.evaluation.available && runData.evaluation.recall !== null
                        ? `${runData.evaluation.recall.toFixed(1)}%`
                        : 'Unvalidated'}
                    </span>
                    <span className="text-[10px] text-[#8EA7C0]">
                      {runData ? `${runData.durationMs} ms` : '0 ms'}
                    </span>
                  </div>
                </div>
              </div>
              <MetricSparkline
                values={timelineScores.map((s) => 0.3 + s * 0.6)}
                color="#A855F7"
                gradId="anom-kpi-rec2"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="h-96 animate-pulse rounded-2xl border border-[#184B7A]/40 bg-[#051026]/55 xl:col-span-3" />
              <div className="h-96 animate-pulse rounded-2xl border border-[#184B7A]/40 bg-[#051026]/55 xl:col-span-6" />
              <div className="h-96 animate-pulse rounded-2xl border border-[#184B7A]/40 bg-[#051026]/55 xl:col-span-3" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="xl:col-span-3">
                <DetectionConfigPanel
                  parameters={parameters}
                  range={range}
                  channels={channels}
                  selectedChannels={selectedChannels}
                  isRunning={isRunning}
                  disabled={activeDataset?.availability === 'schema_only'}
                  onChangeParameters={setParameters}
                  onChangeRange={setRange}
                  onToggleChannel={handleToggleChannel}
                  onSelectAllChannels={() =>
                    setSelectedChannels(
                      channels.filter((c) => c.available).map((c) => c.channelId)
                    )
                  }
                  onClearChannels={() => setSelectedChannels([])}
                  onRunDetection={() => void handleRunDetection()}
                />
              </div>

              <div className="space-y-4 xl:col-span-6">
                <AnomalyTimelineChart
                  timeline={runData?.timeline ?? []}
                  events={runData?.events ?? []}
                  selectedEventId={selectedEventId}
                  range={range}
                  primaryChannelLabel={primaryChannelLabel}
                  onSelectRange={(next) => {
                    setRange(next);
                  }}
                  onSelectEvent={setSelectedEventId}
                  onExportRun={handleExportRun}
                />

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <DetectedAnomaliesTable
                    events={runData?.events ?? []}
                    selectedEventId={selectedEvent?.id ?? null}
                    onSelectEvent={setSelectedEventId}
                  />

                  <AnomalyEvidencePanel
                    datasetId={selectedDatasetId}
                    event={selectedEvent}
                    globalFeatureImportance={runData?.featureImportance ?? []}
                    attributionMethod={
                      runData?.engineInfo.attributionMethod ?? 'Z-Score Magnitude'
                    }
                    onSaveInvestigation={handleSaveInvestigation}
                    onPromoteAlert={handlePromoteAlert}
                  />
                </div>
              </div>

              <div className="space-y-4 xl:col-span-3">
                <AnomalyDistributionPanel
                  distribution={
                    runData?.distribution ?? {
                      total: 0,
                      critical: 0,
                      high: 0,
                      medium: 0,
                      low: 0,
                    }
                  }
                  quickInsights={runData?.quickInsights ?? []}
                />

                <ModelPerformancePanel
                  evaluation={
                    runData?.evaluation ?? {
                      available: false,
                      precision: null,
                      recall: null,
                      f1Score: null,
                      falsePositiveRate: null,
                      falseNegativeRate: null,
                      confusionMatrix: null,
                      meanDetectionDelaySeconds: null,
                      trainCount: 0,
                      testCount: 0,
                      splitRatio: parameters.trainSplitRatio,
                      message:
                        'Model performance cannot be validated against ground-truth labels for this dataset.',
                    }
                  }
                  modelVersion={runData?.engineInfo.modelVersion ?? 'n/a'}
                  engineLabel={runData?.engineInfo.engineLabel ?? 'Not run'}
                />
              </div>
            </div>
          )}

          {showHistory && (
            <section className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/75 p-4 backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[#EEF6FF]">
                    Investigation History ({history.length})
                  </h2>
                </div>
                <span className="text-[11px] text-[#8EA7C0]">
                  Missing-value policy: {runData?.summary.missingHandlingPolicy}
                </span>
              </div>

              {history.length === 0 ? (
                <p className="text-xs text-[#8EA7C0]">
                  No completed runs persisted for this dataset yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#153E63] text-[11px] text-[#8EA7C0]">
                        <th className="pb-2">Timestamp</th>
                        <th className="pb-2">Model</th>
                        <th className="pb-2">Engine</th>
                        <th className="pb-2 text-right">Records</th>
                        <th className="pb-2 text-right">Flagged</th>
                        <th className="pb-2 text-right">F1</th>
                        <th className="pb-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#153E63]/50">
                      {history.map((item) => (
                        <tr key={item.runId} className="hover:bg-[#071D3D]/55">
                          <td className="py-2 font-mono text-[11px] text-[#D8E7F6]">
                            {item.createdAt.slice(0, 19).replace('T', ' ')} UTC
                          </td>
                          <td className="py-2 text-[#EEF6FF]">{item.model}</td>
                          <td className="py-2 text-[11px] text-[#91A9C1]">
                            {item.engineLabel}
                          </td>
                          <td className="py-2 text-right font-mono text-[#D8E7F6]">
                            {item.analyzedRecords}
                          </td>
                          <td className="py-2 text-right font-mono text-amber-300">
                            {item.detectedAnomalies}
                          </td>
                          <td className="py-2 text-right font-mono text-emerald-300">
                            {item.evaluationAvailable && item.f1Score !== null
                              ? `${item.f1Score.toFixed(1)}%`
                              : 'Unvalidated'}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => void handleLoadHistoryRun(item.runId)}
                              className="text-[11px] font-semibold text-[#13AAFF] hover:underline"
                            >
                              Restore →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
