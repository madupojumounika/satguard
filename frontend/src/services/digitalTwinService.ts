import type {
  ComponentHealthDetail,
  DigitalTwinStateResponse,
  InvestigationRecord,
  SpacecraftModelSummary,
  SubsystemCategory,
  TwinEventRecord,
  TwinTimeRange,
} from '../types/digitalTwin';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function requestTwinJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    ...init,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === 'string'
        ? payload.error
        : typeof payload?.message === 'string'
          ? payload.message
          : `Digital Twin API request failed (${response.status})`
    );
  }

  return payload as T;
}

export const digitalTwinService = {
  getModels(): Promise<{ models: SpacecraftModelSummary[] }> {
    return requestTwinJson<{ models: SpacecraftModelSummary[] }>('/digital-twin/models');
  },

  getModelDetails(modelId: string): Promise<{ model: SpacecraftModelSummary }> {
    return requestTwinJson<{ model: SpacecraftModelSummary }>(
      `/digital-twin/models/${encodeURIComponent(modelId)}`
    );
  },

  getModelComponents(
    modelId: string,
    scenario: 'benchmark' | 'no-telemetry' = 'benchmark'
  ): Promise<{
    modelId: string;
    subsystems: SubsystemCategory[];
    components: ComponentHealthDetail[];
    generatedAt: string;
  }> {
    return requestTwinJson(
      `/digital-twin/models/${encodeURIComponent(modelId)}/components?scenario=${scenario}`
    );
  },

  getState(options?: {
    modelId?: string;
    scenario?: 'benchmark' | 'no-telemetry';
    range?: TwinTimeRange;
    satellite?: string;
  }): Promise<DigitalTwinStateResponse> {
    const params = new URLSearchParams();
    if (options?.modelId) params.set('modelId', options.modelId);
    if (options?.scenario) params.set('scenario', options.scenario);
    if (options?.range) params.set('range', options.range);
    if (options?.satellite) params.set('satellite', options.satellite);
    const qs = params.toString();
    return requestTwinJson<DigitalTwinStateResponse>(
      `/digital-twin/state${qs ? `?${qs}` : ''}`
    );
  },

  getComponentTelemetry(componentId: string, modelId?: string, range: TwinTimeRange = '60m') {
    const params = new URLSearchParams({ range });
    if (modelId) params.set('modelId', modelId);
    return requestTwinJson(
      `/digital-twin/components/${encodeURIComponent(componentId)}/telemetry?${params.toString()}`
    );
  },

  getComponentHealth(componentId: string, modelId?: string) {
    const params = new URLSearchParams();
    if (modelId) params.set('modelId', modelId);
    const qs = params.toString();
    return requestTwinJson(
      `/digital-twin/components/${encodeURIComponent(componentId)}/health${qs ? `?${qs}` : ''}`
    );
  },

  getComponentAnomalies(componentId: string, modelId?: string) {
    const params = new URLSearchParams();
    if (modelId) params.set('modelId', modelId);
    const qs = params.toString();
    return requestTwinJson(
      `/digital-twin/components/${encodeURIComponent(componentId)}/anomalies${qs ? `?${qs}` : ''}`
    );
  },

  getComponentEvents(componentId: string, modelId?: string) {
    const params = new URLSearchParams();
    if (modelId) params.set('modelId', modelId);
    const qs = params.toString();
    return requestTwinJson(
      `/digital-twin/components/${encodeURIComponent(componentId)}/events${qs ? `?${qs}` : ''}`
    );
  },

  createEvent(payload: {
    componentId: string;
    componentName: string;
    eventType: TwinEventRecord['eventType'];
    summary: string;
  }): Promise<{ event: TwinEventRecord }> {
    return requestTwinJson<{ event: TwinEventRecord }>('/digital-twin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createInvestigation(payload: {
    componentId: string;
    componentName: string;
    anomalyId?: string;
    status: 'Open' | 'Investigating' | 'Resolved';
    note: string;
  }): Promise<{ investigation: InvestigationRecord }> {
    return requestTwinJson<{ investigation: InvestigationRecord }>(
      '/digital-twin/investigations',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};
