import type { DataClassification } from './orbitalService.js';

export type TelemetrySubsystem =
  | 'Thermal'
  | 'Electrical Power'
  | 'Communication'
  | 'Attitude and Control'
  | 'Onboard Computer'
  | 'Propulsion';

export type QualityFlag =
  | 'VALID'
  | 'MISSING_VALUE'
  | 'INVALID_VALUE'
  | 'DUPLICATE_TIMESTAMP'
  | 'OUT_OF_ORDER_TIMESTAMP';

export type AnomalySourceKind =
  | 'none'
  | 'dataset_label'
  | 'algorithmic_zscore'
  | 'simulated_threshold';

export interface TelemetryChannelSchema {
  channelId: string;
  channelName: string;
  subsystem: TelemetrySubsystem;
  unit: string;
  available: boolean;
  description: string;
  sampleCount: number;
  missingPct: number;
  nominalRange: [number, number] | null;
  expectedIntervalSec: number;
  isTarget?: boolean;
}

export interface NormalizedTelemetryRecord {
  id: string;
  datasetId: string;
  datasetVersion: string;
  missionId: string;
  spacecraftId: string;
  sourceRecordId: string;
  channelId: string;
  channelName: string;
  subsystem: TelemetrySubsystem;
  timestamp: string;
  value: number | null;
  unit: string;
  qualityFlags: QualityFlag[];
  dataClassification: DataClassification;
  anomalyLabel: AnomalySourceKind;
  anomalyDetail: string | null;
  sourceMetadata: {
    sourceName: string;
    recordUrl?: string;
    license: string;
    segment?: string;
    isTarget?: boolean;
  };
  rawRecord: Record<string, string | number | boolean | null>;
}

export interface DataQualityMetrics {
  expectedObservations: number;
  actualObservations: number;
  validObservations: number;
  missingValues: number;
  duplicateRecords: number;
  invalidRecords: number;
  outOfOrderTimestamps: number;
  completenessPct: number;
  missingPct: number;
  timestampConsistencyPct: number;
  samplingIntervalConsistencyPct: number;
  qualityScore: number;
  formula: string;
  processedAt: string;
}

export interface TelemetryQuickInsight {
  id: string;
  severity: 'Info' | 'Warning' | 'Critical';
  description: string;
  evidence: string;
  timestampOrInterval: string;
  channelId: string | null;
  channelName: string | null;
}

export interface ParsedIngestionResult {
  records: NormalizedTelemetryRecord[];
  channels: TelemetryChannelSchema[];
  rejectedRows: number;
  warnings: string[];
}

export const OPSSAT_CHANNEL_CATALOG: Record<
  string,
  { name: string; subsystem: TelemetrySubsystem; description: string; unit: string }
> = {
  CADC0872: {
    name: 'ADCS Magnetometer X-Axis',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT Coarse ADCS 3-axis magnetometer X-channel raw telemetry (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0873: {
    name: 'ADCS Magnetometer Y-Axis',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT Coarse ADCS 3-axis magnetometer Y-channel raw telemetry (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0874: {
    name: 'ADCS Magnetometer Z-Axis',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT Coarse ADCS 3-axis magnetometer Z-channel raw telemetry (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0884: {
    name: 'Coarse Sun Photodiode +X',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 1 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0886: {
    name: 'Coarse Sun Photodiode -X',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 2 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0888: {
    name: 'Coarse Sun Photodiode +Y',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 3 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0890: {
    name: 'Coarse Sun Photodiode -Y',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 4 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0892: {
    name: 'Coarse Sun Photodiode +Z',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 5 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
  CADC0894: {
    name: 'Coarse Sun Photodiode -Z',
    subsystem: 'Attitude and Control',
    description: 'OPS-SAT fine ADCS photodiode readout sensor channel 6 (segments.csv).',
    unit: 'raw (OPS-SAT)',
  },
};

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeIsoTimestamp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    const ms = num > 1e12 ? num : num * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function finalizeChannelSchemas(
  records: NormalizedTelemetryRecord[],
  schemaOverrides: Map<string, Partial<TelemetryChannelSchema>>
): TelemetryChannelSchema[] {
  const byCh = new Map<string, NormalizedTelemetryRecord[]>();
  for (const r of records) {
    const arr = byCh.get(r.channelId) ?? [];
    arr.push(r);
    byCh.set(r.channelId, arr);
  }

  const schemas: TelemetryChannelSchema[] = [];
  for (const [channelId, items] of byCh.entries()) {
    const first = items[0];
    const override = schemaOverrides.get(channelId);
    const missing = items.filter((r) => r.value === null).length;
    const missingPct = items.length > 0 ? Number(((missing / items.length) * 100).toFixed(2)) : 0;

    let medianIntervalSec = 60;
    if (items.length >= 2) {
      const sortedTs = items
        .map((i) => Date.parse(i.timestamp))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      const diffs: number[] = [];
      for (let i = 1; i < sortedTs.length; i += 1) {
        const d = (sortedTs[i] - sortedTs[i - 1]) / 1000;
        if (d > 0) diffs.push(d);
      }
      if (diffs.length > 0) {
        diffs.sort((a, b) => a - b);
        medianIntervalSec = Math.max(1, Math.round(diffs[Math.floor(diffs.length / 2)]));
      }
    }

    schemas.push({
      channelId,
      channelName: override?.channelName ?? first.channelName,
      subsystem: override?.subsystem ?? first.subsystem,
      unit: override?.unit ?? first.unit,
      available: true,
      description: override?.description ?? `Ingested telemetry stream ${channelId}`,
      sampleCount: items.length,
      missingPct,
      nominalRange: override?.nominalRange ?? null,
      expectedIntervalSec: override?.expectedIntervalSec ?? medianIntervalSec,
      isTarget: override?.isTarget,
    });
  }

  return schemas;
}

export function parseOpsSatSegmentsCsv(
  csvText: string,
  meta: {
    datasetId: string;
    datasetVersion: string;
    missionId: string;
    spacecraftId: string;
    classification: DataClassification;
    sourceName: string;
    recordUrl: string;
    license: string;
    maxRows?: number;
    maxPerChannel?: number;
  }
): ParsedIngestionResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      records: [],
      channels: [],
      rejectedRows: 0,
      warnings: ['OPSSAT-AD CSV contains no data rows.'],
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const tsIdx = headers.indexOf('timestamp');
  const chIdx = headers.indexOf('channel');
  const valIdx = headers.indexOf('value');
  const lblIdx = headers.indexOf('label');
  const anomIdx = headers.indexOf('anomaly');
  const segIdx = headers.indexOf('segment');
  const sampIdx = headers.indexOf('sampling');
  const trainIdx = headers.indexOf('train');

  if (tsIdx === -1 || chIdx === -1 || valIdx === -1) {
    return {
      records: [],
      channels: [],
      rejectedRows: lines.length - 1,
      warnings: ['Missing required OPSSAT-AD columns (timestamp, channel, value).'],
    };
  }

  const maxRows = meta.maxRows ?? 25000;
  const maxPerChannel = meta.maxPerChannel ?? 2400;
  const selectedLineIndices = new Set<number>();
  const useBalancedSegmentSampling = lines.length - 1 > maxRows && !meta.maxPerChannel;

  if (useBalancedSegmentSampling) {
    const segOrderByCh = new Map<
      string,
      { anom: Map<string, number[]>; nom: Map<string, number[]> }
    >();

    for (let i = 1; i < lines.length; i += 1) {
      const cols = splitCsvLine(lines[i]);
      const chId = (cols[chIdx] ?? '').trim();
      if (!chId) continue;
      const rawLbl = lblIdx >= 0 ? (cols[lblIdx] ?? '').trim() : '';
      const rawAnom = anomIdx >= 0 ? (cols[anomIdx] ?? '').trim() : '';
      const isAnom =
        anomIdx >= 0
          ? rawAnom === '1' || rawAnom.toLowerCase() === 'true'
          : rawLbl === '1' ||
            rawLbl.toLowerCase() === 'true' ||
            rawLbl.toLowerCase() === 'anomaly';
      const segKey = (segIdx >= 0 ? (cols[segIdx] ?? '').trim() : '') || `row_${Math.floor(i / 200)}`;
      const entry = segOrderByCh.get(chId) ?? { anom: new Map(), nom: new Map() };
      const bucket = isAnom ? entry.anom : entry.nom;
      const arr = bucket.get(segKey) ?? [];
      arr.push(i);
      bucket.set(segKey, arr);
      segOrderByCh.set(chId, entry);
    }

    const nomCap = Math.round(maxPerChannel * 0.72);
    const anomCap = maxPerChannel - nomCap;

    const pickEvenSegments = (segMap: Map<string, number[]>, budget: number) => {
      const segKeys = Array.from(segMap.keys());
      if (segKeys.length === 0) return;
      const avgLen = Math.max(
        1,
        segKeys.reduce((s, k) => s + (segMap.get(k)?.length ?? 0), 0) / segKeys.length
      );
      const targetSegCount = Math.max(2, Math.min(segKeys.length, Math.ceil(budget / avgLen)));
      let pickedRows = 0;
      for (let s = 0; s < targetSegCount && pickedRows < budget; s += 1) {
        const keyIdx = Math.min(
          segKeys.length - 1,
          Math.floor((s * segKeys.length) / targetSegCount)
        );
        const rows = segMap.get(segKeys[keyIdx]) ?? [];
        for (const lineIdx of rows) {
          if (pickedRows >= budget) break;
          selectedLineIndices.add(lineIdx);
          pickedRows += 1;
        }
      }
    };

    for (const entry of segOrderByCh.values()) {
      pickEvenSegments(entry.nom, nomCap);
      pickEvenSegments(entry.anom, anomCap);
    }
  }

  const records: NormalizedTelemetryRecord[] = [];
  const seenKeys = new Set<string>();
  const lastTsByChannel = new Map<string, number>();
  const perChannelCount = new Map<string, number>();
  const overrides = new Map<string, Partial<TelemetryChannelSchema>>();
  let rejectedRows = 0;

  for (let i = 1; i < lines.length && records.length < maxRows; i += 1) {
    if (useBalancedSegmentSampling && !selectedLineIndices.has(i)) {
      continue;
    }
    const cols = splitCsvLine(lines[i]);
    const rawTs = cols[tsIdx] ?? '';
    const channelId = (cols[chIdx] ?? '').trim();
    const rawVal = cols[valIdx] ?? '';
    const rawLbl = lblIdx >= 0 ? cols[lblIdx] ?? '' : '';
    const rawAnom = anomIdx >= 0 ? (cols[anomIdx] ?? '').trim() : '';
    const rawSeg = segIdx >= 0 ? cols[segIdx] ?? '' : '';
    const rawSamp = sampIdx >= 0 ? cols[sampIdx] ?? '' : '';
    const rawTrain = trainIdx >= 0 ? cols[trainIdx] ?? '' : '';

    const isoTs = normalizeIsoTimestamp(rawTs);
    if (!isoTs || !channelId) {
      rejectedRows += 1;
      continue;
    }

    const chCount = perChannelCount.get(channelId) ?? 0;
    if (chCount >= maxPerChannel) continue;
    perChannelCount.set(channelId, chCount + 1);

    const flags: QualityFlag[] = [];
    let numVal: number | null = null;
    if (rawVal === '' || rawVal.toLowerCase() === 'nan' || rawVal.toLowerCase() === 'null') {
      flags.push('MISSING_VALUE');
    } else {
      const parsedVal = Number(rawVal);
      if (Number.isFinite(parsedVal)) {
        numVal = parsedVal;
      } else {
        flags.push('INVALID_VALUE');
      }
    }

    const dedupKey = `${channelId}::${isoTs}`;
    if (seenKeys.has(dedupKey)) {
      flags.push('DUPLICATE_TIMESTAMP');
    }
    seenKeys.add(dedupKey);

    const ms = Date.parse(isoTs);
    const prevMs = lastTsByChannel.get(channelId);
    if (prevMs !== undefined && ms < prevMs) {
      flags.push('OUT_OF_ORDER_TIMESTAMP');
    }
    lastTsByChannel.set(channelId, ms);

    if (flags.length === 0) flags.push('VALID');

    const catEntry = OPSSAT_CHANNEL_CATALOG[channelId] ?? {
      name: channelId,
      subsystem: 'Attitude and Control' as TelemetrySubsystem,
      description: `OPS-SAT telemetry channel ${channelId} parsed from segments.csv.`,
      unit: 'raw (OPS-SAT)',
    };

    const samplingSec = Number(rawSamp);
    overrides.set(channelId, {
      channelName: catEntry.name,
      subsystem: catEntry.subsystem,
      description: catEntry.description,
      unit: catEntry.unit,
      expectedIntervalSec: Number.isFinite(samplingSec) && samplingSec > 0 ? samplingSec : 60,
    });

    const isDatasetAnomaly =
      anomIdx >= 0
        ? rawAnom === '1' || rawAnom.toLowerCase() === 'true'
        : rawLbl === '1' ||
          rawLbl.toLowerCase() === 'true' ||
          rawLbl.toLowerCase() === 'anomaly';

    records.push({
      id: `${meta.datasetId}-${channelId}-${i}`,
      datasetId: meta.datasetId,
      datasetVersion: meta.datasetVersion,
      missionId: meta.missionId,
      spacecraftId: meta.spacecraftId,
      sourceRecordId: `${rawSeg ? `seg-${rawSeg}-` : ''}row-${i}`,
      channelId,
      channelName: catEntry.name,
      subsystem: catEntry.subsystem,
      timestamp: isoTs,
      value: numVal,
      unit: catEntry.unit,
      qualityFlags: flags,
      dataClassification: meta.classification,
      anomalyLabel: isDatasetAnomaly ? 'dataset_label' : 'none',
      anomalyDetail: isDatasetAnomaly
        ? `OPSSAT-AD ground-truth anomaly=1 (segment ${rawSeg || 'n/a'})`
        : null,
      sourceMetadata: {
        sourceName: meta.sourceName,
        recordUrl: meta.recordUrl,
        license: meta.license,
        segment: rawSeg || undefined,
      },
      rawRecord: {
        timestamp: rawTs,
        channel: channelId,
        value: rawVal,
        label: rawLbl || null,
        anomaly: rawAnom || null,
        segment: rawSeg || null,
        sampling: rawSamp || null,
        train: rawTrain || null,
      },
    });
  }

  return {
    records,
    channels: finalizeChannelSchemas(records, overrides),
    rejectedRows,
    warnings: [],
  };
}

interface EsaLabelWindow {
  channel: string;
  startMs: number;
  endMs: number;
  id: string;
  category: string;
}

function parseEsaLabelsCsv(labelsCsv: string): EsaLabelWindow[] {
  const lines = labelsCsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const chIdx = headers.findIndex((h) => h.includes('channel'));
  const startIdx = headers.findIndex((h) => h.includes('start'));
  const endIdx = headers.findIndex((h) => h.includes('end'));
  const idIdx = headers.indexOf('id');
  const catIdx = headers.findIndex((h) => h.includes('cat') || h.includes('class'));

  const windows: EsaLabelWindow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const ch = chIdx >= 0 ? cols[chIdx] ?? '' : '';
    const s = startIdx >= 0 ? normalizeIsoTimestamp(cols[startIdx] ?? '') : null;
    const e = endIdx >= 0 ? normalizeIsoTimestamp(cols[endIdx] ?? '') : null;
    if (!ch || !s || !e) continue;
    windows.push({
      channel: ch,
      startMs: Date.parse(s),
      endMs: Date.parse(e),
      id: idIdx >= 0 ? cols[idIdx] ?? `lbl-${i}` : `lbl-${i}`,
      category: catIdx >= 0 ? cols[catIdx] ?? 'Anomaly' : 'Anomaly',
    });
  }
  return windows;
}

function inferEsaSubsystem(channelId: string): TelemetrySubsystem {
  const lower = channelId.toLowerCase();
  if (lower.includes('therm') || lower.includes('temp')) return 'Thermal';
  if (lower.includes('pwr') || lower.includes('volt') || lower.includes('curr')) {
    return 'Electrical Power';
  }
  if (lower.includes('comm') || lower.includes('rf') || lower.includes('tm')) {
    return 'Communication';
  }
  if (lower.includes('prop') || lower.includes('thr')) return 'Propulsion';
  if (lower.includes('obc') || lower.includes('cpu') || lower.includes('mem')) {
    return 'Onboard Computer';
  }
  return 'Attitude and Control';
}

export function parseEsaBenchmarkCsv(
  csvText: string,
  labelsCsvText: string | null,
  meta: {
    datasetId: string;
    datasetVersion: string;
    missionId: string;
    spacecraftId: string;
    classification: DataClassification;
    sourceName: string;
    recordUrl: string;
    license: string;
    maxRows?: number;
  }
): ParsedIngestionResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      records: [],
      channels: [],
      rejectedRows: 0,
      warnings: ['ESA telemetry CSV contains no data rows.'],
    };
  }

  const labelWindows = labelsCsvText ? parseEsaLabelsCsv(labelsCsvText) : [];
  const headers = splitCsvLine(lines[0]);
  const lower = headers.map((h) => h.toLowerCase());
  const tsIdx = lower.findIndex((h) => h === 'timestamp' || h === 'datetime' || h === 'time');
  const chIdx = lower.indexOf('channel');
  const valIdx = lower.indexOf('value');

  const records: NormalizedTelemetryRecord[] = [];
  const seenKeys = new Set<string>();
  const overrides = new Map<string, Partial<TelemetryChannelSchema>>();
  let rejectedRows = 0;
  const maxRows = meta.maxRows ?? 12000;

  if (tsIdx >= 0 && chIdx >= 0 && valIdx >= 0) {
    for (let i = 1; i < lines.length && records.length < maxRows; i += 1) {
      const cols = splitCsvLine(lines[i]);
      const isoTs = normalizeIsoTimestamp(cols[tsIdx] ?? '');
      const channelId = (cols[chIdx] ?? '').trim();
      const rawVal = cols[valIdx] ?? '';
      if (!isoTs || !channelId) {
        rejectedRows += 1;
        continue;
      }

      const flags: QualityFlag[] = [];
      let numVal: number | null = null;
      if (rawVal === '' || rawVal.toLowerCase() === 'nan') {
        flags.push('MISSING_VALUE');
      } else {
        const parsed = Number(rawVal);
        if (Number.isFinite(parsed)) numVal = parsed;
        else flags.push('INVALID_VALUE');
      }

      const key = `${channelId}::${isoTs}`;
      if (seenKeys.has(key)) flags.push('DUPLICATE_TIMESTAMP');
      seenKeys.add(key);
      if (flags.length === 0) flags.push('VALID');

      const ms = Date.parse(isoTs);
      const matchWin = labelWindows.find(
        (w) => w.channel === channelId && ms >= w.startMs && ms <= w.endMs
      );
      const subsystem = inferEsaSubsystem(channelId);
      overrides.set(channelId, {
        channelName: channelId,
        subsystem,
        unit: 'norm (anonymized)',
        description: `Anonymized ESA-AD channel (${meta.missionId}). Units anonymized by ESA.`,
        isTarget: true,
      });

      records.push({
        id: `${meta.datasetId}-${channelId}-${i}`,
        datasetId: meta.datasetId,
        datasetVersion: meta.datasetVersion,
        missionId: meta.missionId,
        spacecraftId: meta.spacecraftId,
        sourceRecordId: `esa-row-${i}`,
        channelId,
        channelName: channelId,
        subsystem,
        timestamp: isoTs,
        value: numVal,
        unit: 'norm (anonymized)',
        qualityFlags: flags,
        dataClassification: meta.classification,
        anomalyLabel: matchWin ? 'dataset_label' : 'none',
        anomalyDetail: matchWin
          ? `ESA labels.csv ${matchWin.id} (${matchWin.category})`
          : null,
        sourceMetadata: {
          sourceName: meta.sourceName,
          recordUrl: meta.recordUrl,
          license: meta.license,
          isTarget: true,
        },
        rawRecord: {
          timestamp: cols[tsIdx] ?? '',
          channel: channelId,
          value: rawVal,
        },
      });
    }
  } else if (tsIdx >= 0) {
    const channelCols = headers
      .map((name, idx) => ({ name: name.trim(), idx }))
      .filter((c) => c.idx !== tsIdx && c.name.toLowerCase() !== 'id');

    for (let i = 1; i < lines.length && records.length < maxRows; i += 1) {
      const cols = splitCsvLine(lines[i]);
      const isoTs = normalizeIsoTimestamp(cols[tsIdx] ?? '');
      if (!isoTs) {
        rejectedRows += 1;
        continue;
      }
      const ms = Date.parse(isoTs);

      for (const chCol of channelCols) {
        if (records.length >= maxRows) break;
        const rawVal = cols[chCol.idx] ?? '';
        const flags: QualityFlag[] = [];
        let numVal: number | null = null;
        if (rawVal === '' || rawVal.toLowerCase() === 'nan') {
          flags.push('MISSING_VALUE');
        } else {
          const parsed = Number(rawVal);
          if (Number.isFinite(parsed)) numVal = parsed;
          else flags.push('INVALID_VALUE');
        }

        const key = `${chCol.name}::${isoTs}`;
        if (seenKeys.has(key)) flags.push('DUPLICATE_TIMESTAMP');
        seenKeys.add(key);
        if (flags.length === 0) flags.push('VALID');

        const matchWin = labelWindows.find(
          (w) => w.channel === chCol.name && ms >= w.startMs && ms <= w.endMs
        );
        const subsystem = inferEsaSubsystem(chCol.name);
        overrides.set(chCol.name, {
          channelName: chCol.name,
          subsystem,
          unit: 'norm (anonymized)',
          description: `Anonymized multivariate ESA-AD telemetry channel (${meta.missionId}).`,
          isTarget: true,
        });

        records.push({
          id: `${meta.datasetId}-${chCol.name}-${i}`,
          datasetId: meta.datasetId,
          datasetVersion: meta.datasetVersion,
          missionId: meta.missionId,
          spacecraftId: meta.spacecraftId,
          sourceRecordId: `esa-row-${i}-${chCol.name}`,
          channelId: chCol.name,
          channelName: chCol.name,
          subsystem,
          timestamp: isoTs,
          value: numVal,
          unit: 'norm (anonymized)',
          qualityFlags: flags,
          dataClassification: meta.classification,
          anomalyLabel: matchWin ? 'dataset_label' : 'none',
          anomalyDetail: matchWin
            ? `ESA labels.csv ${matchWin.id} (${matchWin.category})`
            : null,
          sourceMetadata: {
            sourceName: meta.sourceName,
            recordUrl: meta.recordUrl,
            license: meta.license,
            isTarget: true,
          },
          rawRecord: {
            timestamp: cols[tsIdx] ?? '',
            channel: chCol.name,
            value: rawVal,
          },
        });
      }
    }
  } else {
    return {
      records: [],
      channels: [],
      rejectedRows: lines.length - 1,
      warnings: ['Unable to detect timestamp column in ESA CSV.'],
    };
  }

  return {
    records,
    channels: finalizeChannelSchemas(records, overrides),
    rejectedRows,
    warnings: [],
  };
}

export function parseOperatorTelemetryCsv(
  csvText: string,
  meta: {
    datasetId: string;
    datasetVersion: string;
    missionId: string;
    spacecraftId: string;
    classification: DataClassification;
    sourceName: string;
    license: string;
  }
): ParsedIngestionResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      records: [],
      channels: [],
      rejectedRows: 0,
      warnings: ['Uploaded CSV has no telemetry rows.'],
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const tsIdx = headers.findIndex((h) => h.includes('time') || h === 'ts');
  const chIdx = headers.findIndex((h) => h.includes('channel') || h === 'metric');
  const valIdx = headers.findIndex((h) => h.includes('val') || h === 'reading');
  const unitIdx = headers.findIndex((h) => h.includes('unit'));
  const subIdx = headers.findIndex((h) => h.includes('sub'));

  if (tsIdx === -1 || chIdx === -1 || valIdx === -1) {
    return {
      records: [],
      channels: [],
      rejectedRows: lines.length - 1,
      warnings: ['CSV must include timestamp, channel, and value columns.'],
    };
  }

  const records: NormalizedTelemetryRecord[] = [];
  const seenKeys = new Set<string>();
  const overrides = new Map<string, Partial<TelemetryChannelSchema>>();
  let rejectedRows = 0;

  for (let i = 1; i < lines.length && records.length < 10000; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const isoTs = normalizeIsoTimestamp(cols[tsIdx] ?? '');
    const ch = (cols[chIdx] ?? '').trim();
    const rawVal = cols[valIdx] ?? '';
    const unit = unitIdx >= 0 && cols[unitIdx] ? cols[unitIdx].trim() : 'unit';
    const rawSub = subIdx >= 0 ? cols[subIdx].trim() : '';

    if (!isoTs || !ch) {
      rejectedRows += 1;
      continue;
    }

    const flags: QualityFlag[] = [];
    let numVal: number | null = null;
    if (rawVal === '' || rawVal.toLowerCase() === 'nan') {
      flags.push('MISSING_VALUE');
    } else {
      const parsed = Number(rawVal);
      if (Number.isFinite(parsed)) numVal = parsed;
      else flags.push('INVALID_VALUE');
    }

    const key = `${ch}::${isoTs}`;
    if (seenKeys.has(key)) flags.push('DUPLICATE_TIMESTAMP');
    seenKeys.add(key);
    if (flags.length === 0) flags.push('VALID');

    const subsystem = (rawSub as TelemetrySubsystem) || inferEsaSubsystem(ch);
    overrides.set(ch, {
      channelName: ch,
      subsystem,
      unit,
      description: `Imported telemetry stream ${ch} (${meta.sourceName}).`,
    });

    records.push({
      id: `${meta.datasetId}-${ch}-${i}`,
      datasetId: meta.datasetId,
      datasetVersion: meta.datasetVersion,
      missionId: meta.missionId,
      spacecraftId: meta.spacecraftId,
      sourceRecordId: `import-row-${i}`,
      channelId: ch,
      channelName: ch,
      subsystem,
      timestamp: isoTs,
      value: numVal,
      unit,
      qualityFlags: flags,
      dataClassification: meta.classification,
      anomalyLabel: 'none',
      anomalyDetail: null,
      sourceMetadata: {
        sourceName: meta.sourceName,
        license: meta.license,
      },
      rawRecord: {
        timestamp: cols[tsIdx] ?? '',
        channel: ch,
        value: rawVal,
        unit,
        subsystem: rawSub || null,
      },
    });
  }

  return {
    records,
    channels: finalizeChannelSchemas(records, overrides),
    rejectedRows,
    warnings: [],
  };
}

export function computeDataQuality(
  records: NormalizedTelemetryRecord[],
  channels: TelemetryChannelSchema[]
): DataQualityMetrics {
  const nowIso = new Date().toISOString();
  if (records.length === 0) {
    return {
      expectedObservations: 0,
      actualObservations: 0,
      validObservations: 0,
      missingValues: 0,
      duplicateRecords: 0,
      invalidRecords: 0,
      outOfOrderTimestamps: 0,
      completenessPct: 0,
      missingPct: 0,
      timestampConsistencyPct: 0,
      samplingIntervalConsistencyPct: 0,
      qualityScore: 0,
      formula:
        '0.55*Completeness% + 0.20*ValidRatio% + 0.15*TimestampConsistency% + 0.10*SamplingConsistency%',
      processedAt: nowIso,
    };
  }

  const actualObservations = records.length;
  const missingValues = records.filter((r) => r.qualityFlags.includes('MISSING_VALUE')).length;
  const invalidRecords = records.filter((r) => r.qualityFlags.includes('INVALID_VALUE')).length;
  const duplicateRecords = records.filter((r) =>
    r.qualityFlags.includes('DUPLICATE_TIMESTAMP')
  ).length;
  const outOfOrderTimestamps = records.filter((r) =>
    r.qualityFlags.includes('OUT_OF_ORDER_TIMESTAMP')
  ).length;
  const validObservations = records.filter((r) => r.value !== null).length;

  let expectedObservations = actualObservations;
  const schemaByCh = new Map(channels.map((c) => [c.channelId, c]));
  const grouped = new Map<string, number[]>();
  for (const r of records) {
    const arr = grouped.get(r.channelId) ?? [];
    arr.push(Date.parse(r.timestamp));
    grouped.set(r.channelId, arr);
  }

  let intervalChecks = 0;
  let intervalConsistent = 0;
  let expectedSum = 0;

  for (const [chId, times] of grouped.entries()) {
    const sorted = [...times].sort((a, b) => a - b);
    const intervalSec = Math.max(1, schemaByCh.get(chId)?.expectedIntervalSec ?? 300);
    if (sorted.length >= 2) {
      const spanSec = (sorted[sorted.length - 1] - sorted[0]) / 1000;
      expectedSum += Math.max(times.length, Math.round(spanSec / intervalSec) + 1);
      for (let i = 1; i < sorted.length; i += 1) {
        intervalChecks += 1;
        const deltaSec = (sorted[i] - sorted[i - 1]) / 1000;
        if (Math.abs(deltaSec - intervalSec) <= intervalSec * 0.25) {
          intervalConsistent += 1;
        }
      }
    } else {
      expectedSum += times.length;
    }
  }
  expectedObservations = Math.max(actualObservations, expectedSum);

  const completenessPct = Number(
    Math.min(100, (validObservations / Math.max(1, expectedObservations)) * 100).toFixed(1)
  );
  const missingPct = Number((100 - completenessPct).toFixed(1));
  const validRatioPct = Number(
    ((validObservations / Math.max(1, actualObservations)) * 100).toFixed(1)
  );
  const timestampConsistencyPct = Number(
    (
      ((actualObservations - duplicateRecords - outOfOrderTimestamps) /
        Math.max(1, actualObservations)) *
      100
    ).toFixed(1)
  );
  const samplingIntervalConsistencyPct =
    intervalChecks > 0
      ? Number(((intervalConsistent / intervalChecks) * 100).toFixed(1))
      : 100;

  const qualityScore = Number(
    (
      0.55 * completenessPct +
      0.2 * validRatioPct +
      0.15 * timestampConsistencyPct +
      0.1 * samplingIntervalConsistencyPct
    ).toFixed(1)
  );

  return {
    expectedObservations,
    actualObservations,
    validObservations,
    missingValues,
    duplicateRecords,
    invalidRecords,
    outOfOrderTimestamps,
    completenessPct,
    missingPct,
    timestampConsistencyPct,
    samplingIntervalConsistencyPct,
    qualityScore,
    formula:
      '0.55*Completeness% + 0.20*ValidRatio% + 0.15*TimestampConsistency% + 0.10*SamplingConsistency%',
    processedAt: nowIso,
  };
}

export function generateQuickInsights(
  records: NormalizedTelemetryRecord[],
  channels: TelemetryChannelSchema[],
  quality: DataQualityMetrics
): TelemetryQuickInsight[] {
  const insights: TelemetryQuickInsight[] = [];

  if (records.length === 0) {
    insights.push({
      id: 'insight-no-records',
      severity: 'Warning',
      description: 'No observation samples are loaded for the active dataset or window.',
      evidence:
        'Synchronize the Zenodo archive or import a local CSV/JSON file to populate calculations.',
      timestampOrInterval: 'Current filter window',
      channelId: null,
      channelName: null,
    });
    return insights;
  }

  const anomalyRecords = records.filter((r) => r.anomalyLabel !== 'none');
  if (anomalyRecords.length > 0) {
    const first = anomalyRecords[0];
    insights.push({
      id: `insight-anom-${first.id}`,
      severity: 'Critical',
      description: `${anomalyRecords.length} annotated telemetry anomaly point${
        anomalyRecords.length > 1 ? 's' : ''
      } occurred during this window.`,
      evidence: first.anomalyDetail ?? `Marked ${first.anomalyLabel} on ${first.channelName}.`,
      timestampOrInterval: first.timestamp,
      channelId: first.channelId,
      channelName: first.channelName,
    });
  }

  const byChannel = new Map<string, NormalizedTelemetryRecord[]>();
  for (const r of records) {
    const arr = byChannel.get(r.channelId) ?? [];
    arr.push(r);
    byChannel.set(r.channelId, arr);
  }

  for (const [chId, chRows] of byChannel.entries()) {
    const schema = channels.find((c) => c.channelId === chId);
    const missingRows = chRows.filter((r) => r.value === null);
    if (missingRows.length > 0) {
      insights.push({
        id: `insight-missing-${chId}`,
        severity: 'Warning',
        description: `${schema?.channelName ?? chId} has ${missingRows.length} missing observation${
          missingRows.length > 1 ? 's' : ''
        }.`,
        evidence: `${missingRows.length} of ${chRows.length} records had null/NaN telemetry and remain unbridged.`,
        timestampOrInterval: missingRows[0].timestamp,
        channelId: chId,
        channelName: schema?.channelName ?? chId,
      });
    }

    const numericRows = chRows.filter((r): r is NormalizedTelemetryRecord & { value: number } => r.value !== null);
    if (numericRows.length >= 4) {
      const vals = numericRows.map((r) => r.value);
      const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
      const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length;
      const std = Math.sqrt(variance);
      if (std > 0) {
        const peak = numericRows.reduce((best, r) =>
          Math.abs(r.value - mean) > Math.abs(best.value - mean) ? r : best
        );
        const z = Math.abs(peak.value - mean) / std;
        if (z >= 2.2) {
          insights.push({
            id: `insight-zscore-${chId}`,
            severity: 'Warning',
            description: `${schema?.channelName ?? chId} exhibited a ${z.toFixed(1)}σ excursion.`,
            evidence: `Peak value ${peak.value} ${schema?.unit ?? ''} vs window mean ${mean.toFixed(2)} ${schema?.unit ?? ''}.`,
            timestampOrInterval: peak.timestamp,
            channelId: chId,
            channelName: schema?.channelName ?? chId,
          });
        }
      }
    }
  }

  const uniqueIntervals = new Set(
    Array.from(byChannel.keys())
      .map((id) => channels.find((c) => c.channelId === id)?.expectedIntervalSec)
      .filter((n): n is number => typeof n === 'number')
  );
  if (uniqueIntervals.size > 1) {
    insights.push({
      id: 'insight-sampling-mismatch',
      severity: 'Info',
      description: 'Selected channels operate at different sampling intervals.',
      evidence: `Observed cadences: ${Array.from(uniqueIntervals).join('s, ')}s across selected streams.`,
      timestampOrInterval: 'Active window',
      channelId: null,
      channelName: null,
    });
  }

  if (quality.duplicateRecords > 0 || quality.invalidRecords > 0) {
    insights.push({
      id: 'insight-quality-flags',
      severity: 'Warning',
      description: `Detected ${quality.duplicateRecords} duplicate and ${quality.invalidRecords} invalid record(s).`,
      evidence: 'Quality flags are preserved on source records without silent alteration.',
      timestampOrInterval: quality.processedAt,
      channelId: null,
      channelName: null,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'insight-stable-verified',
      severity: 'Info',
      description: 'Selected channels showed no missing observations or >2.2σ excursions in this window.',
      evidence: `Evaluated ${records.length} observations across ${byChannel.size} active channel(s).`,
      timestampOrInterval: quality.processedAt,
      channelId: null,
      channelName: null,
    });
  }

  return insights.slice(0, 6);
}
