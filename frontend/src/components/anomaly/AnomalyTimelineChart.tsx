import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Download, RotateCcw } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DetectedAnomalyEvent,
  TimelinePointOut,
} from '../../types/anomaly';
import type { TelemetryRangeKey } from '../../types/telemetry';

interface AnomalyTimelineChartProps {
  timeline: TimelinePointOut[];
  events: DetectedAnomalyEvent[];
  selectedEventId: string | null;
  range: TelemetryRangeKey;
  primaryChannelLabel: string;
  onSelectRange: (next: TelemetryRangeKey) => void;
  onSelectEvent: (eventId: string) => void;
  onExportRun: () => void;
}

const RANGES: Array<{ key: TelemetryRangeKey; label: string }> = [
  { key: '1h', label: '1h' },
  { key: '6h', label: '6h' },
  { key: '12h', label: '12h' },
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
];

export function AnomalyTimelineChart({
  timeline,
  events,
  selectedEventId,
  range,
  primaryChannelLabel,
  onSelectRange,
  onSelectEvent,
  onExportRun,
}: AnomalyTimelineChartProps) {
  const [viewMode, setViewMode] = useState<'score' | 'signal'>('score');

  const chartData = useMemo(
    () =>
      timeline.map((pt, idx) => ({
        idx,
        timeLabel: pt.timestamp.slice(11, 16),
        fullTimestamp: pt.timestamp,
        score: Number(pt.anomalyScore.toFixed(3)),
        signal: pt.primaryValue !== null ? Number(pt.primaryValue.toFixed(3)) : null,
        isAnomaly: pt.isAnomaly,
        groundTruth: pt.groundTruth,
        severity: pt.severity,
        topChannelName: pt.topChannelName,
        eventId: pt.eventId,
      })),
    [timeline]
  );

  const highlightWindows = useMemo(() => {
    const spans: Array<{ start: string; end: string; severity: string }> = [];
    let openStart: string | null = null;
    let lastTime = '';
    let maxSev = 'High';
    for (const row of chartData) {
      if (row.isAnomaly && (row.severity === 'Critical' || row.severity === 'High')) {
        if (!openStart) {
          openStart = row.timeLabel;
          maxSev = row.severity;
        }
        lastTime = row.timeLabel;
      } else if (openStart) {
        spans.push({ start: openStart, end: lastTime, severity: maxSev });
        openStart = null;
      }
    }
    if (openStart) {
      spans.push({ start: openStart, end: lastTime, severity: maxSev });
    }
    return spans;
  }, [chartData]);

  const flaggedDots = useMemo(
    () => chartData.filter((d) => d.isAnomaly),
    [chartData]
  );

  const activeMetricKey = viewMode === 'score' ? 'score' : 'signal';

  return (
    <section className="flex flex-col rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#EEF6FF]">
              Telemetry Anomaly Timeline
            </h2>
            <p className="text-[11px] text-[#8EA7C0]">
              {viewMode === 'score'
                ? 'Composite anomaly excursion score (0–1)'
                : `Primary channel waveform: ${primaryChannelLabel}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#B7CCE0]">
            <span className="h-2 w-2 rounded-full bg-[#13AAFF]" />
            Normal
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B7CCE0]">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            Anomaly
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B7CCE0]">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
            Critical
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg border border-[#153E63] bg-[#040E1F] p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setViewMode('score')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                viewMode === 'score'
                  ? 'bg-[#13AAFF]/25 text-[#7AD6FF]'
                  : 'text-[#8EA7C0] hover:text-[#EEF6FF]'
              }`}
            >
              Score
            </button>
            <button
              type="button"
              onClick={() => setViewMode('signal')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                viewMode === 'signal'
                  ? 'bg-[#13AAFF]/25 text-[#7AD6FF]'
                  : 'text-[#8EA7C0] hover:text-[#EEF6FF]'
              }`}
            >
              Signal
            </button>
          </div>

          <div className="flex rounded-lg border border-[#153E63] bg-[#040E1F] p-0.5 text-[10px]">
            {RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectRange(item.key)}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  range === item.key
                    ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                    : 'text-[#8EA7C0] hover:text-[#EEF6FF]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setViewMode('score')}
            title="Reset timeline mode"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onExportRun}
            title="Export detection results JSON"
            className="rounded-lg border border-[#153E63] bg-[#040E1F] p-1.5 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#153E63] bg-[#040E1F]/45 px-4 text-center">
          <AlertTriangle className="mb-2 h-6 w-6 text-amber-400" aria-hidden="true" />
          <p className="text-xs font-semibold text-[#EEF6FF]">
            No Anomaly Timeline Points Available
          </p>
          <p className="mt-1 max-w-md text-[11px] text-[#91A9C1]">
            Download an authentic dataset on Telemetry Intelligence or select an ingested dataset and click Run Detection.
          </p>
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 14, right: 12, left: -14, bottom: 0 }}
            >
              <CartesianGrid
                stroke="rgba(56, 128, 196, 0.16)"
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="timeLabel"
                stroke="#6E89A6"
                tick={{ fill: '#8EA7C0', fontSize: 10 }}
                minTickGap={24}
              />
              <YAxis
                stroke="#6E89A6"
                tick={{ fill: '#8EA7C0', fontSize: 10 }}
                domain={viewMode === 'score' ? [0, 1] : ['auto', 'auto']}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0].payload as (typeof chartData)[number];
                  return (
                    <div className="rounded-xl border border-[#2468A2] bg-[#041026]/95 px-3 py-2 text-[11px] shadow-xl">
                      <div className="flex items-center gap-1.5 font-semibold text-[#EEF6FF]">
                        {row.isAnomaly && (
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        <span>
                          {row.isAnomaly ? 'Anomaly Flagged' : 'Observation'}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[#8EA7C0]">
                        {row.fullTimestamp.slice(0, 19).replace('T', ' ')} UTC
                      </p>
                      <div className="mt-1.5 space-y-0.5 text-[#D8E7F6]">
                        <p>
                          Channel: <span className="font-medium text-[#7AD6FF]">{row.topChannelName}</span>
                        </p>
                        <p>
                          Detector Score: <span className="font-mono">{row.score.toFixed(3)}</span>
                        </p>
                        {row.signal !== null && (
                          <p>
                            Observed Value: <span className="font-mono">{row.signal}</span>
                          </p>
                        )}
                        {row.isAnomaly && (
                          <p>
                            Severity:{' '}
                            <span
                              className={
                                row.severity === 'Critical'
                                  ? 'font-semibold text-rose-400'
                                  : row.severity === 'High'
                                    ? 'font-semibold text-amber-400'
                                    : 'font-semibold text-sky-300'
                              }
                            >
                              {row.severity}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                  );
                }}
              />

              {highlightWindows.map((span, i) => (
                <ReferenceArea
                  key={`${span.start}-${span.end}-${i}`}
                  x1={span.start}
                  x2={span.end}
                  fill="rgba(239, 68, 68, 0.14)"
                  stroke="rgba(239, 68, 68, 0.35)"
                  strokeDasharray="3 3"
                />
              ))}

              <Line
                type="monotone"
                dataKey={activeMetricKey}
                stroke="#13AAFF"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
                connectNulls={false}
              />

              {flaggedDots.map((dot) => {
                const yVal = viewMode === 'score' ? dot.score : dot.signal;
                if (yVal === null) return null;
                const isSelected = dot.eventId && dot.eventId === selectedEventId;
                const color =
                  dot.severity === 'Critical'
                    ? '#EF4444'
                    : dot.severity === 'High'
                      ? '#F59E0B'
                      : '#38BDF8';
                return (
                  <ReferenceDot
                    key={`${dot.fullTimestamp}-${dot.idx}`}
                    x={dot.timeLabel}
                    y={yVal}
                    r={isSelected ? 6 : 4}
                    fill={color}
                    stroke="#EEF6FF"
                    strokeWidth={isSelected ? 2 : 1}
                    onClick={() => {
                      if (dot.eventId) onSelectEvent(dot.eventId);
                    }}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {events.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#153E63]/60 pt-2 text-[11px] text-[#91A9C1]">
          <span>
            Showing {chartData.length} timeline samples · Click any flagged marker to inspect evidence.
          </span>
          <span className="font-mono text-[#7AD6FF]">
            Peak Score: {events[0].anomalyScore.toFixed(3)} ({events[0].channelId})
          </span>
        </div>
      )}
    </section>
  );
}
