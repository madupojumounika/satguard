import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';
import { setAnomalyStorageRootForTesting } from '../services/anomalyDetectionService.js';
import { clearTelemetryDatasetCaches } from '../services/telemetryDatasetService.js';
import { setDatasetsStorageRoot } from '../services/zenodoDownloadService.js';

describe('SatGuard AI Anomaly Detection Pipeline & Investigation API', () => {
  const tempRoot = path.join(os.tmpdir(), `satguard-anom-test-${Date.now()}`);
  const storePath = path.join(tempRoot, 'users.json');
  const datasetsDir = path.join(tempRoot, 'datasets');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);
  let authToken = '';

  beforeAll(async () => {
    await fs.mkdir(datasetsDir, { recursive: true });
    setDatasetsStorageRoot(datasetsDir);
    setAnomalyStorageRootForTesting(tempRoot);
    clearTelemetryDatasetCaches();

    const opsDir = path.join(datasetsDir, 'opssat-ad-15108715');
    await fs.mkdir(opsDir, { recursive: true });
    const opsSatCsvPath = path.join(opsDir, 'segments.csv');

    const baseMs = Date.parse('2023-06-15T08:00:00Z');
    const lines = ['channel,timestamp,value,label,sampling,anomaly,segment,train'];
    for (let i = 0; i < 40; i++) {
      const ts = new Date(baseMs + i * 60_000).toISOString();
      const anom = i >= 30 && i <= 34;
      const anomFlag = anom ? '1' : '0';
      const val = anom ? (950 + i * 25).toFixed(2) : (12 + (i % 3) * 0.4).toFixed(2);
      lines.push(`CADC0872,${ts},${val},anomaly,1,${anomFlag},12,1`);
      lines.push(`CADC0873,${ts},${(10 + (i % 4) * 0.2).toFixed(2)},anomaly,1,${anomFlag},12,1`);
    }
    await fs.writeFile(opsSatCsvPath, lines.join('\n'), 'utf8');

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Anomaly Test Engineer',
      email: `anom-${Date.now()}@satguard.test`,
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
    clearTelemetryDatasetCaches();
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('runs detection on genuine historical telemetry, computes chronological evaluation with labels, and handles unlabeled datasets honestly', async () => {
    const runRes = await request(app)
      .post('/api/anomaly-detection/run')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        datasetId: 'opssat-ad-15108715',
        channels: ['CADC0872', 'CADC0873'],
        range: '24h',
        parameters: {
          model: 'statistical_threshold',
          zThreshold: 2.2,
          trainSplitRatio: 0.7,
          includeAnnotations: true,
        },
      });

    expect(runRes.status).toBe(200);
    expect(runRes.body.status).toBe('ok');
    expect(runRes.body.datasetClassification).toBe('HISTORICAL_REAL_DATA');
    expect(runRes.body.events.length).toBeGreaterThanOrEqual(1);
    expect(runRes.body.evaluation.available).toBe(true);
    expect(runRes.body.evaluation.confusionMatrix).toBeTruthy();

    const firstEvent = runRes.body.events[0];
    expect(firstEvent.featureContributions.length).toBe(2);
    expect(firstEvent.evidenceWindow.length).toBeGreaterThan(0);

    const csvImport = await request(app)
      .post('/api/telemetry/import')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'Operator Unlabeled Bus Check',
        schemaType: 'generic',
        classification: 'OPERATOR_SUPPLIED_ORBIT_DATA',
        missionId: 'OP-BUS',
        spacecraftId: 'Operator Sat-1',
        csvText: [
          'timestamp,channel_id,value,unit',
          '2026-12-01T00:00:00Z,bus_temp,21.0,C',
          '2026-12-01T00:05:00Z,bus_temp,21.2,C',
          '2026-12-01T00:10:00Z,bus_temp,21.1,C',
          '2026-12-01T00:15:00Z,bus_temp,49.8,C',
          '2026-12-01T00:20:00Z,bus_temp,21.3,C',
        ].join('\n'),
      });
    expect(csvImport.status).toBe(201);
    const importedId = csvImport.body.dataset.datasetId;

    const unlabeledRes = await request(app)
      .post('/api/anomaly-detection/run')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        datasetId: importedId,
        channels: ['bus_temp'],
        range: '24h',
        parameters: { model: 'statistical_threshold', zThreshold: 1.5 },
      });
    expect(unlabeledRes.status).toBe(200);
    expect(unlabeledRes.body.evaluation.available).toBe(false);
    expect(unlabeledRes.body.evaluation.f1Score).toBeNull();
    expect(unlabeledRes.body.evaluation.message).toContain('cannot be validated');
  });

  it('persists investigation notes, updates confirmation status, and prevents duplicate alert promotion', async () => {
    const demoRun = await request(app)
      .post('/api/anomaly-detection/run')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        datasetId: 'satguard-benchmark-sim',
        range: '24h',
        parameters: {
          model: 'rolling_statistical',
          zThreshold: 2.0,
          rollingWindow: 5,
          minSamples: 3,
        },
      });
    expect(demoRun.status).toBe(200);
    expect(demoRun.body.isDemoMode).toBe(true);
    expect(demoRun.body.datasetClassification).toBe('SIMULATED_DATA');

    const runId = demoRun.body.runId as string;
    const eventId = demoRun.body.events[0]?.id as string;
    expect(eventId).toBeTruthy();
    expect(demoRun.body.events[0].classification).toBe('SIMULATED_ANOMALY');

    const noteRes = await request(app)
      .post(`/api/anomaly-detection/history/${runId}/events/${eventId}/investigate`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        status: 'confirmed_fault',
        note: 'Verified correlated thermal excursion.',
      });
    expect(noteRes.status).toBe(200);
    expect(noteRes.body.event.classification).toBe('HUMAN_CONFIRMED_FAULT');
    expect(noteRes.body.event.notes.length).toBe(1);

    const promo1 = await request(app)
      .post('/api/anomaly-detection/alerts')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ runId, eventId });
    expect(promo1.status).toBe(200);
    expect(promo1.body.duplicate).toBe(false);

    const promo2 = await request(app)
      .post('/api/anomaly-detection/alerts')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ runId, eventId });
    expect(promo2.status).toBe(200);
    expect(promo2.body.duplicate).toBe(true);

    const hist = await request(app)
      .get('/api/anomaly-detection/history')
      .set('Authorization', `Bearer ${authToken}`);
    expect(hist.status).toBe(200);
    expect(hist.body.runs.some((r: { runId: string }) => r.runId === runId)).toBe(true);
  });
});
