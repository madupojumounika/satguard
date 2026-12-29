import { Router } from 'express';
import { z } from 'zod';
import { createRequireAuth } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import {
  buildTelemetryExport,
  cancelZenodoDownload,
  getDatasetDetails,
  getZenodoDownloadStatus,
  importTelemetryDataset,
  listDatasets,
  queryTelemetryAnomalies,
  queryTelemetryChannels,
  queryTelemetryDataQualityAndInsights,
  queryTelemetryRecordById,
  queryTelemetryRecords,
  queryTelemetrySeries,
  queryTelemetrySummary,
  startZenodoDatasetDownload,
  syncZenodoMetadata,
  type TelemetryRangeKey,
} from '../services/telemetryDatasetService.js';

const downloadSchema = z.object({
  fileKey: z.string().trim().max(180).optional(),
  confirmLargeDownload: z.boolean().optional().default(false),
  overwrite: z.boolean().optional().default(false),
});

const importSchema = z.object({
  datasetId: z.string().trim().max(80).optional(),
  name: z.string().trim().min(2).max(120),
  schemaType: z.enum(['opssat', 'esa', 'generic']),
  classification: z.enum([
    'HISTORICAL_REAL_DATA',
    'OPERATOR_SUPPLIED_ORBIT_DATA',
    'SIMULATED_DATA',
  ]),
  missionId: z.string().trim().max(80).default('OPERATOR-MISSION'),
  spacecraftId: z.string().trim().max(80).default('Operator Spacecraft'),
  csvText: z.string().min(10).max(450000),
  labelsCsvText: z.string().max(150000).optional(),
});

function asParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function parseChannelsQuery(raw: unknown): string[] | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseRangeQuery(raw: unknown): TelemetryRangeKey {
  if (
    raw === '1h' ||
    raw === '6h' ||
    raw === '12h' ||
    raw === '24h' ||
    raw === '7d' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return '24h';
}

export function createTelemetryRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/datasets', requireAuth, async (_req, res) => {
    const datasets = await listDatasets();
    res.json({ datasets, retrievedAt: new Date().toISOString() });
  });

  router.get('/datasets/:datasetId', requireAuth, async (req, res) => {
    const details = await getDatasetDetails(asParam(req.params.datasetId));
    if (!details) {
      res.status(404).json({ error: 'Telemetry dataset not found.' });
      return;
    }
    res.json(details);
  });

  router.post('/datasets/:datasetId/sync-zenodo', requireAuth, async (req, res) => {
    const datasetId = asParam(req.params.datasetId);
    try {
      const synced = await syncZenodoMetadata(datasetId);
      console.info(
        `[SatGuard Telemetry] Zenodo metadata synced for ${datasetId}: ${synced.files.length} files (${synced.record.license}).`
      );
      res.json(synced);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach Zenodo API for dataset metadata.',
      });
    }
  });

  router.post('/datasets/:datasetId/download', requireAuth, async (req, res) => {
    const datasetId = asParam(req.params.datasetId);
    const parsed = downloadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid download parameters.' });
      return;
    }

    try {
      const result = await startZenodoDatasetDownload(datasetId, parsed.data);
      if (result.requiresConfirmation) {
        res.status(202).json(result);
        return;
      }
      res.status(200).json(result);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error ? err.message : 'Unable to start Zenodo dataset download.',
      });
    }
  });

  router.get('/datasets/:datasetId/download-status', requireAuth, (req, res) => {
    res.json({ status: getZenodoDownloadStatus(asParam(req.params.datasetId)) });
  });

  router.post('/datasets/:datasetId/download/cancel', requireAuth, (req, res) => {
    const datasetId = asParam(req.params.datasetId);
    const cancelled = cancelZenodoDownload(datasetId);
    res.json({ cancelled, status: getZenodoDownloadStatus(datasetId) });
  });

  router.post('/import', requireAuth, async (req, res) => {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid telemetry import payload.',
      });
      return;
    }

    try {
      const result = await importTelemetryDataset(parsed.data);
      console.info(
        `[SatGuard Telemetry] Imported ${result.ingestedRecords} records into ${result.dataset.datasetId}.`
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Telemetry CSV parsing failed.',
      });
    }
  });

  router.get('/channels', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    res.json(await queryTelemetryChannels(datasetId));
  });

  router.get('/summary', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;

    res.json(
      await queryTelemetrySummary({
        datasetId,
        channels,
        range,
        startIso,
        endIso,
      })
    );
  });

  router.get('/series', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;
    const maxPoints =
      typeof req.query.maxPoints === 'string' ? Number(req.query.maxPoints) : undefined;

    res.json(
      await queryTelemetrySeries({
        datasetId,
        channels,
        range,
        startIso,
        endIso,
        maxPoints: Number.isFinite(maxPoints) ? maxPoints : undefined,
      })
    );
  });

  router.get('/records', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;
    const subsystem = typeof req.query.subsystem === 'string' ? req.query.subsystem : undefined;
    const classification =
      typeof req.query.classification === 'string' ? req.query.classification : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 15;

    res.json(
      await queryTelemetryRecords({
        datasetId,
        channels,
        range,
        startIso,
        endIso,
        subsystem,
        classification,
        q,
        sortDir,
        page: Number.isFinite(page) ? page : 1,
        limit: Number.isFinite(limit) ? limit : 15,
      })
    );
  });

  router.get('/records/:recordId', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const record = await queryTelemetryRecordById(asParam(req.params.recordId), datasetId);
    if (!record) {
      res.status(404).json({ error: 'Telemetry record not found.' });
      return;
    }
    res.json({ record });
  });

  router.get('/anomalies', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;

    res.json(
      await queryTelemetryAnomalies({
        datasetId,
        channels,
        range,
        startIso,
        endIso,
      })
    );
  });

  router.get('/data-quality', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;

    const payload = await queryTelemetryDataQualityAndInsights({
      datasetId,
      channels,
      range,
      startIso,
      endIso,
    });
    res.json({
      datasetId: payload.datasetId,
      classification: payload.classification,
      source: payload.source,
      quality: payload.quality,
    });
  });

  router.get('/insights', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;

    const payload = await queryTelemetryDataQualityAndInsights({
      datasetId,
      channels,
      range,
      startIso,
      endIso,
    });
    res.json({
      datasetId: payload.datasetId,
      classification: payload.classification,
      insights: payload.insights,
      processedAt: payload.quality.processedAt,
    });
  });

  router.get('/export', requireAuth, async (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' ? req.query.datasetId : undefined;
    const channels = parseChannelsQuery(req.query.channels);
    const range = parseRangeQuery(req.query.range);
    const startIso = typeof req.query.start === 'string' ? req.query.start : undefined;
    const endIso = typeof req.query.end === 'string' ? req.query.end : undefined;
    const format = req.query.format === 'json' ? 'json' : 'csv';

    const exported = await buildTelemetryExport({
      datasetId,
      channels,
      range,
      startIso,
      endIso,
      format,
    });

    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.send(exported.body);
  });

  return router;
}
