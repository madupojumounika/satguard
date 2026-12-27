import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Box,
  Clock,
  Compass,
  Database,
  Globe,
  Maximize2,
  Orbit,
  Satellite,
  Star,
  X,
} from 'lucide-react';
import { orbitalService } from '../../services/orbitalService';
import type { PropagatedSatellite } from '../../types/mission';

interface ExplorerDetailsPanelProps {
  satellite: PropagatedSatellite | null;
  fetchedAt?: string;
  isFavorite: boolean;
  onToggleFavorite: (noradId: number) => void;
}

interface SpacecraftPhotoState {
  available: boolean;
  imageUrl: string | null;
  title: string | null;
  nasaId: string | null;
  source: string;
}

function formatUtcShort(iso?: string): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function ExplorerDetailsPanel({
  satellite,
  fetchedAt,
  isFavorite,
  onToggleFavorite,
}: ExplorerDetailsPanelProps) {
  const isPayload = satellite?.objectType === 'PAYLOAD';
  const [photo, setPhoto] = useState<SpacecraftPhotoState | null>(null);
  const [isPhotoLoading, setIsPhotoLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!satellite) {
      setPhoto(null);
      return;
    }

    let active = true;
    setImgFailed(false);
    setIsPhotoLoading(true);

    orbitalService
      .getSpacecraftPhoto({
        noradId: satellite.noradId,
        name: satellite.name,
        objectType: satellite.objectType,
      })
      .then((res) => {
        if (!active) return;
        setPhoto({
          available: res.available,
          imageUrl: res.imageUrl,
          title: res.title,
          nasaId: res.nasaId,
          source: res.source,
        });
      })
      .catch(() => {
        if (active) setPhoto(null);
      })
      .finally(() => {
        if (active) setIsPhotoLoading(false);
      });

    return () => {
      active = false;
    };
  }, [satellite?.noradId, satellite?.name, satellite?.objectType]);

  const showRealPhoto = Boolean(photo?.available && photo.imageUrl && !imgFailed);

  return (
    <section
      aria-label="Selected Satellite Details"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Orbit className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[#EEF6FF]">
              Satellite Details
            </h2>
          </div>

          <Link
            to={satellite ? `/orbital-intelligence?noradId=${satellite.noradId}` : '/orbital-intelligence'}
            className="text-[11px] font-medium text-[#13AAFF] hover:text-[#7AD6FF]"
          >
            View All →
          </Link>
        </div>

        {!satellite ? (
          <div className="my-10 rounded-xl border border-[#153E63]/70 bg-[#061326]/70 p-6 text-center text-xs text-[#91A9C1]">
            Select any row in the catalog table to inspect orbital parameters, metadata, and actions.
          </div>
        ) : (
          <div className="mt-2.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-display text-base font-bold text-[#EEF6FF]">
                    {satellite.name}
                  </h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      satellite.isStale
                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                        : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {satellite.isStale ? 'Stale Epoch' : 'Active'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#91A9C1]">
                  {satellite.category} · {satellite.intlDesignator}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onToggleFavorite(satellite.noradId)}
                aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
                className="rounded-lg border border-[#153E63] bg-[#061326] p-1.5 text-[#91A9C1] hover:border-[#13AAFF]"
              >
                <Star
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-xl border border-[#153E63]/75 bg-[#020816]">
              {isPhotoLoading ? (
                <div className="flex h-full w-full animate-pulse items-center justify-center bg-[#061326] text-[11px] text-[#91A9C1]">
                  Fetching archived spacecraft photo...
                </div>
              ) : showRealPhoto && photo?.imageUrl ? (
                <>
                  <img
                    src={photo.imageUrl}
                    alt={photo.title ?? satellite.name}
                    onError={() => {
                      if (photo.imageUrl?.includes('~medium.jpg')) {
                        setPhoto({
                          ...photo,
                          imageUrl: photo.imageUrl.replace('~medium.jpg', '~thumb.jpg'),
                        });
                      } else {
                        setImgFailed(true);
                      }
                    }}
                    className="h-full w-full object-cover object-center"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(2,7,19,0.04) 50%, rgba(2,7,19,0.86) 100%)',
                    }}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Enlarge spacecraft photograph"
                    title="View large spacecraft photo"
                    className="absolute right-2 top-2 rounded-lg border border-[#153E63] bg-[#020713]/80 p-1 text-[#EEF6FF] hover:border-[#13AAFF]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-2 text-[9px] font-medium text-[#EEF6FF]">
                    <span className="truncate text-[#7AD6FF]">
                      {photo.title ?? satellite.name}
                    </span>
                    <span className="shrink-0 rounded bg-[#020713]/85 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                      {photo.nasaId ? `NASA ${photo.nasaId}` : 'NASA Archive'}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <img
                    src="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg"
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute -bottom-16 left-0 h-32 w-full rounded-[50%] object-cover opacity-65 brightness-110 select-none"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 108%, rgba(56,189,248,0.45) 0%, rgba(2,8,22,0.55) 68%, rgba(2,7,19,0.92) 100%)',
                    }}
                    aria-hidden="true"
                  />
                  <svg viewBox="0 0 280 120" className="relative z-10 h-full w-full" aria-hidden="true">
                    {satellite.objectType === 'DEBRIS' ? (
                      <g transform="translate(140 52)">
                        <polygon
                          points="-14,-9 8,-14 18,3 4,14 -16,7"
                          fill="#92400E"
                          stroke="#FBBF24"
                          strokeWidth="1.4"
                        />
                      </g>
                    ) : (
                      <g transform="translate(140 48) rotate(-10)">
                        <rect x="-102" y="-22" width="32" height="44" rx="2" fill="#0B3B78" stroke="#7AD6FF" strokeWidth="1" />
                        <rect x="-66" y="-22" width="32" height="44" rx="2" fill="#0B3B78" stroke="#7AD6FF" strokeWidth="1" />
                        <line x1="-86" y1="-22" x2="-86" y2="22" stroke="#020713" strokeOpacity="0.45" />
                        <line x1="-50" y1="-22" x2="-50" y2="22" stroke="#020713" strokeOpacity="0.45" />
                        <line x1="-102" y1="0" x2="-34" y2="0" stroke="#38BDF8" strokeOpacity="0.45" />

                        <rect x="34" y="-22" width="32" height="44" rx="2" fill="#0B3B78" stroke="#7AD6FF" strokeWidth="1" />
                        <rect x="70" y="-22" width="32" height="44" rx="2" fill="#0B3B78" stroke="#7AD6FF" strokeWidth="1" />
                        <line x1="50" y1="-22" x2="50" y2="22" stroke="#020713" strokeOpacity="0.45" />
                        <line x1="86" y1="-22" x2="86" y2="22" stroke="#020713" strokeOpacity="0.45" />
                        <line x1="34" y1="0" x2="102" y2="0" stroke="#38BDF8" strokeOpacity="0.45" />

                        <rect x="-34" y="-3" width="68" height="6" fill="#94A3B8" />
                        <rect x="-18" y="-12" width="36" height="24" rx="4" fill="#475569" stroke="#E2E8F0" strokeWidth="1" />
                        <rect x="-6" y="-18" width="12" height="36" rx="3" fill="#CBD5E1" stroke="#64748B" strokeWidth="1" />
                        <circle cx="0" cy="0" r="4.5" fill="#13AAFF" />
                      </g>
                    )}
                  </svg>
                  <span className="absolute bottom-1.5 right-2 rounded bg-[#020713]/85 px-1.5 py-0.5 font-mono text-[9px] text-[#91A9C1]">
                    Representative Schematic
                  </span>
                </>
              )}
            </div>

            <dl className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#91A9C1]">
                  <Satellite className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                  NORAD ID
                </dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">{satellite.noradId}</dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#91A9C1]">
                  <Globe className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                  International Designator
                </dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {satellite.intlDesignator}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Type</dt>
                <dd className="font-semibold text-[#EEF6FF]">{satellite.objectType}</dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Operator</dt>
                <dd className="truncate font-semibold text-[#EEF6FF]">
                  {satellite.operator ?? 'Unverified in catalog'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#91A9C1]">
                  <Activity className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                  Altitude
                </dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {satellite.altitudeKm.toFixed(1)} km
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#91A9C1]">
                  <Compass className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                  Inclination / Ecc.
                </dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {satellite.inclinationDeg.toFixed(1)}° / {satellite.eccentricity.toFixed(5)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-[#91A9C1]">
                  <Clock className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                  Period
                </dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {satellite.orbitalPeriodMin.toFixed(1)} min
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Epoch</dt>
                <dd className="font-mono text-[10px] text-[#7AD6FF]">
                  {formatUtcShort(satellite.epochIso)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1 text-[#91A9C1]">
                  <Database className="h-3 w-3 text-[#7AD6FF]" aria-hidden="true" />
                  Source
                </dt>
                <dd className="truncate font-mono text-[10px] text-[#91A9C1]">
                  {satellite.source}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Retrieved</dt>
                <dd className="font-mono text-[10px] text-[#91A9C1]">
                  {formatUtcShort(satellite.retrievalTimestamp ?? fetchedAt)}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>

      {satellite && (
        <div className="mt-3 space-y-1.5 border-t border-[#153E63]/60 pt-2.5">
          <Link
            to={`/orbital-intelligence?noradId=${satellite.noradId}`}
            className="sg-primary-btn flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF]"
          >
            <span>Open in Orbital Intelligence</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          <div className="grid grid-cols-2 gap-1.5">
            {isPayload ? (
              <Link
                to={`/digital-twin?noradId=${satellite.noradId}`}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#153E63] bg-[#061326] px-2 py-1.5 text-[11px] font-medium text-[#EEF6FF] hover:border-[#13AAFF]"
              >
                <Box className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
                <span>Digital Twin</span>
              </Link>
            ) : (
              <span
                title="Spacecraft Digital Twin bus model applies to active payloads"
                className="inline-flex cursor-not-allowed items-center justify-center gap-1 rounded-xl border border-[#153E63]/50 bg-[#061326]/50 px-2 py-1.5 text-[11px] text-[#91A9C1]/60"
              >
                <Box className="h-3 w-3" aria-hidden="true" />
                <span>No Twin Model</span>
              </span>
            )}

            <Link
              to={`/telemetry-intelligence?noradId=${satellite.noradId}`}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#153E63] bg-[#061326] px-2 py-1.5 text-[11px] font-medium text-[#EEF6FF] hover:border-[#13AAFF]"
            >
              <Activity className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
              <span>Telemetry</span>
            </Link>
          </div>
        </div>
      )}
      {lightboxOpen && showRealPhoto && photo?.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Spacecraft Photograph Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#020713]/85 p-4 backdrop-blur-md"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="sg-glass-panel relative max-w-3xl overflow-hidden rounded-2xl p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-[#EEF6FF]">
                  {satellite?.name} — {photo.title}
                </p>
                <p className="text-[11px] text-[#91A9C1]">
                  Source: {photo.source} {photo.nasaId ? `(${photo.nasaId})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close photograph modal"
                className="rounded-lg border border-[#153E63] bg-[#061326] p-1.5 text-[#91A9C1] hover:text-[#EEF6FF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <img
              src={photo.imageUrl}
              alt={photo.title ?? satellite?.name ?? 'Spacecraft'}
              className="max-h-[75vh] w-full rounded-xl object-contain bg-[#020713]"
            />
          </div>
        </div>
      )}
    </section>
  );
}
