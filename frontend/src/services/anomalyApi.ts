import type {
  AnomalyDetectionRun,
  DetectedAnomalyEvent,
  DetectionHistorySummary,
  DetectionParameters,
  InvestigationStatus,
  PromotedAnomalyAlert,
} from '../types/anomaly';
import type { TelemetryRangeKey } from '../types/telemetry';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      if (body.error) message = body.error;
      else if (body.message) message = body.message;
    } catch {
      message = res.statusText || message;
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const anomalyApi = {
  runDetection(payload: {
    datasetId?: string;
    missionId?: string;
    spacecraftId?: string;
    channels?: string[];
    range?: TelemetryRangeKey;
    parameters?: Partial<DetectionParameters>;
  }): Promise<AnomalyDetectionRun> {
    return requestJson('/api/anomaly-detection/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getResults(datasetId?: string, range?: TelemetryRangeKey): Promise<AnomalyDetectionRun> {
    const params = new URLSearchParams();
    if (datasetId) params.set('datasetId', datasetId);
    if (range) params.set('range', range);
    return requestJson(`/api/anomaly-detection/results?${params.toString()}`);
  },

  getResultById(runId: string): Promise<AnomalyDetectionRun> {
    return requestJson(`/api/anomaly-detection/results/${encodeURIComponent(runId)}`);
  },

  getHistory(datasetId?: string): Promise<{ runs: DetectionHistorySummary[] }> {
    const params = new URLSearchParams();
    if (datasetId) params.set('datasetId', datasetId);
    return requestJson(`/api/anomaly-detection/history?${params.toString()}`);
  },

  saveInvestigationNote(
    runId: string,
    eventId: string,
    payload: { status: InvestigationStatus; note: string }
  ): Promise<{ event: DetectedAnomalyEvent }> {
    return requestJson(
      `/api/anomaly-detection/history/${encodeURIComponent(runId)}/events/${encodeURIComponent(eventId)}/investigate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  promoteToAlert(
    runId: string,
    eventId: string
  ): Promise<{ alert: PromotedAnomalyAlert; duplicate: boolean }> {
    return requestJson('/api/anomaly-detection/alerts', {
      method: 'POST',
      body: JSON.stringify({ runId, eventId }),
    });
  },

  listAlerts(): Promise<{ alerts: PromotedAnomalyAlert[] }> {
    return requestJson('/api/anomaly-detection/alerts');
  },
};
