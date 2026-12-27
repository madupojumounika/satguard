import type {
  OrbitalCatalogResponse,
  OrbitPropagationResponse,
  SimulatedOrbitInput,
  SimulatedOrbitMetrics,
  TimeHorizonKey,
} from '../types/orbital';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

const EARTH_MU_KM3_S2 = 398600.4418;
const EARTH_RADIUS_KM = 6378.137;

export const TIME_HORIZON_HOURS: Record<TimeHorizonKey, number> = {
  '1h': 1,
  '6h': 6,
  '24h': 24,
  '7d': 168,
  '30d': 720,
};

async function requestOrbitalJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === 'string'
        ? payload.error
        : typeof payload?.message === 'string'
          ? payload.message
          : `Orbital API request failed (${response.status})`
    );
  }

  return payload as T;
}

export const orbitalService = {
  getCatalog(options?: {
    refresh?: boolean;
    q?: string;
    category?: string;
    objectType?: string;
  }): Promise<OrbitalCatalogResponse> {
    const params = new URLSearchParams();
    if (options?.refresh) params.set('refresh', 'true');
    if (options?.q?.trim()) params.set('q', options.q.trim());
    if (options?.category && options.category !== 'ALL') params.set('category', options.category);
    if (options?.objectType && options.objectType !== 'ALL') {
      params.set('objectType', options.objectType);
    }
    const qs = params.toString();
    return requestOrbitalJson<OrbitalCatalogResponse>(
      `/orbital/catalog${qs ? `?${qs}` : ''}`
    );
  },

  propagate(options: {
    noradId: number;
    timestamp?: string;
    horizonHours?: number;
    observerLat?: number | null;
    observerLon?: number | null;
  }): Promise<OrbitPropagationResponse> {
    const params = new URLSearchParams();
    params.set('noradId', String(options.noradId));
    if (options.timestamp) params.set('timestamp', options.timestamp);
    if (typeof options.horizonHours === 'number') {
      params.set('horizonHours', String(options.horizonHours));
    }
    if (typeof options.observerLat === 'number' && Number.isFinite(options.observerLat)) {
      params.set('observerLat', String(options.observerLat));
    }
    if (typeof options.observerLon === 'number' && Number.isFinite(options.observerLon)) {
      params.set('observerLon', String(options.observerLon));
    }
    return requestOrbitalJson<OrbitPropagationResponse>(
      `/orbital/propagate?${params.toString()}`
    );
  },

  getFavorites(): Promise<{ favoriteNoradIds: number[] }> {
    return requestOrbitalJson<{ favoriteNoradIds: number[] }>('/orbital/favorites');
  },

  async toggleFavorite(noradId: number): Promise<{
    favorited: boolean;
    favoriteNoradIds: number[];
  }> {
    const response = await fetch(`${API_BASE}/orbital/favorites/toggle`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ noradId }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof payload?.error === 'string'
          ? payload.error
          : `Failed to update favorites (${response.status})`
      );
    }
    return payload as { favorited: boolean; favoriteNoradIds: number[] };
  },

  getSpacecraftPhoto(options: {
    noradId: number;
    name: string;
    objectType: string;
  }): Promise<{
    available: boolean;
    imageUrl: string | null;
    title: string | null;
    nasaId: string | null;
    center: string | null;
    source: string;
    classification: 'REAL_PUBLIC_DATA' | 'UNAVAILABLE_DATA';
    reason?: string;
  }> {
    const params = new URLSearchParams({
      noradId: String(options.noradId),
      name: options.name,
      objectType: options.objectType,
    });
    return requestOrbitalJson(`/orbital/spacecraft-photo?${params.toString()}`);
  },
};

export function computeSimulatedOrbitMetrics(input: SimulatedOrbitInput): SimulatedOrbitMetrics {
  const e = Math.min(0.85, Math.max(0, input.eccentricity));
  const perigeeRadiusKm = EARTH_RADIUS_KM + Math.max(100, input.altitudeKm);
  const semiMajorAxisKm = perigeeRadiusKm / Math.max(0.15, 1 - e);
  const apogeeRadiusKm = semiMajorAxisKm * (1 + e);

  const perigeeKm = perigeeRadiusKm - EARTH_RADIUS_KM;
  const apogeeKm = apogeeRadiusKm - EARTH_RADIUS_KM;
  const orbitalPeriodMin =
    (2 * Math.PI * Math.sqrt(Math.pow(semiMajorAxisKm, 3) / EARTH_MU_KM3_S2)) / 60;

  const perigeeVelocityKmS = Math.sqrt(
    EARTH_MU_KM3_S2 * (2 / perigeeRadiusKm - 1 / semiMajorAxisKm)
  );
  const apogeeVelocityKmS = Math.sqrt(
    EARTH_MU_KM3_S2 * (2 / apogeeRadiusKm - 1 / semiMajorAxisKm)
  );
  const specificEnergyMjKg = -EARTH_MU_KM3_S2 / (2 * semiMajorAxisKm);

  return {
    semiMajorAxisKm: Number(semiMajorAxisKm.toFixed(1)),
    perigeeKm: Number(perigeeKm.toFixed(1)),
    apogeeKm: Number(apogeeKm.toFixed(1)),
    orbitalPeriodMin: Number(orbitalPeriodMin.toFixed(1)),
    perigeeVelocityKmS: Number(perigeeVelocityKmS.toFixed(2)),
    apogeeVelocityKmS: Number(apogeeVelocityKmS.toFixed(2)),
    specificEnergyMjKg: Number(specificEnergyMjKg.toFixed(2)),
    reentryRisk: perigeeKm < 160,
  };
}
