import type { DataClassification } from './mission';

export type TelemetrySubsystem =
  | 'Thermal'
  | 'Electrical Power'
  | 'Communication'
  | 'Attitude and Control'
  | 'Onboard Computer'
  | 'Propulsion';

export type TelemetryRangeKey = '1h' | '6h' | '12h' | '24h' | '7d' | 'custom';
export type DatasetAvailability = 'available' | 'schema_only' | 'unavailable';
export type AnomalySourceKind =
  | 'none'
  | 'dataset_label'
  | 'algorithmic_zscore'
  | 'simulated_threshold';

export type DownloadJobPhase =
  | 'idle'
  | 'awaiting_confirmation'
  | 'downloading'
  | 'verifying'
  | 'ingesting'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ZenodoFileMeta {
  key: string;
  sizeBytes: number;
  checksum: string | null;
  checksumAlgorithm: string | null;
  expectedHash: string | null;
  downloadUrl: string;
  isLargeFile: boolean;
}

export interface DownloadJobStatus {
  datasetId: string;
  phase: DownloadJobPhase;
  fileKey: string | null;
  downloadedBytes: number;
  totalBytes: number;
  progressPct: number;
  availableDiskBytes: number | null;
  checksumAlgorithm: string | null;
  expectedChecksum: string | null;
  computedChecksum: string | null;
  checksumVerified: boolean | null;
  duplicateSkipped: boolean;
  validationStatus: 'pending' | 'verified' | 'failed' | 'unverified';
  ingestionStatus: 'pending' | 'ingested' | 'failed';
  ingestedRecords: number;
  ingestedChannels: number;
  rejectedRows: number;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface TelemetryDatasetDefinition {
  datasetId: string;
  name: string;
  shortName: string;
  version: string;
  missionId: string;
  missions: string[];
  spacecrafts: string[];
  classification: DataClassification;
  isDemoMode?: boolean;
  license: string;
  sourceName: string;
  recordUrl: string;
  schemaSummary: string;
  limitations: string[];
  availability: DatasetAvailability;
  lastRetrievedAt: string | null;
  observationPeriod: { start: string | null; end: string | null };
  zenodoFiles?: ZenodoFileMeta[];
  downloadedFiles?: Array<{
    fileKey: string;
    sizeBytes: number;
    checksumVerified: boolean;
    computedChecksum: string | null;
    downloadedAt: string;
  }>;
  downloadStatus?: DownloadJobStatus;
  availableRanges: TelemetryRangeKey[];
}

export interface TelemetryChannelSchema {
  channelId: string;
  channelName: string;
  subsystem: TelemetrySubsystem;
  unit: string;
  available: boolean;
  description: string;
  sampleCount: number;
  missingPct: number;
  nominalRange: [number, number] | null;
  expectedIntervalSec: number;
  isTarget?: boolean;
}

export interface NormalizedTelemetryRecord {
  id: string;
  datasetId: string;
  datasetVersion: string;
  missionId: string;
  spacecraftId: string;
  sourceRecordId: string;
  channelId: string;
  channelName: string;
  subsystem: TelemetrySubsystem;
  timestamp: string;
  value: number | null;
  unit: string;
  qualityFlags: string[];
  dataClassification: DataClassification;
  anomalyLabel: AnomalySourceKind;
  anomalyDetail: string | null;
  sourceMetadata: {
    sourceName: string;
    recordUrl?: string;
    license: string;
    segment?: string;
    isTarget?: boolean;
  };
  rawRecord: Record<string, string | number | boolean | null>;
}

export interface TelemetrySummaryResponse {
  datasetId: string;
  classification: DataClassification;
  availability: DatasetAvailability;
  isDemoMode?: boolean;
  range: TelemetryRangeKey;
  metrics: {
    totalRecords: number;
    activeChannels: number;
    totalSchemaChannels: number;
    completenessPct: number | null;
    anomalyCount: number;
    avgTemperature: { value: number | null; unit: string | null };
    avgPower: { value: number | null; unit: string | null };
    avgBatterySoc: { value: number | null; unit: string | null };
    avgSignalStrength: { value: number | null; unit: string | null };
  };
  source: string;
  processedAt: string;
}

export interface TelemetryAnnotation {
  timestamp: string;
  channelId: string;
  channelName: string;
  value: number | null;
  kind: AnomalySourceKind;
  detail: string;
}

export interface TelemetrySeriesResponse {
  datasetId: string;
  classification: DataClassification;
  availability: DatasetAvailability;
  channels: TelemetryChannelSchema[];
  points: Array<{ timestamp: string } & Record<string, number | null | string>>;
  annotations: TelemetryAnnotation[];
  downsampled: boolean;
  rawTimestampCount: number;
}

export interface DataQualityMetrics {
  expectedObservations: number;
  actualObservations: number;
  validObservations: number;
  missingValues: number;
  duplicateRecords: number;
  invalidRecords: number;
  outOfOrderTimestamps: number;
  completenessPct: number;
  missingPct: number;
  timestampConsistencyPct: number;
  samplingIntervalConsistencyPct: number;
  qualityScore: number;
  formula: string;
  processedAt: string;
}

export interface TelemetryQuickInsight {
  id: string;
  severity: 'Info' | 'Warning' | 'Critical';
  description: string;
  evidence: string;
  timestampOrInterval: string;
  channelId: string | null;
  channelName: string | null;
}

export interface TelemetryRecordsResponse {
  datasetId: string;
  classification: DataClassification;
  records: NormalizedTelemetryRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
