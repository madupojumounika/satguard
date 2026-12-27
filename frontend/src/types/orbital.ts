import type {
  DataClassification,
  OrbitalCategoryCount,
  OrbitalDiagnostics,
  PropagatedSatellite,
  ProviderErrorKind,
  SatelliteCategory,
  SatelliteObjectType,
} from './mission';

export type OrbitalTabId = '3d' | 'analysis' | 'tracking' | 'simulator';

export type TimeHorizonKey = '1h' | '6h' | '24h' | '7d' | '30d';

export type CatalogSortKey =
  | 'name'
  | 'noradId'
  | 'altitudeKm'
  | 'inclinationDeg'
  | 'orbitalPeriodMin'
  | 'epochAgeHours';

export interface OrbitPredictionPoint {
  timestamp: string;
  label: string;
  lat: number;
  lon: number;
  altKm: number;
  velocityKmS: number;
}

export interface NextPassPrediction {
  available: boolean;
  observerLat: number | null;
  observerLon: number | null;
  aosIso: string | null;
  losIso: string | null;
  maxElevationDeg: number | null;
  countdownSec: number | null;
  note: string;
}

export interface OrbitalCatalogResponse {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  source: string;
  fetchedAt: string;
  note: string;
  error?: string;
  errorKind?: ProviderErrorKind;
  satellites: PropagatedSatellite[];
  categories: OrbitalCategoryCount[];
  diagnostics?: OrbitalDiagnostics;
}

export interface OrbitPropagationResponse {
  status: 'ok' | 'unavailable' | 'invalid';
  classification: DataClassification;
  source: string;
  fetchedAt: string;
  targetTimestamp: string;
  horizonHours: number;
  note: string;
  error?: string;
  satellite: PropagatedSatellite | null;
  predictionPoints: OrbitPredictionPoint[];
  nextPass: NextPassPrediction;
}

export interface SimulatedOrbitInput {
  altitudeKm: number;
  eccentricity: number;
  inclinationDeg: number;
  raanDeg: number;
  argPerigeeDeg: number;
}

export interface SimulatedOrbitMetrics {
  semiMajorAxisKm: number;
  perigeeKm: number;
  apogeeKm: number;
  orbitalPeriodMin: number;
  perigeeVelocityKmS: number;
  apogeeVelocityKmS: number;
  specificEnergyMjKg: number;
  reentryRisk: boolean;
}

export type CategoryFilter = 'ALL' | SatelliteCategory;
export type ObjectTypeFilter = 'ALL' | SatelliteObjectType;
