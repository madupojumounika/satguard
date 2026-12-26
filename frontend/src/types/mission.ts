export type DataClassification =
  | 'REAL_PUBLIC_DATA'
  | 'HISTORICAL_REAL_DATA'
  | 'DERIVED_DATA'
  | 'SIMULATED_DATA'
  | 'AI_ESTIMATE'
  | 'UNAVAILABLE_DATA';

export type TelemetryChannel =
  | 'temperature'
  | 'voltage'
  | 'current'
  | 'batterySoc'
  | 'commsSnr';

export type TimeRangeKey = '15m' | '30m' | '60m';

export interface TrajectoryPoint {
  lat: number;
  lon: number;
  altKm: number;
}

export interface PropagatedSatellite {
  noradId: number;
  name: string;
  line1: string;
  line2: string;
  epochIso: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  velocityKmS: number;
  orbitalPeriodMin: number;
  inclinationDeg: number;
  trajectory: TrajectoryPoint[];
  sourceClassification: 'REAL_PUBLIC_DATA';
  positionClassification: 'DERIVED_DATA';
  source: string;
}

export interface OrbitalFeedResponse {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  source: string;
  fetchedAt: string;
  note: string;
  error?: string;
  satellites: PropagatedSatellite[];
}

export interface TelemetryPoint {
  timestamp: string;
  label: string;
  temperature: number;
  voltage: number;
  current: number;
  batterySoc: number;
  commsSnr: number;
}

export interface ChannelMetadata {
  key: TelemetryChannel;
  label: string;
  unit: string;
  nominalRange: [number, number];
}

export interface TelemetryFeedResponse {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  source: string;
  generatedAt: string;
  channels: ChannelMetadata[];
  points: TelemetryPoint[];
  note: string;
}

export interface MissionAlert {
  id: string;
  severity: 'Critical' | 'Warning' | 'Information';
  title: string;
  affectedTarget: string;
  timestamp: string;
  classification: DataClassification;
  rule: string;
}

export interface AlertsResponse {
  classification: DataClassification;
  generatedAt: string;
  alerts: MissionAlert[];
}

export interface HealthAssessment {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  method: string;
  source: string;
  timestamp: string;
  overallScore: number | null;
  categories: {
    healthyPct: number;
    warningPct: number;
    criticalPct: number;
  } | null;
  trend: Array<{ label: string; score: number }>;
  note: string;
}

export interface DataSourceSummary {
  id: string;
  name: string;
  status: string;
  classification: DataClassification;
}

export interface MissionOverviewResponse {
  status: string;
  lastUpdated: string;
  operator?: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    onboardingCompleted: boolean;
  };
  workspace: {
    name: string;
    onboardingCompleted: boolean;
  };
  metrics: {
    earthObservation: {
      label: string;
      status: string;
      classification: DataClassification;
      updatedAt: string;
    };
    satellitesTracked: {
      count: number;
      status: 'ok' | 'unavailable';
      classification: DataClassification;
      source: string;
      updatedAt: string;
    };
    dataSources: {
      count: number;
      totalConfigured: number;
      classification: DataClassification;
      sources: DataSourceSummary[];
    };
  };
  orbitalFeed: OrbitalFeedResponse;
  health: HealthAssessment;
  telemetry: TelemetryFeedResponse;
  alerts: AlertsResponse;
}
