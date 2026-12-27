import type { DataClassification, TelemetryChannel, TimeRangeKey } from './mission';

export type HealthState =
  | 'Healthy'
  | 'Warning'
  | 'Critical'
  | 'Unknown'
  | 'No Telemetry Available';

export type TwinTelemetryChannel = TelemetryChannel | 'power';

export type SubsystemCategory =
  | 'Structure and Bus'
  | 'Electrical Power System'
  | 'Solar Array System'
  | 'Battery System'
  | 'Communication System'
  | 'Antenna Assembly'
  | 'Thermal Control System'
  | 'Attitude Determination and Control'
  | 'Onboard Computer'
  | 'Sensors'
  | 'Propulsion System';

export type TwinMeshKey =
  | 'bus'
  | 'pdu'
  | 'solar-port'
  | 'solar-stbd'
  | 'battery-pack'
  | 'comms-transponder'
  | 'hga-dish'
  | 'lga-omni'
  | 'tcs'
  | 'adcs-wheels'
  | 'obc'
  | 'sensors-suite'
  | 'propulsion';

export type StudioOperatingMode =
  | 'standard'
  | 'exploded'
  | 'isolation'
  | 'wireframe'
  | 'subsystem';

export type CameraPresetKey =
  | 'reset'
  | 'fit'
  | 'front'
  | 'side'
  | 'top'
  | 'bottom'
  | 'isometric';

export interface SpacecraftModelSummary {
  id: string;
  name: string;
  shortLabel: string;
  version: string;
  source: string;
  format: string;
  assetUrl: string | null;
  isIllustrative: boolean;
  disclaimer: string;
  limitations: string[];
  subsystems: SubsystemCategory[];
  componentCount: number;
}

export interface ComponentLatestMetric {
  channel: TwinTelemetryChannel;
  label: string;
  value: number;
  unit: string;
  nominalRange: [number, number];
  status: HealthState;
  classification: DataClassification;
}

export interface ComponentHealthDetail {
  id: string;
  meshKey: TwinMeshKey;
  name: string;
  subsystem: SubsystemCategory;
  description: string;
  modelReference: string;
  healthState: HealthState;
  assessmentTimestamp: string;
  telemetryAvailable: boolean;
  telemetryStatusLabel: string;
  channels: TwinTelemetryChannel[];
  latestMetrics: ComponentLatestMetric[];
  trend: Array<{ label: string; value: number }>;
  trendUnit: string | null;
  aiAssessment: {
    status: 'Supported' | 'Unavailable';
    classification: DataClassification;
    summary: string;
    confidence: number | null;
    uncertainty: number | null;
    disclaimer: string;
  };
  evidenceReferences: string[];
  anomalyIds: string[];
}

export interface TwinAnomalyMapping {
  id: string;
  severity: 'Critical' | 'Warning' | 'Information';
  title: string;
  timestamp: string;
  classification: DataClassification;
  affectedChannels: TwinTelemetryChannel[];
  mappedComponentIds: string[];
  mappingStatus: 'mapped' | 'unmapped';
  mappingExplanation: string;
  evidence: string;
  possibleCauses: string[];
  confidence: number;
  uncertainty: number;
  aiClassification: DataClassification;
  rule: string;
  diagnosisSummary: string;
}

export interface TwinEventRecord {
  id: string;
  timestamp: string;
  componentId: string;
  componentName: string;
  eventType: 'anomaly' | 'selection' | 'mode-change' | 'telemetry-sync';
  summary: string;
  classification: DataClassification;
}

export interface InvestigationRecord {
  id: string;
  createdAt: string;
  author: string;
  componentId: string;
  componentName: string;
  anomalyId?: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  note: string;
}

export interface TwinTelemetryPoint {
  timestamp: string;
  label: string;
  temperature: number;
  voltage: number;
  current: number;
  power: number;
  batterySoc: number;
  commsSnr: number;
}

export interface TwinChannelMeta {
  key: TwinTelemetryChannel;
  label: string;
  unit: string;
  nominalRange: [number, number];
}

export interface TwinTelemetryFeed {
  status: 'ok';
  classification: DataClassification;
  source: string;
  generatedAt: string;
  note: string;
  channels: TwinChannelMeta[];
  points: TwinTelemetryPoint[];
}

export interface DigitalTwinStateResponse {
  model: SpacecraftModelSummary;
  scenario: 'benchmark' | 'no-telemetry';
  classification: DataClassification;
  generatedAt: string;
  telemetry: TwinTelemetryFeed | null;
  components: ComponentHealthDetail[];
  anomalies: TwinAnomalyMapping[];
  healthSummary: {
    healthyCount: number;
    warningCount: number;
    criticalCount: number;
    unknownOrMissingCount: number;
    classification: DataClassification;
    note: string;
  };
  eventHistory: TwinEventRecord[];
  investigations: InvestigationRecord[];
}

export type TwinTimeRange = TimeRangeKey;
