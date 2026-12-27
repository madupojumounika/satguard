import { SlidersHorizontal } from 'lucide-react';
import type { PropagatedSatellite } from '../../types/mission';

interface OrbitalParametersPanelProps {
  satellite: PropagatedSatellite | null;
}

export function OrbitalParametersPanel({ satellite }: OrbitalParametersPanelProps) {
  const rows = satellite
    ? [
        { label: 'Semi-Major Axis', value: `${satellite.semiMajorAxisKm.toLocaleString()} km` },
        { label: 'Perigee', value: `${satellite.perigeeKm.toLocaleString()} km` },
        { label: 'Apogee', value: `${satellite.apogeeKm.toLocaleString()} km` },
        { label: 'Inclination', value: `${satellite.inclinationDeg.toFixed(2)}°` },
        { label: 'Eccentricity', value: satellite.eccentricity.toFixed(6) },
        { label: 'RAAN', value: `${satellite.raanDeg.toFixed(2)}°` },
        { label: 'Argument of Perigee', value: `${satellite.argPerigeeDeg.toFixed(2)}°` },
        { label: 'Mean Anomaly', value: `${satellite.meanAnomalyDeg.toFixed(2)}°` },
        { label: 'Orbital Period', value: `${satellite.orbitalPeriodMin.toFixed(1)} min` },
      ]
    : [];

  return (
    <section
      aria-label="Orbital Parameters"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Orbital Parameters
          </h2>
        </div>

        <span className="rounded-md border border-[#153E63] bg-[#061326] px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
          TLE / OMM Derived
        </span>
      </div>

      {!satellite ? (
        <div className="my-8 text-center text-xs text-[#91A9C1]">
          Select a satellite to inspect Keplerian elements.
        </div>
      ) : (
        <dl className="mt-3 space-y-1.5 text-xs">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between border-b border-[#153E63]/35 py-1 last:border-b-0"
            >
              <dt className="text-[#91A9C1]">{row.label}</dt>
              <dd className="font-mono font-semibold text-[#EEF6FF]">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
