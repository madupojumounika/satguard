import { Router } from 'express';
import { z } from 'zod';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import {
  addInvestigationNote,
  getDetectionRunById,
  getLatestOrRunDetection,
  listDetectionHistory,
  listPromotedAnomalyAlerts,
  promoteEventToAlert,
  runAndStoreAnomalyDetection,
} from '../services/anomalyDetectionService.js';
import {
  queryTelemetryChannels,
  type TelemetryRangeKey,
} from '../services/telemetryDatasetService.js';

const runSchema = z.object({
  datasetId: z.string().optional(),
  missionId: z.string().optional(),
  spacecraftId: z.string().optional(),
  channels: z.array(z.string()).optional(),
  range: z.enum(['1h', '6h', '12h', '24h', '7d', 'custom']).optional(),
  parameters: z
    .object({
      model: z
        .enum(['isolation_forest', 'statistical_threshold', 'rolling_statistical'])
        .optional(),
      nEstimators: z.number().min(25).max(500).optional(),
      contamination: z.number().min(0.005).max(0.45).optional(),
      randomSeed: z.number().int().min(0).max(999999).optional(),
      zThreshold: z.number().min(1).max(10).optional(),
      rollingWindow: z.number().int().min(3).max(200).optional(),
      minSamples: z.number().int().min(2).max(100).optional(),
      trainSplitRatio: z.number().min(0.4).max(0.95).optional(),
      includeAnnotations: z.boolean().optional(),
    })
    .optional(),
});

const noteSchema = z.object({
  status: z.enum(['open', 'under_review', 'confirmed_fault', 'false_positive']),
  note: z.string().max(1000).default(''),
});

const alertSchema = z.object({
  runId: z.string().min(1),
  eventId: z.string().min(1),
});

function parseRange(value: unknown): TelemetryRangeKey {
  if (
    value === '1h' ||
    value === '6h' ||
    value === '12h' ||
    value === '24h' ||
    value === '7d' ||
    value === 'custom'
  ) {
    return value;
  }
  return '24h';
}

export function createAnomalyRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.post('/run', requireAuth, async (req, res) => {
    const parsed = runSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid detection configuration parameters.',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await runAndStoreAnomalyDetection(parsed.data);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Anomaly detection execution failed.';
      res.status(400).json({ error: message });
    }
  });

  router.get('/results', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const range = parseRange(req.query.range);
    const result = await getLatestOrRunDetection({ datasetId, range });
    res.json(result);
  });

  router.get('/results/:id', requireAuth, async (req, res) => {
    const runId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const run = await getDetectionRunById(runId);
    if (!run) {
      res.status(404).json({ error: 'Detection run not found.' });
      return;
    }
    res.json(run);
  });

  router.get('/summary', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const run = await getLatestOrRunDetection({ datasetId });
    res.json({
      runId: run.runId,
      datasetId: run.datasetId,
      datasetClassification: run.datasetClassification,
      summary: run.summary,
      distribution: run.distribution,
      engineInfo: run.engineInfo,
      createdAt: run.createdAt,
    });
  });

  router.get('/evaluation', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const run = await getLatestOrRunDetection({ datasetId });
    res.json({
      runId: run.runId,
      datasetId: run.datasetId,
      model: run.parameters.model,
      evaluation: run.evaluation,
    });
  });

  router.get('/history', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const runs = await listDetectionHistory(datasetId);
    res.json({ runs });
  });

  router.get('/channels', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = await queryTelemetryChannels(datasetId);
    res.json(channels);
  });

  router.post(
    '/history/:runId/events/:eventId/investigate',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = noteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid investigation note payload.' });
        return;
      }
      const runId = Array.isArray(req.params.runId) ? req.params.runId[0] : req.params.runId;
      const eventId = Array.isArray(req.params.eventId)
        ? req.params.eventId[0]
        : req.params.eventId;
      const updated = await addInvestigationNote({
        runId,
        eventId,
        author: req.user?.fullName || req.user?.email || 'Operator',
        status: parsed.data.status,
        note: parsed.data.note,
      });
      if (!updated) {
        res.status(404).json({ error: 'Detection run or anomaly event not found.' });
        return;
      }
      res.json({ event: updated });
    }
  );

  router.get('/alerts', requireAuth, async (_req, res) => {
    const alerts = await listPromotedAnomalyAlerts();
    res.json({ alerts });
  });

  router.post('/alerts', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = alertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert promotion payload.' });
      return;
    }
    const result = await promoteEventToAlert({
      runId: parsed.data.runId,
      eventId: parsed.data.eventId,
      author: req.user?.fullName || req.user?.email || 'Operator',
    });
    if (!result) {
      res.status(404).json({ error: 'Anomaly event not found.' });
      return;
    }
    res.json(result);
  });

  return router;
}
