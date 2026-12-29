import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { FaultInvestigationRecord } from '../../types/faultDiagnosis';

interface DiagnosisAnalysisPanelProps {
  investigation: FaultInvestigationRecord | null;
  isUpdating: boolean;
  onConfirmFault: () => void;
  onMarkReview: () => void;
  onMarkInsufficient: () => void;
  onPromoteAlert: () => void;
  onViewDetails: () => void;
}

export function DiagnosisAnalysisPanel({
  investigation,
  isUpdating,
  onConfirmFault,
  onMarkReview,
  onMarkInsufficient,
  onPromoteAlert,
  onViewDetails,
}: DiagnosisAnalysisPanelProps) {
  if (!investigation) {
    return (
      <section className="flex h-full flex-col justify-center rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-5 text-center backdrop-blur-md">
        <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-[#6E89A6]" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-[#EEF6FF]">Diagnosis Analysis</h2>
        <p className="mt-1 text-xs text-[#8EA7C0]">
          Select an anomaly and click Start Investigation to analyze candidate subsystem hypotheses.
        </p>
      </section>
    );
  }

  const conf = investigation.confidencePct;
  const ringData =
    conf !== null
      ? [
          { name: 'Confidence', value: conf, color: '#22C55E' },
          { name: 'Uncertainty', value: Math.max(0, 100 - conf), color: '#132C4E' },
        ]
      : [{ name: 'Unvalidated', value: 100, color: '#132C4E' }];

  const isInsufficient = investigation.conclusion === 'INSUFFICIENT EVIDENCE';
  const topCause = investigation.candidateCauses[0];

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#EEF6FF]">
            Diagnosis Analysis
          </h2>
          <span className="rounded bg-[#082246] px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
            {investigation.classification}
          </span>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            investigation.classification === 'HUMAN_CONFIRMED_FAULT'
              ? 'border-rose-400/50 bg-rose-500/15'
              : isInsufficient
                ? 'border-amber-400/45 bg-amber-500/10'
                : 'border-[#1D5486] bg-[#071D3D]/80'
          }`}
        >
          <div className="flex items-start gap-2">
            {isInsufficient ? (
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <div>
              <p className="text-xs font-semibold text-[#EEF6FF]">
                {investigation.conclusion}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#D8E7F6]">
                {topCause?.description ?? investigation.validationNotice}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[#153E63]/70 bg-[#040E1F]/55 p-3">
          <div className="relative h-20 w-20 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={ringData}
                  dataKey="value"
                  startAngle={90}
                  endAngle={-270}
                  innerRadius={25}
                  outerRadius={34}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {ringData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="font-mono text-[11px] font-bold text-[#EEF6FF]">
                {conf !== null ? `${conf.toFixed(1)}%` : 'N/A'}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[11px] font-semibold text-[#EEF6FF]">
              {conf !== null ? 'Calibrated Confidence' : 'Confidence Unvalidated'}
            </p>
            <p className="text-[10px] leading-relaxed text-[#91A9C1]">
              {investigation.validationNotice}
            </p>
            <p className="font-mono text-[10px] text-[#7AD6FF]">
              |z|={investigation.evidenceSummary.zPeak.toFixed(2)} ·{' '}
              {investigation.evidenceSummary.validSamples} samples ·{' '}
              {investigation.modelVersion}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8EA7C0]">
            Candidate Causes ({investigation.candidateCauses.length})
          </p>
          <ul className="max-h-32 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
            {investigation.candidateCauses.map((cause) => (
              <li
                key={cause.id}
                className="rounded-lg border border-[#153E63]/70 bg-[#040E1F]/65 px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#7AD6FF]">
                    {cause.subsystem}
                  </span>
                  <span className="font-mono text-[10px] text-amber-300">
                    {cause.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[#D8E7F6]">{cause.description}</p>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#EEF6FF]">
              Supporting Evidence
            </span>
            <button
              type="button"
              onClick={onViewDetails}
              className="text-[11px] font-medium text-[#7AD6FF] hover:underline"
            >
              View Details →
            </button>
          </div>
          <ul className="space-y-1 text-[11px] text-[#D8E7F6]">
            {(topCause?.evidenceRefs ?? []).slice(0, 3).map((ref, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{ref}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-[#153E63]/70 pt-3">
        <p className="text-[10px] text-[#8EA7C0]">
          Authorized human review is required before classifying a confirmed fault.
        </p>
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <button
            type="button"
            disabled={
              isUpdating ||
              investigation.classification === 'HUMAN_CONFIRMED_FAULT'
            }
            onClick={onConfirmFault}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1.5 font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {investigation.classification === 'HUMAN_CONFIRMED_FAULT'
                ? 'Fault Confirmed'
                : 'Confirm Fault'}
            </span>
          </button>
          <button
            type="button"
            disabled={isUpdating || Boolean(investigation.promotedAlertId)}
            onClick={onPromoteAlert}
            className="rounded-lg border border-[#13AAFF]/50 bg-[#082246] px-2.5 py-1.5 font-semibold text-[#7AD6FF] hover:bg-[#0C3163] disabled:opacity-50"
          >
            {investigation.promotedAlertId ? 'Alert Created' : 'Promote Alert'}
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={onMarkReview}
            className="rounded-lg border border-[#153E63] bg-[#040E1F] px-2 py-1 text-[10px] text-[#B7CCE0] hover:border-[#13AAFF]"
          >
            Mark Human Review
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={onMarkInsufficient}
            className="rounded-lg border border-[#153E63] bg-[#040E1F] px-2 py-1 text-[10px] text-amber-200 hover:border-amber-400"
          >
            Insufficient Evidence
          </button>
        </div>
      </div>
    </section>
  );
}
