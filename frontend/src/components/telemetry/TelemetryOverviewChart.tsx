import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Download,
  RotateCcw,
  SlidersHorizontal,
  ZoomIn,
} from 'lucide-react';
import {
  Brush,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type {
  TelemetryRangeKey,
  TelemetrySeriesResponse,
} from '../../types/telemetry';

interface TelemetryOverviewChartProps {
  series: TelemetrySeriesResponse | null;
  timeRange: TelemetryRangeKey;
  availableRanges: TelemetryRangeKey[];
  timezone: 'UTC' | 'IST' | 'Local';
  customStart: string;
  customEnd: string;
  isLoading: boolean;
  onChangeRange: (range: TelemetryRangeKey) => void;
  onChangeCustomDates: (start: string, end: string) => void;
  onExportChartData: () => void;
  onJumpToTimestamp?: (ts: string) => void;
}

const SERIES_COLORS = ['#13AAFF', '#F59E0B', '#A78BFA', '#10B981', '#F43F5E', '#38BDF8'];

function formatChartTime(iso: string, tz: 'UTC' | 'IST' | 'Local'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (tz === 'UTC') return `${d.toISOString().slice(11, 16)}`;
  if (tz === 'IST') {
    const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
    return `${ist.toISOString().slice(11, 16)}`;
  }
  return d.toTimeString().slice(0, 5);
}

export function TelemetryOverviewChart({
  series,
  timeRange,
  availableRanges,
  timezone,
  customStart,
  customEnd,
  isLoading,
  onChangeRange,
  onChangeCustomDates,
  onExportChartData,
  onJumpToTimestamp,
}: TelemetryOverviewChartProps) {
  const [normalizeScale, setNormalizeScale] = useState(false);
  const [showBrush, setShowBrush] = useState(false);
  const [hiddenChannels, setHiddenChannels] = useState<string[]>([]);
  const chartBoxRef = useRef<HTMLDivElement>(null);

  const channels = series?.channels ?? [];
  const activeChannels = channels.filter((c) => !hiddenChannels.includes(c.channelId));

  const uniqueUnits = Array.from(new Set(activeChannels.map((c) => c.unit)));
  const useDualAxis = !normalizeScale && uniqueUnits.length === 2;

  const { chartData, normalizedAnnotations } = useMemo(() => {
    const pts = series?.points ?? [];
    if (pts.length === 0) {
      return { chartData: [], normalizedAnnotations: series?.annotations ?? [] };
    }

    const bounds = new Map<string, { min: number; max: number }>();
    for (const ch of channels) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      for (const p of pts) {
        const val = p[ch.channelId];
        if (typeof val === 'number' && Number.isFinite(val)) {
          if (val < min) min = val;
          if (val > max) max = val;
        }
      }
      if (Number.isFinite(min) && Number.isFinite(max)) {
        bounds.set(ch.channelId, { min, max });
      }
    }

    const data = pts.map((p) => {
      const row: Record<string, string | number | null> = {
        timestamp: p.timestamp,
        timeLabel: formatChartTime(p.timestamp, timezone),
      };
      for (const ch of channels) {
        const rawVal = p[ch.channelId];
        if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) {
          row[ch.channelId] = null;
        } else if (normalizeScale) {
          const b = bounds.get(ch.channelId);
          const span = b ? b.max - b.min : 0;
          row[ch.channelId] =
            span > 0 ? Number(((rawVal - b!.min) / span).toFixed(3)) : 0.5;
        } else {
          row[ch.channelId] = rawVal;
        }
      }
      return row;
    });

    const mappedAnom = (series?.annotations ?? []).map((a) => {
      if (!normalizeScale || a.value === null) return a;
      const b = bounds.get(a.channelId);
      const span = b ? b.max - b.min : 0;
      return {
        ...a,
        value: span > 0 ? Number(((a.value - b!.min) / span).toFixed(3)) : 0.5,
      };
    });

    return { chartData: data, normalizedAnnotations: mappedAnom };
  }, [series, channels, normalizeScale, timezone]);

  const handleExportSvg = () => {
    const svgEl = chartBoxRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${series?.datasetId ?? 'telemetry'}-overview.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const rangeButtons: Array<{ id: TelemetryRangeKey; label: string }> = [
    { id: '1h', label: '1h' },
    { id: '6h', label: '6h' },
    { id: '12h', label: '12h' },
    { id: '24h', label: '24h' },
    { id: '7d', label: '7d' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <section
      aria-label="Telemetry Overview Chart"
      className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/68 p-4 backdrop-blur-md transition hover:border-[#13AAFF]/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
            Telemetry Overview
          </h2>
          {series && (
            <DataClassificationBadge classification={series.classification} compact />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-xl border border-[#153E63] bg-[#040E1F] p-0.5 text-[11px]">
            {rangeButtons.map((btn) => {
              const supported =
                availableRanges.length === 0 || availableRanges.includes(btn.id);
              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={!supported}
                  onClick={() => onChangeRange(btn.id)}
                  className={`rounded-lg px-2 py-0.5 font-mono transition ${
                    timeRange === btn.id
                      ? 'bg-[#0755DB] text-[#EEF6FF]'
                      : supported
                        ? 'text-[#91A9C1] hover:text-[#EEF6FF]'
                        : 'cursor-not-allowed text-slate-600'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setNormalizeScale((n) => !n)}
            title="Normalize selected channels to 0-1 scale"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
              normalizeScale
                ? 'border-[#13AAFF] bg-[#07264D] text-[#7AD6FF]'
                : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>{normalizeScale ? 'Normalized (0–1)' : 'Raw Units'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBrush((b) => !b)}
            title="Toggle time-window zoom brush"
            aria-label="Toggle zoom brush"
            className={`rounded-lg border p-1.5 transition ${
              showBrush
                ? 'border-[#13AAFF] bg-[#07264D] text-[#7AD6FF]'
                : 'border-[#153E63] bg-[#040E1F] text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowBrush(false);
              setHiddenChannels([]);
              setNormalizeScale(false);
            }}
            title="Reset chart zoom and series"
            aria-label="Reset chart zoom and series"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            title="Export chart SVG"
            aria-label="Export chart SVG"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {timeRange === 'custom' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#153E63]/65 bg-[#040E1F]/80 p-2 text-[11px]">
          <label className="flex items-center gap-1.5 text-[#91A9C1]">
            <span>From:</span>
            <input
              type="datetime-local"
              value={customStart}
              onChange={(e) => onChangeCustomDates(e.target.value, customEnd)}
              className="rounded-lg border border-[#153E63] bg-[#020713] px-2 py-0.5 text-[#EEF6FF]"
            />
          </label>
          <label className="flex items-center gap-1.5 text-[#91A9C1]">
            <span>To:</span>
            <input
              type="datetime-local"
              value={customEnd}
              onChange={(e) => onChangeCustomDates(customStart, e.target.value)}
              className="rounded-lg border border-[#153E63] bg-[#020713] px-2 py-0.5 text-[#EEF6FF]"
            />
          </label>
        </div>
      )}

      {channels.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {channels.map((ch, idx) => {
              const hidden = hiddenChannels.includes(ch.channelId);
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <button
                  key={ch.channelId}
                  type="button"
                  onClick={() =>
                    setHiddenChannels((prev) =>
                      prev.includes(ch.channelId)
                        ? prev.filter((item) => item !== ch.channelId)
                        : [...prev, ch.channelId]
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 transition ${
                    hidden
                      ? 'border-[#153E63]/50 bg-[#040E1F] text-slate-500 line-through'
                      : 'border-[#153E63] bg-[#041226] text-[#EEF6FF]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span>
                    {ch.channelName} ({normalizeScale ? 'norm' : ch.unit})
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onExportChartData}
            className="text-[10px] font-semibold text-[#13AAFF] hover:underline"
          >
            Export Chart CSV
          </button>
        </div>
      )}

      <div ref={chartBoxRef} className="mt-2.5 h-[265px] w-full sm:h-[290px]">
        {isLoading ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-[#153E63]/60 bg-[#040E1F]/70 text-xs text-[#91A9C1]">
            Loading telemetry series...
          </div>
        ) : chartData.length === 0 || activeChannels.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-xl border border-[#153E63]/60 bg-[#040E1F]/70 p-4 text-center text-xs text-[#91A9C1]">
            <p className="font-semibold text-[#EEF6FF]">No Telemetry Points Available</p>
            <p>
              Select an ingested dataset or import CSV observations matching this schema to render time-series charts.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              onClick={(state) => {
                const ts = state?.activePayload?.[0]?.payload?.timestamp;
                if (typeof ts === 'string' && onJumpToTimestamp) {
                  onJumpToTimestamp(ts);
                }
              }}
            >
              <CartesianGrid stroke="#153E63" strokeOpacity={0.32} strokeDasharray="3 3" />
              <XAxis dataKey="timeLabel" stroke="#91A9C1" tick={{ fontSize: 10 }} />
              <YAxis
                yAxisId="left"
                stroke="#91A9C1"
                tick={{ fontSize: 10 }}
                label={
                  normalizeScale
                    ? {
                        value: 'Normalized (0–1)',
                        angle: -90,
                        position: 'insideLeft',
                        fill: '#7AD6FF',
                        fontSize: 10,
                      }
                    : uniqueUnits[0]
                      ? {
                          value: uniqueUnits[0],
                          angle: -90,
                          position: 'insideLeft',
                          fill: '#91A9C1',
                          fontSize: 10,
                        }
                      : undefined
                }
              />
              {useDualAxis && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#F59E0B"
                  tick={{ fontSize: 10 }}
                  label={{
                    value: uniqueUnits[1],
                    angle: 90,
                    position: 'insideRight',
                    fill: '#F59E0B',
                    fontSize: 10,
                  }}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#07182B',
                  borderColor: '#153E63',
                  borderRadius: '0.75rem',
                  fontSize: '11px',
                  color: '#EEF6FF',
                }}
                labelFormatter={(_, payload) => {
                  const ts = payload?.[0]?.payload?.timestamp;
                  return typeof ts === 'string' ? `${ts} (${timezone})` : '';
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />

              {activeChannels.map((ch, idx) => {
                const axisId =
                  useDualAxis && ch.unit === uniqueUnits[1] ? 'right' : 'left';
                const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                return (
                  <Line
                    key={ch.channelId}
                    yAxisId={axisId}
                    type="monotone"
                    dataKey={ch.channelId}
                    name={`${ch.channelName} (${normalizeScale ? 'norm' : ch.unit})`}
                    stroke={color}
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    activeDot={{ r: 4 }}
                  />
                );
              })}

              {normalizedAnnotations.map((anom, idx) => {
                if (anom.value === null || !activeChannels.some((c) => c.channelId === anom.channelId)) {
                  return null;
                }
                const chObj = activeChannels.find((c) => c.channelId === anom.channelId);
                const axisId =
                  useDualAxis && chObj?.unit === uniqueUnits[1] ? 'right' : 'left';
                const xVal = formatChartTime(anom.timestamp, timezone);
                return (
                  <ReferenceDot
                    key={`${anom.timestamp}-${anom.channelId}-${idx}`}
                    yAxisId={axisId}
                    x={xVal}
                    y={anom.value}
                    r={5}
                    fill={
                      anom.kind === 'dataset_label'
                        ? '#F43F5E'
                        : anom.kind === 'algorithmic_zscore'
                          ? '#A78BFA'
                          : '#F59E0B'
                    }
                    stroke="#EEF6FF"
                    strokeWidth={1.5}
                  />
                );
              })}

              {showBrush && (
                <Brush
                  dataKey="timeLabel"
                  height={20}
                  stroke="#13AAFF"
                  fill="#040E1F"
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {normalizedAnnotations.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-[10px]">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="font-semibold text-[#EEF6FF]">
              {normalizedAnnotations.length} Annotated Event(s):
            </span>
            <span className="text-[#91A9C1]">
              {normalizedAnnotations[0].detail} ({normalizedAnnotations[0].kind})
            </span>
          </div>
          <Link
            to={`/anomaly-detection?datasetId=${encodeURIComponent(series?.datasetId ?? '')}&channel=${encodeURIComponent(
              normalizedAnnotations[0].channelId
            )}`}
            className="font-semibold text-[#7AD6FF] hover:underline"
          >
            Investigate in Anomaly Detection →
          </Link>
        </div>
      )}
    </section>
  );
}
