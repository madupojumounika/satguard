import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';
import { setAnomalyStorageRootForTesting } from '../services/anomalyDetectionService.js';
import { setFaultStorageRootForTesting } from '../services/faultDiagnosisService.js';
import { clearTelemetryDatasetCaches } from '../services/telemetryDatasetService.js';
import { setDatasetsStorageRoot } from '../services/zenodoDownloadService.js';

describe('SatGuard AI Fault Diagnosis & Engineering Investigation API', () => {
  const tempRoot = path.join(os.tmpdir(), `satguard-fault-test-${Date.now()}`);
  const storePath = path.join(tempRoot, 'users.json');
  const datasetsDir = path.join(tempRoot, 'datasets');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);
  let authToken = '';

  beforeAll(async () => {
    await fs.mkdir(datasetsDir, { recursive: true });
    setDatasetsStorageRoot(datasetsDir);
    setAnomalyStorageRootForTesting(tempRoot);
    setFaultStorageRootForTesting(tempRoot);
    clearTelemetryDatasetCaches();

    const opsDir = path.join(datasetsDir, 'opssat-ad-15108715');
    await fs.mkdir(opsDir, { recursive: true });
    const baseMs = Date.parse('2023-06-15T08:00:00Z');
    const lines = ['channel,timestamp,value,label,sampling,anomaly,segment,train'];
    for (let i = 0; i < 36; i++) {
      const ts = new Date(baseMs + i * 60_000).toISOString();
      const anom = i >= 26 && i <= 30;
      const anomFlag = anom ? '1' : '0';
      const val = anom ? (820 + i * 15).toFixed(2) : (11.5 + (i % 3) * 0.3).toFixed(2);
      lines.push(`CADC0872,${ts},${val},anomaly,1,${anomFlag},12,1`);
      lines.push(`CADC0873,${ts},${(anom ? 405 + i : 9.8 + (i % 4) * 0.2).toFixed(2)},anomaly,1,${anomFlag},12,1`);
    }
    await fs.writeFile(path.join(opsDir, 'segments.csv'), lines.join('\n'), 'utf8');

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Fault Lead Engineer',
      email: `fault-${Date.now()}@satguard.test`,
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    authToken = signup.body.token as string;
  });

  afterAll(async () => {
    setDatasetsStorageRoot(null);
    setAnomalyStorageRootForTesting(null);
    setFaultStorageRootForTesting(null);
    clearTelemetryDatasetCaches();
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('analyzes OPS-SAT Page 08 anomaly into candidate causes without fabricating confidence, maps ADCS twin component, persists notes & edits, confirms fault only via human action, and exports report', async () => {
    const analyzeRes = await request(app)
      .post('/api/fault-diagnosis/analyze')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        datasetId: 'opssat-ad-15108715',
        range: '24h',
      });

    expect(analyzeRes.status).toBe(200);
    const inv = analyzeRes.body.investigation;
    expect(inv).toBeTruthy();
    expect(inv.datasetClassification).toBe('HISTORICAL_REAL_DATA');
    expect(inv.confidencePct).toBeNull();
    expect(inv.validationNotice).toContain('not validated');
    expect(inv.componentRelationship.mapped).toBe(true);
    expect(inv.componentRelationship.componentId).toBe('adcs-wheels');
    expect(inv.candidateCauses.length).toBeGreaterThanOrEqual(2);

    const evRes = await request(app)
      .get(`/api/fault-diagnosis/evidence/${inv.anomalyId}?datasetId=opssat-ad-15108715`)
      .set('Authorization', `Bearer ${authToken}`);
    expect(evRes.status).toBe(200);
    expect(evRes.body.records.length).toBeGreaterThan(0);

    const noteRes = await request(app)
      .post('/api/fault-diagnosis/notes')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        investigationId: inv.investigationId,
        note: 'Initial cross-axis magnetometer spike observed.',
        alternativeExplanation: 'Geomagnetic pass transient.',
        evidenceReviewed: true,
        decision: 'Human Review Required',
      });
    expect(noteRes.status).toBe(201);
    const noteId = noteRes.body.investigation.notes[0].id as string;

    const editRes = await request(app)
      .patch(`/api/fault-diagnosis/notes/${noteId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        investigationId: inv.investigationId,
        note: 'Updated: Verified concurrent CADC0872 and CADC0873 deviation.',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.investigation.notes[0].note).toContain('Updated:');

    const confirmRes = await request(app)
      .patch(`/api/fault-diagnosis/investigations/${inv.investigationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ confirmFault: true });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.investigation.classification).toBe('HUMAN_CONFIRMED_FAULT');
    expect(confirmRes.body.investigation.humanConfirmedBy).toBe('Fault Lead Engineer');

    const alert1 = await request(app)
      .post('/api/fault-diagnosis/alerts')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ investigationId: inv.investigationId });
    expect(alert1.status).toBe(200);
    expect(alert1.body.duplicate).toBe(false);

    const alert2 = await request(app)
      .post('/api/fault-diagnosis/alerts')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ investigationId: inv.investigationId });
    expect(alert2.status).toBe(200);
    expect(alert2.body.duplicate).toBe(true);

    const jsonReport = await request(app)
      .post('/api/fault-diagnosis/reports')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ investigationId: inv.investigationId, format: 'json' });
    expect(jsonReport.status).toBe(200);
    expect(jsonReport.body.sections['10_diagnosisResult'].conclusion).toBe(
      'POTENTIAL FAULT IDENTIFIED'
    );

    const csvReport = await request(app)
      .post('/api/fault-diagnosis/reports')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ investigationId: inv.investigationId, format: 'csv' });
    expect(csvReport.status).toBe(200);
    expect(csvReport.text).toContain('HUMAN_CONFIRMED_FAULT');
  });

  it('keeps unknown mappings unmapped and returns INSUFFICIENT EVIDENCE on anonymized ESA channels', async () => {
    const esaImport = await request(app)
      .post('/api/telemetry/import')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'ESA Anonymized Slice',
        schemaType: 'esa',
        classification: 'HISTORICAL_REAL_DATA',
        missionId: 'ESA-Mission1',
        spacecraftId: 'ESA Spacecraft',
        csvText: [
          'timestamp,channel_41,channel_44',
          '2020-01-01T00:00:00Z,0.10,0.50',
          '2020-01-01T00:01:00Z,0.11,0.51',
          '2020-01-01T00:02:00Z,0.10,0.49',
          '2020-01-01T00:03:00Z,0.95,0.52',
          '2020-01-01T00:04:00Z,0.12,0.50',
        ].join('\n'),
        labelsCsvText: [
          'ID,Channel,StartTime,EndTime,Category',
          'id_1,channel_41,2020-01-01T00:02:30Z,2020-01-01T00:03:30Z,Anomaly',
        ].join('\n'),
      });
    expect(esaImport.status).toBe(201);
    const datasetId = esaImport.body.dataset.datasetId;

    const analyzeRes = await request(app)
      .post('/api/fault-diagnosis/analyze')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ datasetId, range: '24h' });

    expect(analyzeRes.status).toBe(200);
    const inv = analyzeRes.body.investigation;
    expect(inv.componentRelationship.mapped).toBe(false);
    expect(inv.componentRelationship.status).toBe('unknown_relationship');
    expect(inv.conclusion).toBe('INSUFFICIENT EVIDENCE');
    expect(inv.classification).toBe('INSUFFICIENT_EVIDENCE');
    expect(inv.confidencePct).toBeNull();
  });
});
