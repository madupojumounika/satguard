import type { DataClassification } from './mission';
import type { TelemetryRangeKey } from './telemetry';

export type AnomalyModelKind =
  | 'isolation_forest'
  | 'statistical_threshold'
  | 'rolling_statistical';

export type AnomalySeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type AnomalyResultClassification =
  | 'DATASET_ANNOTATED_ANOMALY'
  | 'MODEL_DETECTED_ANOMALY'
  | 'STATISTICAL_EXCURSION'
  | 'SIMULATED_ANOMALY'
  | 'HUMAN_CONFIRMED_FAULT'
  | 'INSUFFICIENT_EVIDENCE';

export type InvestigationStatus =
  | 'open'
  | 'under_review'
  | 'confirmed_fault'
  | 'false_positive';

export interface DetectionParameters {
  model: AnomalyModelKind;
  nEstimators: number;
  contamination: number;
  randomSeed: number;
  zThreshold: number;
  rollingWindow: number;
  minSamples: number;
  trainSplitRatio: number;
  includeAnnotations: boolean;
}

export interface ChannelAttribution {
  channelId: string;
  channelName: string;
  importancePct: number;
  shapValue: number;
  zScore: number;
}

export interface TimelinePointOut {
  timestamp: string;
  primaryValue: number | null;
  anomalyScore: number;
  isAnomaly: boolean;
  groundTruth: boolean;
  severity: AnomalySeverity;
  topChannelId: string;
  topChannelName: string;
  eventId: string | null;
  values: Record<string, number | null>;
}

export interface FeatureImportanceEntry {
  channelId: string;
  channelName: string;
  importancePct: number;
  meanAbsAttribution: number;
}

export interface EvaluationMetrics {
  available: boolean;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  falsePositiveRate: number | null;
  falseNegativeRate: number | null;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  } | null;
  meanDetectionDelaySeconds: number | null;
  trainCount: number;
  testCount: number;
  splitRatio: number;
  message: string;
}

export interface ComponentMappingInfo {
  mapped: boolean;
  componentId: string | null;
  componentName: string | null;
  subsystem: string;
  reason: string;
}

export interface InvestigationNote {
  id: string;
  author: string;
  createdAt: string;
  note: string;
  status: InvestigationStatus;
}

export interface DetectedAnomalyEvent {
  id: string;
  runId: string;
  timestamp: string;
  endTimestamp: string;
  durationSeconds: number;
  pointCount: number;
  severity: AnomalySeverity;
  channelId: string;
  channelName: string;
  subsystem: string;
  value: number | null;
  unit: string;
  zPeak: number;
  anomalyScore: number;
  confidencePct: number;
  classification: AnomalyResultClassification;
  datasetClassification: DataClassification;
  groundTruthAgreed: boolean;
  explanation: string;
  featureContributions: ChannelAttribution[];
  evidenceWindow: Array<{
    timestamp: string;
    value: number | null;
    anomalyScore: number;
    isAnomaly: boolean;
  }>;
  componentMapping: ComponentMappingInfo;
  investigationStatus: InvestigationStatus;
  promotedAlertId: string | null;
  notes: InvestigationNote[];
}

export interface PromotedAnomalyAlert {
  id: string;
  runId: string;
  eventId: string;
  datasetId: string;
  missionId: string;
  spacecraftId: string;
  severity: AnomalySeverity;
  title: string;
  channelId: string;
  channelName: string;
  classification: AnomalyResultClassification;
  datasetClassification: DataClassification;
  timestamp: string;
  createdAt: string;
  createdBy: string;
  status: 'active' | 'acknowledged';
}

export interface AnomalyDetectionRun {
  runId: string;
  status: 'ok' | 'unavailable' | 'no_data' | 'error';
  createdAt: string;
  datasetId: string;
  datasetName: string;
  missionId: string;
  spacecraftId: string;
  datasetClassification: DataClassification;
  isDemoMode: boolean;
  range: TelemetryRangeKey;
  selectedChannels: string[];
  parameters: DetectionParameters;
  engineInfo: {
    executedBy: 'python_fastapi_sklearn' | 'node_ts_fallback';
    pythonServiceReachable: boolean;
    engineLabel: string;
    modelVersion: string;
    attributionMethod: string;
  };
  durationMs: number;
  summary: {
    analyzedRecords: number;
    alignedTimestamps: number;
    detectedAnomalies: number;
    flaggedPointsCount: number;
    anomalyRatePct: number;
    channelsAnalyzed: number;
    annotationCoveragePct: number | null;
    groundTruthPositiveCount: number;
    droppedEmptyTimestamps: number;
    imputedCellCount: number;
    missingHandlingPolicy: string;
  };
  distribution: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  evaluation: EvaluationMetrics;
  featureImportance: FeatureImportanceEntry[];
  timeline: TimelinePointOut[];
  events: DetectedAnomalyEvent[];
  quickInsights: string[];
  warningMessage: string | null;
}

export interface DetectionHistorySummary {
  runId: string;
  createdAt: string;
  datasetId: string;
  datasetName: string;
  datasetClassification: DataClassification;
  model: AnomalyModelKind;
  engineLabel: string;
  analyzedRecords: number;
  detectedAnomalies: number;
  anomalyRatePct: number;
  f1Score: number | null;
  evaluationAvailable: boolean;
}
