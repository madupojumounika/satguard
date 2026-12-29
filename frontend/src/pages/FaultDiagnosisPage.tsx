import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  Play,
  Stethoscope,
  Target,
} from 'lucide-react';
import { DataClassificationBadge } from '../components/dashboard/DataClassificationBadge';
import { DiagnosisAnalysisPanel } from '../components/fault/DiagnosisAnalysisPanel';
import { FaultTwinViewportPanel } from '../components/fault/FaultTwinViewportPanel';
import { InvestigationWorkspaceTabs } from '../components/fault/InvestigationWorkspaceTabs';
import { RecentAnomaliesPanel } from '../components/fault/RecentAnomaliesPanel';
import { SubsystemReportPanel } from '../components/fault/SubsystemReportPanel';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { digitalTwinService } from '../services/digitalTwinService';
import { faultApi } from '../services/faultApi';
import { missionService } from '../services/missionService';
import { telemetryApi } from '../services/telemetryApi';
import type { DetectedAnomalyEvent } from '../types/anomaly';
import type { ComponentHealthDetail, SpacecraftModelSummary } from '../types/digitalTwin';
import type {
  FaultEvidenceBundle,
  FaultInvestigationRecord,
  FaultReportPayload,
  InvestigationWorkflowStatus,
} from '../types/faultDiagnosis';
import type { MissionAlert } from '../types/mission';
import type {
  TelemetryDatasetDefinition,
  TelemetryRangeKey,
} from '../types/telemetry';

export function FaultDiagnosisPage() {
  const [searchParams] = useSearchParams();
  const initialDataset = searchParams.get('datasetId');
  const initialEventId = searchParams.get('eventId') || searchParams.get('anomalyId');
  const workspaceRef = useRef<HTMLDivElement>(null);

  const [datasets, setDatasets] = useState<TelemetryDatasetDefinition[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    initialDataset || 'opssat-ad-15108715'
  );
  const [range, setRange] = useState<TelemetryRangeKey>('24h');

  const [anomalies, setAnomalies] = useState<DetectedAnomalyEvent[]>([]);
  const [selectedAnomalyId, setSelectedAnomalyId] = useState<string | null>(
    initialEventId
  );
  const [investigation, setInvestigation] =
    useState<FaultInvestigationRecord | null>(null);
  const [evidence, setEvidence] = useState<FaultEvidenceBundle | null>(null);

  const [twinModel, setTwinModel] = useState<SpacecraftModelSummary | null>(null);
  const [twinComponents, setTwinComponents] = useState<ComponentHealthDetail[]>([]);
  const [alerts, setAlerts] = useState<MissionAlert[]>([]);

  const [report, setReport] = useState<FaultReportPayload | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [dsRes, modelsRes, twinStateRes, overviewRes] = await Promise.all([
          telemetryApi.getDatasets(),
          digitalTwinService.getModels().catch(() => ({ models: [] })),
          digitalTwinService
            .getState({
              modelId: 'illustrative-leo-bus',
              scenario: 'no-telemetry',
              range: '60m',
            })
            .catch(() => null),
          missionService.getOverview().catch(() => null),
        ]);
        setDatasets(dsRes.datasets);
        if (modelsRes.models.length > 0) {
          setTwinModel(modelsRes.models[0]);
        }
        if (twinStateRes?.components) {
          setTwinComponents(twinStateRes.components);
        }
        if (overviewRes?.alerts?.alerts) {
          setAlerts(overviewRes.alerts.alerts);
        }
        if (
          initialDataset &&
          dsRes.datasets.some((d: TelemetryDatasetDefinition) => d.datasetId === initialDataset)
        ) {
          setSelectedDatasetId(initialDataset);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load fault diagnosis context.'
        );
      }
    })();
  }, [initialDataset]);

  const runInvestigation = useCallback(
    async (datasetId: string, timeRange: TelemetryRangeKey, targetAnomalyId?: string | null) => {
      setAnalyzing(true);
      setErrorMsg(null);
      setBannerMsg(null);
      setWarningMsg(null);
      try {
        const res = await faultApi.analyzeAnomaly({
          datasetId,
          range: timeRange,
          anomalyId: targetAnomalyId || undefined,
        });
        setAnomalies(res.availableAnomalies);
        setInvestigation(res.investigation);
        setWarningMsg(res.warningMessage);

        if (res.investigation) {
          setSelectedAnomalyId(res.investigation.anomalyId);
          const ev = await faultApi
            .getEvidence(res.investigation.anomalyId, datasetId, timeRange)
            .catch(() => null);
          setEvidence(ev);
        } else {
          setSelectedAnomalyId(null);
          setEvidence(null);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Fault diagnosis execution failed.'
        );
      } finally {
        setLoading(false);
        setAnalyzing(false);
      }
    },
    []
  );

  useEffect(() => {
    void runInvestigation(selectedDatasetId, range, initialEventId);
  }, [selectedDatasetId, range, initialEventId, runInvestigation]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.datasetId === selectedDatasetId),
    [datasets, selectedDatasetId]
  );

  const handleSelectAnomaly = (anomalyId: string) => {
    setSelectedAnomalyId(anomalyId);
    void runInvestigation(selectedDatasetId, range, anomalyId);
  };

  const handleConfirmFault = async () => {
    if (!investigation) return;
    setUpdating(true);
    try {
      const res = await faultApi.updateInvestigation(investigation.investigationId, {
        confirmFault: true,
      });
      setInvestigation(res.investigation);
      setBannerMsg('Authorized human confirmation recorded (HUMAN_CONFIRMED_FAULT).');
    } finally {
      setUpdating(false);
    }
  };

  const handleUpdateClassification = async (
    workflowStatus: InvestigationWorkflowStatus,
    classification: 'HUMAN_REVIEW_REQUIRED' | 'INSUFFICIENT_EVIDENCE'
  ) => {
    if (!investigation) return;
    setUpdating(true);
    try {
      const res = await faultApi.updateInvestigation(investigation.investigationId, {
        workflowStatus,
        classification,
      });
      setInvestigation(res.investigation);
      setBannerMsg(`Updated investigation state to ${workflowStatus}.`);
    } finally {
      setUpdating(false);
    }
  };

  const handlePromoteAlert = async () => {
    if (!investigation) return;
    setUpdating(true);
    try {
      const res = await faultApi.promoteAlert(investigation.investigationId);
      setInvestigation(res.investigation);
      setBannerMsg(
        res.duplicate
          ? 'Linked existing Alert Center entry (duplicate prevented).'
          : 'Escalated anomaly investigation to Alert Center.'
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleAddNote = async (payload: {
    note: string;
    alternativeExplanation: string;
    evidenceReviewed: boolean;
    decision: InvestigationWorkflowStatus;
  }) => {
    if (!investigation) return;
    const res = await faultApi.addNote({
      investigationId: investigation.investigationId,
      ...payload,
    });
    setInvestigation(res.investigation);
    setBannerMsg('Investigation note persisted to audit trail.');
  };

  const handleEditNote = async (
    noteId: string,
    payload: {
      note: string;
      alternativeExplanation: string;
      evidenceReviewed: boolean;
    }
  ) => {
    if (!investigation) return;
    const res = await faultApi.editNote(noteId, {
      investigationId: investigation.investigationId,
      ...payload,
    });
    setInvestigation(res.investigation);
    setBannerMsg('Investigation note updated cleanly.');
  };

  const handleGenerateReport = async () => {
    if (!investigation) return;
    setGeneratingReport(true);
    try {
      const rep = await faultApi.generateJsonReport(investigation.investigationId);
      setReport(rep);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!investigation) return;
    await faultApi.downloadCsvReport(investigation.investigationId);
  };

  return (
    <DashboardLayout
      searchQuery=""
      onSearchChange={() => undefined}
      connectionStatus={errorMsg ? 'error' : loading ? 'loading' : 'connected'}
      lastUpdated={investigation?.updatedAt ?? null}
      alerts={alerts}
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#184B7A]/60 bg-[#020814] p-4 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-bottom bg-no-repeat opacity-80"
          style={{ backgroundImage: 'url(/telemetry-earth-bg.jpg)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020917]/84 via-[#020917]/60 to-[#020917]/80"
        />

        <div className="relative z-10 space-y-4">
          <header className="flex flex-col gap-3 rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 px-4 py-3 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#13AAFF]/50 bg-[#072449]/80 text-[#13AAFF]">
                <Stethoscope className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-lg font-bold tracking-tight text-[#EEF6FF]">
                    Fault Diagnosis
                  </h1>
                  <DataClassificationBadge
                    classification={
                      investigation?.datasetClassification ??
                      activeDataset?.classification ??
                      'UNAVAILABLE_DATA'
                    }
                  />
                  {investigation && (
                    <span className="rounded-md border border-[#1D5486] bg-[#040E1F]/80 px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
                      {investigation.engineLabel}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#91A9C1]">
                  Investigate telemetry anomalies and evaluate potential spacecraft subsystem faults.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select Dataset"
                value={selectedDatasetId}
                onChange={(e) => setSelectedDatasetId(e.target.value)}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                {datasets.map((ds) => (
                  <option key={ds.datasetId} value={ds.datasetId}>
                    {ds.shortName}
                    {ds.availability === 'schema_only' ? ' (Not Downloaded)' : ''}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Anomaly"
                value={selectedAnomalyId ?? ''}
                onChange={(e) => handleSelectAnomaly(e.target.value)}
                disabled={anomalies.length === 0}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 font-mono text-xs text-[#EEF6FF] outline-none focus:border-[#13AAFF] disabled:opacity-50"
              >
                {anomalies.length === 0 ? (
                  <option value="">No Anomalies</option>
                ) : (
                  anomalies.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} ({a.channelId} · {a.severity})
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Investigation Time Range"
                value={range}
                onChange={(e) => setRange(e.target.value as TelemetryRangeKey)}
                className="rounded-xl border border-[#153E63] bg-[#040E1F]/90 px-3 py-1.5 text-xs font-medium text-[#EEF6FF] outline-none focus:border-[#13AAFF]"
              >
                <option value="1h">Last 1 Hour</option>
                <option value="6h">Last 6 Hours</option>
                <option value="12h">Last 12 Hours</option>
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
              </select>

              <button
                type="button"
                disabled={analyzing || activeDataset?.availability === 'schema_only'}
                onClick={() =>
                  void runInvestigation(selectedDatasetId, range, selectedAnomalyId)
                }
                className="sg-primary-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-[#EEF6FF] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{analyzing ? 'Analyzing...' : 'Start Investigation'}</span>
              </button>
            </div>
          </header>

          {activeDataset?.isDemoMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs text-amber-100 backdrop-blur-md">
              <span>
                <strong>SIMULATED_INVESTIGATION:</strong> Investigating synthetic benchmark telemetry curves (not physical spacecraft hardware).
              </span>
              <button
                type="button"
                onClick={() => setSelectedDatasetId('opssat-ad-15108715')}
                className="rounded-lg border border-[#13AAFF]/50 bg-[#07264D] px-2.5 py-1 text-[11px] font-semibold text-[#EEF6FF]"
              >
                Switch to OPS-SAT
              </button>
            </div>
          )}

          {warningMsg && !activeDataset?.isDemoMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs text-amber-100 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>{warningMsg}</span>
              </div>
              <Link
                to={`/telemetry-intelligence?datasetId=${encodeURIComponent(selectedDatasetId)}`}
                className="sg-primary-btn rounded-lg px-3 py-1 text-[11px] font-semibold text-[#EEF6FF]"
              >
                Download Dataset
              </Link>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-4 py-2 text-xs text-rose-100">
              {errorMsg}
            </div>
          )}

          {bannerMsg && !errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <span>{bannerMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-center justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#13AAFF]/40 bg-[#07264D] text-[#13AAFF]">
                  <Box className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Selected Anomaly</p>
                  <p className="font-mono text-sm font-bold text-[#EEF6FF]">
                    {investigation?.anomalyId ?? 'None'}
                  </p>
                </div>
              </div>
              {investigation && (
                <span className="rounded-md bg-rose-600/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {investigation.severity}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Affected Channels</p>
                  <p className="font-display text-lg font-bold text-[#EEF6FF]">
                    {investigation?.affectedChannels.length ?? 0}
                  </p>
                </div>
              </div>
              <span className="truncate font-mono text-[11px] text-[#7AD6FF]">
                {investigation?.primaryChannelId ?? '—'}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
                  <Target className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Diagnosis Confidence</p>
                  <p className="font-display text-sm font-bold text-[#EEF6FF]">
                    {investigation?.confidencePct !== null &&
                    investigation?.confidencePct !== undefined
                      ? `${investigation.confidencePct.toFixed(1)}%`
                      : 'Unvalidated'}
                  </p>
                </div>
              </div>
              <span className="text-right text-[10px] text-[#91A9C1]">
                {investigation
                  ? `${investigation.candidateCauses.length} candidate(s)`
                  : 'No evidence'}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[#184B7A]/70 bg-[#051026]/65 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] text-[#91A9C1]">Investigation Status</p>
                  <p className="font-display text-sm font-bold text-amber-300">
                    {investigation?.workflowStatus ?? 'Awaiting Data'}
                  </p>
                </div>
              </div>
              <span className="font-mono text-[10px] text-[#8EA7C0]">
                {investigation ? `${investigation.durationMs} ms` : '—'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-3">
              <RecentAnomaliesPanel
                anomalies={anomalies}
                selectedAnomalyId={selectedAnomalyId}
                onSelectAnomaly={handleSelectAnomaly}
              />
            </div>

            <div className="xl:col-span-6">
              <FaultTwinViewportPanel
                model={twinModel}
                components={twinComponents}
                relationship={investigation?.componentRelationship ?? null}
                anomalyId={investigation?.anomalyId ?? null}
                datasetId={selectedDatasetId}
              />
            </div>

            <div className="xl:col-span-3">
              <DiagnosisAnalysisPanel
                investigation={investigation}
                isUpdating={updating}
                onConfirmFault={() => void handleConfirmFault()}
                onMarkReview={() =>
                  void handleUpdateClassification(
                    'Human Review Required',
                    'HUMAN_REVIEW_REQUIRED'
                  )
                }
                onMarkInsufficient={() =>
                  void handleUpdateClassification(
                    'Insufficient Evidence',
                    'INSUFFICIENT_EVIDENCE'
                  )
                }
                onPromoteAlert={() => void handlePromoteAlert()}
                onViewDetails={() =>
                  workspaceRef.current?.scrollIntoView({ behavior: 'smooth' })
                }
              />
            </div>
          </div>

          <div ref={workspaceRef} className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <InvestigationWorkspaceTabs
                investigation={investigation}
                evidence={evidence}
                onSelectRelatedAnomaly={handleSelectAnomaly}
                onAddNote={handleAddNote}
                onEditNote={handleEditNote}
              />
            </div>

            <div className="xl:col-span-5">
              <SubsystemReportPanel
                investigation={investigation}
                report={report}
                generating={generatingReport}
                onGenerateReport={() => void handleGenerateReport()}
                onDownloadCsv={() => void handleDownloadCsv()}
                onCloseReport={() => setReport(null)}
              />
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
