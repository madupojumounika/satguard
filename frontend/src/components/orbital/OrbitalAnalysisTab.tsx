import { Activity, BarChart3, Orbit } from 'lucide-react';
import {
  Area,
  AreaChart,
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
import type { OrbitPredictionPoint } from '../../types/orbital';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';

interface OrbitalAnalysisTabProps {
  satellites: PropagatedSatellite[];
  selectedSatellite: PropagatedSatellite | null;
  predictionPoints: OrbitPredictionPoint[];
  horizonHours: number;
  onSelectSatellite: (noradId: number) => void;
}

const EARTH_MU_KM3_S2 = 398600.4418;

export function OrbitalAnalysisTab({
  satellites,
  selectedSatellite,
  predictionPoints,
  horizonHours,
  onSelectSatellite,
}: OrbitalAnalysisTabProps) {
  const scatterData = satellites.map((s) => ({
    noradId: s.noradId,
    name: s.name,
    inclinationDeg: s.inclinationDeg,
    altitudeKm: s.altitudeKm,
    velocityKmS: s.velocityKmS,
    category: s.category,
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="sg-glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Orbit className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#EEF6FF]">
                Inclination vs. Altitude Distribution
              </h2>
            </div>
            <DataClassificationBadge classification="DERIVED_DATA" compact />
          </div>
          <p className="mt-1 text-xs text-[#91A9C1]">
            Derived from active CelesTrak TLE elements ({satellites.length} catalog objects)
          </p>

          <div className="mt-4 h-64 w-full">
            {scatterData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
                No orbital elements available for distribution analysis.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: -6, bottom: 8 }}>
                  <CartesianGrid stroke="#153E63" strokeOpacity={0.35} strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="inclinationDeg"
                    name="Inclination"
                    unit="°"
                    domain={[0, 120]}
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
                  <ZAxis dataKey="velocityKmS" range={[55, 130]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: '#13AAFF' }}
                    contentStyle={{
                      backgroundColor: '#07182B',
                      borderColor: '#153E63',
                      borderRadius: '0.75rem',
                      fontSize: '11px',
                      color: '#EEF6FF',
                    }}
                    formatter={(value, name) => [String(value), String(name)]}
                    labelFormatter={(_label, payload) => {
                      const item = payload?.[0]?.payload as { name?: string; noradId?: number } | undefined;
                      return item ? `${item.name} (NORAD ${item.noradId})` : '';
                    }}
                  />
                  <Scatter
                    data={scatterData}
                    fill="#13AAFF"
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

        <section className="sg-glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#EEF6FF]">
                Predicted Altitude Profile ({horizonHours}h Horizon)
              </h2>
            </div>
            <DataClassificationBadge classification="DERIVED_DATA" compact />
          </div>
          <p className="mt-1 text-xs text-[#91A9C1]">
            {selectedSatellite
              ? `SGP4 trajectory elevation variation for ${selectedSatellite.name}`
              : 'Select a satellite to inspect propagated altitude dynamics'}
          </p>

          <div className="mt-4 h-64 w-full">
            {predictionPoints.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
                No prediction series available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={predictionPoints} margin={{ top: 10, right: 16, left: -4, bottom: 8 }}>
                  <defs>
                    <linearGradient id="sgAltProfileFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#13AAFF" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#13AAFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#153E63" strokeOpacity={0.35} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    stroke="#91A9C1"
                    tick={{ fontSize: 10, fill: '#91A9C1' }}
                    minTickGap={24}
                  />
                  <YAxis
                    stroke="#91A9C1"
                    tick={{ fontSize: 10, fill: '#91A9C1' }}
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => `${v} km`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#07182B',
                      borderColor: '#153E63',
                      borderRadius: '0.75rem',
                      fontSize: '11px',
                      color: '#EEF6FF',
                    }}
                    formatter={(value) => [`${value} km (SGP4 Derived)`, 'Altitude']}
                  />
                  <Area
                    type="monotone"
                    dataKey="altKm"
                    stroke="#13AAFF"
                    strokeWidth={2}
                    fill="url(#sgAltProfileFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="sg-glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#EEF6FF]">
              Derived Orbital Mechanics Comparison
            </h2>
          </div>
          <span className="text-[11px] text-[#91A9C1]">
            Click any spacecraft row to update active selection
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#153E63]/80 text-[11px] uppercase tracking-wider text-[#91A9C1]">
                <th className="py-2.5 pr-4">Spacecraft</th>
                <th className="py-2.5 pr-4">NORAD</th>
                <th className="py-2.5 pr-4">Semi-Major Axis</th>
                <th className="py-2.5 pr-4">Perigee / Apogee</th>
                <th className="py-2.5 pr-4">Period</th>
                <th className="py-2.5 pr-4">Speed</th>
                <th className="py-2.5 text-right">Specific Energy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#153E63]/40">
              {satellites.map((sat) => {
                const isSelected = sat.noradId === selectedSatellite?.noradId;
                const specificEnergy =
                  sat.semiMajorAxisKm > 0
                    ? -EARTH_MU_KM3_S2 / (2 * sat.semiMajorAxisKm)
                    : 0;
                return (
                  <tr
                    key={sat.noradId}
                    onClick={() => onSelectSatellite(sat.noradId)}
                    className={`cursor-pointer transition ${
                      isSelected ? 'bg-[#13AAFF]/14' : 'hover:bg-[#07182B]/75'
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-semibold text-[#EEF6FF]">{sat.name}</td>
                    <td className="py-2.5 pr-4 font-mono text-[#7AD6FF]">{sat.noradId}</td>
                    <td className="py-2.5 pr-4 font-mono text-[#EEF6FF]">
                      {sat.semiMajorAxisKm.toLocaleString()} km
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#91A9C1]">
                      {sat.perigeeKm.toFixed(0)} / {sat.apogeeKm.toFixed(0)} km
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#EEF6FF]">
                      {sat.orbitalPeriodMin.toFixed(1)} min
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#EEF6FF]">
                      {sat.velocityKmS.toFixed(2)} km/s
                    </td>
                    <td className="py-2.5 text-right font-mono text-[#7AD6FF]">
                      {specificEnergy.toFixed(2)} MJ/kg
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
