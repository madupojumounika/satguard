import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';

describe('SatGuard AI Digital Twin API', () => {
  const testDir = path.join(os.tmpdir(), `satguard-twin-test-${Date.now()}`);
  const storePath = path.join(testDir, 'users.json');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);

  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('enforces auth, exposes model/component endpoints, validates unmapped health states, and persists records', async () => {
    const unauth = await request(app).get('/api/digital-twin/state');
    expect(unauth.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Twin Engineer',
      email: `twin-${Date.now()}@satguard.dev`,
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    const token = signup.body.token as string;

    const modelsRes = await request(app)
      .get('/api/digital-twin/models')
      .set('Authorization', `Bearer ${token}`);
    expect(modelsRes.status).toBe(200);
    expect(modelsRes.body.models.length).toBe(2);
    expect(modelsRes.body.models[0].isIllustrative).toBe(true);
    expect(modelsRes.body.models[0].subsystems.length).toBe(11);

    const modelDetailRes = await request(app)
      .get('/api/digital-twin/models/illustrative-leo-bus')
      .set('Authorization', `Bearer ${token}`);
    expect(modelDetailRes.status).toBe(200);
    expect(modelDetailRes.body.model.componentCount).toBe(13);

    const missingModelRes = await request(app)
      .get('/api/digital-twin/models/does-not-exist')
      .set('Authorization', `Bearer ${token}`);
    expect(missingModelRes.status).toBe(404);

    const compsRes = await request(app)
      .get('/api/digital-twin/models/cubesat-tech-demo/components')
      .set('Authorization', `Bearer ${token}`);
    expect(compsRes.status).toBe(200);
    expect(
      compsRes.body.components.some((c: { id: string }) => c.id === 'propulsion')
    ).toBe(false);

    const stateRes = await request(app)
      .get('/api/digital-twin/state?modelId=illustrative-leo-bus&scenario=benchmark&range=60m')
      .set('Authorization', `Bearer ${token}`);
    expect(stateRes.status).toBe(200);
    expect(stateRes.body.classification).toBe('SIMULATED_DATA');
    expect(stateRes.body.telemetry.points.length).toBeGreaterThan(5);

    const obc = stateRes.body.components.find((c: { id: string }) => c.id === 'obc');
    expect(obc).toBeDefined();
    expect(obc.healthState).toBe('No Telemetry Available');
    expect(obc.telemetryAvailable).toBe(false);

    const sensors = stateRes.body.components.find(
      (c: { id: string }) => c.id === 'sensors-suite'
    );
    expect(sensors).toBeDefined();
    expect(sensors.subsystem).toBe('Sensors');
    expect(sensors.healthState).toBe('No Telemetry Available');

    const tcs = stateRes.body.components.find((c: { id: string }) => c.id === 'tcs');
    expect(tcs).toBeDefined();
    expect(tcs.healthState).toBe('Critical');
    expect(tcs.anomalyIds.length).toBeGreaterThan(0);

    const unmapped = stateRes.body.anomalies.find(
      (a: { mappingStatus: string }) => a.mappingStatus === 'unmapped'
    );
    expect(unmapped).toBeDefined();
    expect(unmapped.mappedComponentIds.length).toBe(0);

    const compTelRes = await request(app)
      .get('/api/digital-twin/components/tcs/telemetry')
      .set('Authorization', `Bearer ${token}`);
    expect(compTelRes.status).toBe(200);
    expect(compTelRes.body.telemetryAvailable).toBe(true);

    const compHealthRes = await request(app)
      .get('/api/digital-twin/components/tcs/health')
      .set('Authorization', `Bearer ${token}`);
    expect(compHealthRes.status).toBe(200);
    expect(compHealthRes.body.aiAssessment.classification).toBe('AI_ESTIMATE');

    const compAnomRes = await request(app)
      .get('/api/digital-twin/components/tcs/anomalies')
      .set('Authorization', `Bearer ${token}`);
    expect(compAnomRes.status).toBe(200);
    expect(compAnomRes.body.anomalies.length).toBeGreaterThan(0);

    const noTelRes = await request(app)
      .get('/api/digital-twin/state?scenario=no-telemetry')
      .set('Authorization', `Bearer ${token}`);
    expect(noTelRes.status).toBe(200);
    expect(noTelRes.body.classification).toBe('UNAVAILABLE_DATA');
    expect(noTelRes.body.healthSummary.healthyCount).toBe(0);
    expect(noTelRes.body.anomalies.length).toBe(0);

    const evtRes = await request(app)
      .post('/api/digital-twin/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        componentId: 'tcs',
        componentName: 'Thermal Control, MLI & Louver Radiators',
        eventType: 'selection',
        summary: 'Operator selected thermal control subsystem from 3D viewport.',
      });
    expect(evtRes.status).toBe(201);

    const compEvtsRes = await request(app)
      .get('/api/digital-twin/components/tcs/events')
      .set('Authorization', `Bearer ${token}`);
    expect(compEvtsRes.status).toBe(200);
    expect(compEvtsRes.body.events.length).toBeGreaterThan(0);

    const invRes = await request(app)
      .post('/api/digital-twin/investigations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        componentId: 'tcs',
        componentName: 'Thermal Control, MLI & Louver Radiators',
        anomalyId: 'alert-thermal-peak',
        status: 'Investigating',
        note: 'Verifying radiator thermal spike against benchmark eclipse exit profile.',
      });
    expect(invRes.status).toBe(201);
    expect(invRes.body.investigation.componentId).toBe('tcs');
  });
});
