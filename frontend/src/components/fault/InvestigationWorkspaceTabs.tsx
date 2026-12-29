import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Box,
  Check,
  Edit3,
  ExternalLink,
  FileText,
  NotebookPen,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  FaultEvidenceBundle,
  FaultInvestigationRecord,
  InvestigationWorkflowStatus,
} from '../../types/faultDiagnosis';

interface InvestigationWorkspaceTabsProps {
  investigation: FaultInvestigationRecord | null;
  evidence: FaultEvidenceBundle | null;
  onSelectRelatedAnomaly: (anomalyId: string) => void;
  onAddNote: (payload: {
    note: string;
    alternativeExplanation: string;
    evidenceReviewed: boolean;
    decision: InvestigationWorkflowStatus;
  }) => Promise<void>;
  onEditNote: (
    noteId: string,
    payload: {
      note: string;
      alternativeExplanation: string;
      evidenceReviewed: boolean;
    }
  ) => Promise<void>;
}

type WorkspaceTab =
  | 'telemetry'
  | 'health'
  | 'related'
  | 'findings'
  | 'notes';

export function InvestigationWorkspaceTabs({
  investigation,
  evidence,
  onSelectRelatedAnomaly,
  onAddNote,
  onEditNote,
}: InvestigationWorkspaceTabsProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('telemetry');
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [inspectRecordId, setInspectRecordId] = useState<string | null>(null);

  const [noteText, setNoteText] = useState('');
  const [altText, setAltText] = useState('');
  const [reviewed, setReviewed] = useState(true);
  const [decision, setDecision] = useState<InvestigationWorkflowStatus>('Investigating');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeChannel = useMemo(() => {
    if (!evidence || evidence.channels.length === 0) return null;
    return (
      evidence.channels.find((c) => c.channelId === selectedChannelId) ??
      evidence.channels.find(
        (c) => c.channelId === investigation?.primaryChannelId
      ) ??
      evidence.channels[0]
    );
  }, [evidence, selectedChannelId, investigation]);

  const channelRecords = useMemo(() => {
    if (!evidence || !activeChannel) return [];
    return evidence.records
      .filter((r) => r.channelId === activeChannel.channelId)
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  }, [evidence, activeChannel]);

  const chartData = useMemo(
    () =>
      channelRecords.map((r) => ({
        timeLabel: r.timestamp.slice(11, 16),
        fullTs: r.timestamp,
        value: r.value,
        isAnomaly: r.isAnomalyPoint,
        zScore: r.zScore,
        flags: r.qualityFlags.join(', '),
      })),
    [channelRecords]
  );

  let anomStart: string | null = null;
  let anomEnd: string | null = null;
  for (const pt of chartData) {
    if (pt.isAnomaly) {
      if (!anomStart) anomStart = pt.timeLabel;
      anomEnd = pt.timeLabel;
    }
  }

  const inspectedRecord = useMemo(
    () => channelRecords.find((r) => r.recordId === inspectRecordId) ?? null,
    [channelRecords, inspectRecordId]
  );

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    try {
      if (editingNoteId) {
        await onEditNote(editingNoteId, {
          note: noteText,
          alternativeExplanation: altText,
          evidenceReviewed: reviewed,
        });
        setEditingNoteId(null);
      } else {
        await onAddNote({
          note: noteText,
          alternativeExplanation: altText,
          evidenceReviewed: reviewed,
          decision,
        });
      }
      setNoteText('');
      setAltText('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex flex-col rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#153E63]/70 pb-2.5">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'telemetry', label: 'Telemetry Evidence', icon: Activity },
              { id: 'health', label: 'Component Health', icon: Box },
              { id: 'related', label: 'Related Anomalies', icon: AlertTriangle },
              { id: 'findings', label: 'Diagnostic Findings', icon: FileText },
              { id: 'notes', label: 'Investigation Notes', icon: NotebookPen },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-[#13AAFF] text-[#031024] font-semibold'
                    : 'border border-[#153E63] bg-[#040E1F]/70 text-[#91A9C1] hover:text-[#EEF6FF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {investigation && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <Link
              to={`/telemetry-intelligence?datasetId=${encodeURIComponent(
                investigation.datasetId
              )}&channel=${encodeURIComponent(investigation.primaryChannelId)}`}
              className="inline-flex items-center gap-1 text-[#7AD6FF] hover:underline"
            >
              <span>Raw Telemetry</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
            <Link
              to={`/anomaly-detection?datasetId=${encodeURIComponent(
                investigation.datasetId
              )}`}
              className="inline-flex items-center gap-1 text-[#7AD6FF] hover:underline"
            >
              <span>Anomaly Run</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
            <Link
              to="/predictive-health"
              className="inline-flex items-center gap-1 text-purple-300 hover:underline"
            >
              <span>Predictive Health</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>

      {activeTab === 'telemetry' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#EEF6FF]">
                {activeChannel
                  ? `${activeChannel.channelName} (${activeChannel.unit || 'raw'})`
                  : 'Telemetry Evidence'}
              </p>
              <p className="text-[11px] text-[#8EA7C0]">
                {evidence?.missingHandlingNote ??
                  'Original telemetry readings and null gaps preserved verbatim.'}
              </p>
            </div>

            {evidence && evidence.channels.length > 0 && (
              <select
                aria-label="Inspect single telemetry channel"
                value={activeChannel?.channelId ?? ''}
                onChange={(e) => {
                  setSelectedChannelId(e.target.value);
                  setInspectRecordId(null);
                }}
                className="rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                {evidence.channels.map((c) => (
                  <option key={c.channelId} value={c.channelId}>
                    {c.channelName} ({c.unit || 'raw'})
                  </option>
                ))}
              </select>
            )}
          </div>

          {chartData.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#153E63] bg-[#040E1F]/50 p-6 text-center text-xs text-[#8EA7C0]">
              No telemetry evidence records available in this window.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(56, 128, 196, 0.16)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fill: '#8EA7C0', fontSize: 10 }}
                    stroke="#6E89A6"
                    minTickGap={22}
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
                  {activeChannel?.baselineMean !== null &&
                    activeChannel?.baselineMean !== undefined && (
                      <ReferenceLine
                        y={activeChannel.baselineMean}
                        stroke="#22C55E"
                        strokeDasharray="4 4"
                      />
                    )}
                  {anomStart && anomEnd && (
                    <ReferenceArea
                      x1={anomStart}
                      x2={anomEnd}
                      fill="rgba(239, 68, 68, 0.18)"
                      stroke="rgba(239, 68, 68, 0.45)"
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {channelRecords.length > 0 && (
            <div className="max-h-36 overflow-y-auto rounded-xl border border-[#153E63]/70 bg-[#040E1F]/55">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-[#06152F] text-[#8EA7C0]">
                  <tr>
                    <th className="px-2.5 py-1.5">Timestamp (UTC)</th>
                    <th className="px-2.5 py-1.5 text-right">Raw Value</th>
                    <th className="px-2.5 py-1.5 text-right">z-Score</th>
                    <th className="px-2.5 py-1.5">Flags</th>
                    <th className="px-2.5 py-1.5 text-right">Source Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#153E63]/40">
                  {channelRecords.slice(0, 25).map((rec) => (
                    <tr
                      key={rec.recordId}
                      onClick={() => setInspectRecordId(rec.recordId)}
                      className={`cursor-pointer ${
                        rec.isAnomalyPoint
                          ? 'bg-rose-500/10 text-rose-100'
                          : 'hover:bg-[#082246]/55 text-[#D8E7F6]'
                      }`}
                    >
                      <td className="px-2.5 py-1 font-mono">
                        {rec.timestamp.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono">
                        {rec.value !== null ? `${rec.value} ${rec.unit}` : 'MISSING'}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono">
                        {rec.zScore !== null ? rec.zScore.toFixed(2) : '—'}
                      </td>
                      <td className="px-2.5 py-1 text-[10px]">
                        {rec.qualityFlags.join(', ')}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono text-[10px] text-[#7AD6FF]">
                        {rec.sourceRecordId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {inspectedRecord && (
            <pre className="max-h-32 overflow-auto rounded-xl border border-[#153E63] bg-[#020814] p-2.5 font-mono text-[10px] text-[#7AD6FF]">
              {JSON.stringify(inspectedRecord.rawRecord, null, 2)}
            </pre>
          )}
        </div>
      )}

      {activeTab === 'health' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(investigation?.subsystemImpacts ?? []).map((sub) => (
            <div
              key={sub.subsystem}
              className="rounded-xl border border-[#153E63]/70 bg-[#040E1F]/65 p-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#EEF6FF]">{sub.subsystem}</span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    sub.state === 'Critical'
                      ? 'bg-rose-500/20 text-rose-200'
                      : sub.state === 'Under Investigation' || sub.state === 'Warning'
                        ? 'bg-amber-500/20 text-amber-200'
                        : sub.state === 'Healthy'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-[#10294B] text-[#91A9C1]'
                  }`}
                >
                  {sub.state}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#91A9C1]">{sub.evidenceSummary}</p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'related' && (
        <div className="space-y-2">
          {(evidence?.relatedAnomalies ?? []).length === 0 ? (
            <p className="text-xs text-[#8EA7C0]">
              No additional flagged anomalies found in this run window.
            </p>
          ) : (
            evidence?.relatedAnomalies.map((rel) => (
              <div
                key={rel.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/65 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#7AD6FF]">
                    {rel.id}
                  </span>{' '}
                  <span className="text-[#D8E7F6]">· {rel.channelName}</span>
                  <p className="text-[10px] text-[#8EA7C0]">
                    {rel.timestamp.slice(0, 19).replace('T', ' ')} UTC ·{' '}
                    {rel.classification}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectRelatedAnomaly(rel.id)}
                  className="rounded-lg border border-[#13AAFF]/50 bg-[#082246] px-2.5 py-1 text-[11px] font-semibold text-[#7AD6FF] hover:bg-[#0D3264]"
                >
                  Investigate →
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'findings' && investigation && (
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3">
            <p className="font-semibold text-amber-200">Data & Methodological Limitations</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-[#D8E7F6]">
              {investigation.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1.5 font-semibold text-[#EEF6FF]">
              Window Co-Variation Analysis (Non-Causal)
            </p>
            {investigation.correlatedChannels.length === 0 ? (
              <p className="text-[11px] text-[#8EA7C0]">
                Insufficient overlapping timestamps to compute cross-channel Pearson correlation.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {investigation.correlatedChannels.map((c) => (
                  <div
                    key={c.channelId}
                    className="flex items-center justify-between rounded-lg border border-[#153E63]/70 bg-[#040E1F]/65 px-3 py-1.5 text-[11px]"
                  >
                    <span className="text-[#EEF6FF]">
                      {c.channelName} ({c.channelId})
                    </span>
                    <span className="font-mono text-[#7AD6FF]">
                      r = {c.correlation.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="mb-1.5 font-semibold text-[#EEF6FF]">Audit Trail</p>
            <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
              {investigation.auditTrail.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-[#153E63]/50 bg-[#040E1F]/50 px-2.5 py-1.5 text-[#B7CCE0]"
                >
                  <span className="font-mono text-[10px] text-[#7AD6FF]">
                    {a.timestamp.slice(0, 19).replace('T', ' ')}
                  </span>{' '}
                  <strong>{a.actor}</strong> [{a.action}]: {a.details}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notes' && (
        <div className="space-y-3">
          {!investigation ? (
            <p className="text-xs text-[#8EA7C0]">
              Start an investigation to record engineering notes.
            </p>
          ) : (
            <>
              <form onSubmit={(e) => void handleSubmitNote(e)} className="space-y-2">
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Record engineering observation or root-cause rationale..."
                  className="w-full rounded-xl border border-[#153E63] bg-[#040E1F]/90 p-2.5 text-xs text-[#EEF6FF] placeholder-[#6E89A6] outline-none focus:border-[#13AAFF]"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    placeholder="Alternative explanation (optional)"
                    className="sm:col-span-2 rounded-lg border border-[#153E63] bg-[#040E1F]/90 px-2.5 py-1.5 text-xs text-[#EEF6FF] placeholder-[#6E89A6] outline-none focus:border-[#13AAFF]"
                  />
                  <select
                    aria-label="Investigation Decision"
                    value={decision}
                    onChange={(e) =>
                      setDecision(e.target.value as InvestigationWorkflowStatus)
                    }
                    className="rounded-lg border border-[#153E63] bg-[#040E1F] px-2.5 py-1.5 text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
                  >
                    <option value="Investigating">Investigating</option>
                    <option value="Human Review Required">Human Review Required</option>
                    <option value="Insufficient Evidence">Insufficient Evidence</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#B7CCE0]">
                    <input
                      type="checkbox"
                      checked={reviewed}
                      onChange={(e) => setReviewed(e.target.checked)}
                      className="accent-[#13AAFF]"
                    />
                    <span>Mark raw evidence reviewed</span>
                  </label>

                  <div className="flex items-center gap-2">
                    {editingNoteId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setNoteText('');
                          setAltText('');
                        }}
                        className="rounded-lg border border-[#153E63] px-2.5 py-1 text-xs text-[#91A9C1]"
                      >
                        Cancel Edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving || !noteText.trim()}
                      className="sg-primary-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{editingNoteId ? 'Save Edit' : 'Add Note'}</span>
                    </button>
                  </div>
                </div>
              </form>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {investigation.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#153E63]/70 bg-[#040E1F]/65 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#7AD6FF]">
                        {n.author} · {n.decision}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[#8EA7C0]">
                          {n.updatedAt.slice(0, 19).replace('T', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setNoteText(n.note);
                            setAltText(n.alternativeExplanation);
                            setReviewed(n.evidenceReviewed);
                          }}
                          title="Edit note"
                          className="text-[#7AD6FF] hover:text-[#EEF6FF]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-[#EEF6FF]">{n.note}</p>
                    {n.alternativeExplanation && (
                      <p className="mt-0.5 text-[11px] text-[#91A9C1]">
                        Alternative: {n.alternativeExplanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
