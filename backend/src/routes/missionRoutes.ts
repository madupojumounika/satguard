import { Router } from 'express';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import { getOrbitalFeed } from '../services/orbitalService.js';
import {
  getHealthAssessment,
  getSimulatedTelemetry,
  getThresholdAlerts,
  type TimeRangeKey,
} from '../services/telemetryService.js';

export function createMissionRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/overview', requireAuth, async (req: AuthenticatedRequest, res) => {
    const refresh = req.query.refresh === 'true';
    const healthMode = req.query.healthMode === 'unavailable' ? false : true;

    const orbitalFeed = await getOrbitalFeed(refresh);
    const health = getHealthAssessment(healthMode);
    const telemetry = getSimulatedTelemetry('60m');
    const alerts = getThresholdAlerts();

    const availableSources = [
      {
        id: 'celestrak',
        name: 'CelesTrak GP/TLE Catalog',
        status: orbitalFeed.status === 'ok' ? 'available' : 'unavailable',
        classification: orbitalFeed.status === 'ok' ? 'REAL_PUBLIC_DATA' : 'UNAVAILABLE_DATA',
      },
      {
        id: 'nasa-imagery',
        name: 'NASA Blue Marble / Night Imagery',
        status: 'available',
        classification: 'REAL_PUBLIC_DATA',
      },
      {
        id: 'benchmark-telemetry',
        name: 'SatGuard Benchmark Telemetry',
        status: 'available',
        classification: 'SIMULATED_DATA',
      },
      {
        id: 'esa-opssat-ref',
        name: 'ESA / OPS-SAT Reference Schema',
        status: 'configured',
        classification: 'HISTORICAL_REAL_DATA',
      },
    ];

    res.json({
      status: 'authenticated',
      lastUpdated: new Date().toISOString(),
      operator: req.user,
      workspace: {
        name: 'SatGuard Mission Control',
        onboardingCompleted: req.user?.onboardingCompleted ?? false,
      },
      metrics: {
        earthObservation: {
          label: 'NASA Blue Marble + Clouds',
          status: 'available',
          classification: 'REAL_PUBLIC_DATA',
          updatedAt: new Date().toISOString(),
        },
        satellitesTracked: {
          count: orbitalFeed.satellites.length,
          status: orbitalFeed.status,
          classification: orbitalFeed.classification,
          source: orbitalFeed.source,
          updatedAt: orbitalFeed.fetchedAt,
        },
        dataSources: {
          count: availableSources.filter((s) => s.status === 'available').length,
          totalConfigured: availableSources.length,
          classification: 'REAL_PUBLIC_DATA',
          sources: availableSources,
        },
      },
      orbitalFeed,
      health,
      telemetry,
      alerts,
    });
  });

  router.get('/orbits', requireAuth, async (req, res) => {
    const refresh = req.query.refresh === 'true';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const feed = await getOrbitalFeed(refresh);

    const filtered = q
      ? feed.satellites.filter(
          (sat) =>
            sat.name.toLowerCase().includes(q) || String(sat.noradId).includes(q)
        )
      : feed.satellites;

    res.json({
      ...feed,
      satellites: filtered,
    });
  });

  router.get('/telemetry', requireAuth, (req, res) => {
    const rangeParam = req.query.range;
    const range: TimeRangeKey =
      rangeParam === '15m' || rangeParam === '30m' || rangeParam === '60m' ? rangeParam : '60m';
    const satName =
      typeof req.query.satellite === 'string' && req.query.satellite.trim()
        ? req.query.satellite.trim()
        : 'SatGuard Benchmark Twin (Simulated)';

    res.json(getSimulatedTelemetry(range, satName));
  });

  router.get('/alerts', requireAuth, (_req, res) => {
    res.json(getThresholdAlerts());
  });

  return router;
}
