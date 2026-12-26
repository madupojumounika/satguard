import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';

describe('SatGuard AI Authentication API', () => {
  const testDir = path.join(os.tmpdir(), `satguard-auth-test-${Date.now()}`);
  const storePath = path.join(testDir, 'users.json');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);

  beforeEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('registers a user, hashes password, enforces duplicate email, logs in, and accesses protected routes', async () => {
    const signupRes = await request(app).post('/api/auth/signup').send({
      fullName: 'Ada Lovelace',
      email: 'ada@satguard.dev',
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });

    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.email).toBe('ada@satguard.dev');
    expect(signupRes.body.user.passwordHash).toBeUndefined();
    expect(signupRes.body.user.onboardingCompleted).toBe(false);
    expect(signupRes.body.token).toBeTruthy();

    const storedUser = await userStore.findByEmail('ada@satguard.dev');
    expect(storedUser?.passwordHash).toBeTruthy();
    expect(storedUser?.passwordHash).not.toBe('OrbitUser#2026');

    const dupRes = await request(app).post('/api/auth/signup').send({
      fullName: 'Ada Again',
      email: 'ada@satguard.dev',
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(dupRes.status).toBe(409);

    const badLoginRes = await request(app).post('/api/auth/login').send({
      email: 'ada@satguard.dev',
      password: 'WrongPassword#1',
    });
    expect(badLoginRes.status).toBe(401);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'ada@satguard.dev',
      password: 'OrbitUser#2026',
      rememberMe: true,
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.token as string;

    const unauthMission = await request(app).get('/api/mission/overview');
    expect(unauthMission.status).toBe(401);

    const authMission = await request(app)
      .get('/api/mission/overview')
      .set('Authorization', `Bearer ${token}`);
    expect(authMission.status).toBe(200);
    expect(authMission.body.operator.email).toBe('ada@satguard.dev');

    const onboardingRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        missionFocus: 'Telemetry Anomaly Detection',
        organization: 'Orbital Lab',
      });
    expect(onboardingRes.status).toBe(200);
    expect(onboardingRes.body.user.onboardingCompleted).toBe(true);
  });

  it('rejects password mismatch and supports forgot/reset password flow', async () => {
    const mismatchRes = await request(app).post('/api/auth/signup').send({
      fullName: 'Grace Hopper',
      email: 'grace@satguard.dev',
      password: 'OrbitUser#2026',
      confirmPassword: 'Different#2026',
      acceptTerms: true,
    });
    expect(mismatchRes.status).toBe(400);

    await request(app).post('/api/auth/signup').send({
      fullName: 'Grace Hopper',
      email: 'grace@satguard.dev',
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });

    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'grace@satguard.dev',
    });
    expect(forgotRes.status).toBe(200);
    const devResetToken = forgotRes.body.devResetToken as string;
    expect(devResetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: devResetToken,
      password: 'NewOrbit#2026',
      confirmPassword: 'NewOrbit#2026',
    });
    expect(resetRes.status).toBe(200);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'grace@satguard.dev',
      password: 'OrbitUser#2026',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'grace@satguard.dev',
      password: 'NewOrbit#2026',
    });
    expect(newLogin.status).toBe(200);
  });
});
