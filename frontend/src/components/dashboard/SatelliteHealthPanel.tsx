import { Link } from 'react-router-dom';
import { Activity, AlertCircle, ArrowRight, Satellite } from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import type { HealthAssessment } from '../../types/mission';
import { DataClassificationBadge } from './DataClassificationBadge';

interface SatelliteHealthPanelProps {
  health: HealthAssessment | null;
  healthMode: 'available' | 'unavailable';
  onToggleHealthMode: (mode: 'available' | 'unavailable') => void;
  isLoading: boolean;
}

export function SatelliteHealthPanel({
  health,
  healthMode,
  onToggleHealthMode,
  isLoading,
}: SatelliteHealthPanelProps) {
  const score = health?.overallScore ?? 0;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <section
      aria-label="Satellite Health Assessment"
      className="sg-glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Satellite Health
          </h2>
        </div>

        <Link
          to="/predictive-health"
          className="inline-flex items-center gap-1 rounded-full border border-[#153E63] bg-[#061326] px-2.5 py-1 text-[11px] font-medium text-[#EEF6FF] transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
        >
          <span>View Details</span>
          <ArrowRight className="h-3 w-3 text-[#13AAFF]" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {health && <DataClassificationBadge classification={health.classification} compact />}
        <div className="inline-flex rounded-lg border border-[#153E63] bg-[#061326] p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => onToggleHealthMode('available')}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              healthMode === 'available'
                ? 'bg-[#13AAFF]/25 text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            Simulated Scenario
          </button>
          <button
            type="button"
            onClick={() => onToggleHealthMode('unavailable')}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              healthMode === 'unavailable'
                ? 'bg-rose-500/25 text-rose-200'
                : 'text-[#91A9C1] hover:text-[#EEF6FF]'
            }`}
          >
            Live Feed Status
          </button>
        </div>
      </div>

      {isLoading && !health ? (
        <div className="my-8 flex flex-col items-center justify-center gap-2 text-xs text-[#91A9C1]">
          <div className="h-24 w-24 animate-pulse rounded-full border-4 border-[#153E63]" />
          <span>Evaluating threshold compliance...</span>
        </div>
      ) : health?.status === 'unavailable' || health?.overallScore === null || !health?.categories ? (
        <div className="my-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-[#153E63]/70 bg-[#061326]/70 p-4 text-center">
          <AlertCircle className="h-7 w-7 text-rose-400" aria-hidden="true" />
          <p className="mt-2 font-display text-sm font-semibold text-[#EEF6FF]">
            Health Score Unavailable
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-[#91A9C1]">
            {health?.note ||
              'No live spacecraft telemetry stream is connected. SatGuard AI does not fabricate operational health scores.'}
          </p>
          <button
            type="button"
            onClick={() => onToggleHealthMode('available')}
            className="mt-3 rounded-lg border border-[#13AAFF]/50 bg-[#13AAFF]/15 px-3 py-1 text-[11px] font-semibold text-[#7AD6FF] hover:bg-[#13AAFF]/25"
          >
            Preview Simulated Benchmark Scoring
          </button>
        </div>
      ) : (
        <>
          <div className="my-3 flex items-center justify-between gap-4">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 108 108" aria-hidden="true">
                <defs>
                  <linearGradient id="sgHealthRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#13AAFF" />
                  </linearGradient>
                </defs>
                <circle
                  cx="54"
                  cy="54"
                  r={radius}
                  fill="none"
                  stroke="#0C2442"
                  strokeWidth="9"
                />
                <circle
                  cx="54"
                  cy="54"
                  r={radius}
                  fill="none"
                  stroke="url(#sgHealthRingGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <Satellite className="mb-0.5 h-4 w-4 text-[#7AD6FF]" aria-hidden="true" />
                <span className="font-display text-lg font-bold leading-none text-[#EEF6FF]">
                  {score.toFixed(1)}%
                </span>
                <span className="mt-0.5 text-[9px] text-[#91A9C1]">Nominal Rate</span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#91A9C1]">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Healthy
                </span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {health.categories.healthyPct.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#91A9C1]">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Warning
                </span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {health.categories.warningPct.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#91A9C1]">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  Critical
                </span>
                <span className="font-mono font-semibold text-[#EEF6FF]">
                  {health.categories.criticalPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div className="h-20 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={health.trend} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="sgHealthAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#07182B',
                    borderColor: '#153E63',
                    borderRadius: '0.75rem',
                    fontSize: '11px',
                    color: '#EEF6FF',
                  }}
                  formatter={(val) => [`${Number(val ?? 0)}% Nominal (Simulated)`, 'Compliance']}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#sgHealthAreaFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      <p className="mt-2 text-[10px] leading-snug text-[#91A9C1]">
        {health?.method ? `${health.method} · ${health.source}` : 'Documented threshold check'}
      </p>
    </section>
  );
}
