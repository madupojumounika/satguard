import { Compass } from 'lucide-react';
import type { OrbitalFeedResponse, PropagatedSatellite } from '../../types/mission';
import { DataClassificationBadge } from './DataClassificationBadge';

interface OrbitalPathsPanelProps {
  orbitalFeed: OrbitalFeedResponse | null;
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
}

const ORBIT_SLOTS = [
  { cx: 140, cy: 100, rx: 108, ry: 34, rot: -26 },
  { cx: 140, cy: 100, rx: 112, ry: 40, rot: 22 },
  { cx: 140, cy: 100, rx: 98, ry: 48, rot: 62 },
  { cx: 140, cy: 100, rx: 118, ry: 28, rot: -55 },
];

function computeOrbitNode(sat: PropagatedSatellite, index: number) {
  const slot = ORBIT_SLOTS[index % ORBIT_SLOTS.length];
  const angleRad = (((sat.longitudeDeg + 180) % 360) * Math.PI) / 180;
  const rotRad = (slot.rot * Math.PI) / 180;

  const lx = slot.rx * Math.cos(angleRad);
  const ly = slot.ry * Math.sin(angleRad);

  const x = slot.cx + lx * Math.cos(rotRad) - ly * Math.sin(rotRad);
  const y = slot.cy + lx * Math.sin(rotRad) + ly * Math.cos(rotRad);
  return { x, y };
}

export function OrbitalPathsPanel({
  orbitalFeed,
  selectedNoradId,
  onSelectSatellite,
}: OrbitalPathsPanelProps) {
  const satellites = orbitalFeed?.satellites ?? [];
  const selectedSat =
    satellites.find((s) => s.noradId === selectedNoradId) ?? satellites[0] ?? null;

  return (
    <section
      aria-label="Orbital Paths Visualization"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Orbital Paths
          </h2>
        </div>

        <select
          aria-label="Filter orbital satellite"
          value={selectedSat?.noradId ?? ''}
          onChange={(e) => {
            const id = Number(e.target.value);
            if (!Number.isNaN(id)) onSelectSatellite(id);
          }}
          disabled={satellites.length === 0}
          className="h-8 max-w-[155px] rounded-lg border border-[#153E63] bg-[#061326] px-2 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF] disabled:opacity-50"
        >
          {satellites.length === 0 ? (
            <option value="">Catalog Unavailable</option>
          ) : (
            satellites.map((sat) => (
              <option key={sat.noradId} value={sat.noradId}>
                {sat.name}
              </option>
            ))
          )}
        </select>
      </div>

      <div className="relative my-2 flex h-44 items-center justify-center overflow-hidden rounded-xl border border-[#153E63]/55 bg-[#020713]/95">
        <div
          className="sg-real-globe pointer-events-none relative h-24 w-24 rounded-full border border-[#13AAFF]/45 shadow-[inset_-14px_-10px_24px_rgba(2,7,19,0.9),0_0_32px_rgba(19,170,255,0.28)]"
          aria-hidden="true"
        />

        <svg
          viewBox="0 0 280 200"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label="Propagated multi-plane orbital paths around Earth"
        >
          {ORBIT_SLOTS.map((slot, idx) => (
            <ellipse
              key={idx}
              cx={slot.cx}
              cy={slot.cy}
              rx={slot.rx}
              ry={slot.ry}
              transform={`rotate(${slot.rot} ${slot.cx} ${slot.cy})`}
              fill="none"
              stroke={idx === 0 ? '#38BDF8' : '#155E99'}
              strokeWidth={idx === 0 ? 1.4 : 0.9}
              strokeOpacity={idx === 0 ? 0.72 : 0.48}
              className={idx === 0 ? 'sg-flow-line' : undefined}
            />
          ))}

          {satellites.map((sat, idx) => {
            const { x, y } = computeOrbitNode(sat, idx);
            const isSelected = selectedSat?.noradId === sat.noradId;
            return (
              <g
                key={sat.noradId}
                className="cursor-pointer"
                onClick={() => onSelectSatellite(sat.noradId)}
              >
                <title>
                  {`${sat.name} (NORAD ${sat.noradId}) · ${sat.altitudeKm.toFixed(1)} km`}
                </title>
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={9}
                    fill="#13AAFF"
                    fillOpacity={0.22}
                    stroke="#38BDF8"
                    strokeWidth={1}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 4.5 : 3.2}
                  fill={isSelected ? '#EEF6FF' : '#13AAFF'}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#91A9C1]">
        {selectedSat ? (
          <span>
            <strong className="text-[#EEF6FF]">{selectedSat.name}</strong> ·{' '}
            <span className="font-mono text-[#7AD6FF]">
              {selectedSat.altitudeKm.toFixed(0)} km · {selectedSat.orbitalPeriodMin.toFixed(1)}m
            </span>
          </span>
        ) : (
          <span>No orbital path data loaded</span>
        )}
        <DataClassificationBadge
          classification={orbitalFeed?.status === 'ok' ? 'DERIVED_DATA' : 'UNAVAILABLE_DATA'}
          compact
        />
      </div>
    </section>
  );
}
