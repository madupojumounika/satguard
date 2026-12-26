import { Activity } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ChannelMetadata,
  TelemetryChannel,
  TelemetryFeedResponse,
  TimeRangeKey,
} from '../../types/mission';
import { DataClassificationBadge } from './DataClassificationBadge';

interface TelemetryPanelProps {
  telemetry: TelemetryFeedResponse | null;
  selectedChannel: TelemetryChannel;
  onSelectChannel: (channel: TelemetryChannel) => void;
  timeRange: TimeRangeKey;
  onChangeTimeRange: (range: TimeRangeKey) => void;
  isLoading: boolean;
}

const TIME_RANGES: TimeRangeKey[] = ['15m', '30m', '60m'];

export function TelemetryPanel({
  telemetry,
  selectedChannel,
  onSelectChannel,
  timeRange,
  onChangeTimeRange,
  isLoading,
}: TelemetryPanelProps) {
  const channels: ChannelMetadata[] = telemetry?.channels ?? [
    { key: 'temperature', label: 'Temperature', unit: '°C', nominalRange: [18, 28] },
    { key: 'voltage', label: 'Bus Voltage', unit: 'V', nominalRange: [27.5, 29] },
    { key: 'current', label: 'Solar Current', unit: 'A', nominalRange: [3.2, 5.4] },
    { key: 'batterySoc', label: 'Battery SoC', unit: '%', nominalRange: [75, 98] },
    { key: 'commsSnr', label: 'Comms SNR', unit: 'dB', nominalRange: [10, 14.5] },
  ];

  const activeMeta =
    channels.find((ch) => ch.key === selectedChannel) ?? channels[0];

  const points = telemetry?.points ?? [];
  const latestPoint = points[points.length - 1];
  const latestValue = latestPoint ? latestPoint[selectedChannel] : null;

  return (
    <section
      aria-label="Telemetry Intelligence"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Telemetry Intelligence
          </h2>
          {telemetry && (
            <DataClassificationBadge classification={telemetry.classification} compact />
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select telemetry channel"
            value={selectedChannel}
            onChange={(e) => onSelectChannel(e.target.value as TelemetryChannel)}
            className="h-8 rounded-lg border border-[#153E63] bg-[#061326] px-2.5 text-xs font-medium text-[#EEF6FF] outline-none transition focus:border-[#13AAFF]"
          >
            {channels.map((ch) => (
              <option key={ch.key} value={ch.key}>
                {ch.label} ({ch.unit})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#153E63] bg-[#061326] p-0.5 text-[11px]">
            {TIME_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeTimeRange(r)}
                className={`rounded-md px-2 py-0.5 font-mono transition ${
                  timeRange === r
                    ? 'bg-[#0755DB] text-[#EEF6FF]'
                    : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-[#91A9C1]">
        <span>
          Channel:{' '}
          <strong className="text-[#EEF6FF]">{activeMeta.label}</strong> · Nominal{' '}
          <span className="font-mono text-[#7AD6FF]">
            {activeMeta.nominalRange[0]}–{activeMeta.nominalRange[1]} {activeMeta.unit}
          </span>
        </span>
        {latestValue !== null && (
          <span className="rounded-md border border-[#13AAFF]/40 bg-[#07182B] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#EEF6FF]">
            {latestValue} {activeMeta.unit}
            <span className="ml-1 text-[10px] font-normal text-amber-300">
              (Simulated)
            </span>
          </span>
        )}
      </div>

      <div className="mt-2 h-44 w-full">
        {isLoading && points.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
            Loading telemetry series...
          </div>
        ) : points.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
            No telemetry points available for this channel range.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 10, right: 10, left: -14, bottom: 0 }}>
              <CartesianGrid stroke="#153E63" strokeOpacity={0.38} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                stroke="#91A9C1"
                tick={{ fontSize: 10, fill: '#91A9C1' }}
                axisLine={{ stroke: '#153E63' }}
                tickLine={false}
              />
              <YAxis
                stroke="#91A9C1"
                tick={{ fontSize: 10, fill: '#91A9C1' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) => `${val}${activeMeta.unit}`}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#07182B',
                  borderColor: '#153E63',
                  borderRadius: '0.75rem',
                  fontSize: '11px',
                  color: '#EEF6FF',
                }}
                labelFormatter={(label) => `${String(label)} UTC`}
                formatter={(val) => [
                  `${val ?? '--'} ${activeMeta.unit} (Simulated Scenario)`,
                  activeMeta.label,
                ]}
              />
              <Line
                type="monotone"
                dataKey={selectedChannel}
                stroke="#13AAFF"
                strokeWidth={2.4}
                dot={{ r: 2.5, fill: '#7AD6FF', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#EEF6FF', stroke: '#13AAFF', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#153E63]/60 pt-2 text-[10px] text-[#91A9C1]">
        <span className="truncate">
          Label: Simulated Benchmark vs. Historical Reference
        </span>
        {telemetry?.generatedAt && (
          <span className="font-mono text-[#7AD6FF]">
            {telemetry.generatedAt.slice(11, 19)} UTC
          </span>
        )}
      </div>
    </section>
  );
}
