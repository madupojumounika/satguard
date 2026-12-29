import type { DataClassification } from '../types/mission';
import type {
  DataQualityMetrics,
  DownloadJobStatus,
  NormalizedTelemetryRecord,
  TelemetryChannelSchema,
  TelemetryDatasetDefinition,
  TelemetryQuickInsight,
  TelemetryRangeKey,
  TelemetryRecordsResponse,
  TelemetrySeriesResponse,
  TelemetrySummaryResponse,
  ZenodoFileMeta,
} from '../types/telemetry';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function requestTelemetryJson<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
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
          : `Telemetry API request failed (${response.status})`
    );
  }
  return payload as T;
}

function buildQueryParams(options: {
  datasetId: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  start?: string;
  end?: string;
  subsystem?: string;
  classification?: string;
  q?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}): string {
  const params = new URLSearchParams({ datasetId: options.datasetId });
  if (options.channels && options.channels.length > 0) {
    params.set('channels', options.channels.join(','));
  }
  if (options.range) params.set('range', options.range);
  if (options.start) params.set('start', options.start);
  if (options.end) params.set('end', options.end);
  if (options.subsystem && options.subsystem !== 'all') {
    params.set('subsystem', options.subsystem);
  }
  if (options.classification && options.classification !== 'all') {
    params.set('classification', options.classification);
  }
  if (options.q) params.set('q', options.q);
  if (options.sortDir) params.set('sortDir', options.sortDir);
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));
  return params.toString();
}

export const telemetryApi = {
  getDatasets(signal?: AbortSignal): Promise<{
    datasets: TelemetryDatasetDefinition[];
    retrievedAt: string;
  }> {
    return requestTelemetryJson('/telemetry/datasets', { signal });
  },

  getDatasetDetails(
    datasetId: string,
    signal?: AbortSignal
  ): Promise<{
    dataset: TelemetryDatasetDefinition;
    channels: TelemetryChannelSchema[];
  }> {
    return requestTelemetryJson(`/telemetry/datasets/${encodeURIComponent(datasetId)}`, {
      signal,
    });
  },

  syncZenodoMetadata(datasetId: string): Promise<{
    dataset: TelemetryDatasetDefinition;
    files: ZenodoFileMeta[];
  }> {
    return requestTelemetryJson(
      `/telemetry/datasets/${encodeURIComponent(datasetId)}/sync-zenodo`,
      { method: 'POST' }
    );
  },

  startDatasetDownload(
    datasetId: string,
    options?: {
      fileKey?: string;
      confirmLargeDownload?: boolean;
      overwrite?: boolean;
    }
  ): Promise<{
    requiresConfirmation: boolean;
    file: ZenodoFileMeta;
    availableDiskBytes: number | null;
    status: DownloadJobStatus;
  }> {
    return requestTelemetryJson(
      `/telemetry/datasets/${encodeURIComponent(datasetId)}/download`,
      {
        method: 'POST',
        body: JSON.stringify(options ?? {}),
      }
    );
  },

  getDownloadStatus(datasetId: string): Promise<{ status: DownloadJobStatus }> {
    return requestTelemetryJson(
      `/telemetry/datasets/${encodeURIComponent(datasetId)}/download-status`
    );
  },

  cancelDatasetDownload(
    datasetId: string
  ): Promise<{ cancelled: boolean; status: DownloadJobStatus }> {
    return requestTelemetryJson(
      `/telemetry/datasets/${encodeURIComponent(datasetId)}/download/cancel`,
      { method: 'POST' }
    );
  },

  importCsvDataset(payload: {
    datasetId?: string;
    name: string;
    schemaType: 'opssat' | 'esa' | 'generic';
    classification: Extract<
      DataClassification,
      'HISTORICAL_REAL_DATA' | 'OPERATOR_SUPPLIED_ORBIT_DATA' | 'SIMULATED_DATA'
    >;
    missionId: string;
    spacecraftId: string;
    csvText: string;
    labelsCsvText?: string;
  }): Promise<{
    dataset: TelemetryDatasetDefinition;
    ingestedRecords: number;
    rejectedRows: number;
    channelsCount: number;
  }> {
    return requestTelemetryJson('/telemetry/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSummary(
    options: {
      datasetId: string;
      channels?: string[];
      range?: TelemetryRangeKey;
      start?: string;
      end?: string;
    },
    signal?: AbortSignal
  ): Promise<TelemetrySummaryResponse> {
    return requestTelemetryJson(`/telemetry/summary?${buildQueryParams(options)}`, {
      signal,
    });
  },

  getSeries(
    options: {
      datasetId: string;
      channels?: string[];
      range?: TelemetryRangeKey;
      start?: string;
      end?: string;
    },
    signal?: AbortSignal
  ): Promise<TelemetrySeriesResponse> {
    return requestTelemetryJson(`/telemetry/series?${buildQueryParams(options)}`, {
      signal,
    });
  },

  getRecords(
    options: {
      datasetId: string;
      channels?: string[];
      range?: TelemetryRangeKey;
      start?: string;
      end?: string;
      subsystem?: string;
      classification?: string;
      q?: string;
      sortDir?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
    signal?: AbortSignal
  ): Promise<TelemetryRecordsResponse> {
    return requestTelemetryJson(`/telemetry/records?${buildQueryParams(options)}`, {
      signal,
    });
  },

  getRecordDetails(
    recordId: string,
    datasetId: string
  ): Promise<{ record: NormalizedTelemetryRecord }> {
    return requestTelemetryJson(
      `/telemetry/records/${encodeURIComponent(recordId)}?datasetId=${encodeURIComponent(
        datasetId
      )}`
    );
  },

  getDataQuality(
    options: {
      datasetId: string;
      channels?: string[];
      range?: TelemetryRangeKey;
      start?: string;
      end?: string;
    },
    signal?: AbortSignal
  ): Promise<{
    datasetId: string;
    classification: DataClassification;
    source: string;
    quality: DataQualityMetrics;
  }> {
    return requestTelemetryJson(`/telemetry/data-quality?${buildQueryParams(options)}`, {
      signal,
    });
  },

  getInsights(
    options: {
      datasetId: string;
      channels?: string[];
      range?: TelemetryRangeKey;
      start?: string;
      end?: string;
    },
    signal?: AbortSignal
  ): Promise<{
    datasetId: string;
    classification: DataClassification;
    insights: TelemetryQuickInsight[];
    processedAt: string;
  }> {
    return requestTelemetryJson(`/telemetry/insights?${buildQueryParams(options)}`, {
      signal,
    });
  },

  async downloadExport(options: {
    datasetId: string;
    channels?: string[];
    range?: TelemetryRangeKey;
    start?: string;
    end?: string;
    format: 'csv' | 'json';
  }): Promise<void> {
    const qs = `${buildQueryParams(options)}&format=${options.format}`;
    const response = await fetch(`${API_BASE}/telemetry/export?${qs}`, {
      credentials: 'include',
    });
    if (!response.ok) {
      throw new Error(`Telemetry export failed (${response.status})`);
    }
    const text = await response.text();
    const blob = new Blob([text], {
      type: options.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${options.datasetId}-telemetry.${options.format}`;
    link.click();
    URL.revokeObjectURL(url);
  },
};
