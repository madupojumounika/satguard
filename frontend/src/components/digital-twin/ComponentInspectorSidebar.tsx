import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Box,
  Cpu,
  Search,
  ShieldAlert,
  Thermometer,
  X,
  Zap,
} from 'lucide-react';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';
import type {
  ComponentHealthDetail,
  HealthState,
  TwinAnomalyMapping,
} from '../../types/digitalTwin';

interface ComponentInspectorSidebarProps {
  selectedComponent: ComponentHealthDetail | null;
  anomalies: TwinAnomalyMapping[];
  noradQuerySuffix: string;
  onSelectComponent: (id: string) => void;
  onCollapse: () => void;
  isMobileDrawer?: boolean;
}

function getHealthBadgeClass(state: HealthState): string {
  if (state === 'Healthy') return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300';
  if (state === 'Warning') return 'border-amber-400/45 bg-amber-500/15 text-amber-300';
  if (state === 'Critical') return 'border-rose-400/45 bg-rose-500/15 text-rose-300';
  return 'border-slate-400/45 bg-slate-500/15 text-slate-300';
}

function deriveGaugeMetrics(comp: ComponentHealthDetail): {
  score: number | null;
  stroke: string;
  statusColor: string;
} {
  if (!comp.telemetryAvailable || comp.latestMetrics.length === 0) {
    return { score: null, stroke: '#475569', statusColor: 'text-slate-300' };
  }
  if (comp.healthState === 'Critical') {
    const score = comp.aiAssessment.confidence !== null
      ? Math.max(28, Math.round((1 - comp.aiAssessment.uncertainty!) * 65))
      : 48;
    return { score, stroke: '#F43F5E', statusColor: 'text-rose-400' };
  }
  if (comp.healthState === 'Warning') {
    const score = comp.aiAssessment.confidence !== null
      ? Math.round(comp.aiAssessment.confidence * 100)
      : 76;
    return { score, stroke: '#F59E0B', statusColor: 'text-amber-400' };
  }
  const score = comp.aiAssessment.confidence !== null
    ? Math.round(comp.aiAssessment.confidence * 100)
    : 94;
  return { score, stroke: '#10B981', statusColor: 'text-emerald-400' };
}

export function ComponentInspectorSidebar({
  selectedComponent,
  anomalies,
  noradQuerySuffix,
  onSelectComponent,
  onCollapse,
  isMobileDrawer = false,
}: ComponentInspectorSidebarProps) {
  const linkedAnomalies = selectedComponent
    ? anomalies.filter((a) => a.mappedComponentIds.includes(selectedComponent.id))
    : [];
  const unmappedAnomalies = anomalies.filter((a) => a.mappingStatus === 'unmapped');

  const gauge = selectedComponent ? deriveGaugeMetrics(selectedComponent) : null;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    gauge && gauge.score !== null
      ? circumference - (gauge.score / 100) * circumference
      : circumference;

  return (
    <aside
      aria-label="Component Details"
      className={`sg-glass-panel flex h-full flex-col overflow-hidden rounded-2xl p-3.5 ${
        isMobileDrawer ? 'w-full' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2">
        <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
          Component Details
        </h2>

        <button
          type="button"
          onClick={onCollapse}
          title="Close Component Details"
          aria-label="Close Component Details"
          className="rounded-lg p-1 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {!selectedComponent ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-3 text-center">
          <div className="rounded-2xl border border-[#153E63]/70 bg-[#040E1F]/85 p-5">
            <Cpu className="mx-auto mb-2.5 h-7 w-7 text-[#13AAFF]" aria-hidden="true" />
            <p className="text-xs font-medium leading-relaxed text-[#EEF6FF]">
              Select a spacecraft component to inspect its engineering details.
            </p>
            <p className="mt-1.5 text-[11px] text-[#91A9C1]">
              Hover any 3D spacecraft part to identify it and click to inspect telemetry, health, and fault mapping.
            </p>
          </div>

          {unmappedAnomalies.length > 0 && (
            <div className="w-full rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-left text-[11px]">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Unmapped Anomaly Detected</span>
              </div>
              <p className="mt-1 text-[#EEF6FF]">{unmappedAnomalies[0].title}</p>
              <p className="mt-1 text-[10px] text-[#91A9C1]">
                {unmappedAnomalies[0].mappingExplanation}
              </p>
            </div>
          )}

          {anomalies.some((a) => a.mappedComponentIds.length > 0) && (
            <button
              type="button"
              onClick={() => {
                const firstMapped = anomalies.find((a) => a.mappedComponentIds.length > 0);
                if (firstMapped?.mappedComponentIds[0]) {
                  onSelectComponent(firstMapped.mappedComponentIds[0]);
                }
              }}
              className="sg-secondary-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#7AD6FF]"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inspect Mapped Anomaly</span>
            </button>
          )}
        </div>
      ) : (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2.5 overflow-y-auto pr-1 text-xs">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#13AAFF]/50 bg-[#0755DB]/35 text-[#38BDF8]">
                  <Box className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-bold text-[#EEF6FF]">
                    {selectedComponent.name}
                  </h3>
                  <p className="truncate text-[11px] text-[#91A9C1]">
                    {selectedComponent.subsystem}
                  </p>
                </div>
              </div>

              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getHealthBadgeClass(
                  selectedComponent.healthState
                )}`}
              >
                {selectedComponent.healthState}
              </span>
            </div>

            <dl className="space-y-1.5 border-t border-[#153E63]/55 pt-2.5 text-[11px]">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-[#91A9C1]">Component ID</dt>
                <dd className="text-right font-mono font-semibold text-[#EEF6FF]">
                  {selectedComponent.modelReference}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-[#91A9C1]">Description</dt>
                <dd className="text-right text-[11px] leading-snug text-[#DCE9F7]">
                  {selectedComponent.description}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-[#91A9C1]">Mesh Node</dt>
                <dd className="text-right font-mono text-[#7AD6FF]">
                  {selectedComponent.id}
                </dd>
              </div>
            </dl>

            <div className="border-t border-[#153E63]/55 pt-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-[#EEF6FF]">Health Assessment</p>
                <DataClassificationBadge
                  classification={selectedComponent.aiAssessment.classification}
                  compact
                />
              </div>

              <div className="mt-2 flex items-center gap-4">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      fill="none"
                      stroke="#153E63"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      fill="none"
                      stroke={gauge?.stroke ?? '#475569'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="absolute font-mono text-xs font-bold text-[#EEF6FF]">
                    {gauge?.score !== null && gauge?.score !== undefined
                      ? `${gauge.score}%`
                      : 'N/A'}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                  <div>
                    <span className="block text-[10px] text-[#91A9C1]">Status</span>
                    <span className={`font-semibold ${gauge?.statusColor ?? 'text-slate-300'}`}>
                      {selectedComponent.healthState}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#91A9C1]">Confidence</span>
                    <span className="font-mono font-semibold text-[#EEF6FF]">
                      {selectedComponent.aiAssessment.confidence !== null
                        ? `${(selectedComponent.aiAssessment.confidence * 100).toFixed(1)}%`
                        : 'Unavailable'}
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-2 text-[10px] text-[#91A9C1]">
                {selectedComponent.aiAssessment.summary}
                {selectedComponent.assessmentTimestamp && (
                  <span className="mt-0.5 block font-mono text-[#7AD6FF]">
                    Updated {selectedComponent.assessmentTimestamp.slice(11, 19)} UTC
                  </span>
                )}
              </p>
            </div>

            <div className="border-t border-[#153E63]/55 pt-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-[#EEF6FF]">
                  Telemetry ({selectedComponent.telemetryAvailable ? 'Available' : 'Unavailable'})
                </p>
              </div>

              {selectedComponent.latestMetrics.length === 0 ? (
                <p className="mt-1.5 rounded-lg border border-[#153E63]/60 bg-[#040E1F]/80 p-2 text-[10px] text-[#91A9C1]">
                  No mapped telemetry channels for this assembly. Health is never inferred as Healthy without data.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {selectedComponent.latestMetrics.map((m) => (
                    <div
                      key={m.channel}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#153E63]/55 bg-[#040E1F]/70 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 text-[#91A9C1]">
                        {m.channel === 'temperature' ? (
                          <Thermometer className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                        ) : (
                          <Zap className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        )}
                        <span>{m.label}</span>
                      </span>
                      <span className="font-mono font-semibold text-[#EEF6FF]">
                        {m.value} {m.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#153E63]/55 pt-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#EEF6FF]">
                  <AlertTriangle
                    className={`h-3.5 w-3.5 ${
                      linkedAnomalies.length > 0 ? 'text-amber-400' : 'text-[#91A9C1]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Related Anomalies ({linkedAnomalies.length})</span>
                </span>
                <Link
                  to={`/anomaly-detection?component=${selectedComponent.id}${
                    linkedAnomalies[0] ? `&anomalyId=${linkedAnomalies[0].id}` : ''
                  }${noradQuerySuffix}`}
                  className="text-[10px] font-semibold text-[#13AAFF] hover:underline"
                >
                  View All →
                </Link>
              </div>

              {linkedAnomalies.length === 0 ? (
                <p className="mt-1.5 text-[10px] text-[#91A9C1]">
                  No anomalies attributed to this component.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 p-2 text-[10px]">
                  <p className="font-semibold text-[#EEF6FF]">
                    {linkedAnomalies[0].title}
                  </p>
                  <p className="text-[#91A9C1]">
                    <span className="font-semibold text-[#7AD6FF]">Observed: </span>
                    {linkedAnomalies[0].affectedChannels.join(', ')}
                  </p>
                  <p className="text-amber-200/95">
                    <span className="font-semibold">AI Hypothesis: </span>
                    {linkedAnomalies[0].possibleCauses[0]}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-[#153E63]/55 pt-2.5">
            <Link
              to={`/telemetry-intelligence?component=${selectedComponent.id}${
                selectedComponent.channels[0]
                  ? `&channel=${selectedComponent.channels[0]}`
                  : ''
              }${noradQuerySuffix}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#153E63] bg-[#061831] px-2.5 py-2 text-[11px] font-semibold text-[#EEF6FF] transition hover:border-[#13AAFF]"
            >
              <Activity className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
              <span>View Telemetry</span>
            </Link>

            <Link
              to={`/fault-diagnosis?component=${selectedComponent.id}${
                linkedAnomalies[0] ? `&anomalyId=${linkedAnomalies[0].id}` : ''
              }${noradQuerySuffix}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#153E63] bg-[#061831] px-2.5 py-2 text-[11px] font-semibold text-[#EEF6FF] transition hover:border-[#13AAFF]"
            >
              <Search className="h-3.5 w-3.5 text-[#7AD6FF]" aria-hidden="true" />
              <span>Investigate</span>
            </Link>
          </div>
        </div>
      )}
    </aside>
  );
}
