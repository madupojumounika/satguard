export type DataClassification =
  | 'REAL_PUBLIC_DATA'
  | 'HISTORICAL_REAL_DATA'
  | 'OPERATOR_SUPPLIED_ORBIT_DATA'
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

export type SatelliteCategory =
  | 'Stations & Crewed'
  | 'Earth Observation'
  | 'Communications'
  | 'Navigation'
  | 'Science'
  | 'Debris'
  | 'Unknown';

export type SatelliteObjectType = 'PAYLOAD' | 'DEBRIS' | 'ROCKET BODY' | 'UNKNOWN';

export type ProviderErrorKind =
  | 'unreachable'
  | 'http_error'
  | 'rate_limited'
  | 'empty_response'
  | 'parse_error'
  | 'validation_error';

export type CacheState = 'fresh' | 'cached' | 'stale_fallback' | 'empty';

export interface OrbitalDiagnostics {
  providerStatus: string;
  httpStatus: number | null;
  contentType: string | null;
  format: string;
  totalRecordsFetched: number;
  validRecordsParsed: number;
  rejectedRecords: number;
  propagatedSuccessCount: number;
  propagatedFailureCount: number;
  cacheState: CacheState;
  nextRefreshAllowedAt: string;
  lastAttemptAt: string;
  errorKind?: ProviderErrorKind;
  issVerificationStatus: string;
}

export interface OrbitalCategoryCount {
  category: SatelliteCategory;
  count: number;
  percentage: number;
}

export interface PropagatedSatellite {
  noradId: number;
  name: string;
  intlDesignator: string;
  category: SatelliteCategory;
  objectType: SatelliteObjectType;
  operator: string | null;
  line1: string;
  line2: string;
  epochIso: string;
  epochAgeHours: number;
  isStale: boolean;
  retrievalTimestamp?: string;
  propagationTimestamp?: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  velocityKmS: number;
  orbitalPeriodMin: number;
  inclinationDeg: number;
  eccentricity: number;
  raanDeg: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  meanMotionRevPerDay: number;
  semiMajorAxisKm: number;
  perigeeKm: number;
  apogeeKm: number;
  bstar?: number;
  meanMotionDot?: number;
  trajectory: TrajectoryPoint[];
  sourceFormat?: string;
  processingMethod?: string;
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
  errorKind?: ProviderErrorKind;
  satellites: PropagatedSatellite[];
  categories?: OrbitalCategoryCount[];
  diagnostics?: OrbitalDiagnostics;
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
