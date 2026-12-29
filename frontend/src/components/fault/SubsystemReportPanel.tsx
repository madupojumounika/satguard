import { Download, FileCheck2, Printer, X } from 'lucide-react';
import type {
  FaultInvestigationRecord,
  FaultReportPayload,
} from '../../types/faultDiagnosis';

interface SubsystemReportPanelProps {
  investigation: FaultInvestigationRecord | null;
  report: FaultReportPayload | null;
  generating: boolean;
  onGenerateReport: () => void;
  onDownloadCsv: () => void;
  onCloseReport: () => void;
}

export function SubsystemReportPanel({
  investigation,
  report,
  generating,
  onGenerateReport,
  onDownloadCsv,
  onCloseReport,
}: SubsystemReportPanelProps) {
  const impacts = (investigation?.subsystemImpacts ?? []).slice(0, 4);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#EEF6FF]">
              Subsystem Impact
            </h2>
            <span className="font-mono text-[10px] text-[#8EA7C0]">
              Observed Anomaly Share
            </span>
          </div>

          {impacts.length === 0 ? (
            <p className="text-xs text-[#8EA7C0]">
              Run an investigation to populate verified subsystem evidence assessments.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {impacts.map((sub) => {
                const pct = sub.measuredSharePct;
                const barColor =
                  sub.state === 'Critical'
                    ? 'bg-rose-500'
                    : sub.state === 'Under Investigation' || sub.state === 'Warning'
                      ? 'bg-[#13AAFF]'
                      : sub.state === 'Healthy'
                        ? 'bg-emerald-500'
                        : 'bg-[#1C3B62]';
                return (
                  <div key={sub.subsystem}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="truncate font-medium text-[#D8E7F6]">
                        {sub.subsystem}
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[#7AD6FF]">
                        {pct !== null ? `${pct}%` : sub.state}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#040E1F]">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{
                          width: `${pct !== null ? Math.max(8, Math.min(100, pct)) : 100}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-4 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#13AAFF]/45 bg-[#082246] text-[#13AAFF]">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#EEF6FF]">
                Fault Diagnosis Report
              </h2>
              <p className="mt-1 text-[11px] leading-relaxed text-[#91A9C1]">
                Generate a 15-section engineering investigation report distinguishing verified telemetry evidence from AI hypotheses.
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!investigation || generating}
              onClick={onGenerateReport}
              className="sg-primary-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{generating ? 'Building...' : 'Generate Report'}</span>
            </button>
            <button
              type="button"
              disabled={!investigation}
              onClick={onDownloadCsv}
              className="rounded-xl border border-[#153E63] bg-[#040E1F] px-3 py-2 text-xs font-semibold text-[#7AD6FF] hover:border-[#13AAFF] disabled:opacity-50"
            >
              CSV
            </button>
          </div>
        </section>
      </div>

      {report && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#2468A2] bg-[#041026] text-[#EEF6FF] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#153E63] px-5 py-3.5">
              <div>
                <h3 className="font-display text-base font-bold">
                  SatGuard AI Engineering Fault Report ({report.reportId})
                </h3>
                <p className="font-mono text-[11px] text-[#8EA7C0]">
                  Generated: {report.generatedAt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#071D3D] px-2.5 py-1 text-xs font-semibold text-[#7AD6FF]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#153E63] bg-[#071D3D] px-2.5 py-1 text-xs font-semibold text-[#7AD6FF]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onCloseReport}
                  className="rounded-lg border border-[#153E63] p-1 text-[#91A9C1] hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-3 overflow-y-auto p-5 text-xs">
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">
                <strong>AI vs Human Attribution:</strong>{' '}
                {String(report.sections['10_diagnosisResult'].aiVsHuman)}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#153E63] bg-[#030B1A] p-3">
                  <p className="font-semibold text-[#7AD6FF]">
                    1–3. Investigation & Provenance
                  </p>
                  <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] text-[#D8E7F6]">
                    {JSON.stringify(
                      {
                        identification: report.sections['1_investigationIdentification'],
                        provenance: report.sections['2_datasetAndSourceProvenance'],
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
                <div className="rounded-xl border border-[#153E63] bg-[#030B1A] p-3">
                  <p className="font-semibold text-[#7AD6FF]">
                    4–6. Selected Anomaly & Methods
                  </p>
                  <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] text-[#D8E7F6]">
                    {JSON.stringify(
                      {
                        anomaly: report.sections['4_selectedAnomaly'],
                        detection: report.sections['6_detectionMethod'],
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>

              <div className="rounded-xl border border-[#153E63] bg-[#030B1A] p-3">
                <p className="font-semibold text-[#7AD6FF]">
                  7–9. Candidate Fault Hypotheses & Evidence
                </p>
                <div className="mt-2 space-y-2">
                  {report.sections['7_candidateFaultCauses'].map((c) => (
                    <div key={c.id} className="border-l-2 border-[#13AAFF] pl-2.5">
                      <p className="font-semibold text-[#EEF6FF]">
                        {c.subsystem} [{c.status}]
                      </p>
                      <p className="text-[#D8E7F6]">{c.description}</p>
                      <p className="text-[10px] text-amber-300">
                        Uncertainty: {c.uncertaintyNote}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#153E63] bg-[#030B1A] p-3">
                <p className="font-semibold text-[#7AD6FF]">
                  11–14. Confidence, Limitations & Recommendations
                </p>
                <p className="mt-1 text-[11px] text-[#D8E7F6]">
                  {String(report.sections['11_confidenceAndUncertainty'].methodology)}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#B7CCE0]">
                  {report.sections['12_dataLimitations'].map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                  {report.sections['13_engineeringRecommendations'].map((r, i) => (
                    <li key={`rec-${i}`} className="text-emerald-200">
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
