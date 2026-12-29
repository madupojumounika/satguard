import { AlertCircle, AlertTriangle, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type { DataClassification } from '../../types/mission';
import type {
  DataQualityMetrics,
  TelemetryQuickInsight,
} from '../../types/telemetry';

interface DataQualityInsightsPanelProps {
  quality: DataQualityMetrics | null;
  insights: TelemetryQuickInsight[];
  source: string;
  classification: DataClassification;
  onSelectChannel: (channelId: string) => void;
}

export function DataQualityInsightsPanel({
  quality,
  insights,
  source,
  classification,
  onSelectChannel,
}: DataQualityInsightsPanelProps) {
  const score = quality && quality.actualObservations > 0 ? quality.qualityScore : null;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    score !== null ? circumference - (score / 100) * circumference : circumference;
  const gaugeColor =
    score === null
      ? '#475569'
      : score >= 90
        ? '#10B981'
        : score >= 70
          ? '#F59E0B'
          : '#F43F5E';

  const statusLabel =
    score === null
      ? 'No Observations'
      : score >= 90
        ? 'Good Quality'
        : score >= 70
          ? 'Moderate Gaps'
          : 'Degraded Stream';

  return (
    <aside aria-label="Data Quality and Quick Insights" className="flex flex-col gap-3">
      <div className="rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-4 backdrop-blur-md transition hover:border-[#13AAFF]/60">
        <div className="flex items-center justify-between border-b border-[#153E63]/65 pb-2">
          <div className="flex items-center gap-1.5">
            <h2 className="font-display text-sm font-bold text-[#EEF6FF]">Data Quality</h2>
            {quality && (
              <span title={`Quality Formula: ${quality.formula}`} className="text-[#91A9C1]">
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            )}
          </div>
          <DataClassificationBadge classification={classification} compact />
        </div>

        <div className="mt-3.5 flex items-center gap-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 84 84">
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="#112E4D"
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke={gaugeColor}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute font-mono text-sm font-bold text-[#EEF6FF]">
              {score !== null ? `${score}%` : 'N/A'}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-[11px]">
            <p
              className={`font-semibold ${
                score === null
                  ? 'text-slate-300'
                  : score >= 90
                    ? 'text-emerald-400'
                    : score >= 70
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }`}
            >
              {statusLabel}
            </p>
            <p className="font-mono text-xs text-[#EEF6FF]">
              {quality ? `${quality.missingPct}% Missing Data` : 'Unavailable'}
            </p>
            <p className="truncate text-[10px] text-[#91A9C1]" title={source}>
              Source: {source}
            </p>
            {quality && (
              <p className="font-mono text-[10px] text-[#7AD6FF]">
                Last Update: {quality.processedAt.slice(11, 16)} UTC
              </p>
            )}
          </div>
        </div>

        {quality && quality.actualObservations > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#153E63]/55 pt-2 font-mono text-[10px] text-[#91A9C1]">
            <span>
              Obs: {quality.validObservations}/{quality.expectedObservations}
            </span>
            <span>Dup: {quality.duplicateRecords}</span>
            <span>Inv: {quality.invalidRecords}</span>
          </div>
        )}
      </div>

      <div className="flex-1 rounded-2xl border border-[#1E4E7B]/55 bg-[#041024]/70 p-4 backdrop-blur-md transition hover:border-[#13AAFF]/60">
        <div className="flex items-center gap-2 border-b border-[#153E63]/65 pb-2">
          <Lightbulb className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-[#EEF6FF]">Quick Insights</h2>
        </div>

        <ul className="mt-3 space-y-2 text-xs">
          {insights.slice(0, 4).map((ins) => {
            const Icon =
              ins.severity === 'Critical'
                ? AlertCircle
                : ins.severity === 'Warning'
                  ? AlertTriangle
                  : CheckCircle2;
            const iconColor =
              ins.severity === 'Critical'
                ? 'text-rose-400'
                : ins.severity === 'Warning'
                  ? 'text-amber-400'
                  : 'text-emerald-400';

            return (
              <li
                key={ins.id}
                title={ins.evidence}
                className="flex items-start gap-2 rounded-xl border border-[#153E63]/45 bg-[#030B18]/65 px-2.5 py-2 transition hover:border-[#13AAFF]/45"
              >
                <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${iconColor}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium leading-snug text-[#EEF6FF]">
                    {ins.description}
                  </p>
                  {ins.channelId ? (
                    <button
                      type="button"
                      onClick={() => onSelectChannel(ins.channelId!)}
                      className="mt-0.5 font-mono text-[10px] font-semibold text-[#13AAFF] hover:underline"
                    >
                      Inspect {ins.channelId} →
                    </button>
                  ) : (
                    <p className="mt-0.5 truncate text-[10px] text-[#91A9C1]">{ins.evidence}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
