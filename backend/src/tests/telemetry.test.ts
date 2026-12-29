import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';
import {
  clearTelemetryDatasetCaches,
  queryTelemetryRecords,
  queryTelemetrySummary,
} from '../services/telemetryDatasetService.js';
import {
  computeDataQuality,
  parseEsaBenchmarkCsv,
  parseOpsSatSegmentsCsv,
} from '../services/telemetryParsers.js';
import { setDatasetsStorageRoot } from '../services/zenodoDownloadService.js';

describe('SatGuard AI Telemetry Parsers & Data Quality', () => {
  it('parses real OPSSAT-AD segments.csv schema and preserves exact timestamps & values without inventing missing rows', () => {
    const sampleCsv = [
      'timestamp,channel,value,label,segment,sampling,train',
      '2022-05-01T10:00:00Z,CADC0872,-124.5,0,12,60,1',
      '2022-05-01T10:01:00Z,CADC0872,,0,12,60,1',
      '2022-05-01T10:01:00Z,CADC0872,-125.0,1,12,60,1',
      '2022-05-01T10:02:00Z,CADC0884,310.2,0,12,60,0',
    ].join('\n');

    const res = parseOpsSatSegmentsCsv(sampleCsv, {
      datasetId: 'opssat-test',
      datasetVersion: '1.0',
      missionId: 'OPS-SAT-AD',
      spacecraftId: 'OPS-SAT',
      classification: 'HISTORICAL_REAL_DATA',
      sourceName: 'OPSSAT-AD Test',
      recordUrl: 'https://zenodo.org/records/15108715',
      license: 'CC BY 4.0',
    });

    expect(res.records.length).toBe(4);
    expect(res.channels.length).toBe(2);
    expect(res.records[0].value).toBe(-124.5);
    expect(res.records[0].timestamp).toBe('2022-05-01T10:00:00.000Z');
    expect(res.records[1].value).toBeNull();
    expect(res.records[1].qualityFlags).toContain('MISSING_VALUE');
    expect(res.records[2].qualityFlags).toContain('DUPLICATE_TIMESTAMP');
    expect(res.records[2].anomalyLabel).toBe('dataset_label');

    const quality = computeDataQuality(res.records, res.channels);
    expect(quality.missingValues).toBe(1);
    expect(quality.duplicateRecords).toBe(1);
    expect(quality.qualityScore).toBeLessThan(100);
  });

  it('parses ESA-AD multivariate CSV with labels.csv anomaly intervals and anonymized units', () => {
    const esaCsv = [
      'timestamp,channel_41,channel_44',
      '2020-01-01T00:00:00Z,0.12,0.54',
      '2020-01-01T00:01:00Z,0.88,0.55',
    ].join('\n');
    const labelsCsv = [
      'ID,Channel,StartTime,EndTime,Category',
      'id_1,channel_41,2020-01-01T00:00:30Z,2020-01-01T00:02:00Z,Anomaly',
    ].join('\n');

    const res = parseEsaBenchmarkCsv(esaCsv, labelsCsv, {
      datasetId: 'esa-test',
      datasetVersion: 'ESA-ADB',
      missionId: 'ESA-Mission1',
      spacecraftId: 'ESA Mission 1',
      classification: 'HISTORICAL_REAL_DATA',
      sourceName: 'ESA-AD Test',
      recordUrl: 'https://zenodo.org/records/12528696',
      license: 'CC BY 3.0 IGO',
    });

    expect(res.records.length).toBe(4);
    expect(res.records[0].unit).toBe('norm (anonymized)');
    const anom = res.records.find(
      (r) => r.channelId === 'channel_41' && r.anomalyLabel === 'dataset_label'
    );
    expect(anom).toBeDefined();
  });
});

describe('SatGuard AI Zenodo Download, Checksum Verification & Telemetry API', () => {
  const testDir = path.join(os.tmpdir(), `satguard-tel-test-${Date.now()}`);
  const storePath = path.join(testDir, 'users.json');
  const datasetsDir = path.join(testDir, 'datasets');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);

  setDatasetsStorageRoot(datasetsDir);

  afterEach(() => {
    vi.restoreAllMocks();
    clearTelemetryDatasetCaches();
  });

  afterAll(async () => {
    setDatasetsStorageRoot(null);
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('requires large-file confirmation for ESA archives, verifies MD5 on OPS-SAT download, skips duplicates, and serves HISTORICAL_REAL_DATA', async () => {
    const unauth = await request(app).get('/api/telemetry/datasets');
    expect(unauth.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Telemetry Analyst',
      email: `telemetry-${Date.now()}@satguard.dev`,
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    const token = signup.body.token as string;

    const opsCsv = [
      'timestamp,channel,value,label,segment,sampling,train',
      '2023-06-15T08:00:00Z,CADC0872,412.75,0,4,60,1',
      '2023-06-15T08:01:00Z,CADC0872,,0,4,60,1',
      '2023-06-15T08:02:00Z,CADC0872,990.5,1,4,60,1',
      '2023-06-15T08:02:00Z,CADC0884,120.25,0,4,60,1',
    ].join('\n');
    const opsBuf = Buffer.from(opsCsv, 'utf8');
    const opsMd5 = crypto.createHash('md5').update(opsBuf).digest('hex');

    const esaBigSize = 3800 * 1024 * 1024;
    let fileFetchCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url === 'https://zenodo.org/api/records/15108715') {
        return new Response(
          JSON.stringify({
            doi: '10.5281/zenodo.15108715',
            metadata: { title: 'OPSSAT-AD', license: { id: 'CC-BY-4.0' }, version: '1.0' },
            files: [
              {
                key: 'segments.csv',
                size: opsBuf.byteLength,
                checksum: `md5:${opsMd5}`,
                links: {
                  self: 'https://zenodo.org/api/records/15108715/files/segments.csv',
                  content: 'https://zenodo.org/files/opssat/segments.csv',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === 'https://zenodo.org/api/records/12528696') {
        return new Response(
          JSON.stringify({
            doi: '10.5281/zenodo.12528696',
            metadata: { title: 'ESA Anomaly Dataset', license: { id: 'CC-BY-3.0-IGO' } },
            files: [
              {
                key: 'ESA-Mission1.zip',
                size: esaBigSize,
                checksum: 'md5:80750189d171f5f398fb3d96c49df12b',
                links: { self: 'https://zenodo.org/files/esa/ESA-Mission1.zip' },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === 'https://zenodo.org/files/opssat/segments.csv') {
        fileFetchCount += 1;
        return new Response(opsBuf, {
          status: 200,
          headers: { 'Content-Length': String(opsBuf.byteLength) },
        });
      }

      return new Response('Not Found', { status: 404 });
    });

    const esaConfirmRes = await request(app)
      .post('/api/telemetry/datasets/esa-ad-12528696/download')
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmLargeDownload: false });
    expect(esaConfirmRes.status).toBe(202);
    expect(esaConfirmRes.body.requiresConfirmation).toBe(true);
    expect(esaConfirmRes.body.file.key).toBe('ESA-Mission1.zip');

    const opsDownloadRes = await request(app)
      .post('/api/telemetry/datasets/opssat-ad-15108715/download')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(opsDownloadRes.status).toBe(200);
    expect(opsDownloadRes.body.status.phase).toBe('completed');
    expect(opsDownloadRes.body.status.checksumVerified).toBe(true);
    expect(opsDownloadRes.body.status.computedChecksum).toBe(opsMd5);
    expect(opsDownloadRes.body.status.ingestedRecords).toBe(4);
    expect(fileFetchCount).toBe(1);

    const dupDownloadRes = await request(app)
      .post('/api/telemetry/datasets/opssat-ad-15108715/download')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(dupDownloadRes.status).toBe(200);
    expect(dupDownloadRes.body.status.duplicateSkipped).toBe(true);
    expect(fileFetchCount).toBe(1);

    const sum = await queryTelemetrySummary({ datasetId: 'opssat-ad-15108715', range: '24h' });
    expect(sum.classification).toBe('HISTORICAL_REAL_DATA');
    expect(sum.metrics.totalRecords).toBe(4);
    expect(sum.metrics.anomalyCount).toBe(1);

    const recs = await queryTelemetryRecords({ datasetId: 'opssat-ad-15108715', sortDir: 'asc' });
    expect(recs.records[0].value).toBe(412.75);
    expect(recs.records[1].value).toBeNull();
    expect(recs.records[0].timestamp).toBe('2023-06-15T08:00:00.000Z');

    const anomApiRes = await request(app)
      .get('/api/telemetry/anomalies?datasetId=opssat-ad-15108715&range=24h')
      .set('Authorization', `Bearer ${token}`);
    expect(anomApiRes.status).toBe(200);
    expect(anomApiRes.body.classification).toBe('HISTORICAL_REAL_DATA');
    expect(anomApiRes.body.anomalies.length).toBe(1);
    expect(anomApiRes.body.anomalies[0].value).toBe(990.5);

    const demoSimRes = await request(app)
      .get('/api/telemetry/summary?datasetId=satguard-benchmark-sim&range=24h')
      .set('Authorization', `Bearer ${token}`);
    expect(demoSimRes.status).toBe(200);
    expect(demoSimRes.body.classification).toBe('SIMULATED_DATA');
    expect(demoSimRes.body.isDemoMode).toBe(true);
  });

  it('rejects corrupt checksum downloads and cleans temporary .part files safely', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Corruption Guard',
      email: `corrupt-${Date.now()}@satguard.dev`,
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    const token = signup.body.token as string;
    const corruptedDir = path.join(datasetsDir, 'opssat-ad-15108715');
    await fs.rm(corruptedDir, { recursive: true, force: true });

    const payload = Buffer.from('timestamp,channel,value\n2023-06-15T08:00:00Z,CADC0872,1\n');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://zenodo.org/api/records/15108715') {
        return new Response(
          JSON.stringify({
            doi: '10.5281/zenodo.15108715',
            metadata: { title: 'OPSSAT-AD', license: { id: 'CC-BY-4.0' } },
            files: [
              {
                key: 'segments.csv',
                size: payload.byteLength,
                checksum: 'md5:00000000000000000000000000000000',
                links: { self: 'https://zenodo.org/files/opssat/corrupt.csv' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(payload, { status: 200 });
    });

    const res = await request(app)
      .post('/api/telemetry/datasets/opssat-ad-15108715/download')
      .set('Authorization', `Bearer ${token}`)
      .send({ overwrite: true });
    expect(res.status).toBe(200);
    expect(res.body.status.phase).toBe('failed');
    expect(res.body.status.validationStatus).toBe('failed');
    expect(res.body.status.error).toContain('Checksum verification failed');

    const files = await fs.readdir(corruptedDir);
    expect(files.some((f) => f.endsWith('.part'))).toBe(false);
    expect(files.some((f) => f === 'segments.csv')).toBe(false);
  });
});
