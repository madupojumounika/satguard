import { useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { PropagatedSatellite, TrajectoryPoint } from '../../types/mission';

interface ExplorerTracksPanelProps {
  satellites: PropagatedSatellite[];
  selectedSatellite: PropagatedSatellite | null;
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
  let current: string[] = [
    `M ${lonToX(points[0].lon).toFixed(2)} ${latToY(points[0].lat).toFixed(2)}`,
  ];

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

export function ExplorerTracksPanel({
  satellites,
  selectedSatellite,
  onSelectSatellite,
}: ExplorerTracksPanelProps) {
  const [scope, setScope] = useState<'ALL' | 'PAYLOAD' | 'DEBRIS' | 'OTHER'>('ALL');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const trackEntries = useMemo(() => {
    const filtered = satellites.filter((sat) => {
      if (scope === 'PAYLOAD') return sat.objectType === 'PAYLOAD';
      if (scope === 'DEBRIS') return sat.objectType === 'DEBRIS';
      if (scope === 'OTHER') {
        return sat.objectType === 'ROCKET BODY' || sat.objectType === 'UNKNOWN';
      }
      return true;
    });

    const trackAllowSet = new Set<number>();
    if (selectedSatellite) trackAllowSet.add(selectedSatellite.noradId);
    for (const sat of filtered) {
      if (trackAllowSet.size >= 7) break;
      trackAllowSet.add(sat.noradId);
    }

    return filtered.map((sat) => {
      const isSelected = sat.noradId === selectedSatellite?.noradId;
      const segments = trackAllowSet.has(sat.noradId)
        ? splitAtAntimeridian(sat.trajectory)
        : [];
      return {
        sat,
        isSelected,
        segments,
        cx: lonToX(sat.longitudeDeg),
        cy: latToY(sat.latitudeDeg),
      };
    });
  }, [satellites, selectedSatellite, scope]);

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
      aria-label="Orbital Tracks Global View"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
          Orbital Tracks (Global View)
        </h2>
        <span className="text-[10px] text-[#91A9C1]">
          {selectedSatellite ? selectedSatellite.name : 'SGP4 Ground Tracks'}
        </span>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative mt-2.5 h-44 cursor-grab overflow-hidden rounded-xl border border-[#1E4D7B]/75 bg-[#04142E] active:cursor-grabbing"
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
                'linear-gradient(180deg, rgba(6,24,54,0.22) 0%, rgba(3,15,36,0.44) 100%)',
            }}
            aria-hidden="true"
          />

          <svg
            viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label="Global orbital tracks map"
          >
            {trackEntries.map(({ sat, isSelected, segments }) => {
              const color = isSelected
                ? '#7DD3FC'
                : sat.objectType === 'DEBRIS'
                  ? '#F59E0B'
                  : sat.objectType === 'ROCKET BODY' || sat.objectType === 'UNKNOWN'
                    ? '#A78BFA'
                    : '#38BDF8';
              return segments.map((d, idx) => (
                <path
                  key={`${sat.noradId}-seg-${idx}`}
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeOpacity={isSelected ? 0.96 : 0.62}
                  strokeWidth={isSelected ? 1.55 : 0.95}
                />
              ));
            })}

            {trackEntries.map(({ sat, isSelected, cx, cy }) => {
              const fill = isSelected
                ? '#FFFFFF'
                : sat.objectType === 'DEBRIS'
                  ? '#FBBF24'
                  : sat.objectType === 'ROCKET BODY' || sat.objectType === 'UNKNOWN'
                    ? '#C4B5FD'
                    : '#7DD3FC';
              return (
                <g
                  key={`pt-${sat.noradId}`}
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
                      r={6.5}
                      fill="#38BDF8"
                      fillOpacity={0.32}
                      stroke="#BAE6FD"
                      strokeWidth={0.85}
                    />
                  )}
                  <circle cx={cx} cy={cy} r={isSelected ? 3.1 : 2.1} fill={fill} />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="absolute left-2 top-2 z-10 flex flex-col gap-1 rounded-lg border border-[#153E63] bg-[#040E1F]/90 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.3).toFixed(1))))}
            aria-label="Zoom in map"
            className="flex h-5 w-5 items-center justify-center rounded text-[#EEF6FF] hover:bg-[#07182B]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.3).toFixed(1))))}
            aria-label="Zoom out map"
            className="flex h-5 w-5 items-center justify-center rounded text-[#EEF6FF] hover:bg-[#07182B]"
          >
            <Minus className="h-3 w-3" aria-hidden="true" />
          </button>
          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset map view"
              className="flex h-5 w-5 items-center justify-center rounded text-[#7AD6FF] hover:bg-[#07182B]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="absolute bottom-2 right-2 z-10 flex items-center gap-2 rounded-lg border border-[#153E63]/80 bg-[#020A18]/85 px-2.5 py-1 text-[10px]">
          <button
            type="button"
            onClick={() => setScope((prev) => (prev === 'PAYLOAD' ? 'ALL' : 'PAYLOAD'))}
            className={`inline-flex items-center gap-1 ${
              scope === 'PAYLOAD' ? 'font-semibold text-[#EEF6FF]' : 'text-[#91A9C1]'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
            Active
          </button>
          <button
            type="button"
            onClick={() => setScope((prev) => (prev === 'DEBRIS' ? 'ALL' : 'DEBRIS'))}
            className={`inline-flex items-center gap-1 ${
              scope === 'DEBRIS' ? 'font-semibold text-amber-200' : 'text-[#91A9C1]'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Debris
          </button>
          <button
            type="button"
            onClick={() => setScope((prev) => (prev === 'OTHER' ? 'ALL' : 'OTHER'))}
            className={`inline-flex items-center gap-1 ${
              scope === 'OTHER' ? 'font-semibold text-violet-200' : 'text-[#91A9C1]'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-violet-400" />
            Others
          </button>
        </div>
      </div>
    </section>
  );
}
