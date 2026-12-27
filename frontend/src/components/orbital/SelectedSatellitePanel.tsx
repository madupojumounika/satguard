import {
  Activity,
  Clock,
  Compass,
  Globe,
  Orbit,
  Star,
} from 'lucide-react';
import type { PropagatedSatellite } from '../../types/mission';

interface SelectedSatellitePanelProps {
  satellite: PropagatedSatellite | null;
  fetchedAt?: string;
  isFavorite: boolean;
  onToggleFavorite: (noradId: number) => void;
  onOpenCatalog: () => void;
}

function formatUtcShort(iso?: string): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function SelectedSatellitePanel({
  satellite,
  fetchedAt,
  isFavorite,
  onToggleFavorite,
  onOpenCatalog,
}: SelectedSatellitePanelProps) {
  return (
    <section
      aria-label="Selected Satellite Details"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Orbit className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Satellite Details
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="inline-flex items-center gap-1 rounded-full border border-[#153E63] bg-[#061326] px-2.5 py-1 text-[11px] font-medium text-[#EEF6FF] transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
        >
          <span>View All →</span>
        </button>
      </div>

      {!satellite ? (
        <div className="my-8 rounded-xl border border-[#153E63]/70 bg-[#061326]/70 p-6 text-center text-xs text-[#91A9C1]">
          No satellite selected. Choose a spacecraft from the 3D globe or Satellite Tracking list.
        </div>
      ) : (
        <div className="mt-2.5 space-y-2.5">
          <div className="flex items-start gap-3 rounded-xl border border-[#153E63]/75 bg-[#061326]/75 p-2.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#153E63] bg-[#020713]">
              <svg viewBox="0 0 64 64" className="h-10 w-10" aria-hidden="true">
                <g transform="translate(32 32) rotate(-28)">
                  <rect x="-26" y="-5" width="17" height="10" rx="1.5" fill="#13AAFF" fillOpacity="0.65" stroke="#7AD6FF" strokeWidth="1" />
                  <rect x="9" y="-5" width="17" height="10" rx="1.5" fill="#13AAFF" fillOpacity="0.65" stroke="#7AD6FF" strokeWidth="1" />
                  <rect x="-9" y="-2" width="18" height="4" fill="#94A3B8" />
                  <rect x="-7" y="-8" width="14" height="16" rx="2" fill="#334155" stroke="#E2E8F0" strokeWidth="1" />
                  <circle cx="0" cy="0" r="3" fill="#13AAFF" />
                </g>
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-bold text-[#EEF6FF]">
                    {satellite.name}
                  </h3>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        satellite.isStale
                          ? 'bg-amber-400'
                          : satellite.objectType === 'DEBRIS'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                    />
                    <span className={satellite.isStale ? 'text-amber-300' : 'text-emerald-300'}>
                      {satellite.isStale ? 'Stale Epoch' : 'Catalog Active'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(satellite.noradId)}
                  aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  title={isFavorite ? 'Remove favorite' : 'Favorite satellite'}
                  className="rounded-lg border border-[#153E63] bg-[#07182B] p-1.5 text-[#91A9C1] transition hover:border-[#13AAFF]"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      isFavorite ? 'fill-amber-400 text-amber-400' : 'text-[#91A9C1]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
                <dt className="text-[#91A9C1]">NORAD ID:</dt>
                <dd className="font-mono text-[#EEF6FF]">{satellite.noradId}</dd>
                <dt className="text-[#91A9C1]">Intl. Desig.:</dt>
                <dd className="font-mono text-[#EEF6FF]">{satellite.intlDesignator}</dd>
                <dt className="text-[#91A9C1]">Type:</dt>
                <dd className="truncate text-[#EEF6FF]">
                  {satellite.category} ({satellite.objectType})
                </dd>
                <dt className="text-[#91A9C1]">Operator:</dt>
                <dd className="truncate text-[#EEF6FF]">
                  {satellite.operator ?? 'Unverified in TLE'}
                </dd>
              </dl>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
            <div className="flex items-center justify-between border-b border-[#153E63]/45 pb-1">
              <span className="flex items-center gap-1.5 text-[#91A9C1]">
                <Activity className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                Altitude
              </span>
              <span className="font-mono font-semibold text-[#EEF6FF]">
                {satellite.altitudeKm.toFixed(1)} km
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#153E63]/45 pb-1">
              <span className="flex items-center gap-1.5 text-[#91A9C1]">
                <Compass className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                Inclination
              </span>
              <span className="font-mono font-semibold text-[#EEF6FF]">
                {satellite.inclinationDeg.toFixed(2)}°
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#153E63]/45 pb-1">
              <span className="flex items-center gap-1.5 text-[#91A9C1]">
                <Orbit className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                Eccentricity
              </span>
              <span className="font-mono font-semibold text-[#EEF6FF]">
                {satellite.eccentricity.toFixed(5)}
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#153E63]/45 pb-1">
              <span className="flex items-center gap-1.5 text-[#91A9C1]">
                <Globe className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                Period
              </span>
              <span className="font-mono font-semibold text-[#EEF6FF]">
                {satellite.orbitalPeriodMin.toFixed(1)} min
              </span>
            </div>
          </div>

          <div className="space-y-1 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[#91A9C1]">
                <Clock className="h-3 w-3 text-[#7AD6FF]" aria-hidden="true" />
                Epoch / Sync
              </span>
              <span className="font-mono text-[#EEF6FF]">
                {formatUtcShort(satellite.epochIso).slice(5, 16)} ·{' '}
                {formatUtcShort(satellite.retrievalTimestamp ?? fetchedAt).slice(11, 16)} UTC
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#91A9C1]">SGP4 Time</span>
              <span className="truncate font-mono text-[#7AD6FF]">
                {formatUtcShort(satellite.propagationTimestamp)} · {satellite.processingMethod ?? 'WGS84'}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
