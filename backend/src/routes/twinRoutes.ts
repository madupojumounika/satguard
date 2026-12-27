import { Router } from 'express';
import { z } from 'zod';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import {
  appendTwinEvent,
  appendTwinInvestigation,
  buildDigitalTwinState,
  getSpacecraftModelById,
  getSpacecraftModels,
} from '../services/digitalTwinService.js';
import type { TimeRangeKey } from '../services/telemetryService.js';

const createInvestigationSchema = z.object({
  componentId: z.string().trim().min(1).max(64),
  componentName: z.string().trim().min(1).max(120),
  anomalyId: z.string().trim().max(80).optional(),
  status: z.enum(['Open', 'Investigating', 'Resolved']).default('Open'),
  note: z.string().trim().min(3, 'Investigation note must be at least 3 characters.').max(600),
});

const createEventSchema = z.object({
  componentId: z.string().trim().min(1).max(64),
  componentName: z.string().trim().min(1).max(120),
  eventType: z.enum(['selection', 'mode-change', 'anomaly', 'telemetry-sync']),
  summary: z.string().trim().min(3).max(300),
});

function parseRange(raw: unknown): TimeRangeKey {
  if (raw === '15m' || raw === '30m') return raw;
  return '60m';
}

function asParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export function createTwinRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/models', requireAuth, (_req, res) => {
    res.json({
      models: getSpacecraftModels(),
    });
  });

  router.get('/models/:modelId', requireAuth, (req, res) => {
    const model = getSpacecraftModelById(asParam(req.params.modelId));
    if (!model) {
      res.status(404).json({ error: 'Spacecraft model not found.' });
      return;
    }
    res.json({
      model: {
        ...model,
        componentCount: model.components.length,
      },
    });
  });

  router.get('/models/:modelId/components', requireAuth, async (req, res) => {
    const model = getSpacecraftModelById(asParam(req.params.modelId));
    if (!model) {
      res.status(404).json({ error: 'Spacecraft model not found.' });
      return;
    }
    const scenario = req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';
    const range = parseRange(req.query.range);
    const satelliteLabel =
      typeof req.query.satellite === 'string' ? req.query.satellite.trim() : undefined;

    const state = await buildDigitalTwinState({
      modelId: model.id,
      scenario,
      range,
      satelliteLabel,
    });
    res.json({
      modelId: state.model.id,
      subsystems: state.model.subsystems,
      components: state.components,
      generatedAt: state.generatedAt,
    });
  });

  router.get('/state', requireAuth, async (req, res) => {
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const scenario =
      req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';
    const range = parseRange(req.query.range);
    const satelliteLabel =
      typeof req.query.satellite === 'string' ? req.query.satellite.trim() : undefined;

    const state = await buildDigitalTwinState({
      modelId,
      scenario,
      range,
      satelliteLabel,
    });
    res.json(state);
  });

  router.get('/components/:componentId/telemetry', requireAuth, async (req, res) => {
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const scenario = req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';
    const range = parseRange(req.query.range);
    const satelliteLabel =
      typeof req.query.satellite === 'string' ? req.query.satellite.trim() : undefined;

    const state = await buildDigitalTwinState({
      modelId,
      scenario,
      range,
      satelliteLabel,
    });
    const comp = state.components.find((c) => c.id === req.params.componentId);
    if (!comp) {
      res.status(404).json({ error: 'Spacecraft component not found in selected model.' });
      return;
    }

    res.json({
      componentId: comp.id,
      componentName: comp.name,
      telemetryAvailable: comp.telemetryAvailable,
      telemetryStatusLabel: comp.telemetryStatusLabel,
      classification: state.classification,
      channels: comp.channels,
      latestMetrics: comp.latestMetrics,
      trend: comp.trend,
      trendUnit: comp.trendUnit,
      generatedAt: state.generatedAt,
    });
  });

  router.get('/components/:componentId/health', requireAuth, async (req, res) => {
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const scenario = req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';

    const state = await buildDigitalTwinState({ modelId, scenario });
    const comp = state.components.find((c) => c.id === req.params.componentId);
    if (!comp) {
      res.status(404).json({ error: 'Spacecraft component not found in selected model.' });
      return;
    }

    res.json({
      componentId: comp.id,
      componentName: comp.name,
      subsystem: comp.subsystem,
      healthState: comp.healthState,
      assessmentTimestamp: comp.assessmentTimestamp,
      telemetryAvailable: comp.telemetryAvailable,
      telemetryStatusLabel: comp.telemetryStatusLabel,
      aiAssessment: comp.aiAssessment,
      evidenceReferences: comp.evidenceReferences,
    });
  });

  router.get('/components/:componentId/anomalies', requireAuth, async (req, res) => {
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const scenario = req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';

    const state = await buildDigitalTwinState({ modelId, scenario });
    const comp = state.components.find((c) => c.id === req.params.componentId);
    if (!comp) {
      res.status(404).json({ error: 'Spacecraft component not found in selected model.' });
      return;
    }

    res.json({
      componentId: comp.id,
      componentName: comp.name,
      anomalies: state.anomalies.filter((a) => a.mappedComponentIds.includes(comp.id)),
      unmappedAnomalies: state.anomalies.filter((a) => a.mappingStatus === 'unmapped'),
    });
  });

  router.get('/components/:componentId/events', requireAuth, async (req, res) => {
    const modelId = typeof req.query.modelId === 'string' ? req.query.modelId : undefined;
    const scenario = req.query.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';

    const state = await buildDigitalTwinState({ modelId, scenario });
    const comp = state.components.find((c) => c.id === req.params.componentId);
    if (!comp) {
      res.status(404).json({ error: 'Spacecraft component not found in selected model.' });
      return;
    }

    res.json({
      componentId: comp.id,
      events: state.eventHistory.filter((e) => e.componentId === comp.id),
      investigations: state.investigations.filter((inv) => inv.componentId === comp.id),
    });
  });

  router.post('/events', requireAuth, async (req, res) => {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid component event payload.',
      });
      return;
    }
    const event = await appendTwinEvent(parsed.data);
    res.status(201).json({ event });
  });

  router.post('/investigations', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = createInvestigationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid investigation payload.',
      });
      return;
    }

    const record = await appendTwinInvestigation({
      author: req.user?.fullName || req.user?.email || 'Operator',
      ...parsed.data,
    });
    res.status(201).json({ investigation: record });
  });

  return router;
}
