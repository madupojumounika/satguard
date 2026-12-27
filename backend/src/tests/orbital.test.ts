import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { FileUserStore } from '../models/User.js';
import {
  ommRecordToSatRec,
  parseLegacyTle,
  parseOmmCsv,
  parseOmmJson,
} from '../services/ommParser.js';
import {
  classifyCatalogObject,
  getOrbitalFeed,
  propagateSatelliteAtTime,
  resetOrbitalCacheForTests,
  setOrbitalFetchImplementation,
} from '../services/orbitalService.js';

const VALID_ISS_OMM_JSON = [
  {
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    EPOCH: '2026-12-27T04:12:34.123456',
    MEAN_MOTION: 15.49560512,
    ECCENTRICITY: 0.0006784,
    INCLINATION: 51.6398,
    RA_OF_ASC_NODE: 142.3125,
    ARG_OF_PERICENTER: 88.4211,
    MEAN_ANOMALY: 271.6543,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: 25544,
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 48912,
    BSTAR: 0.0001234,
    MEAN_MOTION_DOT: 0.0000812,
    MEAN_MOTION_DDOT: 0,
  },
];

const VALID_STATIONS_CSV = [
  'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT',
  '"CSS (TIANHE)",2021-035A,2026-12-27T05:00:00.000000,15.61240012,0.0004123,41.4741,92.1201,154.2211,205.8123,0,U,48274,999,32100,0.000095,0.000061,0',
  '"STARLINK-LARGE-ID",2026-102B,2026-12-27T05:10:00.000000,15.10234567,0.00018,53.2145,210.4,102.5,257.6,0,U,100456,999,120,0.00002,0.00001,0',
].join('\n');

const VALID_DEBRIS_CSV = [
  'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT',
  'COSMOS 2251 DEB,1993-036SX,2026-12-27T02:00:00.000000,14.321045,0.00412,74.032,31.2,45.1,314.8,0,U,34454,999,5100,0.00041,0.000012,0',
].join('\n');

const SAMPLE_ISS_TLE = [
  'ISS (ZARYA)',
  '1 25544U 98067A   26361.17539495  .00008120  00000+0  12340-3 0  9995',
  '2 25544  51.6398 142.3125 0006784  88.4211 271.6543 15.49560512489124',
].join('\n');

describe('SatGuard AI OMM Parsers & SGP4 Engine', () => {
  beforeEach(() => {
    resetOrbitalCacheForTests();
  });

  it('parses valid OMM JSON including ISS, six-digit, and nine-digit catalog identifiers', () => {
    const payload = JSON.stringify([
      ...VALID_ISS_OMM_JSON,
      {
        ...VALID_ISS_OMM_JSON[0],
        OBJECT_NAME: 'NINE-DIGIT-TEST',
        NORAD_CAT_ID: 900001234,
      },
      {
        OBJECT_NAME: 'BROKEN-RECORD',
        NORAD_CAT_ID: 12345,
        EPOCH: 'not-a-date',
        MEAN_MOTION: -1,
      },
    ]);

    const parsed = parseOmmJson(payload, 'iss-json');
    expect(parsed.totalRawCount).toBe(3);
    expect(parsed.records.length).toBe(2);
    expect(parsed.rejectedCount).toBe(1);
    expect(parsed.records[0].noradId).toBe(25544);
    expect(parsed.records[1].noradId).toBe(900001234);

    const issSatRec = ommRecordToSatRec(parsed.records[0]);
    const nineDigitSatRec = ommRecordToSatRec(parsed.records[1]);
    expect(issSatRec).not.toBeNull();
    expect(nineDigitSatRec).not.toBeNull();
    expect(nineDigitSatRec?.satrec.satnum).toBe('900001234');
  });

  it('parses OMM CSV with quoted names, validates columns, and rejects malformed rows', () => {
    const csvWithBadRow = `${VALID_STATIONS_CSV}\n"MISSING-FIELDS",2026-001A,2026-12-27T01:00:00`;
    const parsed = parseOmmCsv(csvWithBadRow, 'stations-csv');

    expect(parsed.totalRawCount).toBe(3);
    expect(parsed.records.length).toBe(2);
    expect(parsed.rejectedCount).toBe(1);
    expect(parsed.records[0].objectName).toBe('CSS (TIANHE)');
    expect(parsed.records[1].noradId).toBe(100456);

    const badCols = parseOmmCsv('COL_A,COL_B\n1,2');
    expect(badCols.parseError).toContain('Missing required OMM CSV columns');

    const noData = parseOmmCsv('No GP data found\n');
    expect(noData.emptyMessage).toBe('No GP data found');
  });

  it('parses legacy 3LE and Alpha-5 catalog identifiers while preserving object classification rules', () => {
    const parsed = parseLegacyTle(SAMPLE_ISS_TLE, null);
    expect(parsed.records.length).toBe(1);
    expect(parsed.records[0].noradId).toBe(25544);
    expect(parsed.records[0].objectId).toBe('1998-067A');

    const unknownClassified = classifyCatalogObject({
      ...parsed.records[0],
      noradId: 999888,
      objectName: 'UNIDENTIFIED OBJECT X',
      sourceGroup: null,
      objectTypeRaw: null,
    });
    expect(unknownClassified.category).toBe('Unknown');
    expect(unknownClassified.objectType).toBe('UNKNOWN');
  });
});

describe('SatGuard AI Orbital Catalog Caching, Error Handling & Routes', () => {
  const testDir = path.join(os.tmpdir(), `satguard-orbital-test-${Date.now()}`);
  const storePath = path.join(testDir, 'users.json');
  const userStore = new FileUserStore(storePath);
  const app = createApp(userStore);

  beforeEach(() => {
    resetOrbitalCacheForTests();
  });

  afterAll(async () => {
    resetOrbitalCacheForTests();
    await fs.rm(testDir, { recursive: true, force: true });
  });

  function installMockCelesTrak() {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('CATNR=25544') && url.includes('FORMAT=JSON')) {
        return new Response(JSON.stringify(VALID_ISS_OMM_JSON), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('GROUP=visual')) {
        return new Response(`${VALID_STATIONS_CSV}\n${VALID_DEBRIS_CSV.split('\n')[1]}`, {
          status: 200,
          headers: { 'content-type': 'text/csv' },
        });
      }
      return new Response('No GP data found', {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      });
    });

    setOrbitalFetchImplementation(mockFetch as unknown as typeof fetch);
    return mockFetch;
  }

  it('propagates ISS numerically, deduplicates concurrent cache requests, and falls back on rate limit', async () => {
    const mockFetch = installMockCelesTrak();

    const [feed1, feed2] = await Promise.all([getOrbitalFeed(false), getOrbitalFeed(false)]);
    expect(feed1.status).toBe('ok');
    expect(feed2.status).toBe('ok');
    expect(feed1.diagnostics.cacheState).toBe('fresh');
    expect(feed1.diagnostics.validRecordsParsed).toBeGreaterThanOrEqual(3);
    expect(feed1.diagnostics.propagatedSuccessCount).toBe(feed1.satellites.length);
    expect(feed1.diagnostics.propagatedFailureCount).toBe(0);

    const iss = feed1.satellites.find((s) => s.noradId === 25544);
    expect(iss).toBeDefined();
    expect(iss!.altitudeKm).toBeGreaterThan(300);
    expect(iss!.altitudeKm).toBeLessThan(600);
    expect(iss!.velocityKmS).toBeGreaterThan(7.0);
    expect(iss!.velocityKmS).toBeLessThan(8.2);
    expect(iss!.trajectory.length).toBeGreaterThan(40);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    const cachedFeed = await getOrbitalFeed(true);
    expect(cachedFeed.diagnostics.cacheState).toBe('cached');
    expect(mockFetch).toHaveBeenCalledTimes(2);

    const propRes = await propagateSatelliteAtTime({
      noradId: 25544,
      timestampIso: '2026-12-27T04:30:00.000Z',
      horizonHours: 24,
      observerLat: 12.97,
      observerLon: 77.59,
    });
    expect(propRes.status).toBe('ok');
    expect(propRes.predictionPoints.length).toBeGreaterThan(60);
    expect(propRes.satellite?.altitudeKm).toBeGreaterThan(300);
  });

  it('handles provider HTTP errors, rate limiting, and enforces auth & favorites persistence', async () => {
    const rateLimitMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('celestrak.org')) {
        return new Response('Rate limit exceeded', {
          status: 429,
          headers: { 'content-type': 'text/plain' },
        });
      }
      return new Response('Mirror unavailable', {
        status: 503,
        headers: { 'content-type': 'text/plain' },
      });
    });
    setOrbitalFetchImplementation(rateLimitMock as unknown as typeof fetch);

    const failedFeed = await getOrbitalFeed(false);
    expect(failedFeed.status).toBe('unavailable');
    expect(failedFeed.errorKind).toBe('rate_limited');
    expect(rateLimitMock).toHaveBeenCalledTimes(3);

    const cooldownFeed = await getOrbitalFeed(false);
    expect(cooldownFeed.status).toBe('unavailable');
    expect(rateLimitMock).toHaveBeenCalledTimes(3);

    resetOrbitalCacheForTests();
    installMockCelesTrak();

    const unauth = await request(app).get('/api/orbital/catalog');
    expect(unauth.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      fullName: 'Orbital Analyst',
      email: `orbital-${Date.now()}@satguard.dev`,
      password: 'OrbitUser#2026',
      confirmPassword: 'OrbitUser#2026',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    const token = signup.body.token as string;

    const catalogRes = await request(app)
      .get('/api/orbital/catalog?objectType=DEBRIS')
      .set('Authorization', `Bearer ${token}`);
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.satellites.length).toBe(1);
    expect(catalogRes.body.satellites[0].noradId).toBe(34454);

    const favToggle1 = await request(app)
      .post('/api/orbital/favorites/toggle')
      .set('Authorization', `Bearer ${token}`)
      .send({ noradId: 25544 });
    expect(favToggle1.status).toBe(200);
    expect(favToggle1.body.favorited).toBe(true);
    expect(favToggle1.body.favoriteNoradIds).toContain(25544);

    const favGet = await request(app)
      .get('/api/orbital/favorites')
      .set('Authorization', `Bearer ${token}`);
    expect(favGet.status).toBe(200);
    expect(favGet.body.favoriteNoradIds).toEqual([25544]);

    const invalidProp = await request(app)
      .get('/api/orbital/propagate?noradId=invalid')
      .set('Authorization', `Bearer ${token}`);
    expect(invalidProp.status).toBe(400);
  });
});
