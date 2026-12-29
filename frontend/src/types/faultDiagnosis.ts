import type { AnomalySeverity, DetectedAnomalyEvent } from './anomaly';
import type { DataClassification } from './mission';
import type { SubsystemCategory } from './digitalTwin';
import type { TelemetryRangeKey } from './telemetry';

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

export interface FaultAnalyzeResponse {
  investigation: FaultInvestigationRecord | null;
  availableAnomalies: DetectedAnomalyEvent[];
  datasetId: string;
  datasetName: string;
  datasetClassification: DataClassification;
  warningMessage: string | null;
}

export interface FaultReportPayload {
  reportId: string;
  generatedAt: string;
  sections: {
    '1_investigationIdentification': Record<string, unknown>;
    '2_datasetAndSourceProvenance': Record<string, unknown>;
    '3_spacecraftAndMissionInformation': Record<string, unknown>;
    '4_selectedAnomaly': Record<string, unknown>;
    '5_originalTelemetryEvidence': Record<string, unknown>;
    '6_detectionMethod': Record<string, unknown>;
    '7_candidateFaultCauses': CandidateCause[];
    '8_supportingEvidence': string[];
    '9_contradictoryEvidence': string[];
    '10_diagnosisResult': Record<string, unknown>;
    '11_confidenceAndUncertainty': Record<string, unknown>;
    '12_dataLimitations': string[];
    '13_engineeringRecommendations': string[];
    '14_investigatorNotes': InvestigatorNoteEntry[];
    '15_reportGenerationTimestamp': string;
  };
}
