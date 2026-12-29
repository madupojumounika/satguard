import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import {
  getDetectionRunById,
  getLatestOrRunDetection,
  promoteEventToAlert,
  type AnomalyDetectionRun,
  type AnomalySeverity,
  type DetectedAnomalyEvent,
} from './anomalyDetectionService.js';
import { SPACECRAFT_MODELS, SUBSYSTEM_ORDER, type SubsystemCategory } from './digitalTwinService.js';
import type { DataClassification } from './orbitalService.js';
import {
  resolveDatasetRecordsForAnalysis,
  type TelemetryRangeKey,
} from './telemetryDatasetService.js';
import type { NormalizedTelemetryRecord, TelemetryChannelSchema } from './telemetryParsers.js';

export type DiagnosisConclusion =
  | 'POTENTIAL FAULT IDENTIFIED'
  | 'MULTIPLE POSSIBLE CAUSES'
  | 'INSUFFICIENT EVIDENCE'
  | 'NO FAULT INDICATION IN AVAILABLE DATA'
  | 'HUMAN REVIEW REQUIRED';

export type InvestigationClassification =
  | 'MODEL_SUGGESTED_CAUSE'
  | 'EVIDENCE_SUPPORTED_HYPOTHESIS'
  | 'INSUFFICIENT_EVIDENCE'
  | 'HUMAN_REVIEW_REQUIRED'
  | 'HUMAN_CONFIRMED_FAULT'
  | 'SIMULATED_INVESTIGATION';

export type InvestigationWorkflowStatus =
  | 'Open'
  | 'Investigating'
  | 'Human Review Required'
  | 'Resolved'
  | 'Insufficient Evidence';

export type SubsystemImpactState =
  | 'Healthy'
  | 'Warning'
  | 'Critical'
  | 'Unknown'
  | 'No Telemetry Available'
  | 'Under Investigation';

export interface CandidateCause {
  id: string;
  subsystem: string;
  description: string;
  supportingChannels: string[];
  evidenceRefs: string[];
  contradictoryEvidence: string[];
  alternativeExplanations: string[];
  confidencePct: number | null;
  uncertaintyNote: string;
  status: string;
}

export interface CorrelatedChannelFinding {
  channelId: string;
  channelName: string;
  subsystem: string;
  correlation: number;
}

export interface SubsystemImpactEntry {
  subsystem: SubsystemCategory;
  state: SubsystemImpactState;
  availableChannels: number;
  relatedAnomalyCount: number;
  evidenceSummary: string;
  measuredSharePct: number | null;
  shareFormula: string | null;
  assessedAt: string;
}

export interface EvidenceRecordItem {
  recordId: string;
  sourceRecordId: string;
  timestamp: string;
  channelId: string;
  channelName: string;
  subsystem: string;
  value: number | null;
  unit: string;
  qualityFlags: string[];
  anomalyLabel: string;
  anomalyDetail: string | null;
  baselineMean: number | null;
  zScore: number | null;
  isAnomalyPoint: boolean;
  rawRecord: Record<string, unknown>;
}

export interface InvestigatorNoteEntry {
  id: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  note: string;
  alternativeExplanation: string;
  evidenceReviewed: boolean;
  decision: InvestigationWorkflowStatus;
}

export interface InvestigationAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  details: string;
}

export interface FaultComponentRelationship {
  mapped: boolean;
  status: 'verified_mapping' | 'ai_inferred' | 'unknown_relationship';
  componentId: string | null;
  componentName: string | null;
  subsystem: string;
  modelId: string;
  modelName: string;
  isIllustrativeModel: boolean;
  relationshipSummary: string;
}

export interface FaultInvestigationRecord {
  investigationId: string;
  createdAt: string;
  updatedAt: string;
  datasetId: string;
  datasetName: string;
  datasetVersion: string;
  missionId: string;
  spacecraftId: string;
  sourceName: string;
  datasetClassification: DataClassification;
  isDemoMode: boolean;
  anomalyId: string;
  runId: string;
  anomalyTimestamp: string;
  severity: AnomalySeverity;
  detectionMethod: string;
  diagnosticMethod: string;
  modelVersion: string;
  engineLabel: string;
  pythonServiceReachable: boolean;
  range: TelemetryRangeKey;
  primaryChannelId: string;
  primaryChannelName: string;
  primaryUnit: string;
  affectedChannels: Array<{
    channelId: string;
    channelName: string;
    subsystem: string;
    unit: string;
    zScore: number;
    importancePct: number;
  }>;
  componentRelationship: FaultComponentRelationship;
  conclusion: DiagnosisConclusion;
  classification: InvestigationClassification;
  workflowStatus: InvestigationWorkflowStatus;
  hasValidatedFaultLabels: boolean;
  validationNotice: string;
  confidencePct: number | null;
  confidenceMethodology: string;
  candidateCauses: CandidateCause[];
  correlatedChannels: CorrelatedChannelFinding[];
  subsystemImpacts: SubsystemImpactEntry[];
  evidenceSummary: {
    validSamples: number;
    missingPct: number;
    zPeak: number;
    anomalyScore: number;
  };
  limitations: string[];
  humanConfirmedBy: string | null;
  humanConfirmedAt: string | null;
  promotedAlertId: string | null;
  notes: InvestigatorNoteEntry[];
  auditTrail: InvestigationAuditEntry[];
  durationMs: number;
}

export interface FaultEvidenceBundle {
  investigationId: string | null;
  anomalyId: string;
  datasetId: string;
  datasetClassification: DataClassification;
  channels: Array<{
    channelId: string;
    channelName: string;
    unit: string;
    subsystem: string;
    baselineMean: number | null;
    baselineStd: number | null;
  }>;
  records: EvidenceRecordItem[];
  relatedAnomalies: Array<{
    id: string;
    timestamp: string;
    channelId: string;
    channelName: string;
    severity: AnomalySeverity;
    anomalyScore: number;
    classification: string;
  }>;
  missingHandlingNote: string;
}

interface PersistedFaultStore {
  investigations: FaultInvestigationRecord[];
}

const MAX_INVESTIGATIONS = 30;
const STORE: PersistedFaultStore = { investigations: [] };
let storageRootOverride: string | null = null;
let loadedFromDisk = false;

export function setFaultStorageRootForTesting(dirPath: string | null): void {
  storageRootOverride = dirPath;
  loadedFromDisk = false;
  STORE.investigations = [];
}

function resolveStoreFilePath(): string {
  const root = storageRootOverride ?? path.resolve(process.cwd(), '.data');
  return path.join(root, 'fault-investigations.json');
}

async function ensureStoreLoaded(): Promise<void> {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    const raw = await fs.readFile(resolveStoreFilePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedFaultStore>;
    if (Array.isArray(parsed.investigations)) {
      STORE.investigations = parsed.investigations.slice(0, MAX_INVESTIGATIONS);
    }
  } catch {
    STORE.investigations = [];
  }
}

async function persistStore(): Promise<void> {
  try {
    const filePath = resolveStoreFilePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(
      filePath,
      JSON.stringify(
        { investigations: STORE.investigations.slice(0, MAX_INVESTIGATIONS) },
        null,
        2
      ),
      'utf8'
    );
  } catch {
    return;
  }
}

function resolveVerifiedTwinRelationship(
  channel: TelemetryChannelSchema | undefined,
  datasetId: string
): FaultComponentRelationship {
  const model = SPACECRAFT_MODELS[0];
  const empty: FaultComponentRelationship = {
    mapped: false,
    status: 'unknown_relationship',
    componentId: null,
    componentName: null,
    subsystem: channel?.subsystem ?? 'Unmapped',
    modelId: model.id,
    modelName: model.name,
    isIllustrativeModel: model.isIllustrative,
    relationshipSummary:
      'Channel mapping to spacecraft physical components could not be verified from available metadata.',
  };

  if (!channel) return empty;
  if (datasetId === 'esa-ad-12528696' || channel.channelId.startsWith('channel_')) {
    return {
      ...empty,
      relationshipSummary:
        'Channel IDs in ESA Benchmark Archive are anonymized; physical subsystem relationship is unverified so no 3D component is highlighted.',
    };
  }

  const chId = channel.channelId.toLowerCase();
  let matchedId: string | null = null;
  let relStatus: 'verified_mapping' | 'ai_inferred' = 'verified_mapping';
  let relSummary = '';

  if (chId.startsWith('cadc087')) {
    matchedId = 'adcs-wheels';
    relSummary =
      'OPS-SAT CADC0872-0874 magnetometer channels map directly to the Attitude Determination and Control subsystem on the illustrative LEO reference bus.';
  } else if (chId.startsWith('cadc088') || chId.startsWith('cadc089')) {
    matchedId = 'sensors-suite';
    relSummary =
      'OPS-SAT CADC0884-0894 coarse sun photodiode sensors map directly to the Optical & Sun Sensor Suite.';
  } else if (channel.subsystem === 'Electrical Power') {
    matchedId = chId.includes('bat') ? 'battery-pack' : 'pdu';
    relSummary = `Telemetry channel ${channel.channelName} maps directly to ${matchedId === 'battery-pack' ? 'Li-Ion Energy Storage Bank' : 'Power Distribution Unit'}.`;
  } else if (channel.subsystem === 'Thermal') {
    matchedId = 'tcs';
    relSummary = `Telemetry channel ${channel.channelName} maps to Thermal Control, MLI & Louver Radiators.`;
  } else if (channel.subsystem === 'Communication') {
    matchedId = 'comms-transponder';
    relSummary = `Telemetry channel ${channel.channelName} maps to X/S-Band RF Transponder Assembly.`;
  } else if (channel.subsystem === 'Attitude and Control') {
    matchedId = 'adcs-wheels';
    relStatus = 'ai_inferred';
    relSummary = `Channel ${channel.channelName} is inferred under Attitude Determination & Control schema.`;
  }

  if (!matchedId) return empty;
  const comp = model.components.find((c) => c.id === matchedId);
  if (!comp) return empty;

  return {
    mapped: true,
    status: relStatus,
    componentId: comp.id,
    componentName: comp.name,
    subsystem: comp.subsystem,
    modelId: model.id,
    modelName: model.name,
    isIllustrativeModel: model.isIllustrative,
    relationshipSummary: relSummary,
  };
}

function safePearson(
  xs: Array<number | null>,
  ys: Array<number | null>
): number | null {
  const paired: Array<[number, number]> = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (
      x !== null &&
      y !== null &&
      Number.isFinite(x) &&
      Number.isFinite(y)
    ) {
      paired.push([x, y]);
    }
  }
  if (paired.length < 4) return null;
  const meanX = paired.reduce((s, p) => s + p[0], 0) / paired.length;
  const meanY = paired.reduce((s, p) => s + p[1], 0) / paired.length;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (const [x, y] of paired) {
    const vx = x - meanX;
    const vy = y - meanY;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const denom = Math.sqrt(dx * dy);
  if (denom < 1e-12) return null;
  return Number((num / denom).toFixed(3));
}

interface EngineDiagnosisPayload {
  dataset_id: string;
  anomaly_id: string;
  primary_channel_id: string;
  primary_subsystem: string;
  is_demo_mode: boolean;
  is_anonymized: boolean;
  ground_truth_agreed: boolean;
  anomaly_score: number;
  z_peak: number;
  has_validated_fault_labels: boolean;
  channels: Array<{
    channel_id: string;
    channel_name: string;
    subsystem: string;
    unit: string;
    values: Array<number | null>;
    z_score_peak: number;
    importance_pct: number;
    missing_pct: number;
  }>;
}

interface EngineDiagnosisResponse {
  status: string;
  modelVersion: string;
  diagnosticMethod: string;
  conclusion: DiagnosisConclusion;
  investigationClassification: InvestigationClassification;
  hasValidatedFaultLabels: boolean;
  validationNotice: string;
  confidencePct: number | null;
  confidenceMethodology: string;
  candidateCauses: CandidateCause[];
  correlatedChannels: CorrelatedChannelFinding[];
  evidenceStats: {
    validSamples: number;
    missingPct: number;
    zPeak: number;
    anomalyScore: number;
  };
  limitations: string[];
  durationMs: number;
}

function runLocalDiagnosticFallback(
  payload: EngineDiagnosisPayload
): EngineDiagnosisResponse {
  const started = Date.now();
  const primaryCh =
    payload.channels.find((c) => c.channel_id === payload.primary_channel_id) ??
    payload.channels[0];

  const corrs: CorrelatedChannelFinding[] = [];
  if (primaryCh) {
    for (const other of payload.channels) {
      if (other.channel_id === primaryCh.channel_id) continue;
      const r = safePearson(primaryCh.values, other.values);
      if (r !== null) {
        corrs.push({
          channelId: other.channel_id,
          channelName: other.channel_name,
          subsystem: other.subsystem,
          correlation: r,
        });
      }
    }
    corrs.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  const validSamples = primaryCh
    ? primaryCh.values.filter((v) => v !== null).length
    : 0;
  const missingPct = primaryCh ? primaryCh.missing_pct : 100;
  const insufficient =
    payload.is_anonymized || !primaryCh || validSamples < 4 || missingPct > 75;

  const strongCorrs = corrs.filter((c) => Math.abs(c.correlation) >= 0.65);
  const evidenceBase: string[] = [];
  if (primaryCh) {
    evidenceBase.push(
      `${primaryCh.channel_name} (${primaryCh.channel_id}) reached |z|=${Math.abs(payload.z_peak).toFixed(2)} (${primaryCh.importance_pct.toFixed(1)}% attribution).`
    );
  }
  if (payload.ground_truth_agreed) {
    evidenceBase.push(
      'Dataset benchmark ground-truth labels independently flag this interval.'
    );
  }
  for (const c of strongCorrs.slice(0, 2)) {
    evidenceBase.push(
      `Co-variation with ${c.channelId} (r=${c.correlation.toFixed(2)}) inside observation window; co-variation alone does not prove causality.`
    );
  }

  const candidateCauses: CandidateCause[] = [];
  const chLower = payload.primary_channel_id.toLowerCase();
  if (payload.is_anonymized) {
    candidateCauses.push({
      id: 'cause-anonymized',
      subsystem: 'Onboard Telemetry (Anonymized)',
      description:
        'Statistical excursion on anonymized benchmark channel; physical fault isolation cannot be inferred without operator telemetry dictionary.',
      supportingChannels: [payload.primary_channel_id],
      evidenceRefs: evidenceBase.length > 0 ? evidenceBase : ['Anonymized excursion'],
      contradictoryEvidence: [
        'Channel IDs and physical units are anonymized for spacecraft operational security.',
      ],
      alternativeExplanations: ['Scheduled mode switch or nominal orbital transient.'],
      confidencePct: null,
      uncertaintyNote: '100% physical attribution uncertainty (anonymized schema).',
      status: 'Insufficient Evidence',
    });
  } else if (
    chLower.startsWith('cadc087') ||
    payload.primary_subsystem === 'Attitude and Control'
  ) {
    const corrAxes = strongCorrs
      .filter((c) => c.channelId.toLowerCase().startsWith('cadc087'))
      .map((c) => c.channelId);
    candidateCauses.push({
      id: 'cause-adcs-mag',
      subsystem: 'Attitude Determination and Control',
      description:
        'Magnetic torque actuation / geomagnetic dipole disturbance or ADCS magnetometer bias excursion.',
      supportingChannels: [payload.primary_channel_id, ...corrAxes],
      evidenceRefs: evidenceBase,
      contradictoryEvidence:
        corrAxes.length > 0
          ? []
          : ['Orthogonal magnetometer axes lacked strong co-variation (|r| < 0.65).'],
      alternativeExplanations: [
        'Planned attitude slew or momentum dump maneuver.',
        'Single-channel sampling spike.',
      ],
      confidencePct: null,
      uncertaintyNote:
        'Component-level fault labels absent in OPSSAT-AD; requires torque telemetry to isolate disturbance vs hardware.',
      status: 'Hypothesis — Unvalidated',
    });
    candidateCauses.push({
      id: 'cause-adcs-sensor',
      subsystem: 'Sensors',
      description: 'Magnetometer bias shift or transient EMI coupling.',
      supportingChannels: [payload.primary_channel_id],
      evidenceRefs: evidenceBase.slice(0, 1),
      contradictoryEvidence: [
        'Coarse sun photodiode channels should be verified before attributing to sensor degradation.',
      ],
      alternativeExplanations: ['Transient harness noise.'],
      confidencePct: null,
      uncertaintyNote: 'Alternative explanation remains plausible.',
      status: 'Alternative Explanation',
    });
  } else if (
    chLower.startsWith('cadc088') ||
    chLower.startsWith('cadc089') ||
    payload.primary_subsystem === 'Sensors'
  ) {
    candidateCauses.push({
      id: 'cause-sun-eclipse',
      subsystem: 'Sensors',
      description:
        'Optical illumination transition across coarse sun photodiodes (eclipse boundary or attitude rotation).',
      supportingChannels: [
        payload.primary_channel_id,
        ...strongCorrs.slice(0, 2).map((c) => c.channelId),
      ],
      evidenceRefs: evidenceBase,
      contradictoryEvidence: [
        'Ephemeris eclipse timing must verify whether solar illumination changed naturally.',
      ],
      alternativeExplanations: ['Nominal Earth albedo reflection or terminator transit.'],
      confidencePct: null,
      uncertaintyNote: 'Orbital geometry commonly shifts coarse sun sensor flux.',
      status: 'Hypothesis — Unvalidated',
    });
  } else if (payload.primary_subsystem === 'Thermal' || chLower.includes('temp')) {
    candidateCauses.push({
      id: 'cause-thermal',
      subsystem: 'Thermal Control System',
      description:
        'Thermal dissipation surge or radiator heat-rejection imbalance.',
      supportingChannels: [
        payload.primary_channel_id,
        ...strongCorrs.slice(0, 2).map((c) => c.channelId),
      ],
      evidenceRefs: evidenceBase,
      contradictoryEvidence: [
        'Verify payload power duty cycle before attributing to louver or heater fault.',
      ],
      alternativeExplanations: ['Extended solar illumination or peak RF transmit pass.'],
      confidencePct: null,
      uncertaintyNote: 'Thermal excursions require correlated bus load validation.',
      status: 'Hypothesis — Unvalidated',
    });
  } else if (
    payload.primary_subsystem === 'Electrical Power' ||
    chLower.includes('pwr') ||
    chLower.includes('bat') ||
    chLower.includes('volt')
  ) {
    candidateCauses.push({
      id: 'cause-eps',
      subsystem: chLower.includes('bat') ? 'Battery System' : 'Electrical Power System',
      description:
        'Bus load transient, voltage rail sag, or eclipse discharge excursion.',
      supportingChannels: [
        payload.primary_channel_id,
        ...strongCorrs.slice(0, 2).map((c) => c.channelId),
      ],
      evidenceRefs: evidenceBase,
      contradictoryEvidence: [
        'No discrete breaker trip or impedance telemetry flags exist in the dataset.',
      ],
      alternativeExplanations: ['Peak payload current draw at eclipse exit.'],
      confidencePct: null,
      uncertaintyNote: 'Hardware degradation cannot be confirmed from coarse curves alone.',
      status: 'Hypothesis — Unvalidated',
    });
  } else {
    candidateCauses.push({
      id: 'cause-comms',
      subsystem:
        payload.primary_subsystem === 'Communication'
          ? 'Communication System'
          : 'Onboard Computer',
      description:
        'Transient downlink SNR variation or subsystem telemetry excursion.',
      supportingChannels: [payload.primary_channel_id],
      evidenceRefs: evidenceBase,
      contradictoryEvidence: [
        'Requires ground-station elevation angle and frame-sync error logs.',
      ],
      alternativeExplanations: ['Low-elevation atmospheric fade.'],
      confidencePct: null,
      uncertaintyNote: 'Limited multi-subsystem telemetry prevents single-cause proof.',
      status: 'Hypothesis — Unvalidated',
    });
  }

  let conclusion: DiagnosisConclusion = 'HUMAN REVIEW REQUIRED';
  let invClass: InvestigationClassification = 'MODEL_SUGGESTED_CAUSE';

  if (insufficient) {
    conclusion = 'INSUFFICIENT EVIDENCE';
    invClass = payload.is_demo_mode ? 'SIMULATED_INVESTIGATION' : 'INSUFFICIENT_EVIDENCE';
  } else if (
    payload.z_peak < 1.8 &&
    payload.anomaly_score < 0.35 &&
    !payload.ground_truth_agreed
  ) {
    conclusion = 'NO FAULT INDICATION IN AVAILABLE DATA';
    invClass = payload.is_demo_mode ? 'SIMULATED_INVESTIGATION' : 'HUMAN_REVIEW_REQUIRED';
  } else if (candidateCauses.length > 1) {
    conclusion = 'MULTIPLE POSSIBLE CAUSES';
    invClass = payload.is_demo_mode
      ? 'SIMULATED_INVESTIGATION'
      : 'EVIDENCE_SUPPORTED_HYPOTHESIS';
  } else if (payload.is_demo_mode) {
    invClass = 'SIMULATED_INVESTIGATION';
  }

  const validationNotice = payload.has_validated_fault_labels
    ? 'Evaluated against labeled taxonomy.'
    : 'Fault classification is not validated for this dataset.';

  const limitations = [
    validationNotice,
    'Statistical anomaly excursions and channel co-variations identify behavioral hypotheses, never confirmed spacecraft hardware failures.',
  ];
  if (payload.is_demo_mode) {
    limitations.push(
      'SIMULATED_INVESTIGATION: Observations originate from SatGuard synthetic demonstration curves.'
    );
  }
  if (payload.is_anonymized) {
    limitations.push(
      'Channel IDs and physical units are anonymized; subsystem-to-3D mapping cannot be verified.'
    );
  }

  return {
    status: 'ok',
    modelVersion: 'satguard-node-diag-v1.0.0',
    diagnosticMethod: 'Rule-Based Evidence Checks + Window Correlation + Attribution Analysis',
    conclusion,
    investigationClassification: invClass,
    hasValidatedFaultLabels: payload.has_validated_fault_labels,
    validationNotice,
    confidencePct: null,
    confidenceMethodology:
      'Confidence percentage omitted: dataset lacks ground-truth physical fault classification labels to calibrate supervised probabilities.',
    candidateCauses,
    correlatedChannels: corrs.slice(0, 6),
    evidenceStats: {
      validSamples,
      missingPct: Number(missingPct.toFixed(2)),
      zPeak: Number(Math.abs(payload.z_peak).toFixed(3)),
      anomalyScore: Number(payload.anomaly_score.toFixed(4)),
    },
    limitations,
    durationMs: Math.max(1, Date.now() - started),
  };
}

async function invokeDiagnosisEngine(payload: EngineDiagnosisPayload): Promise<{
  response: EngineDiagnosisResponse;
  engineLabel: string;
  pythonServiceReachable: boolean;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${env.aiServiceUrl}/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = (await res.json()) as EngineDiagnosisResponse;
      return {
        response: json,
        engineLabel: 'Python FastAPI Diagnostic Engine',
        pythonServiceReachable: true,
      };
    }
  } catch {
  } finally {
    clearTimeout(timeout);
  }

  return {
    response: runLocalDiagnosticFallback(payload),
    engineLabel: 'Node Diagnostic Engine (ai-service offline)',
    pythonServiceReachable: false,
  };
}

function buildSubsystemImpacts(
  allChannels: TelemetryChannelSchema[],
  allEvents: DetectedAnomalyEvent[],
  selectedEvent: DetectedAnomalyEvent,
  rel: FaultComponentRelationship,
  assessedAt: string
): SubsystemImpactEntry[] {
  const mapSubName = (raw: string, chId: string): SubsystemCategory => {
    const id = chId.toLowerCase();
    if (raw === 'Attitude and Control') return 'Attitude Determination and Control';
    if (raw === 'Sensors') return 'Sensors';
    if (raw === 'Thermal') return 'Thermal Control System';
    if (raw === 'Communication') return 'Communication System';
    if (raw === 'Electrical Power') {
      return id.includes('bat') ? 'Battery System' : 'Electrical Power System';
    }
    return 'Onboard Computer';
  };

  const availBySub = new Map<SubsystemCategory, number>();
  for (const ch of allChannels) {
    if (!ch.available) continue;
    const cat = mapSubName(ch.subsystem, ch.channelId);
    availBySub.set(cat, (availBySub.get(cat) ?? 0) + 1);
  }

  const eventsBySub = new Map<SubsystemCategory, DetectedAnomalyEvent[]>();
  for (const ev of allEvents) {
    const cat = mapSubName(ev.subsystem, ev.channelId);
    const list = eventsBySub.get(cat) ?? [];
    list.push(ev);
    eventsBySub.set(cat, list);
  }

  const totalEvents = allEvents.length;
  const targetSub = mapSubName(selectedEvent.subsystem, selectedEvent.channelId);

  return SUBSYSTEM_ORDER.filter((sub) => sub !== 'Antenna Assembly').map((sub) => {
    const chCount = availBySub.get(sub) ?? 0;
    const subEvents = eventsBySub.get(sub) ?? [];
    if (chCount === 0) {
      return {
        subsystem: sub,
        state: 'No Telemetry Available',
        availableChannels: 0,
        relatedAnomalyCount: 0,
        evidenceSummary: 'No telemetry channels verified for this subsystem in selected dataset.',
        measuredSharePct: null,
        shareFormula: null,
        assessedAt,
      };
    }

    const hasCrit = subEvents.some((e) => e.severity === 'Critical');
    const hasWarn = subEvents.length > 0;
    const isTarget = sub === targetSub || (rel.mapped && rel.subsystem === sub);
    const state: SubsystemImpactState = hasCrit
      ? 'Critical'
      : isTarget
        ? 'Under Investigation'
        : hasWarn
          ? 'Warning'
          : 'Healthy';

    const sharePct =
      totalEvents > 0
        ? Number(((subEvents.length / totalEvents) * 100).toFixed(1))
        : 0;

    return {
      subsystem: sub,
      state,
      availableChannels: chCount,
      relatedAnomalyCount: subEvents.length,
      evidenceSummary:
        subEvents.length > 0
          ? `${subEvents.length} flagged event(s) across ${chCount} active channel(s).`
          : `All ${chCount} active channel(s) remained within detection bounds.`,
      measuredSharePct: sharePct,
      shareFormula: 'Detected events in subsystem / total detected events in window × 100',
      assessedAt,
    };
  });
}

async function resolveTargetRunAndEvent(input: {
  datasetId?: string;
  runId?: string;
  anomalyId?: string;
  range?: TelemetryRangeKey;
}): Promise<{
  run: AnomalyDetectionRun;
  event: DetectedAnomalyEvent | null;
}> {
  const run = input.runId
    ? (await getDetectionRunById(input.runId)) ??
      (await getLatestOrRunDetection({
        datasetId: input.datasetId,
        range: input.range ?? '24h',
      }))
    : await getLatestOrRunDetection({
        datasetId: input.datasetId,
        range: input.range ?? '24h',
      });

  const event =
    (input.anomalyId ? run.events.find((e) => e.id === input.anomalyId) : null) ??
    run.events[0] ??
    null;

  return { run, event };
}

export async function analyzeFaultInvestigation(input: {
  datasetId?: string;
  runId?: string;
  anomalyId?: string;
  range?: TelemetryRangeKey;
  actor?: string;
}): Promise<{
  investigation: FaultInvestigationRecord | null;
  availableAnomalies: DetectedAnomalyEvent[];
  datasetId: string;
  datasetName: string;
  datasetClassification: DataClassification;
  warningMessage: string | null;
}> {
  await ensureStoreLoaded();

  const { run, event } = await resolveTargetRunAndEvent(input);
  if (!event) {
    return {
      investigation: null,
      availableAnomalies: run.events,
      datasetId: run.datasetId,
      datasetName: run.datasetName,
      datasetClassification: run.datasetClassification,
      warningMessage:
        run.warningMessage ??
        'No flagged anomalies exist in the current dataset/window to investigate.',
    };
  }

  const resolvedTelemetry = await resolveDatasetRecordsForAnalysis({
    datasetId: run.datasetId,
    channels: run.selectedChannels,
    range: run.range,
  });

  const chMap = new Map<string, TelemetryChannelSchema>(
    resolvedTelemetry.channels.map((c) => [c.channelId, c])
  );
  const primaryChSchema = chMap.get(event.channelId);
  const rel = resolveVerifiedTwinRelationship(primaryChSchema, run.datasetId);

  const anomalyMs = Date.parse(event.timestamp);
  const halfWindowMs = 30 * 60 * 1000;
  const windowRecords = resolvedTelemetry.records.filter((r) => {
    const t = Date.parse(r.timestamp);
    return t >= anomalyMs - halfWindowMs && t <= anomalyMs + halfWindowMs;
  });

  const diagChannelsPayload = run.selectedChannels.map((chId) => {
    const schema = chMap.get(chId);
    const chRecs = (windowRecords.length > 0 ? windowRecords : resolvedTelemetry.records)
      .filter((r) => r.channelId === chId)
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    const missingCount = chRecs.filter((r) => r.value === null).length;
    const contrib = event.featureContributions.find((c) => c.channelId === chId);
    return {
      channel_id: chId,
      channel_name: schema?.channelName ?? chId,
      subsystem: schema?.subsystem ?? 'Other',
      unit: schema?.unit ?? '',
      values: chRecs.slice(-60).map((r) => r.value),
      z_score_peak: contrib?.zScore ?? 0,
      importance_pct: contrib?.importancePct ?? 0,
      missing_pct:
        chRecs.length > 0 ? Number(((missingCount / chRecs.length) * 100).toFixed(2)) : 0,
    };
  });

  const isAnonymized =
    run.datasetId === 'esa-ad-12528696' || event.channelId.startsWith('channel_');

  const exec = await invokeDiagnosisEngine({
    dataset_id: run.datasetId,
    anomaly_id: event.id,
    primary_channel_id: event.channelId,
    primary_subsystem: event.subsystem,
    is_demo_mode: run.isDemoMode,
    is_anonymized: isAnonymized,
    ground_truth_agreed: event.groundTruthAgreed,
    anomaly_score: event.anomalyScore,
    z_peak: event.zPeak,
    has_validated_fault_labels: false,
    channels: diagChannelsPayload,
  });

  const now = new Date().toISOString();
  const subsystemImpacts = buildSubsystemImpacts(
    resolvedTelemetry.channels,
    run.events,
    event,
    rel,
    now
  );

  const actor = input.actor || 'System Analyst';
  const investigationId = `inv-${run.runId.slice(-6)}-${event.id.slice(-3)}-${Date.now().toString(36)}`;

  const workflowStatus: InvestigationWorkflowStatus =
    exec.response.conclusion === 'INSUFFICIENT EVIDENCE'
      ? 'Insufficient Evidence'
      : 'Investigating';

  const record: FaultInvestigationRecord = {
    investigationId,
    createdAt: now,
    updatedAt: now,
    datasetId: run.datasetId,
    datasetName: run.datasetName,
    datasetVersion: resolvedTelemetry.definition.version,
    missionId: run.missionId,
    spacecraftId: run.spacecraftId,
    sourceName: resolvedTelemetry.definition.sourceName,
    datasetClassification: run.datasetClassification,
    isDemoMode: run.isDemoMode,
    anomalyId: event.id,
    runId: run.runId,
    anomalyTimestamp: event.timestamp,
    severity: event.severity,
    detectionMethod: `${run.parameters.model} (${run.engineInfo.engineLabel})`,
    diagnosticMethod: exec.response.diagnosticMethod,
    modelVersion: exec.response.modelVersion,
    engineLabel: exec.engineLabel,
    pythonServiceReachable: exec.pythonServiceReachable,
    range: run.range,
    primaryChannelId: event.channelId,
    primaryChannelName: event.channelName,
    primaryUnit: event.unit,
    affectedChannels: event.featureContributions.slice(0, 6).map((c) => {
      const schema = chMap.get(c.channelId);
      return {
        channelId: c.channelId,
        channelName: c.channelName,
        subsystem: schema?.subsystem ?? 'Other',
        unit: schema?.unit ?? '',
        zScore: c.zScore,
        importancePct: c.importancePct,
      };
    }),
    componentRelationship: rel,
    conclusion: exec.response.conclusion,
    classification: exec.response.investigationClassification,
    workflowStatus,
    hasValidatedFaultLabels: exec.response.hasValidatedFaultLabels,
    validationNotice: exec.response.validationNotice,
    confidencePct: exec.response.confidencePct,
    confidenceMethodology: exec.response.confidenceMethodology,
    candidateCauses: exec.response.candidateCauses,
    correlatedChannels: exec.response.correlatedChannels,
    subsystemImpacts,
    evidenceSummary: exec.response.evidenceStats,
    limitations: exec.response.limitations,
    humanConfirmedBy: null,
    humanConfirmedAt: null,
    promotedAlertId: event.promotedAlertId,
    notes: [],
    auditTrail: [
      {
        id: `aud-${Date.now()}`,
        timestamp: now,
        actor,
        action: 'INVESTIGATION_CREATED',
        details: `Evaluated anomaly ${event.id} (${event.channelId}) via ${exec.engineLabel}; conclusion=${exec.response.conclusion}.`,
      },
    ],
    durationMs: exec.response.durationMs,
  };

  STORE.investigations.unshift(record);
  if (STORE.investigations.length > MAX_INVESTIGATIONS) {
    STORE.investigations = STORE.investigations.slice(0, MAX_INVESTIGATIONS);
  }
  await persistStore();

  return {
    investigation: record,
    availableAnomalies: run.events,
    datasetId: run.datasetId,
    datasetName: run.datasetName,
    datasetClassification: run.datasetClassification,
    warningMessage: run.warningMessage,
  };
}

export async function listFaultInvestigations(datasetId?: string) {
  await ensureStoreLoaded();
  return datasetId
    ? STORE.investigations.filter((i) => i.datasetId === datasetId)
    : STORE.investigations;
}

export async function getFaultInvestigationById(
  id: string
): Promise<FaultInvestigationRecord | null> {
  await ensureStoreLoaded();
  return STORE.investigations.find((i) => i.investigationId === id) ?? null;
}

export async function getAnomalyContext(
  anomalyId: string,
  datasetId?: string
): Promise<{
  run: AnomalyDetectionRun;
  event: DetectedAnomalyEvent | null;
}> {
  const run = await getLatestOrRunDetection({ datasetId });
  const event = run.events.find((e) => e.id === anomalyId) ?? null;
  return { run, event };
}

export async function getFaultEvidenceBundle(options: {
  anomalyId: string;
  datasetId?: string;
  range?: TelemetryRangeKey;
}): Promise<FaultEvidenceBundle | null> {
  await ensureStoreLoaded();
  const run = await getLatestOrRunDetection({
    datasetId: options.datasetId,
    range: options.range ?? '24h',
  });
  const event = run.events.find((e) => e.id === options.anomalyId) ?? run.events[0];
  if (!event) return null;

  const resolved = await resolveDatasetRecordsForAnalysis({
    datasetId: run.datasetId,
    channels: run.selectedChannels,
    range: run.range,
  });

  const chMap = new Map<string, TelemetryChannelSchema>(
    resolved.channels.map((c) => [c.channelId, c])
  );

  const anomalyMs = Date.parse(event.timestamp);
  const windowMs = 45 * 60 * 1000;
  let windowRecs = resolved.records.filter((r) => {
    const t = Date.parse(r.timestamp);
    return t >= anomalyMs - windowMs && t <= anomalyMs + windowMs;
  });
  if (windowRecs.length < 6) {
    windowRecs = resolved.records.slice(-160);
  }

  const statsByCh = new Map<string, { mean: number | null; std: number | null }>();
  const channelIds = Array.from(
    new Set([event.channelId, ...run.selectedChannels])
  ).filter((c) => chMap.has(c));

  for (const chId of channelIds) {
    const vals = resolved.records
      .filter(
        (r): r is NormalizedTelemetryRecord & { value: number } =>
          r.channelId === chId && r.value !== null
      )
      .map((r) => r.value);
    if (vals.length === 0) {
      statsByCh.set(chId, { mean: null, std: null });
      continue;
    }
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const variance =
      vals.length > 1
        ? vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length
        : 0;
    statsByCh.set(chId, {
      mean: Number(mean.toFixed(6)),
      std: Number(Math.sqrt(variance).toFixed(6)),
    });
  }

  const startBound = Date.parse(event.timestamp) - 60_000;
  const endBound = Date.parse(event.endTimestamp) + 60_000;

  const evidenceRecords: EvidenceRecordItem[] = windowRecs
    .slice(0, 180)
    .map((r) => {
      const st = statsByCh.get(r.channelId);
      const z =
        r.value !== null && st?.mean !== null && st?.mean !== undefined && st.std && st.std > 1e-12
          ? Number(((r.value - st.mean) / st.std).toFixed(3))
          : null;
      const ms = Date.parse(r.timestamp);
      return {
        recordId: r.id,
        sourceRecordId: r.sourceRecordId,
        timestamp: r.timestamp,
        channelId: r.channelId,
        channelName: r.channelName,
        subsystem: r.subsystem,
        value: r.value,
        unit: r.unit,
        qualityFlags: r.qualityFlags,
        anomalyLabel: r.anomalyLabel,
        anomalyDetail: r.anomalyDetail,
        baselineMean: st?.mean ?? null,
        zScore: z,
        isAnomalyPoint:
          r.channelId === event.channelId && ms >= startBound && ms <= endBound,
        rawRecord: r.rawRecord,
      };
    });

  const relatedAnomalies = run.events
    .filter((e) => e.id !== event.id)
    .slice(0, 8)
    .map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      channelId: e.channelId,
      channelName: e.channelName,
      severity: e.severity,
      anomalyScore: e.anomalyScore,
      classification: e.classification,
    }));

  const linkedInv = STORE.investigations.find(
    (i) => i.anomalyId === event.id && i.datasetId === run.datasetId
  );

  return {
    investigationId: linkedInv?.investigationId ?? null,
    anomalyId: event.id,
    datasetId: run.datasetId,
    datasetClassification: run.datasetClassification,
    channels: channelIds.map((chId) => {
      const s = chMap.get(chId)!;
      const st = statsByCh.get(chId);
      return {
        channelId: s.channelId,
        channelName: s.channelName,
        unit: s.unit,
        subsystem: s.subsystem,
        baselineMean: st?.mean ?? null,
        baselineStd: st?.std ?? null,
      };
    }),
    records: evidenceRecords,
    relatedAnomalies,
    missingHandlingNote:
      'Original telemetry readings and null gaps are preserved verbatim without interpolation.',
  };
}

export async function updateFaultInvestigation(options: {
  investigationId: string;
  actor: string;
  workflowStatus?: InvestigationWorkflowStatus;
  classification?: InvestigationClassification;
  conclusion?: DiagnosisConclusion;
  confirmFault?: boolean;
}): Promise<FaultInvestigationRecord | null> {
  await ensureStoreLoaded();
  const inv = STORE.investigations.find(
    (i) => i.investigationId === options.investigationId
  );
  if (!inv) return null;

  const now = new Date().toISOString();
  if (options.confirmFault) {
    inv.classification = 'HUMAN_CONFIRMED_FAULT';
    inv.conclusion = 'POTENTIAL FAULT IDENTIFIED';
    inv.workflowStatus = 'Resolved';
    inv.humanConfirmedBy = options.actor;
    inv.humanConfirmedAt = now;
    inv.auditTrail.unshift({
      id: `aud-${Date.now()}`,
      timestamp: now,
      actor: options.actor,
      action: 'HUMAN_CONFIRMED_FAULT',
      details: `Authorized engineer ${options.actor} explicitly confirmed fault classification.`,
    });
  } else {
    if (options.workflowStatus) inv.workflowStatus = options.workflowStatus;
    if (options.classification && options.classification !== 'HUMAN_CONFIRMED_FAULT') {
      inv.classification = options.classification;
    }
    if (options.conclusion) inv.conclusion = options.conclusion;
    inv.auditTrail.unshift({
      id: `aud-${Date.now()}`,
      timestamp: now,
      actor: options.actor,
      action: 'STATUS_UPDATED',
      details: `Workflow=${inv.workflowStatus}, Classification=${inv.classification}.`,
    });
  }

  inv.updatedAt = now;
  await persistStore();
  return inv;
}

export async function addFaultNote(options: {
  investigationId: string;
  actor: string;
  note: string;
  alternativeExplanation?: string;
  evidenceReviewed?: boolean;
  decision?: InvestigationWorkflowStatus;
}): Promise<FaultInvestigationRecord | null> {
  await ensureStoreLoaded();
  const inv = STORE.investigations.find(
    (i) => i.investigationId === options.investigationId
  );
  if (!inv) return null;

  const now = new Date().toISOString();
  const entry: InvestigatorNoteEntry = {
    id: `fnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: options.actor,
    createdAt: now,
    updatedAt: now,
    note: options.note.trim(),
    alternativeExplanation: (options.alternativeExplanation ?? '').trim(),
    evidenceReviewed: Boolean(options.evidenceReviewed),
    decision: options.decision ?? inv.workflowStatus,
  };
  inv.notes.unshift(entry);
  if (options.decision) inv.workflowStatus = options.decision;
  inv.updatedAt = now;
  inv.auditTrail.unshift({
    id: `aud-${Date.now()}`,
    timestamp: now,
    actor: options.actor,
    action: 'NOTE_ADDED',
    details: `Recorded investigation note (${entry.decision}).`,
  });
  await persistStore();
  return inv;
}

export async function editFaultNote(options: {
  investigationId: string;
  noteId: string;
  actor: string;
  note: string;
  alternativeExplanation?: string;
  evidenceReviewed?: boolean;
}): Promise<FaultInvestigationRecord | null> {
  await ensureStoreLoaded();
  const inv = STORE.investigations.find(
    (i) => i.investigationId === options.investigationId
  );
  if (!inv) return null;
  const noteEntry = inv.notes.find((n) => n.id === options.noteId);
  if (!noteEntry) return null;

  const now = new Date().toISOString();
  noteEntry.note = options.note.trim();
  if (options.alternativeExplanation !== undefined) {
    noteEntry.alternativeExplanation = options.alternativeExplanation.trim();
  }
  if (options.evidenceReviewed !== undefined) {
    noteEntry.evidenceReviewed = options.evidenceReviewed;
  }
  noteEntry.updatedAt = now;
  inv.updatedAt = now;
  inv.auditTrail.unshift({
    id: `aud-${Date.now()}`,
    timestamp: now,
    actor: options.actor,
    action: 'NOTE_EDITED',
    details: `Edited investigation note ${noteEntry.id}.`,
  });
  await persistStore();
  return inv;
}

export async function promoteInvestigationToAlert(options: {
  investigationId: string;
  actor: string;
}) {
  await ensureStoreLoaded();
  const inv = STORE.investigations.find(
    (i) => i.investigationId === options.investigationId
  );
  if (!inv) return null;

  const result = await promoteEventToAlert({
    runId: inv.runId,
    eventId: inv.anomalyId,
    author: options.actor,
  });
  if (!result) return null;

  inv.promotedAlertId = result.alert.id;
  inv.updatedAt = new Date().toISOString();
  inv.auditTrail.unshift({
    id: `aud-${Date.now()}`,
    timestamp: inv.updatedAt,
    actor: options.actor,
    action: result.duplicate ? 'ALERT_LINKED_EXISTING' : 'ALERT_PROMOTED',
    details: `Alert ${result.alert.id} linked from fault investigation.`,
  });
  await persistStore();
  return { alert: result.alert, duplicate: result.duplicate, investigation: inv };
}

export async function generateFaultReport(options: {
  investigationId: string;
  format?: 'json' | 'csv';
}) {
  await ensureStoreLoaded();
  const inv = STORE.investigations.find(
    (i) => i.investigationId === options.investigationId
  );
  if (!inv) return null;

  const evidence = await getFaultEvidenceBundle({
    anomalyId: inv.anomalyId,
    datasetId: inv.datasetId,
    range: inv.range,
  });

  const generatedAt = new Date().toISOString();
  const recommendations: string[] = [];
  if (inv.classification === 'HUMAN_CONFIRMED_FAULT') {
    recommendations.push(
      `Escalate confirmed ${inv.componentRelationship.subsystem} finding for targeted subsystem review using ${inv.datasetId} raw telemetry.`
    );
  } else if (inv.conclusion === 'INSUFFICIENT EVIDENCE') {
    recommendations.push(
      'Obtain non-anonymized channel dictionary or higher-coverage subsystem telemetry before attempting physical fault isolation.'
    );
  } else {
    recommendations.push(
      `Cross-check correlated channels (${inv.correlatedChannels.map((c) => c.channelId).join(', ') || 'none'}) and orbital ephemeris events prior to classifying a hardware failure.`
    );
  }

  const reportPayload = {
    reportId: `rep-${inv.investigationId.slice(-8)}-${Date.now().toString(36)}`,
    generatedAt,
    sections: {
      '1_investigationIdentification': {
        investigationId: inv.investigationId,
        createdAt: inv.createdAt,
        workflowStatus: inv.workflowStatus,
        classification: inv.classification,
      },
      '2_datasetAndSourceProvenance': {
        datasetId: inv.datasetId,
        datasetName: inv.datasetName,
        datasetVersion: inv.datasetVersion,
        sourceName: inv.sourceName,
        datasetClassification: inv.datasetClassification,
      },
      '3_spacecraftAndMissionInformation': {
        missionId: inv.missionId,
        spacecraftId: inv.spacecraftId,
        componentMapping: inv.componentRelationship,
      },
      '4_selectedAnomaly': {
        anomalyId: inv.anomalyId,
        timestamp: inv.anomalyTimestamp,
        severity: inv.severity,
        primaryChannelId: inv.primaryChannelId,
        primaryChannelName: inv.primaryChannelName,
      },
      '5_originalTelemetryEvidence': {
        recordCount: evidence?.records.length ?? 0,
        missingPct: inv.evidenceSummary.missingPct,
        zPeak: inv.evidenceSummary.zPeak,
        sampleRecords: (evidence?.records ?? []).slice(0, 12),
      },
      '6_detectionMethod': {
        method: inv.detectionMethod,
        runId: inv.runId,
      },
      '7_candidateFaultCauses': inv.candidateCauses,
      '8_supportingEvidence': inv.candidateCauses.flatMap((c) => c.evidenceRefs),
      '9_contradictoryEvidence': inv.candidateCauses.flatMap((c) => c.contradictoryEvidence),
      '10_diagnosisResult': {
        conclusion: inv.conclusion,
        aiVsHuman:
          inv.humanConfirmedBy !== null
            ? `HUMAN_CONFIRMED_FAULT by ${inv.humanConfirmedBy} at ${inv.humanConfirmedAt}`
            : `AI/Rule-based assessment (${inv.classification}) — not human-confirmed fault`,
      },
      '11_confidenceAndUncertainty': {
        confidencePct: inv.confidencePct,
        methodology: inv.confidenceMethodology,
        modelVersion: inv.modelVersion,
      },
      '12_dataLimitations': inv.limitations,
      '13_engineeringRecommendations': recommendations,
      '14_investigatorNotes': inv.notes,
      '15_reportGenerationTimestamp': generatedAt,
    },
  };

  if (options.format === 'csv') {
    const csvLines = [
      'Section,Key,Value',
      `1_Identification,InvestigationId,${inv.investigationId}`,
      `1_Identification,Classification,${inv.classification}`,
      `1_Identification,Conclusion,${inv.conclusion}`,
      `2_Provenance,Dataset,${inv.datasetId}`,
      `2_Provenance,DataClassification,${inv.datasetClassification}`,
      `3_Spacecraft,Mission,${inv.missionId}`,
      `3_Spacecraft,Spacecraft,"${inv.spacecraftId}"`,
      `4_Anomaly,AnomalyId,${inv.anomalyId}`,
      `4_Anomaly,Timestamp,${inv.anomalyTimestamp}`,
      `4_Anomaly,Severity,${inv.severity}`,
      `5_Evidence,Channel,"${inv.primaryChannelName} (${inv.primaryChannelId})"`,
      `5_Evidence,ZPeak,${inv.evidenceSummary.zPeak}`,
      `6_Method,Detection,${inv.detectionMethod}`,
      `6_Method,Diagnostic,${inv.diagnosticMethod}`,
      `10_HumanConfirmation,ConfirmedBy,${inv.humanConfirmedBy ?? 'None (Unconfirmed)'}`,
      `11_Confidence,ConfidencePct,${inv.confidencePct ?? 'Unvalidated'}`,
      `15_Timestamp,GeneratedAt,${generatedAt}`,
      '',
      'CandidateSubsystem,Description,Status,Uncertainty',
      ...inv.candidateCauses.map(
        (c) =>
          `"${c.subsystem}","${c.description.replace(/"/g, '""')}","${c.status}","${c.uncertaintyNote.replace(/"/g, '""')}"`
      ),
    ];
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `${inv.investigationId}-fault-report.csv`,
      body: csvLines.join('\n'),
      report: reportPayload,
    };
  }

  return {
    contentType: 'application/json; charset=utf-8',
    filename: `${inv.investigationId}-fault-report.json`,
    body: JSON.stringify(reportPayload, null, 2),
    report: reportPayload,
  };
}
