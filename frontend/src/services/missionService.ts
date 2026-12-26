import type {
  AlertsResponse,
  MissionOverviewResponse,
  OrbitalFeedResponse,
  TelemetryFeedResponse,
  TimeRangeKey,
} from '../types/mission';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function requestMissionJson<T>(path: string): Promise<T> {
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
      typeof payload?.message === 'string'
        ? payload.message
        : `Mission API request failed (${response.status})`
    );
  }

  return payload as T;
}

export const missionService = {
  getOverview(options?: {
    refresh?: boolean;
    healthMode?: 'available' | 'unavailable';
  }): Promise<MissionOverviewResponse> {
    const params = new URLSearchParams();
    if (options?.refresh) params.set('refresh', 'true');
    if (options?.healthMode) params.set('healthMode', options.healthMode);
    const qs = params.toString();
    return requestMissionJson<MissionOverviewResponse>(
      `/mission/overview${qs ? `?${qs}` : ''}`
    );
  },

  getOrbits(options?: { refresh?: boolean; q?: string }): Promise<OrbitalFeedResponse> {
    const params = new URLSearchParams();
    if (options?.refresh) params.set('refresh', 'true');
    if (options?.q?.trim()) params.set('q', options.q.trim());
    const qs = params.toString();
    return requestMissionJson<OrbitalFeedResponse>(
      `/mission/orbits${qs ? `?${qs}` : ''}`
    );
  },

  getTelemetry(options?: {
    range?: TimeRangeKey;
    satellite?: string;
  }): Promise<TelemetryFeedResponse> {
    const params = new URLSearchParams();
    if (options?.range) params.set('range', options.range);
    if (options?.satellite) params.set('satellite', options.satellite);
    const qs = params.toString();
    return requestMissionJson<TelemetryFeedResponse>(
      `/mission/telemetry${qs ? `?${qs}` : ''}`
    );
  },

  getAlerts(): Promise<AlertsResponse> {
    return requestMissionJson<AlertsResponse>('/mission/alerts');
  },
};
