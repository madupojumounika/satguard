import * as satellite from 'satellite.js';

export type DataClassification =
  | 'REAL_PUBLIC_DATA'
  | 'HISTORICAL_REAL_DATA'
  | 'DERIVED_DATA'
  | 'SIMULATED_DATA'
  | 'AI_ESTIMATE'
  | 'UNAVAILABLE_DATA';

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

const TARGET_NORAD_IDS = [25544, 43013, 33591, 25994, 27424, 40697, 20580, 49260];
const CELESTRAK_TLE_URL = `https://celestrak.org/NORAD/elements/gp.php?CATNR=${TARGET_NORAD_IDS.join(',')}&FORMAT=tle`;

interface CachedTleEntry {
  name: string;
  line1: string;
  line2: string;
}

let cachedTles: CachedTleEntry[] = [];
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

function parseTleFeed(rawText: string): CachedTleEntry[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: CachedTleEntry[] = [];
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const name = lines[i];
    const line1 = lines[i + 1];
    const line2 = lines[i + 2];
    if (line1.startsWith('1 ') && line2.startsWith('2 ')) {
      entries.push({ name, line1, line2 });
    }
  }
  return entries;
}

function propagateEntry(entry: CachedTleEntry, now: Date): PropagatedSatellite | null {
  const satrec = satellite.twoline2satrec(entry.line1, entry.line2);
  const posVel = satellite.propagate(satrec, now);
  if (
    !posVel ||
    !posVel.position ||
    typeof posVel.position === 'boolean' ||
    !posVel.velocity ||
    typeof posVel.velocity === 'boolean'
  ) {
    return null;
  }

  const gmst = satellite.gstime(now);
  const geo = satellite.eciToGeodetic(posVel.position, gmst);
  const latDeg = satellite.degreesLat(geo.latitude);
  const lonDeg = satellite.degreesLong(geo.longitude);
  const altKm = geo.height;

  const vx = posVel.velocity.x;
  const vy = posVel.velocity.y;
  const vz = posVel.velocity.z;
  const velocityKmS = Math.sqrt(vx * vx + vy * vy + vz * vz);

  const meanMotionRadPerMin = satrec.no;
  const orbitalPeriodMin = meanMotionRadPerMin > 0 ? (2 * Math.PI) / meanMotionRadPerMin : 92;
  const inclinationDeg = (satrec.inclo * 180) / Math.PI;

  const trajectory: TrajectoryPoint[] = [];
  const stepCount = 48;
  const periodMs = orbitalPeriodMin * 60 * 1000;
  for (let step = 0; step <= stepCount; step += 1) {
    const t = new Date(now.getTime() + (step / stepCount) * periodMs);
    const stepPv = satellite.propagate(satrec, t);
    if (stepPv && stepPv.position && typeof stepPv.position !== 'boolean') {
      const stepGmst = satellite.gstime(t);
      const stepGeo = satellite.eciToGeodetic(stepPv.position, stepGmst);
      trajectory.push({
        lat: Number(satellite.degreesLat(stepGeo.latitude).toFixed(2)),
        lon: Number(satellite.degreesLong(stepGeo.longitude).toFixed(2)),
        altKm: Number(stepGeo.height.toFixed(1)),
      });
    }
  }

  const epochYearShort = Number(entry.line1.slice(18, 20));
  const epochYear = epochYearShort >= 57 ? 1900 + epochYearShort : 2000 + epochYearShort;
  const epochDay = Number(entry.line1.slice(20, 32));
  const epochDate = new Date(Date.UTC(epochYear, 0, 1));
  epochDate.setTime(epochDate.getTime() + (epochDay - 1) * 86400 * 1000);

  return {
    noradId: Number(satrec.satnum),
    name: entry.name,
    line1: entry.line1,
    line2: entry.line2,
    epochIso: epochDate.toISOString(),
    latitudeDeg: Number(latDeg.toFixed(3)),
    longitudeDeg: Number(lonDeg.toFixed(3)),
    altitudeKm: Number(altKm.toFixed(1)),
    velocityKmS: Number(velocityKmS.toFixed(2)),
    orbitalPeriodMin: Number(orbitalPeriodMin.toFixed(1)),
    inclinationDeg: Number(inclinationDeg.toFixed(2)),
    trajectory,
    sourceClassification: 'REAL_PUBLIC_DATA',
    positionClassification: 'DERIVED_DATA',
    source: 'CelesTrak Public GP/TLE Catalog',
  };
}

export async function getOrbitalFeed(forceRefresh = false): Promise<OrbitalFeedResponse> {
  const now = new Date();

  if (forceRefresh || cachedTles.length === 0 || Date.now() - cacheTimestamp > CACHE_TTL_MS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const response = await fetch(CELESTRAK_TLE_URL, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok) {
        throw new Error(`CelesTrak responded with status ${response.status}`);
      }

      const raw = await response.text();
      const parsed = parseTleFeed(raw);
      if (parsed.length === 0) {
        throw new Error('CelesTrak returned zero valid TLE records.');
      }

      cachedTles = parsed;
      cacheTimestamp = Date.now();
    } catch (err) {
      if (cachedTles.length === 0) {
        return {
          status: 'unavailable',
          classification: 'UNAVAILABLE_DATA',
          source: 'CelesTrak Public GP/TLE Catalog',
          fetchedAt: now.toISOString(),
          note: 'Orbital propagation requires published CelesTrak orbital elements; no fabricated coordinates are shown.',
          error:
            err instanceof Error
              ? `CelesTrak catalog unreachable: ${err.message}`
              : 'CelesTrak catalog unreachable.',
          satellites: [],
        };
      }
    }
  }

  const satellites = cachedTles
    .map((entry) => propagateEntry(entry, now))
    .filter((item): item is PropagatedSatellite => item !== null);

  return {
    status: satellites.length > 0 ? 'ok' : 'unavailable',
    classification: satellites.length > 0 ? 'DERIVED_DATA' : 'UNAVAILABLE_DATA',
    source: 'CelesTrak Public TLE + SGP4 Propagation',
    fetchedAt: new Date(cacheTimestamp || Date.now()).toISOString(),
    note: 'Positions are SGP4-propagated from published CelesTrak orbital elements, not direct live GPS telemetry.',
    satellites,
  };
}
