import { useState } from 'react';
import {
  Clock,
  MapPin,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { PropagatedSatellite } from '../../types/mission';
import type { OrbitPredictionPoint, OrbitPropagationResponse } from '../../types/orbital';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';

interface OrbitPredictionPanelProps {
  satellite: PropagatedSatellite | null;
  propagation: OrbitPropagationResponse | null;
  predictionIndex: number;
  onChangePredictionIndex: (index: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: number;
  onChangeSpeed: (speed: number) => void;
  targetTimestampLocal: string;
  onChangeTargetTimestamp: (value: string) => void;
  onApplyTimestamp: () => void;
  onResetToNow: () => void;
  observerLat: string;
  observerLon: string;
  onChangeObserver: (lat: string, lon: string) => void;
  onCalculatePass: () => void;
  isPropagating: boolean;
}

const SPEED_OPTIONS = [1, 5, 20, 60];

function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

export function OrbitPredictionPanel({
  satellite,
  propagation,
  predictionIndex,
  onChangePredictionIndex,
  isPlaying,
  onTogglePlay,
  playbackSpeed,
  onChangeSpeed,
  targetTimestampLocal,
  onChangeTargetTimestamp,
  onApplyTimestamp,
  onResetToNow,
  observerLat,
  observerLon,
  onChangeObserver,
  onCalculatePass,
  isPropagating,
}: OrbitPredictionPanelProps) {
  const [showObserverForm, setShowObserverForm] = useState(false);

  const points: OrbitPredictionPoint[] = propagation?.predictionPoints ?? [];
  const activePoint =
    points[Math.min(predictionIndex, Math.max(0, points.length - 1))] ?? null;

  const progressRatio =
    points.length > 1 ? predictionIndex / (points.length - 1) : 0;

  return (
    <section
      aria-label="Orbit Prediction"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Orbit Prediction
          </h2>
        </div>

        <DataClassificationBadge
          classification={propagation?.classification ?? 'DERIVED_DATA'}
          compact
        />
      </div>

      {!satellite ? (
        <div className="my-6 text-center text-xs text-[#91A9C1]">
          Select a satellite to run SGP4 orbit prediction.
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-[#153E63]/75 bg-[#040E1F]/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-[#91A9C1]">
                  {propagation?.nextPass.available
                    ? `Next Pass (${propagation.nextPass.observerLat?.toFixed(2)}°, ${propagation.nextPass.observerLon?.toFixed(2)}°)`
                    : 'SGP4 Propagated Ephemeris'}
                </p>
                {propagation?.nextPass.available &&
                propagation.nextPass.countdownSec !== null ? (
                  <p className="mt-0.5 font-display text-base font-bold text-[#EEF6FF]">
                    in {formatCountdown(propagation.nextPass.countdownSec)}
                    <span className="ml-2 text-xs font-normal text-[#7AD6FF]">
                      Max {propagation.nextPass.maxElevationDeg}°
                    </span>
                  </p>
                ) : activePoint ? (
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[#EEF6FF]">
                    {activePoint.lat.toFixed(2)}°, {activePoint.lon.toFixed(2)}° ·{' '}
                    {activePoint.altKm.toFixed(1)} km
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[#91A9C1]">Propagating...</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowObserverForm((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#153E63] bg-[#07182B] px-2 py-1 text-[10px] font-medium text-[#7AD6FF] hover:border-[#13AAFF]"
              >
                <MapPin className="h-3 w-3" aria-hidden="true" />
                <span>Observer</span>
              </button>
            </div>

            <svg
              viewBox="0 0 260 44"
              className="mt-1 h-7 w-full"
              aria-hidden="true"
            >
              <path
                d="M 10 38 Q 130 4 250 38"
                fill="none"
                stroke="#153E63"
                strokeWidth="2"
              />
              <path
                d="M 10 38 Q 130 4 250 38"
                fill="none"
                stroke="#13AAFF"
                strokeWidth="2"
                strokeDasharray="280"
                strokeDashoffset={280 * (1 - progressRatio)}
              />
              <circle
                cx={10 + progressRatio * 240}
                cy={38 - Math.sin(progressRatio * Math.PI) * 19}
                r="4"
                fill="#EEF6FF"
                stroke="#13AAFF"
                strokeWidth="2"
              />
            </svg>

            {showObserverForm && (
              <div className="mt-2 space-y-2 border-t border-[#153E63]/65 pt-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="-90"
                    max="90"
                    placeholder="Lat (-90 to 90)"
                    value={observerLat}
                    onChange={(e) => onChangeObserver(e.target.value, observerLon)}
                    aria-label="Observer Latitude"
                    className="h-7 rounded-lg border border-[#153E63] bg-[#020713] px-2 font-mono text-[11px] text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="-180"
                    max="180"
                    placeholder="Lon (-180 to 180)"
                    value={observerLon}
                    onChange={(e) => onChangeObserver(observerLat, e.target.value)}
                    aria-label="Observer Longitude"
                    className="h-7 rounded-lg border border-[#153E63] bg-[#020713] px-2 font-mono text-[11px] text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeObserver('', '')}
                    className="text-[10px] text-[#91A9C1] hover:text-[#EEF6FF]"
                  >
                    Clear Coordinates
                  </button>
                  <button
                    type="button"
                    onClick={onCalculatePass}
                    disabled={isPropagating}
                    className="rounded-md bg-[#0755DB] px-2.5 py-1 text-[10px] font-semibold text-[#EEF6FF] hover:bg-[#13AAFF]"
                  >
                    Compute Pass
                  </button>
                </div>
                <p className="text-[10px] text-[#91A9C1]">
                  {propagation?.nextPass.note}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  disabled={points.length < 2}
                  aria-label={isPlaying ? 'Pause orbit playback' : 'Play orbit playback'}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#13AAFF]/60 bg-[#0755DB]/80 px-2.5 text-[11px] font-semibold text-[#EEF6FF] hover:bg-[#13AAFF] disabled:opacity-45"
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResetToNow}
                  title="Reset propagation time to current UTC"
                  aria-label="Reset propagation time to now"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#153E63] bg-[#061326] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-[#153E63] bg-[#061326] p-0.5 text-[10px]">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onChangeSpeed(spd)}
                    className={`rounded-md px-1.5 py-0.5 font-mono transition ${
                      playbackSpeed === spd
                        ? 'bg-[#13AAFF]/30 text-[#EEF6FF]'
                        : 'text-[#91A9C1] hover:text-[#EEF6FF]'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={Math.max(0, points.length - 1)}
              value={predictionIndex}
              onChange={(e) => onChangePredictionIndex(Number(e.target.value))}
              aria-label="Scrub predicted orbital timeline"
              className="w-full accent-[#13AAFF]"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="datetime-local"
                value={targetTimestampLocal}
                onChange={(e) => onChangeTargetTimestamp(e.target.value)}
                aria-label="Target propagation date and time (UTC)"
                className="h-7 flex-1 rounded-lg border border-[#153E63] bg-[#061326] px-2 font-mono text-[10px] text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              />
              <button
                type="button"
                onClick={onApplyTimestamp}
                disabled={isPropagating}
                className="h-7 rounded-lg border border-[#13AAFF]/50 bg-[#07182B] px-2.5 text-[10px] font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/20 disabled:opacity-50"
              >
                {isPropagating ? 'Sync...' : 'Propagate'}
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#91A9C1]">
              <span>Prediction UTC:</span>
              <span className="font-mono text-[#7AD6FF]">
                {activePoint
                  ? `${activePoint.timestamp.slice(0, 19).replace('T', ' ')}`
                  : propagation?.targetTimestamp.slice(0, 19).replace('T', ' ')}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
