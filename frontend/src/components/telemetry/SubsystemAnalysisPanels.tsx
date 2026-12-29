import { useMemo } from 'react';
import { Compass, ListFilter, Radio, Thermometer, Zap } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  NormalizedTelemetryRecord,
  TelemetryChannelSchema,
  TelemetrySeriesResponse,
} from '../../types/telemetry';

interface SubsystemAnalysisPanelsProps {
  channels: TelemetryChannelSchema[];
  series: TelemetrySeriesResponse | null;
  recentRecords: NormalizedTelemetryRecord[];
  isTableExpanded: boolean;
  onInspectRecord: (record: NormalizedTelemetryRecord) => void;
  onToggleExpandRecords: () => void;
}

function computeStats(
  points: TelemetrySeriesResponse['points'],
  channelIds: string[]
): { min: number | null; max: number | null; avg: number | null; missing: number } {
  const vals: number[] = [];
  let missing = 0;
  for (const pt of points) {
    for (const id of channelIds) {
      const v = pt[id];
      if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      else if (v === null) missing += 1;
    }
  }
  if (vals.length === 0) return { min: null, max: null, avg: null, missing };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = Number((vals.reduce((s, n) => s + n, 0) / vals.length).toFixed(2));
  return { min, max, avg, missing };
}

export function SubsystemAnalysisPanels({
  channels,
  series,
  recentRecords,
  isTableExpanded,
  onInspectRecord,
  onToggleExpandRecords,
}: SubsystemAnalysisPanelsProps) {
  const points = series?.points ?? [];
  const availableChannels = channels.filter((c) => c.available);

  const thermalChannels = availableChannels.filter((c) => c.subsystem === 'Thermal');
  const powerChannels = availableChannels.filter((c) => c.subsystem === 'Electrical Power');
  const adcsChannels = availableChannels.filter((c) => c.subsystem === 'Attitude and Control');
  const commChannels = availableChannels.filter((c) => c.subsystem === 'Communication');

  const isOpsSatMode =
    channels.some((c) => c.subsystem === 'Attitude and Control') &&
    !channels.some((c) => c.subsystem === 'Thermal');
  const leftCardChannels = isOpsSatMode
    ? adcsChannels.filter((c) => c.channelId.startsWith('CADC087'))
    : thermalChannels;
  const rightCardChannels = isOpsSatMode
    ? adcsChannels.filter(
        (c) => c.channelId.startsWith('CADC088') || c.channelId.startsWith('CADC089')
      )
    : powerChannels;

  const leftStats = useMemo(
    () => computeStats(points, leftCardChannels.map((c) => c.channelId)),
    [points, leftCardChannels]
  );

  const pwrMain =
    powerChannels.find((c) => c.channelId.includes('consumption')) ?? powerChannels[0];
  const batSoc = powerChannels.find((c) => c.channelId.includes('soc')) ?? powerChannels[1];

  const chartPoints = useMemo(
    () =>
      points.map((p) => ({
        ...p,
        timeLabel: typeof p.timestamp === 'string' ? p.timestamp.slice(11, 16) : '',
      })),
    [points]
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3.5 backdrop-blur-md transition hover:border-[#13AAFF]/60 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between border-b border-[#153E63]/65 pb-2">
            <div className="flex items-center gap-1.5">
              {isOpsSatMode ? (
                <Compass className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Thermometer className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              )}
              <h3 className="font-display text-xs font-bold text-[#EEF6FF] sm:text-sm">
                {isOpsSatMode ? 'Magnetometer Axes' : 'Temperature Analysis'}
              </h3>
            </div>
            {leftStats.avg !== null && (
              <span className="font-mono text-[9px] text-[#7AD6FF]">
                Avg {leftStats.avg} · Max {leftStats.max}
              </span>
            )}
          </div>

          {leftCardChannels.length === 0 || chartPoints.length === 0 ? (
            <div className="flex h-32 items-center justify-center rounded-xl border border-[#153E63]/55 bg-[#040E1F]/75 p-3 text-center text-[11px] text-[#91A9C1]">
              No {isOpsSatMode ? 'Magnetometer' : 'Thermal'} telemetry channels available.
            </div>
          ) : (
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartPoints}>
                  <CartesianGrid stroke="#153E63" strokeOpacity={0.28} strokeDasharray="3 3" />
                  <XAxis dataKey="timeLabel" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                  <YAxis stroke="#91A9C1" tick={{ fontSize: 9 }} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#07182B',
                      borderColor: '#153E63',
                      borderRadius: '0.5rem',
                      fontSize: '10px',
                      color: '#EEF6FF',
                    }}
                  />
                  {leftCardChannels.slice(0, 3).map((ch, i) => (
                    <Line
                      key={ch.channelId}
                      type="monotone"
                      dataKey={ch.channelId}
                      name={`${ch.channelName} (${ch.unit})`}
                      stroke={i === 0 ? '#13AAFF' : i === 1 ? '#38BDF8' : '#10B981'}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3.5 backdrop-blur-md transition hover:border-[#13AAFF]/60 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between border-b border-[#153E63]/65 pb-2">
            <div className="flex items-center gap-1.5">
              {isOpsSatMode ? (
                <Compass className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4 text-amber-400" aria-hidden="true" />
              )}
              <h3 className="font-display text-xs font-bold text-[#EEF6FF] sm:text-sm">
                {isOpsSatMode ? 'Photodiode Sensors' : 'Power & Battery'}
              </h3>
            </div>
            {!isOpsSatMode && pwrMain && (
              <span className="truncate font-mono text-[9px] text-[#91A9C1]">
                {pwrMain.unit}
                {batSoc ? ` + ${batSoc.unit}` : ''}
              </span>
            )}
          </div>

          {rightCardChannels.length === 0 || chartPoints.length === 0 ? (
            <div className="flex h-32 items-center justify-center rounded-xl border border-[#153E63]/55 bg-[#040E1F]/75 p-3 text-center text-[11px] text-[#91A9C1]">
              No {isOpsSatMode ? 'Photodiode' : 'Power or Battery'} channels available.
            </div>
          ) : isOpsSatMode ? (
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartPoints}>
                  <CartesianGrid stroke="#153E63" strokeOpacity={0.28} strokeDasharray="3 3" />
                  <XAxis dataKey="timeLabel" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                  <YAxis stroke="#91A9C1" tick={{ fontSize: 9 }} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#07182B',
                      borderColor: '#153E63',
                      borderRadius: '0.5rem',
                      fontSize: '10px',
                      color: '#EEF6FF',
                    }}
                  />
                  {rightCardChannels.slice(0, 3).map((ch, i) => (
                    <Line
                      key={ch.channelId}
                      type="monotone"
                      dataKey={ch.channelId}
                      name={`${ch.channelName} (${ch.unit})`}
                      stroke={i === 0 ? '#F59E0B' : i === 1 ? '#10B981' : '#A78BFA'}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartPoints}>
                  <CartesianGrid stroke="#153E63" strokeOpacity={0.28} strokeDasharray="3 3" />
                  <XAxis dataKey="timeLabel" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                  <YAxis stroke="#91A9C1" tick={{ fontSize: 9 }} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#07182B',
                      borderColor: '#153E63',
                      borderRadius: '0.5rem',
                      fontSize: '10px',
                      color: '#EEF6FF',
                    }}
                  />
                  {pwrMain && (
                    <Bar
                      dataKey={pwrMain.channelId}
                      name={`${pwrMain.channelName} (${pwrMain.unit})`}
                      fill="#13AAFF"
                      fillOpacity={0.68}
                      radius={[2, 2, 0, 0]}
                    />
                  )}
                  {batSoc && (
                    <Line
                      type="monotone"
                      dataKey={batSoc.channelId}
                      name={`${batSoc.channelName} (${batSoc.unit})`}
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-3.5 backdrop-blur-md transition hover:border-[#13AAFF]/60 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between border-b border-[#153E63]/65 pb-2">
            <div className="flex items-center gap-1.5">
              <ListFilter className="h-4 w-4 text-[#7AD6FF]" aria-hidden="true" />
              <h3 className="font-display text-xs font-bold text-[#EEF6FF] sm:text-sm">
                Recent Telemetry Records
              </h3>
            </div>
            <button
              type="button"
              onClick={onToggleExpandRecords}
              className="text-[10px] font-semibold text-[#13AAFF] hover:underline"
            >
              {isTableExpanded ? 'Compress ↑' : 'View All →'}
            </button>
          </div>

          {recentRecords.length === 0 ? (
            <div className="flex h-32 items-center justify-center rounded-xl border border-[#153E63]/55 bg-[#040E1F]/75 p-3 text-center text-[11px] text-[#91A9C1]">
              No records loaded for the active dataset.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#153E63]/55 text-[9px] uppercase text-[#91A9C1]">
                    <th className="pb-1 pr-2">Time</th>
                    <th className="pb-1 pr-2">Channel</th>
                    <th className="pb-1 pr-2 text-right">Value</th>
                    <th className="pb-1">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#153E63]/35">
                  {recentRecords.slice(0, 4).map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => onInspectRecord(rec)}
                      className="cursor-pointer transition hover:bg-[#071D38]/75"
                    >
                      <td className="whitespace-nowrap py-1.5 pr-2 font-mono text-[10px] text-[#91A9C1]">
                        {rec.timestamp.slice(11, 19)}
                      </td>
                      <td className="max-w-[115px] truncate py-1.5 pr-2 font-medium text-[#EEF6FF]">
                        {rec.channelName}
                      </td>
                      <td className="py-1.5 pr-2 text-right font-mono font-semibold text-[#EEF6FF]">
                        {rec.value === null ? 'MISS' : rec.value}
                      </td>
                      <td className="max-w-[55px] truncate py-1.5 font-mono text-[10px] text-[#7AD6FF]">
                        {rec.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {commChannels.length > 0 && chartPoints.length > 0 && (
        <div className="sg-glass-panel rounded-2xl p-3.5">
          <div className="mb-2 flex items-center justify-between border-b border-[#153E63]/65 pb-2">
            <div className="flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-violet-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-[#EEF6FF]">
                Communication Analysis
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[#7AD6FF]">
              {commChannels.map((c) => `${c.channelName} (${c.unit})`).join(' · ')}
            </span>
          </div>

          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartPoints}>
                <CartesianGrid stroke="#153E63" strokeOpacity={0.28} strokeDasharray="3 3" />
                <XAxis dataKey="timeLabel" stroke="#91A9C1" tick={{ fontSize: 9 }} />
                <YAxis stroke="#91A9C1" tick={{ fontSize: 9 }} width={34} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#07182B',
                    borderColor: '#153E63',
                    borderRadius: '0.5rem',
                    fontSize: '10px',
                    color: '#EEF6FF',
                  }}
                />
                {commChannels.map((ch, idx) => (
                  <Line
                    key={ch.channelId}
                    type="monotone"
                    dataKey={ch.channelId}
                    name={`${ch.channelName} (${ch.unit})`}
                    stroke={idx === 0 ? '#A78BFA' : idx === 1 ? '#38BDF8' : '#F43F5E'}
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
