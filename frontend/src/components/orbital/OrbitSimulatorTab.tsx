import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { computeSimulatedOrbitMetrics } from '../../services/orbitalService';
import type { PropagatedSatellite } from '../../types/mission';
import type { SimulatedOrbitInput } from '../../types/orbital';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';

interface OrbitSimulatorTabProps {
  selectedSatellite: PropagatedSatellite | null;
}

const DEFAULT_ORBIT: SimulatedOrbitInput = {
  altitudeKm: 540,
  eccentricity: 0.002,
  inclinationDeg: 53.2,
  raanDeg: 45,
  argPerigeeDeg: 85,
};

export function OrbitSimulatorTab({ selectedSatellite }: OrbitSimulatorTabProps) {
  const [params, setParams] = useState<SimulatedOrbitInput>(DEFAULT_ORBIT);
  const [phaseDeg, setPhaseDeg] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);

  const loadFromSelected = () => {
    if (!selectedSatellite) {
      setParams(DEFAULT_ORBIT);
      return;
    }
    setParams({
      altitudeKm: Math.round(selectedSatellite.perigeeKm),
      eccentricity: Number(selectedSatellite.eccentricity.toFixed(4)),
      inclinationDeg: Number(selectedSatellite.inclinationDeg.toFixed(1)),
      raanDeg: Number(selectedSatellite.raanDeg.toFixed(1)),
      argPerigeeDeg: Number(selectedSatellite.argPerigeeDeg.toFixed(1)),
    });
  };

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setPhaseDeg((prev) => (prev + 1.6 * speedMultiplier) % 360);
    }, 50);
    return () => window.clearInterval(id);
  }, [isPlaying, speedMultiplier]);

  const metrics = useMemo(() => computeSimulatedOrbitMetrics(params), [params]);

  const earthDisplayR = 46;
  const maxScaleApogee = Math.max(metrics.apogeeKm, 2500);
  const rPerigee = earthDisplayR + (metrics.perigeeKm / maxScaleApogee) * 76;
  const rApogee = earthDisplayR + (metrics.apogeeKm / maxScaleApogee) * 76;
  const rx = (rPerigee + rApogee) / 2;
  const cOffset = (rApogee - rPerigee) / 2;
  const ry = Math.max(22, rx * Math.sqrt(1 - Math.min(0.85, params.eccentricity) ** 2));

  const phaseRad = (phaseDeg * Math.PI) / 180;
  const rotRad = ((params.argPerigeeDeg - 90) * Math.PI) / 180;
  const localX = rx * Math.cos(phaseRad) - cOffset;
  const localY = ry * Math.sin(phaseRad);
  const satX = 160 + localX * Math.cos(rotRad) - localY * Math.sin(rotRad);
  const satY = 160 + localX * Math.sin(rotRad) + localY * Math.cos(rotRad);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <section className="sg-glass-panel flex flex-col justify-between rounded-2xl p-5 lg:col-span-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#EEF6FF]">
                Keplerian Orbit Sandbox
              </h2>
            </div>
            <DataClassificationBadge classification="SIMULATED_DATA" compact />
          </div>

          <p className="mt-1 text-xs text-[#91A9C1]">
            Adjust classical orbital elements to simulate two-body Keplerian mechanics.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadFromSelected}
              className="rounded-lg border border-[#13AAFF]/55 bg-[#07182B] px-3 py-1.5 text-[11px] font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/20"
            >
              {selectedSatellite
                ? `Load ${selectedSatellite.name}`
                : 'Load Default LEO'}
            </button>
            <button
              type="button"
              onClick={() =>
                setParams({
                  altitudeKm: 705,
                  eccentricity: 0.001,
                  inclinationDeg: 98.2,
                  raanDeg: 112,
                  argPerigeeDeg: 90,
                })
              }
              className="rounded-lg border border-[#153E63] bg-[#061326] px-2.5 py-1.5 text-[11px] text-[#91A9C1] hover:text-[#EEF6FF]"
            >
              Sun-Sync EO
            </button>
            <button
              type="button"
              onClick={() =>
                setParams({
                  altitudeKm: 500,
                  eccentricity: 0.42,
                  inclinationDeg: 63.4,
                  raanDeg: 35,
                  argPerigeeDeg: 270,
                })
              }
              className="rounded-lg border border-[#153E63] bg-[#061326] px-2.5 py-1.5 text-[11px] text-[#91A9C1] hover:text-[#EEF6FF]"
            >
              Elliptical HEO
            </button>
          </div>

          <div className="mt-5 space-y-4 text-xs">
            <label className="block">
              <div className="mb-1 flex justify-between">
                <span className="text-[#91A9C1]">Perigee Altitude</span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {params.altitudeKm} km
                </span>
              </div>
              <input
                type="range"
                min={120}
                max={35786}
                step={20}
                value={params.altitudeKm}
                onChange={(e) =>
                  setParams((p) => ({ ...p, altitudeKm: Number(e.target.value) }))
                }
                className="w-full accent-[#13AAFF]"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between">
                <span className="text-[#91A9C1]">Eccentricity</span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {params.eccentricity.toFixed(3)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.68}
                step={0.005}
                value={params.eccentricity}
                onChange={(e) =>
                  setParams((p) => ({ ...p, eccentricity: Number(e.target.value) }))
                }
                className="w-full accent-[#13AAFF]"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between">
                <span className="text-[#91A9C1]">Inclination</span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {params.inclinationDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={180}
                step={0.5}
                value={params.inclinationDeg}
                onChange={(e) =>
                  setParams((p) => ({ ...p, inclinationDeg: Number(e.target.value) }))
                }
                className="w-full accent-[#13AAFF]"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between">
                <span className="text-[#91A9C1]">RAAN / Arg. of Perigee</span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {params.raanDeg.toFixed(0)}° / {params.argPerigeeDeg.toFixed(0)}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={params.argPerigeeDeg}
                onChange={(e) =>
                  setParams((p) => ({ ...p, argPerigeeDeg: Number(e.target.value) }))
                }
                className="w-full accent-[#13AAFF]"
              />
            </label>
          </div>
        </div>

        {metrics.reentryRisk && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>
              Simulated perigee below 160 km indicates rapid atmospheric drag decay.
            </span>
          </div>
        )}
      </section>

      <section className="sg-glass-panel flex flex-col justify-between rounded-2xl p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[#EEF6FF]">
            Simulated Orbital Plane &amp; Mechanics Output
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#13AAFF]/55 bg-[#0755DB]/75 px-3 py-1 text-xs font-semibold text-[#EEF6FF]"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSpeedMultiplier((s) => (s >= 4 ? 1 : s * 2))}
              className="rounded-lg border border-[#153E63] bg-[#061326] px-2.5 py-1 font-mono text-xs text-[#7AD6FF]"
            >
              {speedMultiplier}x
            </button>
            <button
              type="button"
              onClick={loadFromSelected}
              title="Reset simulator parameters"
              aria-label="Reset simulator parameters"
              className="rounded-lg border border-[#153E63] bg-[#061326] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="my-3 flex items-center justify-center rounded-xl border border-[#153E63]/70 bg-[#020713] p-3">
          <svg viewBox="0 0 320 320" className="h-64 w-full max-w-[320px]" role="img" aria-label="Keplerian orbit simulator preview">
            <circle cx="160" cy="160" r={earthDisplayR + 3} fill="#13AAFF" fillOpacity="0.16" />
            <circle cx="160" cy="160" r={earthDisplayR} fill="#0B3B78" stroke="#38BDF8" strokeWidth="1.2" />
            <ellipse
              cx={160 - cOffset}
              cy={160}
              rx={rx}
              ry={ry}
              transform={`rotate(${params.argPerigeeDeg - 90} 160 160)`}
              fill="none"
              stroke={metrics.reentryRisk ? '#F43F5E' : '#13AAFF'}
              strokeWidth="1.8"
              strokeDasharray="5 4"
            />
            <circle cx={satX} cy={satY} r="7" fill="#13AAFF" fillOpacity="0.3" />
            <circle cx={satX} cy={satY} r="4" fill="#EEF6FF" />
          </svg>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Semi-Major Axis</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#EEF6FF]">
              {metrics.semiMajorAxisKm.toLocaleString()} km
            </p>
          </div>
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Perigee / Apogee</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#EEF6FF]">
              {metrics.perigeeKm.toFixed(0)} / {metrics.apogeeKm.toFixed(0)} km
            </p>
          </div>
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Orbital Period</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#7AD6FF]">
              {metrics.orbitalPeriodMin.toFixed(1)} min
            </p>
          </div>
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Perigee Velocity</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#EEF6FF]">
              {metrics.perigeeVelocityKmS.toFixed(2)} km/s
            </p>
          </div>
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Apogee Velocity</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#EEF6FF]">
              {metrics.apogeeVelocityKmS.toFixed(2)} km/s
            </p>
          </div>
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/80 p-3">
            <p className="text-[11px] text-[#91A9C1]">Specific Energy</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#EEF6FF]">
              {metrics.specificEnergyMjKg.toFixed(2)} MJ/kg
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
