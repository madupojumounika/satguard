import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  Info,
  PanelRightClose,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

  return (
    <aside
      aria-label="Component Inspector"
      className={`sg-glass-panel flex h-full flex-col overflow-hidden rounded-2xl p-3.5 ${
        isMobileDrawer ? 'w-full' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2.5">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#7AD6FF]">
            COMPONENT INSPECTOR
          </p>
          <p className="text-[11px] font-semibold text-[#EEF6FF]">
            {selectedComponent ? selectedComponent.subsystem : 'Standby'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title={isMobileDrawer ? 'Close inspector drawer' : 'Collapse inspector'}
          aria-label={isMobileDrawer ? 'Close inspector drawer' : 'Collapse inspector'}
          className="rounded-lg border border-[#153E63] bg-[#061326] p-1 text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]"
        >
          {isMobileDrawer ? (
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <PanelRightClose className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {!selectedComponent ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
          <div className="rounded-2xl border border-[#153E63]/70 bg-[#061326]/85 p-5">
            <Cpu className="mx-auto mb-2.5 h-7 w-7 text-[#13AAFF]" aria-hidden="true" />
            <p className="text-xs font-medium leading-relaxed text-[#EEF6FF]">
              Select a spacecraft component to inspect its engineering details.
            </p>
            <p className="mt-1.5 text-[11px] text-[#91A9C1]">
              Click any 3D mesh in the viewport or pick a subsystem assembly from the Spacecraft Explorer tree.
            </p>
          </div>

          {unmappedAnomalies.length > 0 && (
            <div className="w-full rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-left text-[11px]">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Unmapped Anomaly Alert</span>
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
              <span>Focus Primary Mapped Anomaly</span>
            </button>
          )}
        </div>
      ) : (
        <div className="mt-2.5 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/75 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#EEF6FF]">
                  {selectedComponent.name}
                </h2>
                <p className="mt-0.5 text-[11px] text-[#7AD6FF]">
                  {selectedComponent.subsystem}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getHealthBadgeClass(
                  selectedComponent.healthState
                )}`}
              >
                {selectedComponent.healthState}
              </span>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-[#91A9C1]">
              {selectedComponent.description}
            </p>

            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#153E63]/55 pt-2 text-[10px]">
              <div>
                <dt className="text-[#91A9C1]">Component ID</dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {selectedComponent.id}
                </dd>
              </div>
              <div>
                <dt className="text-[#91A9C1]">Model Reference</dt>
                <dd className="font-mono font-semibold text-[#EEF6FF]">
                  {selectedComponent.modelReference}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/75 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#EEF6FF]">
                Health Assessment
              </h3>
              <DataClassificationBadge
                classification={selectedComponent.aiAssessment.classification}
                compact
              />
            </div>

            <dl className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Telemetry Status</dt>
                <dd className="text-right font-medium text-[#EEF6FF]">
                  {selectedComponent.telemetryStatusLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#91A9C1]">Assessment Timestamp</dt>
                <dd className="font-mono text-[10px] text-[#7AD6FF]">
                  {selectedComponent.assessmentTimestamp.slice(0, 19).replace('T', ' ')} UTC
                </dd>
              </div>
              {selectedComponent.aiAssessment.confidence !== null &&
                selectedComponent.aiAssessment.uncertainty !== null && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#91A9C1]">Confidence / Uncertainty</dt>
                    <dd className="font-mono text-[10px] text-[#EEF6FF]">
                      {(selectedComponent.aiAssessment.confidence * 100).toFixed(0)}% conf ·{' '}
                      {(selectedComponent.aiAssessment.uncertainty * 100).toFixed(0)}% unc
                    </dd>
                  </div>
                )}
            </dl>

            <p className="mt-2 rounded-lg border border-[#153E63]/55 bg-[#020713]/85 p-2 text-[10px] leading-relaxed text-[#91A9C1]">
              <span className="font-semibold text-[#EEF6FF]">AI Assessment: </span>
              {selectedComponent.aiAssessment.summary}{' '}
              <span className="text-amber-300/90">
                ({selectedComponent.aiAssessment.disclaimer})
              </span>
            </p>

            {selectedComponent.evidenceReferences.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-[10px] text-[#91A9C1]">
                {selectedComponent.evidenceReferences.map((ref) => (
                  <li key={ref} className="truncate font-mono">
                    • {ref}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/75 p-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#EEF6FF]">
              Mapped Telemetry
            </h3>

            {selectedComponent.latestMetrics.length === 0 ? (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#153E63]/60 bg-[#020713]/75 p-2.5 text-[11px] text-[#91A9C1]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#91A9C1]" aria-hidden="true" />
                <span>
                  No telemetry channels mapped to this assembly. Health state remains{' '}
                  <strong className="text-[#EEF6FF]">{selectedComponent.healthState}</strong>{' '}
                  rather than Healthy.
                </span>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                {selectedComponent.latestMetrics.map((m) => (
                  <div
                    key={m.channel}
                    className="rounded-lg border border-[#153E63]/75 bg-[#020713]/80 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#91A9C1]">{m.label}</span>
                      <DataClassificationBadge classification={m.classification} compact />
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono text-sm font-bold text-[#EEF6FF]">
                        {m.value} {m.unit}
                      </span>
                      <span className="font-mono text-[10px] text-[#7AD6FF]">
                        Nom {m.nominalRange[0]}–{m.nominalRange[1]} {m.unit}
                      </span>
                    </div>
                  </div>
                ))}

                {selectedComponent.trend.length > 0 && (
                  <div className="h-24 w-full rounded-lg border border-[#153E63]/65 bg-[#020816] p-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedComponent.trend}>
                        <XAxis dataKey="label" hide />
                        <YAxis domain={['auto', 'auto']} hide />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#07182B',
                            borderColor: '#153E63',
                            borderRadius: '0.5rem',
                            fontSize: '10px',
                            color: '#EEF6FF',
                          }}
                          formatter={(val) => [
                            `${val} ${selectedComponent.trendUnit ?? ''}`,
                            selectedComponent.name,
                          ]}
                        />
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke="#13AAFF"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#153E63]/75 bg-[#061326]/75 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#EEF6FF]">
                Anomalies ({linkedAnomalies.length})
              </h3>
              {linkedAnomalies.length > 0 && (
                <span className="font-mono text-[10px] text-amber-300">
                  Latest: {linkedAnomalies[0].severity}
                </span>
              )}
            </div>

            {linkedAnomalies.length === 0 ? (
              <p className="mt-2 rounded-lg border border-[#153E63]/55 bg-[#020713]/75 p-2.5 text-[11px] text-[#91A9C1]">
                No anomalies are mapped to this component under the active dataset.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {linkedAnomalies.map((an) => (
                  <div
                    key={an.id}
                    className="space-y-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#EEF6FF]">{an.title}</span>
                      <span className="font-mono text-[10px] text-amber-300">
                        {an.timestamp.slice(11, 19)} UTC
                      </span>
                    </div>

                    <div className="space-y-1 rounded border border-[#153E63]/65 bg-[#020713]/85 p-2 text-[10px]">
                      <p>
                        <span className="font-semibold text-[#7AD6FF]">Observed Channel: </span>
                        <span className="text-[#EEF6FF]">{an.affectedChannels.join(', ')}</span>
                      </p>
                      <p>
                        <span className="font-semibold text-[#7AD6FF]">Mapped Component: </span>
                        <span className="text-[#EEF6FF]">{selectedComponent.name}</span>
                      </p>
                      <p>
                        <span className="font-semibold text-amber-300">
                          AI-Inferred Possible Cause (Not Confirmed Failure):{' '}
                        </span>
                        <span className="text-[#91A9C1]">{an.possibleCauses[0]}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-1 gap-1.5">
              <Link
                to={`/anomaly-detection?component=${selectedComponent.id}${
                  linkedAnomalies[0] ? `&anomalyId=${linkedAnomalies[0].id}` : ''
                }${noradQuerySuffix}`}
                className="sg-secondary-btn flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold text-[#EEF6FF]"
              >
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
                  Open Anomaly Detection
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
              </Link>

              <Link
                to={`/fault-diagnosis?component=${selectedComponent.id}${
                  linkedAnomalies[0] ? `&anomalyId=${linkedAnomalies[0].id}` : ''
                }${noradQuerySuffix}`}
                className="sg-primary-btn flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold text-[#EEF6FF]"
              >
                <span className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Fault Diagnosis
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
