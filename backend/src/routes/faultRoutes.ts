import { Router } from 'express';
import { z } from 'zod';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import {
  addFaultNote,
  analyzeFaultInvestigation,
  editFaultNote,
  generateFaultReport,
  getAnomalyContext,
  getFaultEvidenceBundle,
  getFaultInvestigationById,
  listFaultInvestigations,
  promoteInvestigationToAlert,
  updateFaultInvestigation,
} from '../services/faultDiagnosisService.js';
import type { TelemetryRangeKey } from '../services/telemetryDatasetService.js';

const analyzeSchema = z.object({
  datasetId: z.string().optional(),
  runId: z.string().optional(),
  anomalyId: z.string().optional(),
  range: z.enum(['1h', '6h', '12h', '24h', '7d', 'custom']).optional(),
});

const patchSchema = z.object({
  workflowStatus: z
    .enum([
      'Open',
      'Investigating',
      'Human Review Required',
      'Resolved',
      'Insufficient Evidence',
    ])
    .optional(),
  classification: z
    .enum([
      'MODEL_SUGGESTED_CAUSE',
      'EVIDENCE_SUPPORTED_HYPOTHESIS',
      'INSUFFICIENT_EVIDENCE',
      'HUMAN_REVIEW_REQUIRED',
      'SIMULATED_INVESTIGATION',
    ])
    .optional(),
  conclusion: z
    .enum([
      'POTENTIAL FAULT IDENTIFIED',
      'MULTIPLE POSSIBLE CAUSES',
      'INSUFFICIENT EVIDENCE',
      'NO FAULT INDICATION IN AVAILABLE DATA',
      'HUMAN REVIEW REQUIRED',
    ])
    .optional(),
  confirmFault: z.boolean().optional(),
});

const noteSchema = z.object({
  investigationId: z.string().min(1),
  note: z.string().min(1).max(2000),
  alternativeExplanation: z.string().max(1000).optional(),
  evidenceReviewed: z.boolean().optional(),
  decision: z
    .enum([
      'Open',
      'Investigating',
      'Human Review Required',
      'Resolved',
      'Insufficient Evidence',
    ])
    .optional(),
});

const editNoteSchema = z.object({
  investigationId: z.string().min(1),
  note: z.string().min(1).max(2000),
  alternativeExplanation: z.string().max(1000).optional(),
  evidenceReviewed: z.boolean().optional(),
});

const reportSchema = z.object({
  investigationId: z.string().min(1),
  format: z.enum(['json', 'csv']).optional(),
});

const alertSchema = z.object({
  investigationId: z.string().min(1),
});

function parseRange(val: unknown): TelemetryRangeKey {
  if (
    val === '1h' ||
    val === '6h' ||
    val === '12h' ||
    val === '24h' ||
    val === '7d' ||
    val === 'custom'
  ) {
    return val;
  }
  return '24h';
}

function asParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export function createFaultRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/investigations', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const investigations = await listFaultInvestigations(datasetId);
    res.json({ investigations });
  });

  router.post('/investigations', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investigation request payload.' });
      return;
    }
    const result = await analyzeFaultInvestigation({
      ...parsed.data,
      actor: req.user?.fullName || req.user?.email || 'Operator',
    });
    res.status(201).json(result);
  });

  router.get('/investigations/:id', requireAuth, async (req, res) => {
    const inv = await getFaultInvestigationById(asParam(req.params.id));
    if (!inv) {
      res.status(404).json({ error: 'Fault investigation not found.' });
      return;
    }
    res.json({ investigation: inv });
  });

  router.patch('/investigations/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investigation update payload.' });
      return;
    }
    const updated = await updateFaultInvestigation({
      investigationId: asParam(req.params.id),
      actor: req.user?.fullName || req.user?.email || 'Operator',
      ...parsed.data,
    });
    if (!updated) {
      res.status(404).json({ error: 'Fault investigation not found.' });
      return;
    }
    res.json({ investigation: updated });
  });

  router.get('/anomalies/:anomalyId', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const ctx = await getAnomalyContext(asParam(req.params.anomalyId), datasetId);
    res.json(ctx);
  });

  router.get('/evidence/:anomalyId', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const range = parseRange(req.query.range);
    const bundle = await getFaultEvidenceBundle({
      anomalyId: asParam(req.params.anomalyId),
      datasetId,
      range,
    });
    if (!bundle) {
      res.status(404).json({ error: 'Evidence unavailable for specified anomaly.' });
      return;
    }
    res.json(bundle);
  });

  router.post('/analyze', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fault analysis payload.' });
      return;
    }
    const result = await analyzeFaultInvestigation({
      ...parsed.data,
      actor: req.user?.fullName || req.user?.email || 'Operator',
    });
    res.json(result);
  });

  router.post('/notes', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investigation note payload.' });
      return;
    }
    const inv = await addFaultNote({
      ...parsed.data,
      actor: req.user?.fullName || req.user?.email || 'Operator',
    });
    if (!inv) {
      res.status(404).json({ error: 'Fault investigation not found.' });
      return;
    }
    res.status(201).json({ investigation: inv });
  });

  router.patch('/notes/:noteId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = editNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid note edit payload.' });
      return;
    }
    const inv = await editFaultNote({
      investigationId: parsed.data.investigationId,
      noteId: asParam(req.params.noteId),
      actor: req.user?.fullName || req.user?.email || 'Operator',
      note: parsed.data.note,
      alternativeExplanation: parsed.data.alternativeExplanation,
      evidenceReviewed: parsed.data.evidenceReviewed,
    });
    if (!inv) {
      res.status(404).json({ error: 'Investigation or note not found.' });
      return;
    }
    res.json({ investigation: inv });
  });

  router.get('/history', requireAuth, async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const investigations = await listFaultInvestigations(datasetId);
    res.json({ history: investigations });
  });

  router.post('/reports', requireAuth, async (req, res) => {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report generation request.' });
      return;
    }
    const result = await generateFaultReport(parsed.data);
    if (!result) {
      res.status(404).json({ error: 'Fault investigation not found.' });
      return;
    }
    if (parsed.data.format === 'csv') {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`
      );
      res.send(result.body);
      return;
    }
    res.json(result.report);
  });

  router.post('/alerts', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = alertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert escalation payload.' });
      return;
    }
    const result = await promoteInvestigationToAlert({
      investigationId: parsed.data.investigationId,
      actor: req.user?.fullName || req.user?.email || 'Operator',
    });
    if (!result) {
      res.status(404).json({ error: 'Investigation or linked anomaly not found.' });
      return;
    }
    res.json(result);
  });

  return router;
}
