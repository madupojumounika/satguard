import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';

describe('SatGuard AI Mission Control API', () => {
  const testDir = path.join(os.tmpdir(), `satguard-mission-test-${Date.now()}`);
  const storePath = path.join(testDir, 'users.json');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);

  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('requires authentication for mission endpoints and returns classified data once signed in', async () => {
    const unauth = await request(app).get('/api/mission/overview');
    expect(unauth.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Mission Operator',
      email: 'operator@satguard.dev',
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    const token = signup.body.token as string;

    const overview = await request(app)
      .get('/api/mission/overview')
      .set('Authorization', `Bearer ${token}`);
    expect(overview.status).toBe(200);
    expect(overview.body.metrics.dataSources.totalConfigured).toBe(4);
    expect(overview.body.telemetry.classification).toBe('SIMULATED_DATA');
    expect(overview.body.health.classification).toBe('SIMULATED_DATA');
    expect(Array.isArray(overview.body.alerts.alerts)).toBe(true);

    const telemetry15m = await request(app)
      .get('/api/mission/telemetry?range=15m')
      .set('Authorization', `Bearer ${token}`);
    expect(telemetry15m.status).toBe(200);
    expect(telemetry15m.body.points.length).toBeLessThan(overview.body.telemetry.points.length);
  });
});
