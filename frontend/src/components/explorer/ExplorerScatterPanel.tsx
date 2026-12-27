import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { PropagatedSatellite } from '../../types/mission';

interface ExplorerScatterPanelProps {
  satellites: PropagatedSatellite[];
  onSelectSatellite: (noradId: number) => void;
}

export function ExplorerScatterPanel({
  satellites,
  onSelectSatellite,
}: ExplorerScatterPanelProps) {
  const points = satellites.map((sat) => ({
    noradId: sat.noradId,
    name: sat.name,
    inclinationDeg: sat.inclinationDeg,
    altitudeKm: sat.altitudeKm,
    velocityKmS: sat.velocityKmS,
  }));

  return (
    <section
      aria-label="Inclination versus Altitude Distribution"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
          Inclination vs. Altitude
        </h2>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#91A9C1]">
          <span className="h-2 w-2 rounded-full bg-[#13AAFF] shadow-[0_0_8px_#13AAFF]" />
          Satellites ({points.length})
        </span>
      </div>

      <div className="mt-2 h-44 w-full rounded-xl border border-[#153E63]/55 bg-[#020816]/80 p-1">
        {points.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
            No catalog satellites available to plot.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, left: -10, bottom: 2 }}>
              <CartesianGrid stroke="#153E63" strokeOpacity={0.38} strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="inclinationDeg"
                name="Inclination"
                unit="°"
                domain={[0, 180]}
                ticks={[0, 30, 60, 90, 120, 150, 180]}
                stroke="#91A9C1"
                tick={{ fontSize: 10, fill: '#91A9C1' }}
              />
              <YAxis
                type="number"
                dataKey="altitudeKm"
                name="Altitude"
                unit=" km"
                stroke="#91A9C1"
                tick={{ fontSize: 10, fill: '#91A9C1' }}
              />
              <ZAxis dataKey="velocityKmS" range={[36, 72]} />
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: '#13AAFF' }}
                contentStyle={{
                  backgroundColor: '#07182B',
                  borderColor: '#153E63',
                  borderRadius: '0.75rem',
                  fontSize: '11px',
                  color: '#EEF6FF',
                }}
                formatter={(val, name) => [String(val), String(name)]}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as { name?: string; noradId?: number } | undefined;
                  return row ? `${row.name} (NORAD ${row.noradId})` : '';
                }}
              />
              <Scatter
                data={points}
                fill="#38BDF8"
                onClick={(entry) => {
                  const item = entry as unknown as { noradId?: number };
                  if (typeof item?.noradId === 'number') {
                    onSelectSatellite(item.noradId);
                  }
                }}
              />
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
