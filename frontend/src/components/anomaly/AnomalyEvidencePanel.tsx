import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BellPlus,
  Box,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DetectedAnomalyEvent,
  FeatureImportanceEntry,
  InvestigationStatus,
} from '../../types/anomaly';

interface AnomalyEvidencePanelProps {
  datasetId: string;
  event: DetectedAnomalyEvent | null;
  globalFeatureImportance: FeatureImportanceEntry[];
  attributionMethod: string;
  onSaveInvestigation: (
    eventId: string,
    status: InvestigationStatus,
    note: string
  ) => Promise<void>;
  onPromoteAlert: (eventId: string) => Promise<void>;
}

type EvidenceTab = 'telemetry' | 'importance' | 'shap';

export function AnomalyEvidencePanel({
  datasetId,
  event,
  globalFeatureImportance,
  attributionMethod,
  onSaveInvestigation,
  onPromoteAlert,
}: AnomalyEvidencePanelProps) {
  const [activeTab, setActiveTab] = useState<EvidenceTab>('telemetry');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [promoting, setPromoting] = useState(false);

  if (!event) {
    return (
      <section className="flex flex-col justify-center rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-5 text-center backdrop-blur-md">
        <Activity className="mx-auto mb-2 h-6 w-6 text-[#6E89A6]" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-[#EEF6FF]">Anomaly Evidence</h2>
        <p className="mt-1 text-xs text-[#8EA7C0]">
          Select an anomaly row or chart marker to inspect telemetry excerpts, channel attributions, and subsystem mappings.
        </p>
      </section>
    );
  }

  const evidenceChart = event.evidenceWindow.map((pt) => ({
    timeLabel: pt.timestamp.slice(11, 16),
    value: pt.value,
    isAnomaly: pt.isAnomaly,
    score: pt.anomalyScore,
  }));

  let anomStart: string | null = null;
  let anomEnd: string | null = null;
  for (const pt of evidenceChart) {
    if (pt.isAnomaly) {
      if (!anomStart) anomStart = pt.timeLabel;
      anomEnd = pt.timeLabel;
    }
  }

  const importanceBars =
    event.featureContributions.length > 0
      ? event.featureContributions.map((f) => ({
          name: f.channelId,
          fullName: f.channelName,
          pct: f.importancePct,
        }))
      : globalFeatureImportance.map((g) => ({
          name: g.channelId,
          fullName: g.channelName,
          pct: g.importancePct,
        }));

  const shapRows = event.featureContributions;

  const handleAction = async (status: InvestigationStatus) => {
    setSavingNote(true);
    try {
      await onSaveInvestigation(event.id, status, noteDraft);
      if (noteDraft.trim()) setNoteDraft('');
    } finally {
      setSavingNote(false);
    }
  };

  const handlePromote = async () => {
    setPromoting(true);
    try {
      await onPromoteAlert(event.id);
    } finally {
      setPromoting(false);
    }
  };

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EEF6FF]">
              Anomaly Evidence
            </h2>
          </div>

          <span className="rounded-md border border-[#1D5486] bg-[#072144] px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
            {event.classification}
          </span>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2">
          <div className="flex gap-1.5 text-xs">
            {(
              [
                { id: 'telemetry', label: 'Telemetry' },
                { id: 'importance', label: 'Feature Importance' },
                { id: 'shap', label: 'SHAP Analysis' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                    : 'border border-[#153E63] bg-[#040E1F]/70 text-[#91A9C1] hover:text-[#EEF6FF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[10px] text-[#8EA7C0]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#13AAFF]" /> Normal
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Anomaly
            </span>
          </div>
        </div>

        {activeTab === 'telemetry' && (
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={evidenceChart}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="rgba(56, 128, 196, 0.16)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: '#8EA7C0', fontSize: 10 }}
                  stroke="#6E89A6"
                />
                <YAxis
                  tick={{ fill: '#8EA7C0', fontSize: 10 }}
                  stroke="#6E89A6"
                  domain={['auto', 'auto']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#041026',
                    borderColor: '#2468A2',
                    borderRadius: '0.75rem',
                    fontSize: '11px',
                  }}
                />
                {anomStart && anomEnd && (
                  <ReferenceArea
                    x1={anomStart}
                    x2={anomEnd}
                    fill="rgba(239, 68, 68, 0.18)"
                    stroke="rgba(239, 68, 68, 0.4)"
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#13AAFF"
                  strokeWidth={2}
                  dot={(props) => {
                    const { cx, cy, payload, index } = props;
                    if (cx === undefined || cy === undefined || !payload.isAnomaly) {
                      return <g key={index} />;
                    }
                    return (
                      <circle
                        key={index}
                        cx={cx}
                        cy={cy}
                        r={3.5}
                        fill="#EF4444"
                        stroke="#EEF6FF"
                        strokeWidth={1}
                      />
                    );
                  }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeTab === 'importance' && (
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={importanceBars.slice(0, 6)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="rgba(56, 128, 196, 0.14)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#8EA7C0', fontSize: 10 }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={74}
                  tick={{ fill: '#D8E7F6', fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#041026',
                    borderColor: '#2468A2',
                    borderRadius: '0.75rem',
                    fontSize: '11px',
                  }}
                  formatter={(v: number) => [`${v.toFixed(1)}%`, 'Attribution']}
                />
                <Bar dataKey="pct" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {importanceBars.slice(0, 6).map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={idx === 0 ? '#13AAFF' : '#38BDF8'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeTab === 'shap' && (
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
            <p className="text-[10px] text-[#8EA7C0]">
              Method: <span className="text-[#7AD6FF]">{attributionMethod}</span>
            </p>
            {shapRows.map((row) => (
              <div
                key={row.channelId}
                className="flex items-center justify-between rounded-lg border border-[#153E63]/60 bg-[#040E1F]/65 px-2.5 py-1.5"
              >
                <span className="truncate font-medium text-[#EEF6FF]">
                  {row.channelName}
                </span>
                <div className="flex items-center gap-3 font-mono text-[10px]">
                  <span className="text-[#8EA7C0]">z={row.zScore.toFixed(2)}</span>
                  <span
                    className={
                      row.shapValue >= 0 ? 'text-rose-300' : 'text-sky-300'
                    }
                  >
                    {row.shapValue >= 0 ? '+' : ''}
                    {row.shapValue.toFixed(3)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 space-y-2.5 border-t border-[#153E63]/70 pt-2.5 text-[11px]">
        <p className="leading-relaxed text-[#D8E7F6]">{event.explanation}</p>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#153E63]/60 bg-[#040E1F]/60 px-2.5 py-1.5">
          <span className="text-[#91A9C1]">
            {event.componentMapping.mapped ? (
              <>
                Subsystem:{' '}
                <strong className="text-[#7AD6FF]">
                  {event.componentMapping.componentName}
                </strong>
              </>
            ) : (
              event.componentMapping.reason
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/telemetry-intelligence?datasetId=${encodeURIComponent(
                datasetId
              )}&channel=${encodeURIComponent(event.channelId)}`}
              className="inline-flex items-center gap-1 text-[10px] text-[#7AD6FF] hover:underline"
            >
              <span>Telemetry</span>
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </Link>
            {event.componentMapping.mapped && (
              <Link
                to={`/digital-twin?componentId=${encodeURIComponent(
                  event.componentMapping.componentId ?? ''
                )}`}
                className="inline-flex items-center gap-1 text-[10px] text-[#7AD6FF] hover:underline"
              >
                <Box className="h-2.5 w-2.5" aria-hidden="true" />
                <span>3D Twin</span>
              </Link>
            )}
            <Link
              to={`/fault-diagnosis?eventId=${encodeURIComponent(event.id)}`}
              className="inline-flex items-center gap-1 text-[10px] text-amber-300 hover:underline"
            >
              <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Diagnose</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Add operator investigation note..."
            className="min-w-[160px] flex-1 rounded-lg border border-[#153E63] bg-[#040E1F]/90 px-2.5 py-1 text-[11px] text-[#EEF6FF] placeholder-[#6E89A6] outline-none focus:border-[#13AAFF]"
          />
          <button
            type="button"
            disabled={savingNote}
            onClick={() => void handleAction('confirmed_fault')}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            <span>Confirm</span>
          </button>
          <button
            type="button"
            disabled={promoting || Boolean(event.promotedAlertId)}
            onClick={() => void handlePromote()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#13AAFF]/50 bg-[#082246] px-2 py-1 text-[10px] font-semibold text-[#7AD6FF] hover:bg-[#0D3161] disabled:opacity-50"
          >
            <BellPlus className="h-3 w-3" aria-hidden="true" />
            <span>{event.promotedAlertId ? 'Alerted' : 'Create Alert'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
