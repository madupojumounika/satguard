import { useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { PropagatedSatellite, TrajectoryPoint } from '../../types/mission';
import type { CategoryFilter, OrbitPredictionPoint } from '../../types/orbital';

interface GlobalOrbitalTracksPanelProps {
  satellites: PropagatedSatellite[];
  selectedSatellite: PropagatedSatellite | null;
  predictionPoints: OrbitPredictionPoint[];
  activePredictionPoint: OrbitPredictionPoint | null;
  categoryFilter: CategoryFilter;
  onChangeCategoryFilter: (cat: CategoryFilter) => void;
  onSelectSatellite: (noradId: number) => void;
}

const WORLD_WIDTH = 360;
const WORLD_HEIGHT = 180;

function lonToX(lon: number): number {
  return lon + 180;
}

function latToY(lat: number): number {
  return 90 - lat;
}

function splitAtAntimeridian(points: TrajectoryPoint[]): string[] {
  if (points.length < 2) return [];
  const paths: string[] = [];
  let current: string[] = [`M ${lonToX(points[0].lon).toFixed(2)} ${latToY(points[0].lat).toFixed(2)}`];

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (Math.abs(curr.lon - prev.lon) > 180) {
      if (current.length > 1) paths.push(current.join(' '));
      current = [`M ${lonToX(curr.lon).toFixed(2)} ${latToY(curr.lat).toFixed(2)}`];
    } else {
      current.push(`L ${lonToX(curr.lon).toFixed(2)} ${latToY(curr.lat).toFixed(2)}`);
    }
  }

  if (current.length > 1) paths.push(current.join(' '));
  return paths;
}

export function GlobalOrbitalTracksPanel({
  satellites,
  selectedSatellite,
  predictionPoints,
  activePredictionPoint,
  categoryFilter,
  onChangeCategoryFilter,
  onSelectSatellite,
}: GlobalOrbitalTracksPanelProps) {
  const [showTracks, setShowTracks] = useState(true);
  const [selectedOnlyTrack, setSelectedOnlyTrack] = useState(false);
  const [objectScope, setObjectScope] = useState<'ALL' | 'PAYLOAD' | 'DEBRIS'>('ALL');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const trackEntries = useMemo(() => {
    const filtered = satellites.filter((sat) => {
      if (objectScope === 'PAYLOAD') return sat.objectType === 'PAYLOAD';
      if (objectScope === 'DEBRIS') {
        return sat.objectType === 'DEBRIS' || sat.objectType === 'ROCKET BODY';
      }
      return true;
    });

    const trackAllowSet = new Set<number>();
    if (selectedSatellite) trackAllowSet.add(selectedSatellite.noradId);
    for (const sat of filtered) {
      if (trackAllowSet.size >= 6) break;
      trackAllowSet.add(sat.noradId);
    }

    return filtered.map((sat) => {
      const isSelected = sat.noradId === selectedSatellite?.noradId;
      const singleOrbitPts = sat.trajectory;
      const pts: TrajectoryPoint[] =
        isSelected && predictionPoints.length > 2 && predictionPoints.length <= 24
          ? predictionPoints
          : singleOrbitPts;
      const shouldRenderTrack =
        showTracks &&
        (selectedOnlyTrack ? isSelected : trackAllowSet.has(sat.noradId));
      const segments = shouldRenderTrack ? splitAtAntimeridian(pts) : [];
      const marker =
        isSelected && activePredictionPoint
          ? { lat: activePredictionPoint.lat, lon: activePredictionPoint.lon }
          : { lat: sat.latitudeDeg, lon: sat.longitudeDeg };

      return {
        sat,
        isSelected,
        segments,
        cx: lonToX(marker.lon),
        cy: latToY(marker.lat),
      };
    });
  }, [
    satellites,
    selectedSatellite,
    predictionPoints,
    activePredictionPoint,
    showTracks,
    selectedOnlyTrack,
    objectScope,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-140, Math.min(140, dragRef.current.origX + dx)),
      y: Math.max(-80, Math.min(80, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <section
      aria-label="Global Orbital Tracks"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Orbital Tracks
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => {
              setObjectScope('ALL');
              onChangeCategoryFilter('ALL');
            }}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
              objectScope === 'ALL' && categoryFilter === 'ALL'
                ? 'bg-[#13AAFF]/20 text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            All
          </button>
          <button
            type="button"
            onClick={() =>
              setObjectScope((prev) => (prev === 'PAYLOAD' ? 'ALL' : 'PAYLOAD'))
            }
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
              objectScope === 'PAYLOAD'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Payloads
          </button>
          <button
            type="button"
            onClick={() =>
              setObjectScope((prev) => (prev === 'DEBRIS' ? 'ALL' : 'DEBRIS'))
            }
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
              objectScope === 'DEBRIS'
                ? 'bg-amber-500/20 text-amber-200'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Debris
          </button>
          <button
            type="button"
            onClick={() => setSelectedOnlyTrack((prev) => !prev)}
            className={`rounded px-1.5 py-0.5 transition ${
              selectedOnlyTrack
                ? 'bg-[#0755DB]/80 text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            Selected
          </button>
          <button
            type="button"
            onClick={() => setShowTracks((prev) => !prev)}
            title={showTracks ? 'Hide ground tracks' : 'Show ground tracks'}
            aria-label={showTracks ? 'Hide orbital ground tracks' : 'Show orbital ground tracks'}
            className="rounded border border-[#153E63] bg-[#061326] p-1 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
          >
            {showTracks ? (
              <Eye className="h-3 w-3" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative mt-2.5 h-44 cursor-grab overflow-hidden rounded-xl border border-[#1E4D7B]/80 bg-[#051836] active:cursor-grabbing"
      >
        <div
          className="relative h-full w-full transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <img
            src="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg"
            alt=""
            draggable={false}
            className="h-full w-full object-fill opacity-75 brightness-125 contrast-115 saturate-50 select-none"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,36,78,0.28) 0%, rgba(4,19,44,0.42) 100%)',
            }}
            aria-hidden="true"
          />

          <svg
            viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label="Equirectangular global orbital ground tracks map"
          >
            {[45, 90, 135].map((y) => (
              <line
                key={`lat-${y}`}
                x1={0}
                y1={y}
                x2={WORLD_WIDTH}
                y2={y}
                stroke="#3B82F6"
                strokeOpacity={y === 90 ? 0.36 : 0.22}
                strokeWidth={0.55}
              />
            ))}
            {[60, 120, 180, 240, 300].map((x) => (
              <line
                key={`lon-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={WORLD_HEIGHT}
                stroke="#3B82F6"
                strokeOpacity={x === 180 ? 0.36 : 0.22}
                strokeWidth={0.55}
              />
            ))}

            {trackEntries.map(({ sat, isSelected, segments }) =>
              segments.map((d, idx) => (
                <path
                  key={`${sat.noradId}-seg-${idx}`}
                  d={d}
                  fill="none"
                  stroke={
                    isSelected
                      ? '#BAE6FD'
                      : sat.category === 'Debris'
                        ? '#FCD34D'
                        : '#7DD3FC'
                  }
                  strokeOpacity={isSelected ? 0.96 : 0.52}
                  strokeWidth={isSelected ? 1.65 : 0.9}
                />
              ))
            )}

            {trackEntries.map(({ sat, isSelected, cx, cy }) => (
              <g
                key={`marker-${sat.noradId}`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSatellite(sat.noradId);
                }}
              >
                <title>{`${sat.name} (NORAD ${sat.noradId})`}</title>
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={7}
                    fill="#7DD3FC"
                    fillOpacity={0.34}
                    stroke="#BAE6FD"
                    strokeWidth={0.9}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 3.3 : 2.2}
                  fill={
                    isSelected
                      ? '#FFFFFF'
                      : sat.category === 'Debris'
                        ? '#FDE047'
                        : '#BAE6FD'
                  }
                />
              </g>
            ))}
          </svg>
        </div>

        <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#040E1F]/90 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.3).toFixed(1))))}
            aria-label="Zoom in orbital tracks map"
            className="flex h-5 w-5 items-center justify-center rounded text-[#91A9C1] hover:bg-[#07182B] hover:text-[#EEF6FF]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.3).toFixed(1))))}
            aria-label="Zoom out orbital tracks map"
            className="flex h-5 w-5 items-center justify-center rounded text-[#91A9C1] hover:bg-[#07182B] hover:text-[#EEF6FF]"
          >
            <Minus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset map pan and zoom"
            className="flex h-5 w-5 items-center justify-center rounded text-[#91A9C1] hover:bg-[#07182B] hover:text-[#EEF6FF]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="mt-2 truncate text-[10px] text-[#91A9C1]">
        {selectedSatellite
          ? `Ground track: ${selectedSatellite.name} (${selectedSatellite.latitudeDeg.toFixed(1)}°, ${selectedSatellite.longitudeDeg.toFixed(1)}°) · Drag to pan`
          : 'Click any satellite node or toggle tracks above'}
      </p>
    </section>
  );
}
