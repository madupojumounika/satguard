import fs from 'node:fs/promises';
import path from 'node:path';
import * as satellite from 'satellite.js';
import {
  type OmmElementRecord,
  type OmmSourceFormat,
  ommRecordToSatRec,
  parseLegacyTle,
  parseOmmCsv,
  parseOmmJson,
} from './ommParser.js';

export type DataClassification =
  | 'REAL_PUBLIC_DATA'
  | 'HISTORICAL_REAL_DATA'
  | 'OPERATOR_SUPPLIED_ORBIT_DATA'
  | 'DERIVED_DATA'
  | 'SIMULATED_DATA'
  | 'AI_ESTIMATE'
  | 'UNAVAILABLE_DATA';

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

export interface TrajectoryPoint {
  lat: number;
  lon: number;
  altKm: number;
}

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
  retrievalTimestamp: string;
  propagationTimestamp: string;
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
  bstar: number;
  meanMotionDot: number;
  trajectory: TrajectoryPoint[];
  sourceFormat: OmmSourceFormat;
  processingMethod: string;
  sourceClassification: 'REAL_PUBLIC_DATA';
  positionClassification: 'DERIVED_DATA';
  source: string;
}

export interface OrbitalCategoryCount {
  category: SatelliteCategory;
  count: number;
  percentage: number;
}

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

export interface OrbitalFeedResponse {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  source: string;
  fetchedAt: string;
  note: string;
  error?: string;
  errorKind?: ProviderErrorKind;
  satellites: PropagatedSatellite[];
  categories: OrbitalCategoryCount[];
  diagnostics: OrbitalDiagnostics;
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

interface SourceFeedSpec {
  id: string;
  url: string;
  format: 'JSON' | 'CSV';
  groupCategory: SatelliteCategory;
  maxKeep: number;
}

const CELESTRAK_BASE = 'https://celestrak.org/NORAD/elements/gp.php';
const TLE_MIRROR_COLLECTION_URL = 'https://tle.ivanstanojevic.me/api/tle';
const TLE_MIRROR_ISS_URL = 'https://tle.ivanstanojevic.me/api/tle/25544';
const SATNOGS_TLE_URL = 'https://db.satnogs.org/api/tle/?format=json';
const CELESTRAK_USER_AGENT =
  'SatGuard-AI-Research/1.0 (https://github.com/satguard-ai; support@satguard.local)';

const SOURCE_FEEDS: SourceFeedSpec[] = [
  {
    id: 'iss-json',
    url: `${CELESTRAK_BASE}?CATNR=25544&FORMAT=JSON`,
    format: 'JSON',
    groupCategory: 'Stations & Crewed',
    maxKeep: 1,
  },
  {
    id: 'visual-csv',
    url: `${CELESTRAK_BASE}?GROUP=visual&FORMAT=CSV`,
    format: 'CSV',
    groupCategory: 'Unknown',
    maxKeep: 35,
  },
];

const VERIFIED_CATALOG_CATEGORY: Record<number, SatelliteCategory> = {
  25544: 'Stations & Crewed',
  48274: 'Stations & Crewed',
  20580: 'Science',
  33591: 'Earth Observation',
  25994: 'Earth Observation',
  27424: 'Earth Observation',
  39084: 'Earth Observation',
  40697: 'Earth Observation',
  42063: 'Earth Observation',
};

const VERIFIED_OPERATORS: Record<number, string> = {
  25544: 'NASA / Roscosmos / Partners',
  48274: 'CMSA',
  20580: 'NASA / ESA',
  33591: 'NOAA',
  25994: 'NASA',
  27424: 'NASA',
  39084: 'USGS / NASA',
  40697: 'ESA / Copernicus',
  42063: 'ESA / Copernicus',
};

const EARTH_MU_KM3_S2 = 398600.4418;
const EARTH_RADIUS_KM = 6378.137;
const STALE_EPOCH_THRESHOLD_HOURS = 168;
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const DISK_CACHE_PATH = path.resolve(process.cwd(), '.data', 'orbital-cache.json');

interface PersistedCachePayload {
  fetchedAt: number;
  lastAttemptAt: number;
  records: OmmElementRecord[];
  httpStatus: number | null;
  contentType: string | null;
  totalFetched: number;
  rejectedCount: number;
  issVerificationStatus: string;
}

let memoryRecords: OmmElementRecord[] = [];
let cacheTimestamp = 0;
let lastAttemptTimestamp = 0;
let consecutiveFailures = 0;
let celestrakBackoffUntil = 0;
let fallbackBackoffUntil = 0;
let activeSourceFormat = 'OMM JSON + OMM CSV';
let activeSourceLabel = 'CelesTrak Public GP Catalog (OMM JSON/CSV) + SGP4';
let lastHttpStatus: number | null = null;
let lastContentType: string | null = null;
let lastTotalFetched = 0;
let lastRejectedCount = 0;
let lastIssStatus = 'Not queried yet';
let inFlightFetch: Promise<FetchCycleOutcome> | null = null;
let customFetchFn: typeof fetch = fetch;

interface FetchCycleOutcome {
  ok: boolean;
  cacheState: CacheState;
  error?: string;
  errorKind?: ProviderErrorKind;
}

export function setOrbitalFetchImplementation(fn: typeof fetch) {
  customFetchFn = fn;
}

export function resetOrbitalCacheForTests() {
  memoryRecords = [];
  cacheTimestamp = 0;
  lastAttemptTimestamp = 0;
  consecutiveFailures = 0;
  celestrakBackoffUntil = 0;
  fallbackBackoffUntil = 0;
  activeSourceFormat = 'OMM JSON + OMM CSV';
  activeSourceLabel = 'CelesTrak Public GP Catalog (OMM JSON/CSV) + SGP4';
  lastHttpStatus = null;
  lastContentType = null;
  lastTotalFetched = 0;
  lastRejectedCount = 0;
  lastIssStatus = 'Not queried yet';
  inFlightFetch = null;
  customFetchFn = fetch;
}

export function classifyCatalogObject(record: OmmElementRecord): {
  category: SatelliteCategory;
  objectType: SatelliteObjectType;
  operator: string | null;
} {
  const upperName = record.objectName.toUpperCase();
  const rawType = record.objectTypeRaw?.toUpperCase() ?? '';

  let objectType: SatelliteObjectType = 'UNKNOWN';
  if (rawType.includes('DEBRIS') || /\bDEB\b/.test(upperName)) {
    objectType = 'DEBRIS';
  } else if (rawType.includes('ROCKET') || /\bR\/B\b/.test(upperName)) {
    objectType = 'ROCKET BODY';
  } else if (rawType.includes('PAYLOAD')) {
    objectType = 'PAYLOAD';
  } else if (
    record.sourceGroup === 'iss-json' ||
    record.sourceGroup === 'visual-csv' ||
    record.sourceGroup === 'tle-mirror' ||
    record.sourceGroup === 'satnogs-json'
  ) {
    objectType = 'PAYLOAD';
  }

  let category: SatelliteCategory = VERIFIED_CATALOG_CATEGORY[record.noradId] ?? 'Unknown';
  if (objectType === 'DEBRIS' || objectType === 'ROCKET BODY') {
    category = 'Debris';
  } else if (category === 'Unknown') {
    if (record.sourceGroup === 'iss-json' || upperName.includes('ISS') || upperName.includes('CSS') || upperName.includes('TIANHE')) {
      category = 'Stations & Crewed';
    } else if (
      upperName.includes('NOAA') ||
      upperName.includes('SENTINEL') ||
      upperName.includes('LANDSAT') ||
      upperName.includes('AQUA') ||
      upperName.includes('TERRA') ||
      upperName.includes('METOP') ||
      upperName.includes('SUOMI')
    ) {
      category = 'Earth Observation';
    } else if (upperName.includes('GPS') || upperName.includes('GALILEO') || upperName.includes('GLONASS')) {
      category = 'Navigation';
    } else if (upperName.includes('STARLINK') || upperName.includes('IRIDIUM') || upperName.includes('INTELSAT') || upperName.includes('ONEWEB')) {
      category = 'Communications';
    } else if (upperName.includes('HST') || upperName.includes('HUBBLE') || upperName.includes('TESS') || upperName.includes('GAIA')) {
      category = 'Science';
    }
  }

  const verifiedOperator = VERIFIED_OPERATORS[record.noradId] ?? null;
  return { category, objectType, operator: verifiedOperator };
}

function propagateRecord(
  record: OmmElementRecord,
  targetTime: Date,
  retrievalIso: string
): PropagatedSatellite | null {
  const init = ommRecordToSatRec(record);
  if (!init) return null;

  const { satrec, line1, line2 } = init;
  const posVel = satellite.propagate(satrec, targetTime);
  if (
    !posVel ||
    !posVel.position ||
    typeof posVel.position === 'boolean' ||
    !posVel.velocity ||
    typeof posVel.velocity === 'boolean'
  ) {
    return null;
  }

  const gmst = satellite.gstime(targetTime);
  const geo = satellite.eciToGeodetic(posVel.position, gmst);
  const latDeg = satellite.degreesLat(geo.latitude);
  const lonDeg = satellite.degreesLong(geo.longitude);
  const altKm = geo.height;

  if (!Number.isFinite(latDeg) || !Number.isFinite(lonDeg) || !Number.isFinite(altKm)) {
    return null;
  }

  const vx = posVel.velocity.x;
  const vy = posVel.velocity.y;
  const vz = posVel.velocity.z;
  const velocityKmS = Math.sqrt(vx * vx + vy * vy + vz * vz);

  const meanMotionRadPerMin = satrec.no;
  const meanMotionRadPerSec = meanMotionRadPerMin / 60;
  const orbitalPeriodMin = meanMotionRadPerMin > 0 ? (2 * Math.PI) / meanMotionRadPerMin : 92;

  const semiMajorAxisKm =
    meanMotionRadPerSec > 0
      ? Math.cbrt(EARTH_MU_KM3_S2 / (meanMotionRadPerSec * meanMotionRadPerSec))
      : EARTH_RADIUS_KM + altKm;
  const perigeeKm = semiMajorAxisKm * (1 - record.eccentricity) - EARTH_RADIUS_KM;
  const apogeeKm = semiMajorAxisKm * (1 + record.eccentricity) - EARTH_RADIUS_KM;

  const trajectory: TrajectoryPoint[] = [];
  const stepCount = 48;
  const periodMs = orbitalPeriodMin * 60 * 1000;
  for (let step = 0; step <= stepCount; step += 1) {
    const t = new Date(targetTime.getTime() + (step / stepCount) * periodMs);
    const stepPv = satellite.propagate(satrec, t);
    if (stepPv && stepPv.position && typeof stepPv.position !== 'boolean') {
      const stepGmst = satellite.gstime(t);
      const stepGeo = satellite.eciToGeodetic(stepPv.position, stepGmst);
      const sLat = satellite.degreesLat(stepGeo.latitude);
      const sLon = satellite.degreesLong(stepGeo.longitude);
      const sAlt = stepGeo.height;
      if (Number.isFinite(sLat) && Number.isFinite(sLon) && Number.isFinite(sAlt)) {
        trajectory.push({
          lat: Number(sLat.toFixed(2)),
          lon: Number(sLon.toFixed(2)),
          altKm: Number(sAlt.toFixed(1)),
        });
      }
    }
  }

  const epochMs = Date.parse(record.epochIso);
  const epochAgeHours = Number.isNaN(epochMs)
    ? 0
    : Math.max(0, (Date.now() - epochMs) / (1000 * 60 * 60));

  const classified = classifyCatalogObject(record);

  return {
    noradId: record.noradId,
    name: record.objectName,
    intlDesignator: record.objectId,
    category: classified.category,
    objectType: classified.objectType,
    operator: classified.operator,
    line1,
    line2,
    epochIso: record.epochIso,
    epochAgeHours: Number(epochAgeHours.toFixed(1)),
    isStale: epochAgeHours > STALE_EPOCH_THRESHOLD_HOURS,
    retrievalTimestamp: retrievalIso,
    propagationTimestamp: targetTime.toISOString(),
    latitudeDeg: Number(latDeg.toFixed(3)),
    longitudeDeg: Number(lonDeg.toFixed(3)),
    altitudeKm: Number(altKm.toFixed(1)),
    velocityKmS: Number(velocityKmS.toFixed(2)),
    orbitalPeriodMin: Number(orbitalPeriodMin.toFixed(1)),
    inclinationDeg: Number(record.inclination.toFixed(2)),
    eccentricity: Number(record.eccentricity.toFixed(6)),
    raanDeg: Number(record.raOfAscNode.toFixed(2)),
    argPerigeeDeg: Number(record.argOfPericenter.toFixed(2)),
    meanAnomalyDeg: Number(record.meanAnomaly.toFixed(2)),
    meanMotionRevPerDay: Number(record.meanMotion.toFixed(6)),
    semiMajorAxisKm: Number(semiMajorAxisKm.toFixed(1)),
    perigeeKm: Number(perigeeKm.toFixed(1)),
    apogeeKm: Number(apogeeKm.toFixed(1)),
    bstar: record.bstar,
    meanMotionDot: record.meanMotionDot,
    trajectory,
    sourceFormat: record.rawFormat,
    processingMethod: 'SGP4 (OMM -> TEME -> GMST -> WGS84 Geodetic)',
    sourceClassification: 'REAL_PUBLIC_DATA',
    positionClassification: 'DERIVED_DATA',
    source:
      record.sourceGroup === 'tle-mirror'
        ? 'TLE API Public Mirror (CelesTrak Sync)'
        : 'CelesTrak Public GP Catalog (OMM JSON/CSV)',
  };
}

export function computeCategorySummary(satellites: PropagatedSatellite[]): OrbitalCategoryCount[] {
  const total = satellites.length;
  if (total === 0) return [];

  const counts = new Map<SatelliteCategory, number>();
  for (const sat of satellites) {
    counts.set(sat.category, (counts.get(sat.category) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: Number(((count / total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);
}

async function readDiskCache(): Promise<boolean> {
  if (process.env.NODE_ENV === 'test') return false;
  try {
    const raw = await fs.readFile(DISK_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedCachePayload;
    if (Array.isArray(parsed.records) && parsed.records.length > 0) {
      memoryRecords = parsed.records;
      cacheTimestamp = parsed.fetchedAt || Date.now();
      lastAttemptTimestamp = parsed.lastAttemptAt || cacheTimestamp;
      lastHttpStatus = parsed.httpStatus ?? null;
      lastContentType = parsed.contentType ?? null;
      lastTotalFetched = parsed.totalFetched ?? parsed.records.length;
      lastRejectedCount = parsed.rejectedCount ?? 0;
      lastIssStatus = parsed.issVerificationStatus ?? 'Loaded from disk cache';
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function writeDiskCache(): Promise<void> {
  if (process.env.NODE_ENV === 'test') return;
  try {
    await fs.mkdir(path.dirname(DISK_CACHE_PATH), { recursive: true });
    const payload: PersistedCachePayload = {
      fetchedAt: cacheTimestamp,
      lastAttemptAt: lastAttemptTimestamp,
      records: memoryRecords,
      httpStatus: lastHttpStatus,
      contentType: lastContentType,
      totalFetched: lastTotalFetched,
      rejectedCount: lastRejectedCount,
      issVerificationStatus: lastIssStatus,
    };
    await fs.writeFile(DISK_CACHE_PATH, JSON.stringify(payload), 'utf8');
  } catch {
    return;
  }
}

async function fetchSingleFeed(spec: SourceFeedSpec): Promise<{
  ok: boolean;
  httpStatus: number | null;
  contentType: string | null;
  records: OmmElementRecord[];
  totalRaw: number;
  rejected: number;
  errorKind?: ProviderErrorKind;
  errorMessage?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await customFetchFn(spec.url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': CELESTRAK_USER_AGENT,
        Accept: spec.format === 'JSON' ? 'application/json' : 'text/csv,text/plain',
      },
    });
    clearTimeout(timer);

    const httpStatus = response.status;
    const contentType = response.headers.get('content-type');

    if (httpStatus === 403 || httpStatus === 429) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: 0,
        rejected: 0,
        errorKind: 'rate_limited',
        errorMessage: `CelesTrak rate-limited or blocked request (HTTP ${httpStatus}).`,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: 0,
        rejected: 0,
        errorKind: 'http_error',
        errorMessage: `CelesTrak returned HTTP ${httpStatus} (${response.statusText || 'Error'}).`,
      };
    }

    const rawText = await response.text();
    const parseRes =
      spec.format === 'JSON'
        ? parseOmmJson(rawText, spec.id)
        : parseOmmCsv(rawText, spec.id);

    if (parseRes.emptyMessage) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: parseRes.totalRawCount,
        rejected: parseRes.rejectedCount,
        errorKind: 'empty_response',
        errorMessage: parseRes.emptyMessage,
      };
    }

    if (parseRes.parseError) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: parseRes.totalRawCount,
        rejected: parseRes.rejectedCount,
        errorKind: 'parse_error',
        errorMessage: parseRes.parseError,
      };
    }

    if (parseRes.records.length === 0) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: parseRes.totalRawCount,
        rejected: parseRes.rejectedCount,
        errorKind: 'validation_error',
        errorMessage: `0 valid OMM records passed validation (${parseRes.rejectedCount} rejected).`,
      };
    }

    return {
      ok: true,
      httpStatus,
      contentType,
      records: parseRes.records.slice(0, spec.maxKeep),
      totalRaw: parseRes.totalRawCount,
      rejected: parseRes.rejectedCount,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      httpStatus: null,
      contentType: null,
      records: [],
      totalRaw: 0,
      rejected: 0,
      errorKind: 'unreachable',
      errorMessage:
        err instanceof Error
          ? `Provider unreachable: ${err.message}`
          : 'Provider unreachable due to network error.',
    };
  }
}

async function fetchTleMirrorFallback(): Promise<{
  ok: boolean;
  httpStatus: number | null;
  contentType: string | null;
  records: OmmElementRecord[];
  totalRaw: number;
  rejected: number;
  errorMessage?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await customFetchFn(TLE_MIRROR_COLLECTION_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': CELESTRAK_USER_AGENT,
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    const httpStatus = response.status;
    const contentType = response.headers.get('content-type');
    if (!response.ok) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: 0,
        rejected: 0,
        errorMessage: `TLE mirror returned HTTP ${httpStatus}.`,
      };
    }

    const payload = (await response.json().catch(() => null)) as {
      member?: Array<{ name?: string; line1?: string; line2?: string }>;
    } | null;

    const members = Array.isArray(payload?.member) ? payload.member : [];
    const lines = members
      .filter((m) => typeof m?.name === 'string' && typeof m?.line1 === 'string' && typeof m?.line2 === 'string')
      .map((m) => `${m.name}\n${m.line1}\n${m.line2}`)
      .join('\n');

    const parsed = parseLegacyTle(lines, 'tle-mirror');
    if (!parsed.records.some((r) => r.noradId === 25544)) {
      const issController = new AbortController();
      const issTimer = setTimeout(() => issController.abort(), 5000);
      try {
        const issRes = await customFetchFn(TLE_MIRROR_ISS_URL, {
          method: 'GET',
          signal: issController.signal,
          headers: {
            'User-Agent': CELESTRAK_USER_AGENT,
            Accept: 'application/json',
          },
        });
        clearTimeout(issTimer);
        if (issRes.ok) {
          const issJson = (await issRes.json().catch(() => null)) as {
            name?: string;
            line1?: string;
            line2?: string;
          } | null;
          if (issJson?.name && issJson?.line1 && issJson?.line2) {
            const issParsed = parseLegacyTle(
              `${issJson.name}\n${issJson.line1}\n${issJson.line2}`,
              'tle-mirror'
            );
            parsed.records.unshift(...issParsed.records);
            parsed.totalRawCount += issParsed.totalRawCount;
          }
        }
      } catch {
        clearTimeout(issTimer);
      }
    }

    return {
      ok: parsed.records.length > 0,
      httpStatus,
      contentType,
      records: parsed.records,
      totalRaw: parsed.totalRawCount,
      rejected: parsed.rejectedCount,
      errorMessage: parsed.records.length > 0 ? undefined : 'TLE mirror returned zero valid records.',
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      httpStatus: null,
      contentType: null,
      records: [],
      totalRaw: 0,
      rejected: 0,
      errorMessage: err instanceof Error ? err.message : 'TLE mirror unreachable.',
    };
  }
}

async function fetchSatnogsFallback(): Promise<{
  ok: boolean;
  httpStatus: number | null;
  contentType: string | null;
  records: OmmElementRecord[];
  totalRaw: number;
  rejected: number;
  errorMessage?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await customFetchFn(SATNOGS_TLE_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': CELESTRAK_USER_AGENT,
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    const httpStatus = response.status;
    const contentType = response.headers.get('content-type');
    if (!response.ok) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: 0,
        rejected: 0,
        errorMessage: `SatNOGS DB returned HTTP ${httpStatus}.`,
      };
    }

    const rawArray = (await response.json().catch(() => null)) as
      | Array<{ tle0?: string; tle1?: string; tle2?: string }>
      | null;

    if (!Array.isArray(rawArray) || rawArray.length === 0) {
      return {
        ok: false,
        httpStatus,
        contentType,
        records: [],
        totalRaw: 0,
        rejected: 0,
        errorMessage: 'SatNOGS DB returned empty TLE list.',
      };
    }

    const sliced = rawArray.slice(0, 40);
    const lines = sliced
      .filter((item) => typeof item?.tle0 === 'string' && typeof item?.tle1 === 'string' && typeof item?.tle2 === 'string')
      .map((item) => `${item.tle0}\n${item.tle1}\n${item.tle2}`)
      .join('\n');

    const parsed = parseLegacyTle(lines, 'satnogs-json');
    return {
      ok: parsed.records.length > 0,
      httpStatus,
      contentType,
      records: parsed.records.slice(0, 35),
      totalRaw: parsed.totalRawCount,
      rejected: parsed.rejectedCount,
      errorMessage: parsed.records.length > 0 ? undefined : 'SatNOGS DB returned zero valid TLE records.',
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      httpStatus: null,
      contentType: null,
      records: [],
      totalRaw: 0,
      rejected: 0,
      errorMessage: err instanceof Error ? err.message : 'SatNOGS DB unreachable.',
    };
  }
}

async function performCatalogFetch(): Promise<FetchCycleOutcome> {
  lastAttemptTimestamp = Date.now();
  const deduped = new Map<number, OmmElementRecord>();
  let totalRaw = 0;
  let totalRejected = 0;
  let firstErrorKind: ProviderErrorKind | undefined;
  let firstErrorMsg: string | undefined;
  let latestHttp: number | null = null;
  let latestType: string | null = null;
  let issStatus = 'ISS probe skipped (CelesTrak cooldown)';
  let currentFormat = 'OMM JSON + OMM CSV';
  let currentSourceLabel = 'CelesTrak Public GP Catalog (OMM JSON/CSV) + SGP4';

  if (Date.now() >= celestrakBackoffUntil) {
    for (const spec of SOURCE_FEEDS) {
      const res = await fetchSingleFeed(spec);
      if (res.httpStatus !== null) latestHttp = res.httpStatus;
      if (res.contentType) latestType = res.contentType;
      totalRaw += res.totalRaw;
      totalRejected += res.rejected;

      if (spec.id === 'iss-json') {
        issStatus = res.ok
          ? `ISS (25544) verified via OMM JSON (HTTP ${res.httpStatus})`
          : `ISS probe: ${res.errorMessage ?? 'failed'}`;
      }

      if (res.ok) {
        for (const rec of res.records) {
          if (!deduped.has(rec.noradId)) {
            deduped.set(rec.noradId, rec);
          }
        }
      } else {
        if (!firstErrorKind) {
          firstErrorKind = res.errorKind;
          firstErrorMsg = res.errorMessage;
        }
        if (res.errorKind === 'rate_limited') {
          celestrakBackoffUntil = Date.now() + CACHE_TTL_MS;
          break;
        }
      }
    }
  } else {
    firstErrorKind = 'rate_limited';
    firstErrorMsg = 'CelesTrak 2h rate-limit cooldown active; using public mirror.';
  }

  if (deduped.size === 0) {
    const mirror = await fetchTleMirrorFallback();
    if (mirror.ok) {
      currentFormat = 'TLE Public Mirror (CelesTrak Sync)';
      currentSourceLabel = 'TLE API Public Mirror (CelesTrak Sync) + SGP4';
      latestHttp = mirror.httpStatus;
      latestType = mirror.contentType;
      totalRaw += mirror.totalRaw;
      totalRejected += mirror.rejected;
      for (const rec of mirror.records) {
        if (!deduped.has(rec.noradId)) {
          deduped.set(rec.noradId, rec);
        }
      }
      if (deduped.has(25544)) {
        issStatus = 'ISS (25544) verified via TLE Public Mirror';
      }
    } else if (!firstErrorMsg) {
      firstErrorMsg = mirror.errorMessage;
    }
  }

  if (deduped.size === 0) {
    const satnogs = await fetchSatnogsFallback();
    if (satnogs.ok) {
      currentFormat = 'SatNOGS DB Public TLE JSON (CC BY-SA 4.0)';
      currentSourceLabel = 'SatNOGS DB Public TLE API + SGP4';
      latestHttp = satnogs.httpStatus;
      latestType = satnogs.contentType;
      totalRaw += satnogs.totalRaw;
      totalRejected += satnogs.rejected;
      for (const rec of satnogs.records) {
        if (!deduped.has(rec.noradId)) {
          deduped.set(rec.noradId, rec);
        }
      }
      issStatus = deduped.has(25544)
        ? 'ISS (25544) verified via SatNOGS DB'
        : `SatNOGS DB loaded ${deduped.size} objects`;
    } else if (satnogs.errorMessage) {
      firstErrorMsg = `${firstErrorMsg ? `${firstErrorMsg} ` : ''}${satnogs.errorMessage}`;
    }
  }

  const combined = Array.from(deduped.values());
  lastHttpStatus = latestHttp;
  lastContentType = latestType;
  activeSourceFormat = currentFormat;
  activeSourceLabel = currentSourceLabel;
  lastIssStatus = `${issStatus} [${currentFormat}]`;

  if (combined.length > 0) {
    memoryRecords = combined;
    cacheTimestamp = Date.now();
    consecutiveFailures = 0;
    fallbackBackoffUntil = 0;
    lastTotalFetched = totalRaw;
    lastRejectedCount = totalRejected;
    await writeDiskCache();

    console.info(
      `[SatGuard Orbital] Ingested ${combined.length} valid records (raw=${totalRaw}, rejected=${totalRejected}, HTTP=${latestHttp ?? 'n/a'}, source=${currentFormat}). ${issStatus}`
    );

    return { ok: true, cacheState: 'fresh' };
  }

  consecutiveFailures += 1;
  const fallbackBackoffMs = Math.min(
    5 * 60 * 1000,
    15 * 1000 * Math.pow(2, consecutiveFailures - 1)
  );
  fallbackBackoffUntil = Date.now() + fallbackBackoffMs;

  console.warn(
    `[SatGuard Orbital] Catalog refresh failed (${firstErrorKind ?? 'unknown'}): ${firstErrorMsg ?? 'No records retrieved'}`
  );

  if (memoryRecords.length > 0) {
    return {
      ok: false,
      cacheState: 'stale_fallback',
      error: firstErrorMsg ?? 'Using stale cached catalog after provider failure.',
      errorKind: firstErrorKind,
    };
  }

  return {
    ok: false,
    cacheState: 'empty',
    error: firstErrorMsg ?? 'Orbital catalog providers unavailable.',
    errorKind: firstErrorKind ?? 'unreachable',
  };
}

async function ensureCatalogCache(forceRefresh = false): Promise<FetchCycleOutcome> {
  if (process.env.NODE_ENV === 'test' && customFetchFn === fetch) {
    return {
      ok: false,
      cacheState: 'empty',
      errorKind: 'unreachable',
      error: 'Live CelesTrak fetches disabled in unit tests unless mocked.',
    };
  }

  if (memoryRecords.length === 0) {
    await readDiskCache();
  }

  const now = Date.now();
  const cacheAgeMs = cacheTimestamp > 0 ? now - cacheTimestamp : Infinity;
  const cacheIsFresh = memoryRecords.length > 0 && cacheAgeMs < CACHE_TTL_MS;

  if (cacheIsFresh) {
    return {
      ok: true,
      cacheState: 'cached',
    };
  }

  if (!forceRefresh && now < fallbackBackoffUntil) {
    const waitSec = Math.ceil((fallbackBackoffUntil - now) / 1000);
    if (memoryRecords.length > 0) {
      return {
        ok: false,
        cacheState: 'stale_fallback',
        errorKind: lastHttpStatus === 403 || lastHttpStatus === 429 ? 'rate_limited' : 'unreachable',
        error: `Provider cooldown active (${waitSec}s remaining). Displaying cached catalog.`,
      };
    }
    return {
      ok: false,
      cacheState: 'empty',
      errorKind: lastHttpStatus === 403 || lastHttpStatus === 429 ? 'rate_limited' : 'unreachable',
      error: `Fallback retry cooldown (${waitSec}s remaining). Click Retry to query public mirrors again.`,
    };
  }

  if (forceRefresh && cacheTimestamp > 0 && cacheAgeMs < CACHE_TTL_MS && memoryRecords.length > 0) {
    return {
      ok: true,
      cacheState: 'cached',
    };
  }

  if (!inFlightFetch) {
    inFlightFetch = performCatalogFetch().finally(() => {
      inFlightFetch = null;
    });
  }

  return inFlightFetch;
}

export async function getOrbitalFeed(forceRefresh = false): Promise<OrbitalFeedResponse> {
  const now = new Date();
  const outcome = await ensureCatalogCache(forceRefresh);

  if (memoryRecords.length === 0) {
    return {
      status: 'unavailable',
      classification: 'UNAVAILABLE_DATA',
      source: 'CelesTrak Public GP Catalog (OMM JSON/CSV)',
      fetchedAt: now.toISOString(),
      note: 'Orbital elements are unavailable; Earth visualization remains active without fabricated positions.',
      error: outcome.error ?? 'CelesTrak GP catalog unavailable.',
      errorKind: outcome.errorKind ?? 'unreachable',
      satellites: [],
      categories: [],
      diagnostics: {
        providerStatus: outcome.errorKind ?? 'unavailable',
        httpStatus: lastHttpStatus,
        contentType: lastContentType,
        format: 'OMM JSON + OMM CSV',
        totalRecordsFetched: lastTotalFetched,
        validRecordsParsed: 0,
        rejectedRecords: lastRejectedCount,
        propagatedSuccessCount: 0,
        propagatedFailureCount: 0,
        cacheState: 'empty',
        nextRefreshAllowedAt: new Date(
          (cacheTimestamp || Date.now()) + CACHE_TTL_MS
        ).toISOString(),
        lastAttemptAt: new Date(lastAttemptTimestamp || Date.now()).toISOString(),
        errorKind: outcome.errorKind,
        issVerificationStatus: lastIssStatus,
      },
    };
  }

  const retrievalIso = new Date(cacheTimestamp || Date.now()).toISOString();
  const satellites: PropagatedSatellite[] = [];
  let propagatedFailureCount = 0;

  for (const record of memoryRecords) {
    const propagated = propagateRecord(record, now, retrievalIso);
    if (propagated) {
      satellites.push(propagated);
    } else {
      propagatedFailureCount += 1;
    }
  }

  const statusNote =
    outcome.cacheState === 'stale_fallback'
      ? `Showing cached catalog (${outcome.error ?? 'provider temporarily unavailable'}). Positions calculated via SGP4.`
      : outcome.cacheState === 'cached'
        ? 'Serving cached CelesTrak OMM catalog (2-hour policy TTL). Positions calculated via SGP4, not live GPS.'
        : 'Positions and Keplerian elements calculated via SGP4 from CelesTrak OMM JSON/CSV feeds, not direct GPS telemetry.';

  return {
    status: satellites.length > 0 ? 'ok' : 'unavailable',
    classification: satellites.length > 0 ? 'DERIVED_DATA' : 'UNAVAILABLE_DATA',
    source: activeSourceLabel,
    fetchedAt: retrievalIso,
    note: statusNote,
    error: outcome.cacheState === 'stale_fallback' ? outcome.error : undefined,
    errorKind: outcome.cacheState === 'stale_fallback' ? outcome.errorKind : undefined,
    satellites,
    categories: computeCategorySummary(satellites),
    diagnostics: {
      providerStatus: outcome.cacheState === 'stale_fallback' ? 'stale_fallback' : 'ok',
      httpStatus: lastHttpStatus,
      contentType: lastContentType,
      format: activeSourceFormat,
      totalRecordsFetched: lastTotalFetched,
      validRecordsParsed: memoryRecords.length,
      rejectedRecords: lastRejectedCount,
      propagatedSuccessCount: satellites.length,
      propagatedFailureCount,
      cacheState: outcome.cacheState,
      nextRefreshAllowedAt: new Date(
        (cacheTimestamp || Date.now()) + CACHE_TTL_MS
      ).toISOString(),
      lastAttemptAt: new Date(lastAttemptTimestamp || Date.now()).toISOString(),
      errorKind: outcome.errorKind,
      issVerificationStatus: lastIssStatus,
    },
  };
}

function calculateNextPass(
  satrec: satellite.SatRec,
  startTime: Date,
  observerLat: number,
  observerLon: number
): NextPassPrediction {
  const observerGd = {
    longitude: satellite.degreesToRadians(observerLon),
    latitude: satellite.degreesToRadians(observerLat),
    height: 0.05,
  };

  let aosIso: string | null = null;
  let losIso: string | null = null;
  let maxEl = -90;
  let inPass = false;

  const totalMinutes = 24 * 60;
  for (let min = 0; min <= totalMinutes; min += 2) {
    const t = new Date(startTime.getTime() + min * 60 * 1000);
    const pv = satellite.propagate(satrec, t);
    if (!pv || !pv.position || typeof pv.position === 'boolean') continue;

    const gmst = satellite.gstime(t);
    const posEcf = satellite.eciToEcf(pv.position, gmst);
    const look = satellite.ecfToLookAngles(observerGd, posEcf);
    const elevationDeg = (look.elevation * 180) / Math.PI;

    if (elevationDeg >= 10) {
      if (!inPass) {
        inPass = true;
        aosIso = t.toISOString();
        maxEl = elevationDeg;
      } else if (elevationDeg > maxEl) {
        maxEl = elevationDeg;
      }
    } else if (inPass) {
      losIso = t.toISOString();
      break;
    }
  }

  if (!aosIso) {
    return {
      available: false,
      observerLat,
      observerLon,
      aosIso: null,
      losIso: null,
      maxElevationDeg: null,
      countdownSec: null,
      note: 'No pass above 10° elevation calculated within the next 24h for these observer coordinates.',
    };
  }

  const countdownSec = Math.max(
    0,
    Math.round((new Date(aosIso).getTime() - startTime.getTime()) / 1000)
  );

  return {
    available: true,
    observerLat,
    observerLon,
    aosIso,
    losIso,
    maxElevationDeg: Number(maxEl.toFixed(1)),
    countdownSec,
    note: 'Calculated via SGP4 topocentric look angles above 10° minimum elevation mask.',
  };
}

export async function propagateSatelliteAtTime(options: {
  noradId: number;
  timestampIso?: string;
  horizonHours?: number;
  observerLat?: number | null;
  observerLon?: number | null;
}): Promise<OrbitPropagationResponse> {
  const targetDate =
    options.timestampIso && !Number.isNaN(Date.parse(options.timestampIso))
      ? new Date(options.timestampIso)
      : new Date();
  const horizonHours = Math.min(720, Math.max(1, options.horizonHours ?? 24));

  const outcome = await ensureCatalogCache(false);
  if (memoryRecords.length === 0) {
    return {
      status: 'unavailable',
      classification: 'UNAVAILABLE_DATA',
      source: 'CelesTrak Public GP Catalog (OMM JSON/CSV)',
      fetchedAt: new Date().toISOString(),
      targetTimestamp: targetDate.toISOString(),
      horizonHours,
      note: 'Orbital elements are unavailable; propagation cannot proceed.',
      error: outcome.error,
      satellite: null,
      predictionPoints: [],
      nextPass: {
        available: false,
        observerLat: null,
        observerLon: null,
        aosIso: null,
        losIso: null,
        maxElevationDeg: null,
        countdownSec: null,
        note: 'Orbital elements unavailable.',
      },
    };
  }

  const record = memoryRecords.find((item) => item.noradId === options.noradId);
  if (!record) {
    return {
      status: 'invalid',
      classification: 'UNAVAILABLE_DATA',
      source: 'CelesTrak Public GP Catalog (OMM JSON/CSV)',
      fetchedAt: new Date(cacheTimestamp || Date.now()).toISOString(),
      targetTimestamp: targetDate.toISOString(),
      horizonHours,
      note: `NORAD ID ${options.noradId} is not in the currently cached catalog.`,
      error: `Satellite NORAD ${options.noradId} not found in active catalog.`,
      satellite: null,
      predictionPoints: [],
      nextPass: {
        available: false,
        observerLat: null,
        observerLon: null,
        aosIso: null,
        losIso: null,
        maxElevationDeg: null,
        countdownSec: null,
        note: 'Valid satellite selection required.',
      },
    };
  }

  const retrievalIso = new Date(cacheTimestamp || Date.now()).toISOString();
  const propagated = propagateRecord(record, targetDate, retrievalIso);
  const init = ommRecordToSatRec(record);

  if (!propagated || !init) {
    return {
      status: 'unavailable',
      classification: 'UNAVAILABLE_DATA',
      source: 'CelesTrak Public GP Catalog (OMM JSON/CSV)',
      fetchedAt: retrievalIso,
      targetTimestamp: targetDate.toISOString(),
      horizonHours,
      note: 'SGP4 propagation decayed or failed at requested timestamp.',
      error: 'SGP4 propagation did not converge for this timestamp.',
      satellite: null,
      predictionPoints: [],
      nextPass: {
        available: false,
        observerLat: null,
        observerLon: null,
        aosIso: null,
        losIso: null,
        maxElevationDeg: null,
        countdownSec: null,
        note: 'Propagation unavailable.',
      },
    };
  }

  const predictionPoints: OrbitPredictionPoint[] = [];
  const sampleCount = 72;
  const horizonMs = horizonHours * 60 * 60 * 1000;

  for (let i = 0; i <= sampleCount; i += 1) {
    const t = new Date(targetDate.getTime() + (i / sampleCount) * horizonMs);
    const pv = satellite.propagate(init.satrec, t);
    if (
      pv &&
      pv.position &&
      typeof pv.position !== 'boolean' &&
      pv.velocity &&
      typeof pv.velocity !== 'boolean'
    ) {
      const gmst = satellite.gstime(t);
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const vel = Math.sqrt(
        pv.velocity.x * pv.velocity.x +
          pv.velocity.y * pv.velocity.y +
          pv.velocity.z * pv.velocity.z
      );
      const sLat = satellite.degreesLat(geo.latitude);
      const sLon = satellite.degreesLong(geo.longitude);
      const sAlt = geo.height;

      if (Number.isFinite(sLat) && Number.isFinite(sLon) && Number.isFinite(sAlt)) {
        predictionPoints.push({
          timestamp: t.toISOString(),
          label:
            horizonHours <= 24
              ? `${t.toISOString().slice(11, 16)} UTC`
              : t.toISOString().slice(5, 16).replace('T', ' '),
          lat: Number(sLat.toFixed(2)),
          lon: Number(sLon.toFixed(2)),
          altKm: Number(sAlt.toFixed(1)),
          velocityKmS: Number(vel.toFixed(2)),
        });
      }
    }
  }

  const hasValidObserver =
    typeof options.observerLat === 'number' &&
    typeof options.observerLon === 'number' &&
    Number.isFinite(options.observerLat) &&
    Number.isFinite(options.observerLon) &&
    options.observerLat >= -90 &&
    options.observerLat <= 90 &&
    options.observerLon >= -180 &&
    options.observerLon <= 180;

  const nextPass: NextPassPrediction = hasValidObserver
    ? calculateNextPass(
        init.satrec,
        targetDate,
        options.observerLat as number,
        options.observerLon as number
      )
    : {
        available: false,
        observerLat: null,
        observerLon: null,
        aosIso: null,
        losIso: null,
        maxElevationDeg: null,
        countdownSec: null,
        note: 'Provide observer latitude and longitude to calculate a validated SGP4 next-pass prediction.',
      };

  return {
    status: 'ok',
    classification: 'DERIVED_DATA',
    source: 'CelesTrak Public GP Catalog (OMM JSON/CSV) + SGP4',
    fetchedAt: retrievalIso,
    targetTimestamp: targetDate.toISOString(),
    horizonHours,
    note: 'Derived SGP4 trajectory over the selected horizon — not live spacecraft GPS telemetry.',
    satellite: propagated,
    predictionPoints,
    nextPass,
  };
}
