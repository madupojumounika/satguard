import type {
  FaultAnalyzeResponse,
  FaultEvidenceBundle,
  FaultInvestigationRecord,
  FaultReportPayload,
  InvestigationClassification,
  InvestigationWorkflowStatus,
} from '../types/faultDiagnosis';
import type { TelemetryRangeKey } from '../types/telemetry';

async function requestFaultJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Fault diagnosis request failed (${res.status})`;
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

export const faultApi = {
  analyzeAnomaly(payload: {
    datasetId?: string;
    runId?: string;
    anomalyId?: string;
    range?: TelemetryRangeKey;
  }): Promise<FaultAnalyzeResponse> {
    return requestFaultJson('/api/fault-diagnosis/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listInvestigations(
    datasetId?: string
  ): Promise<{ investigations: FaultInvestigationRecord[] }> {
    const params = new URLSearchParams();
    if (datasetId) params.set('datasetId', datasetId);
    return requestFaultJson(`/api/fault-diagnosis/investigations?${params.toString()}`);
  },

  getEvidence(
    anomalyId: string,
    datasetId?: string,
    range?: TelemetryRangeKey
  ): Promise<FaultEvidenceBundle> {
    const params = new URLSearchParams();
    if (datasetId) params.set('datasetId', datasetId);
    if (range) params.set('range', range);
    return requestFaultJson(
      `/api/fault-diagnosis/evidence/${encodeURIComponent(anomalyId)}?${params.toString()}`
    );
  },

  updateInvestigation(
    investigationId: string,
    payload: {
      workflowStatus?: InvestigationWorkflowStatus;
      classification?: Exclude<InvestigationClassification, 'HUMAN_CONFIRMED_FAULT'>;
      confirmFault?: boolean;
    }
  ): Promise<{ investigation: FaultInvestigationRecord }> {
    return requestFaultJson(
      `/api/fault-diagnosis/investigations/${encodeURIComponent(investigationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  addNote(payload: {
    investigationId: string;
    note: string;
    alternativeExplanation?: string;
    evidenceReviewed?: boolean;
    decision?: InvestigationWorkflowStatus;
  }): Promise<{ investigation: FaultInvestigationRecord }> {
    return requestFaultJson('/api/fault-diagnosis/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  editNote(
    noteId: string,
    payload: {
      investigationId: string;
      note: string;
      alternativeExplanation?: string;
      evidenceReviewed?: boolean;
    }
  ): Promise<{ investigation: FaultInvestigationRecord }> {
    return requestFaultJson(
      `/api/fault-diagnosis/notes/${encodeURIComponent(noteId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  promoteAlert(
    investigationId: string
  ): Promise<{ investigation: FaultInvestigationRecord; duplicate: boolean }> {
    return requestFaultJson('/api/fault-diagnosis/alerts', {
      method: 'POST',
      body: JSON.stringify({ investigationId }),
    });
  },

  generateJsonReport(investigationId: string): Promise<FaultReportPayload> {
    return requestFaultJson('/api/fault-diagnosis/reports', {
      method: 'POST',
      body: JSON.stringify({ investigationId, format: 'json' }),
    });
  },

  async downloadCsvReport(investigationId: string): Promise<void> {
    const res = await fetch('/api/fault-diagnosis/reports', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ investigationId, format: 'csv' }),
    });
    if (!res.ok) {
      throw new Error(`CSV export failed (${res.status})`);
    }
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${investigationId}-fault-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
