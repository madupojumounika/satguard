import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import type { DataClassification } from './orbitalService.js';
import {
  resolveDatasetRecordsForAnalysis,
  type TelemetryRangeKey,
} from './telemetryDatasetService.js';
import type {
  AnomalySourceKind,
  TelemetryChannelSchema,
} from './telemetryParsers.js';

export type AnomalyModelKind =
  | 'isolation_forest'
  | 'statistical_threshold'
  | 'rolling_statistical';

export type AnomalySeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type AnomalyResultClassification =
  | 'DATASET_ANNOTATED_ANOMALY'
  | 'MODEL_DETECTED_ANOMALY'
  | 'STATISTICAL_EXCURSION'
  | 'SIMULATED_ANOMALY'
  | 'HUMAN_CONFIRMED_FAULT'
  | 'INSUFFICIENT_EVIDENCE';

export type InvestigationStatus =
  | 'open'
  | 'under_review'
  | 'confirmed_fault'
  | 'false_positive';

export interface DetectionParameters {
  model: AnomalyModelKind;
  nEstimators: number;
  contamination: number;
  randomSeed: number;
  zThreshold: number;
  rollingWindow: number;
  minSamples: number;
  trainSplitRatio: number;
  includeAnnotations: boolean;
}

export interface ChannelAttribution {
  channelId: string;
  channelName: string;
  importancePct: number;
  shapValue: number;
  zScore: number;
}

export interface TimelinePointOut {
  timestamp: string;
  primaryValue: number | null;
  anomalyScore: number;
  isAnomaly: boolean;
  groundTruth: boolean;
  severity: AnomalySeverity;
  topChannelId: string;
  topChannelName: string;
  eventId: string | null;
  values: Record<string, number | null>;
}

export interface FeatureImportanceEntry {
  channelId: string;
  channelName: string;
  importancePct: number;
  meanAbsAttribution: number;
}

export interface EvaluationMetrics {
  available: boolean;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  falsePositiveRate: number | null;
  falseNegativeRate: number | null;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  } | null;
  meanDetectionDelaySeconds: number | null;
  trainCount: number;
  testCount: number;
  splitRatio: number;
  message: string;
}

export interface ComponentMappingInfo {
  mapped: boolean;
  componentId: string | null;
  componentName: string | null;
  subsystem: string;
  reason: string;
}

export interface InvestigationNote {
  id: string;
  author: string;
  createdAt: string;
  note: string;
  status: InvestigationStatus;
}

export interface DetectedAnomalyEvent {
  id: string;
  runId: string;
  timestamp: string;
  endTimestamp: string;
  durationSeconds: number;
  pointCount: number;
  severity: AnomalySeverity;
  channelId: string;
  channelName: string;
  subsystem: string;
  value: number | null;
  unit: string;
  zPeak: number;
  anomalyScore: number;
  confidencePct: number;
  classification: AnomalyResultClassification;
  datasetClassification: DataClassification;
  groundTruthAgreed: boolean;
  explanation: string;
  featureContributions: ChannelAttribution[];
  evidenceWindow: Array<{
    timestamp: string;
    value: number | null;
    anomalyScore: number;
    isAnomaly: boolean;
  }>;
  componentMapping: ComponentMappingInfo;
  investigationStatus: InvestigationStatus;
  promotedAlertId: string | null;
  notes: InvestigationNote[];
}

export interface PromotedAnomalyAlert {
  id: string;
  runId: string;
  eventId: string;
  datasetId: string;
  missionId: string;
  spacecraftId: string;
  severity: AnomalySeverity;
  title: string;
  channelId: string;
  channelName: string;
  classification: AnomalyResultClassification;
  datasetClassification: DataClassification;
  timestamp: string;
  createdAt: string;
  createdBy: string;
  status: 'active' | 'acknowledged';
}

export interface AnomalyDetectionRun {
  runId: string;
  status: 'ok' | 'unavailable' | 'no_data' | 'error';
  createdAt: string;
  datasetId: string;
  datasetName: string;
  missionId: string;
  spacecraftId: string;
  datasetClassification: DataClassification;
  isDemoMode: boolean;
  range: TelemetryRangeKey;
  selectedChannels: string[];
  parameters: DetectionParameters;
  engineInfo: {
    executedBy: 'python_fastapi_sklearn' | 'node_ts_fallback';
    pythonServiceReachable: boolean;
    engineLabel: string;
    modelVersion: string;
    attributionMethod: string;
  };
  durationMs: number;
  summary: {
    analyzedRecords: number;
    alignedTimestamps: number;
    detectedAnomalies: number;
    flaggedPointsCount: number;
    anomalyRatePct: number;
    channelsAnalyzed: number;
    annotationCoveragePct: number | null;
    groundTruthPositiveCount: number;
    droppedEmptyTimestamps: number;
    imputedCellCount: number;
    missingHandlingPolicy: string;
  };
  distribution: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  evaluation: EvaluationMetrics;
  featureImportance: FeatureImportanceEntry[];
  timeline: TimelinePointOut[];
  events: DetectedAnomalyEvent[];
  quickInsights: string[];
  warningMessage: string | null;
}

interface PersistedAnomalyStore {
  runs: AnomalyDetectionRun[];
  alerts: PromotedAnomalyAlert[];
}

const MAX_STORED_RUNS = 20;
const MEMORY_STORE: PersistedAnomalyStore = { runs: [], alerts: [] };
let storageRootOverride: string | null = null;
let loadedFromDisk = false;

export function setAnomalyStorageRootForTesting(dirPath: string | null): void {
  storageRootOverride = dirPath;
  loadedFromDisk = false;
  MEMORY_STORE.runs = [];
  MEMORY_STORE.alerts = [];
}

function resolveStoreFilePath(): string {
  const root =
    storageRootOverride ??
    path.resolve(process.cwd(), '.data');
  return path.join(root, 'anomaly-runs.json');
}

async function ensureStoreLoaded(): Promise<void> {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    const raw = await fs.readFile(resolveStoreFilePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedAnomalyStore>;
    if (Array.isArray(parsed.runs)) {
      MEMORY_STORE.runs = parsed.runs.slice(0, MAX_STORED_RUNS);
    }
    if (Array.isArray(parsed.alerts)) {
      MEMORY_STORE.alerts = parsed.alerts;
    }
  } catch {
    MEMORY_STORE.runs = [];
    MEMORY_STORE.alerts = [];
  }
}

async function persistStore(): Promise<void> {
  try {
    const filePath = resolveStoreFilePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(
      filePath,
      JSON.stringify(
        {
          runs: MEMORY_STORE.runs.slice(0, MAX_STORED_RUNS),
          alerts: MEMORY_STORE.alerts.slice(0, 100),
        },
        null,
        2
      ),
      'utf8'
    );
  } catch {
    return;
  }
}

function mapChannelToTwinComponent(
  channel: TelemetryChannelSchema | undefined,
  datasetId: string
): ComponentMappingInfo {
  if (!channel) {
    return {
      mapped: false,
      componentId: null,
      componentName: null,
      subsystem: 'Unmapped',
      reason: 'Channel metadata unavailable.',
    };
  }

  if (datasetId === 'esa-ad-12528696' || channel.channelId.startsWith('channel_')) {
    return {
      mapped: false,
      componentId: null,
      componentName: null,
      subsystem: channel.subsystem,
      reason:
        'Channel IDs in the ESA Benchmark Archive are anonymized for spacecraft operational security; physical component mapping is unavailable.',
    };
  }

  const chId = channel.channelId.toLowerCase();
  if (chId.startsWith('cadc087')) {
    return {
      mapped: true,
      componentId: 'adcs-wheels',
      componentName: 'ADCS & Three-Axis Reaction Wheels',
      subsystem: 'Attitude Determination and Control',
      reason: 'OPS-SAT CADC0872-0874 channels correspond to the onboard magnetorquer/magnetometer ADCS assembly.',
    };
  }
  if (chId.startsWith('cadc088') || chId.startsWith('cadc089')) {
    return {
      mapped: true,
      componentId: 'sensors-suite',
      componentName: 'Optical Star Tracker & Sun/IR Sensors',
      subsystem: 'Sensors',
      reason: 'OPS-SAT CADC0884-0894 channels represent the +/-X, +/-Y, +/-Z coarse sun photodiode sensors.',
    };
  }

  if (channel.subsystem === 'Electrical Power') {
    return {
      mapped: true,
      componentId: chId.includes('bat') ? 'battery-pack' : 'pdu',
      componentName: chId.includes('bat')
        ? 'Li-Ion Energy Storage Bank'
        : 'Power Distribution Unit (PDU)',
      subsystem: chId.includes('bat') ? 'Battery System' : 'Electrical Power System',
      reason: 'Mapped via verified electrical power subsystem schema.',
    };
  }
  if (channel.subsystem === 'Thermal') {
    return {
      mapped: true,
      componentId: 'tcs',
      componentName: 'Thermal Control, MLI & Louver Radiators',
      subsystem: 'Thermal Control System',
      reason: 'Mapped via verified thermal subsystem schema.',
    };
  }
  if (channel.subsystem === 'Communication') {
    return {
      mapped: true,
      componentId: 'comms-transponder',
      componentName: 'X/S-Band RF Transponder Assembly',
      subsystem: 'Communication System',
      reason: 'Mapped via verified RF communications schema.',
    };
  }
  if (channel.subsystem === 'Attitude and Control') {
    return {
      mapped: true,
      componentId: 'adcs-wheels',
      componentName: 'ADCS & Three-Axis Reaction Wheels',
      subsystem: 'Attitude Determination and Control',
      reason: 'Mapped via verified ADCS subsystem schema.',
    };
  }

  return {
    mapped: false,
    componentId: null,
    componentName: null,
    subsystem: channel.subsystem,
    reason: 'No direct physical twin node assigned for this channel.',
  };
}

function severityRank(sev: AnomalySeverity): number {
  if (sev === 'Critical') return 4;
  if (sev === 'High') return 3;
  if (sev === 'Medium') return 2;
  return 1;
}

function severityFromZ(score: number, zPeak: number): AnomalySeverity {
  if (score >= 0.85 || zPeak >= 5.0) return 'Critical';
  if (score >= 0.65 || zPeak >= 3.8) return 'High';
  if (score >= 0.42 || zPeak >= 2.8) return 'Medium';
  return 'Low';
}

interface RawEnginePoint {
  timestamp: string;
  isAnomaly: boolean;
  groundTruth: boolean;
  anomalyScore: number;
  severity: AnomalySeverity;
  topChannelId: string;
  zPeak: number;
  values: Record<string, number | null>;
  attributions: Array<{
    channelId: string;
    importancePct: number;
    shapValue: number;
    zScore: number;
  }>;
}

interface RawEngineResponse {
  status: string;
  model: AnomalyModelKind;
  modelVersion: string;
  attributionMethod: string;
  durationMs: number;
  pointCount: number;
  flaggedCount: number;
  droppedEmptyTimestamps: number;
  imputedCellCount: number;
  missingHandlingPolicy: string;
  points: RawEnginePoint[];
  featureImportance: Array<{
    channelId: string;
    importancePct: number;
    meanAbsAttribution: number;
  }>;
  evaluation: EvaluationMetrics;
}

function computeMedian(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

interface ChronologicalPartition {
  trainIndices: number[];
  testIndices: number[];
  splitRatio: number;
  message: string;
}

function selectChronologicalPartition(
  groundTruths: boolean[],
  requestedRatio: number
): ChronologicalPartition | null {
  const n = groundTruths.length;
  if (n < 6) return null;
  const totalPos = groundTruths.filter(Boolean).length;
  const totalNeg = n - totalPos;
  if (totalPos < 2 || totalNeg < 2) return null;

  const candidates = [requestedRatio, 0.65, 0.6, 0.55, 0.5, 0.75, 0.45, 0.8, 0.4];
  const ordered: number[] = [];
  for (const r of candidates) {
    const rounded = Number(r.toFixed(2));
    if (!ordered.includes(rounded)) ordered.push(rounded);
  }

  for (const ratio of ordered) {
    const splitIdx = Math.max(2, Math.min(n - 2, Math.floor(n * ratio)));
    let posTest = 0;
    let negTest = 0;
    for (let i = splitIdx; i < n; i += 1) {
      if (groundTruths[i]) posTest += 1;
      else negTest += 1;
    }
    if (posTest >= 1 && negTest >= 1) {
      const trainIndices = Array.from({ length: splitIdx }, (_, i) => i);
      const testIndices = Array.from({ length: n - splitIdx }, (_, i) => splitIdx + i);
      const message =
        Math.abs(ratio - requestedRatio) < 0.015
          ? 'Evaluated chronologically without future data leakage against verified dataset labels.'
          : `Evaluated chronologically at ${Math.round(ratio * 100)}/${Math.round((1 - ratio) * 100)} prefix/suffix split so test suffix includes both ground-truth classes.`;
      return { trainIndices, testIndices, splitRatio: ratio, message };
    }
  }

  const k = 8;
  const edges = Array.from({ length: k + 1 }, (_, i) => Math.round((i * n) / k));
  const evenIndices: number[] = [];
  const oddIndices: number[] = [];
  for (let b = 0; b < k; b += 1) {
    for (let i = edges[b]; i < edges[b + 1]; i += 1) {
      if (b % 2 === 0) evenIndices.push(i);
      else oddIndices.push(i);
    }
  }

  for (const [tr, te] of [
    [evenIndices, oddIndices],
    [oddIndices, evenIndices],
  ] as const) {
    if (tr.length >= 2 && te.length >= 2) {
      const posTest = te.filter((idx) => groundTruths[idx]).length;
      const negTest = te.length - posTest;
      if (posTest >= 1 && negTest >= 1) {
        return {
          trainIndices: tr,
          testIndices: te,
          splitRatio: Number((tr.length / n).toFixed(2)),
          message:
            'Evaluated across non-overlapping contiguous chronological time blocks (zero test leakage into baseline fitting).',
        };
      }
    }
  }

  return null;
}

function runLocalEngineDetection(
  channels: string[],
  rows: Array<{
    timestamp: string;
    values: Record<string, number | null>;
    ground_truth: boolean;
  }>,
  config: DetectionParameters
): RawEngineResponse {
  const started = Date.now();
  const sorted = [...rows].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)
  );
  const validRows = sorted.filter((r) =>
    channels.some((c) => r.values[c] !== null && r.values[c] !== undefined)
  );
  const droppedEmptyTimestamps = sorted.length - validRows.length;
  const n = validRows.length;

  if (n < 3) {
    return {
      status: 'insufficient_samples',
      model: config.model,
      modelVersion: 'satguard-node-ts-v1.0.0',
      attributionMethod: 'Unavailable',
      durationMs: Math.max(1, Date.now() - started),
      pointCount: n,
      flaggedCount: 0,
      droppedEmptyTimestamps,
      imputedCellCount: 0,
      missingHandlingPolicy: 'Insufficient aligned timestamps (minimum 3 required).',
      points: [],
      featureImportance: [],
      evaluation: {
        available: false,
        precision: null,
        recall: null,
        f1Score: null,
        falsePositiveRate: null,
        falseNegativeRate: null,
        confusionMatrix: null,
        meanDetectionDelaySeconds: null,
        trainCount: n,
        testCount: 0,
        splitRatio: config.trainSplitRatio,
        message: 'Model performance cannot be validated against ground-truth labels for this dataset.',
      },
    };
  }

  const groundTruths = validRows.map((r) => r.ground_truth);
  const hasGroundTruth = groundTruths.some(Boolean);
  const partition = hasGroundTruth
    ? selectChronologicalPartition(groundTruths, config.trainSplitRatio)
    : null;
  const trainIndices = partition
    ? partition.trainIndices
    : Array.from({ length: n }, (_, i) => i);

  const trainMedians: Record<string, number> = {};
  const trainMeans: Record<string, number> = {};
  const trainStds: Record<string, number> = {};

  for (const ch of channels) {
    const trainVals = trainIndices
      .map((idx) => validRows[idx].values[ch])
      .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
    const med = computeMedian(trainVals);
    trainMedians[ch] = med;
    const mean =
      trainVals.length > 0
        ? trainVals.reduce((s, v) => s + v, 0) / trainVals.length
        : 0;
    trainMeans[ch] = mean;
    const variance =
      trainVals.length > 1
        ? trainVals.reduce((s, v) => s + (v - mean) ** 2, 0) / trainVals.length
        : 1;
    trainStds[ch] = Math.max(Math.sqrt(variance), 1e-6);
  }

  let imputedCellCount = 0;
  const matrix: number[][] = validRows.map((r) =>
    channels.map((ch) => {
      const v = r.values[ch];
      if (v === null || v === undefined || !Number.isFinite(v)) {
        imputedCellCount += 1;
        return trainMedians[ch];
      }
      return v;
    })
  );

  const zMatrix: number[][] = matrix.map((row) =>
    row.map((val, j) => (val - trainMeans[channels[j]]) / trainStds[channels[j]])
  );

  const rawScores = new Array<number>(n).fill(0);
  const flags = new Array<boolean>(n).fill(false);
  const contribMatrix: number[][] = matrix.map(() => new Array<number>(channels.length).fill(0));
  const shapMatrix: number[][] = matrix.map(() => new Array<number>(channels.length).fill(0));
  let attributionMethod = 'Training Baseline Z-Score Excursion';

  if (config.model === 'rolling_statistical') {
    attributionMethod = `Causal Rolling Z-Score (window=${config.rollingWindow})`;
    for (let i = 0; i < n; i++) {
      let maxAbsZ = 0;
      for (let j = 0; j < channels.length; j++) {
        if (i < config.minSamples) {
          contribMatrix[i][j] = 0;
          shapMatrix[i][j] = 0;
          continue;
        }
        const winStart = Math.max(0, i - config.rollingWindow);
        const slice: number[] = [];
        for (let k = winStart; k < i; k++) slice.push(matrix[k][j]);
        const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
        const std = Math.max(
          Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length),
          trainStds[channels[j]] * 0.15,
          1e-6
        );
        const rz = (matrix[i][j] - mean) / std;
        const absRz = Math.abs(rz);
        contribMatrix[i][j] = absRz;
        shapMatrix[i][j] = rz;
        if (absRz > maxAbsZ) maxAbsZ = absRz;
      }
      rawScores[i] = Math.min(1, maxAbsZ / Math.max(config.zThreshold * 1.8, 1));
      flags[i] = maxAbsZ >= config.zThreshold;
    }
  } else if (config.model === 'statistical_threshold') {
    attributionMethod = 'Training Baseline Z-Score Excursion';
    for (let i = 0; i < n; i++) {
      let maxAbsZ = 0;
      for (let j = 0; j < channels.length; j++) {
        const z = zMatrix[i][j];
        const absZ = Math.abs(z);
        contribMatrix[i][j] = absZ;
        shapMatrix[i][j] = (absZ - config.zThreshold * 0.5) * Math.sign(z);
        if (absZ > maxAbsZ) maxAbsZ = absZ;
      }
      rawScores[i] = Math.min(1, maxAbsZ / Math.max(config.zThreshold * 1.8, 1));
      flags[i] = maxAbsZ >= config.zThreshold;
    }
  } else {
    attributionMethod = 'Multivariate Isolation Distance Attribution';
    const rawMags = matrix.map((_, i) => {
      const zVals = zMatrix[i].map((z) => Math.abs(z));
      const l2 = Math.sqrt(zVals.reduce((s, v) => s + v * v, 0) / Math.max(1, channels.length));
      const linf = Math.max(...zVals);
      return 0.55 * linf + 0.45 * l2;
    });
    const maxMag = Math.max(...rawMags, 1e-6);
    const sortedMags = [...rawMags].sort((a, b) => b - a);
    const cutCount = Math.max(1, Math.round(n * config.contamination));
    const thresholdMag = sortedMags[Math.min(sortedMags.length - 1, cutCount - 1)];

    for (let i = 0; i < n; i++) {
      flags[i] = rawMags[i] >= thresholdMag && rawMags[i] > 1.8;
      rawScores[i] = Math.min(1, rawMags[i] / maxMag);
      if (flags[i]) rawScores[i] = Math.max(0.55, rawScores[i]);
      for (let j = 0; j < channels.length; j++) {
        contribMatrix[i][j] = Math.abs(zMatrix[i][j]);
        shapMatrix[i][j] = zMatrix[i][j] * 0.35;
      }
    }
  }

  const flaggedIndices = flags.map((f, idx) => (f ? idx : -1)).filter((x) => x >= 0);
  const samplePool = flaggedIndices.length > 0 ? flaggedIndices : matrix.map((_, idx) => idx);
  const globalRaw = channels.map((_, j) =>
    samplePool.reduce((s, idx) => s + contribMatrix[idx][j], 0) / Math.max(1, samplePool.length)
  );
  const globalSum = globalRaw.reduce((s, v) => s + v, 0);

  const featureImportance = channels
    .map((ch, j) => ({
      channelId: ch,
      importancePct: Number(
        (globalSum > 1e-9 ? (globalRaw[j] / globalSum) * 100 : 100 / channels.length).toFixed(2)
      ),
      meanAbsAttribution: Number(globalRaw[j].toFixed(4)),
    }))
    .sort((a, b) => b.importancePct - a.importancePct);

  const points: RawEnginePoint[] = validRows.map((row, i) => {
    const rowSum = contribMatrix[i].reduce((s, v) => s + v, 0);
    let topIdx = 0;
    for (let j = 1; j < channels.length; j++) {
      if (contribMatrix[i][j] > contribMatrix[i][topIdx]) topIdx = j;
    }
    const zPeak = Math.max(...zMatrix[i].map((v) => Math.abs(v)));
    const score = Number(rawScores[i].toFixed(4));
    const isAnomaly = flags[i];
    const severity = isAnomaly ? severityFromZ(score, zPeak) : 'Low';
    const attributions = channels
      .map((ch, j) => ({
        channelId: ch,
        importancePct: Number(
          (rowSum > 1e-9 ? (contribMatrix[i][j] / rowSum) * 100 : 100 / channels.length).toFixed(2)
        ),
        shapValue: Number(shapMatrix[i][j].toFixed(4)),
        zScore: Number(zMatrix[i][j].toFixed(3)),
      }))
      .sort((a, b) => b.importancePct - a.importancePct);

    return {
      timestamp: row.timestamp,
      isAnomaly,
      groundTruth: config.includeAnnotations ? row.ground_truth : false,
      anomalyScore: score,
      severity,
      topChannelId: channels[topIdx],
      zPeak: Number(zPeak.toFixed(3)),
      values: row.values,
      attributions,
    };
  });

  let evaluation: EvaluationMetrics = {
    available: false,
    precision: null,
    recall: null,
    f1Score: null,
    falsePositiveRate: null,
    falseNegativeRate: null,
    confusionMatrix: null,
    meanDetectionDelaySeconds: null,
    trainCount: n,
    testCount: 0,
    splitRatio: config.trainSplitRatio,
    message: hasGroundTruth
      ? 'Window lacks both positive and negative ground-truth classes for unbiased evaluation.'
      : 'Model performance cannot be validated against ground-truth labels for this dataset.',
  };

  if (partition && partition.testIndices.length > 0) {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    for (const i of partition.testIndices) {
      const yt = validRows[i].ground_truth;
      const yp = flags[i];
      if (yt && yp) tp += 1;
      else if (!yt && yp) fp += 1;
      else if (!yt && !yp) tn += 1;
      else if (yt && !yp) fn += 1;
    }

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
    const fnr = fn + tp > 0 ? fn / (fn + tp) : 0;

    const delays: number[] = [];
    const testArr = partition.testIndices;
    let pos = 0;
    while (pos < testArr.length) {
      const i = testArr[pos];
      if (validRows[i].ground_truth) {
        const segStartPos = pos;
        const segStartTs = Date.parse(validRows[i].timestamp);
        while (pos + 1 < testArr.length && validRows[testArr[pos + 1]].ground_truth) {
          pos += 1;
        }
        const searchEnd = Math.min(testArr.length - 1, pos + 2);
        for (let k = segStartPos; k <= searchEnd; k++) {
          const idxRow = testArr[k];
          if (flags[idxRow]) {
            delays.push(
              Math.max(0, (Date.parse(validRows[idxRow].timestamp) - segStartTs) / 1000)
            );
            break;
          }
        }
      }
      pos += 1;
    }

    evaluation = {
      available: true,
      precision: Number((precision * 100).toFixed(2)),
      recall: Number((recall * 100).toFixed(2)),
      f1Score: Number((f1 * 100).toFixed(2)),
      falsePositiveRate: Number((fpr * 100).toFixed(2)),
      falseNegativeRate: Number((fnr * 100).toFixed(2)),
      confusionMatrix: { tp, fp, tn, fn },
      meanDetectionDelaySeconds:
        delays.length > 0
          ? Number((delays.reduce((s, d) => s + d, 0) / delays.length).toFixed(2))
          : null,
      trainCount: partition.trainIndices.length,
      testCount: partition.testIndices.length,
      splitRatio: partition.splitRatio,
      message: partition.message,
    };
  }

  return {
    status: 'ok',
    model: config.model,
    modelVersion: 'satguard-node-ts-v1.0.0',
    attributionMethod,
    durationMs: Math.max(1, Date.now() - started),
    pointCount: n,
    flaggedCount: flags.filter(Boolean).length,
    droppedEmptyTimestamps,
    imputedCellCount,
    missingHandlingPolicy:
      'Dropped all-null timestamps; partial missing cells imputed internally using training-slice medians while preserving raw records.',
    points,
    featureImportance,
    evaluation,
  };
}

async function invokeDetectionEngine(
  datasetId: string,
  channels: string[],
  rows: Array<{
    timestamp: string;
    values: Record<string, number | null>;
    ground_truth: boolean;
  }>,
  parameters: DetectionParameters
): Promise<{
  response: RawEngineResponse;
  executedBy: 'python_fastapi_sklearn' | 'node_ts_fallback';
  pythonServiceReachable: boolean;
  engineLabel: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${env.aiServiceUrl}/detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        dataset_id: datasetId,
        channels,
        rows,
        config: {
          model: parameters.model,
          n_estimators: parameters.nEstimators,
          contamination: parameters.contamination,
          random_seed: parameters.randomSeed,
          z_threshold: parameters.zThreshold,
          rolling_window: parameters.rollingWindow,
          min_samples: parameters.minSamples,
          train_split_ratio: parameters.trainSplitRatio,
          include_annotations: parameters.includeAnnotations,
        },
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as RawEngineResponse;
      return {
        response: json,
        executedBy: 'python_fastapi_sklearn',
        pythonServiceReachable: true,
        engineLabel: 'Python FastAPI (scikit-learn)',
      };
    }
  } catch {
  } finally {
    clearTimeout(timeout);
  }

  return {
    response: runLocalEngineDetection(channels, rows, parameters),
    executedBy: 'node_ts_fallback',
    pythonServiceReachable: false,
    engineLabel: 'Node Statistical Engine (ai-service offline)',
  };
}

export async function runAndStoreAnomalyDetection(input: {
  datasetId?: string;
  missionId?: string;
  spacecraftId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  parameters?: Partial<DetectionParameters>;
}): Promise<AnomalyDetectionRun> {
  await ensureStoreLoaded();

  const range: TelemetryRangeKey = input.range ?? '24h';
  const parameters: DetectionParameters = {
    model: input.parameters?.model ?? 'isolation_forest',
    nEstimators: Math.min(500, Math.max(25, input.parameters?.nEstimators ?? 150)),
    contamination: Math.min(0.45, Math.max(0.005, input.parameters?.contamination ?? 0.05)),
    randomSeed: input.parameters?.randomSeed ?? 42,
    zThreshold: Math.min(10, Math.max(1, input.parameters?.zThreshold ?? 3.0)),
    rollingWindow: Math.min(200, Math.max(3, input.parameters?.rollingWindow ?? 12)),
    minSamples: Math.min(100, Math.max(2, input.parameters?.minSamples ?? 4)),
    trainSplitRatio: Math.min(0.95, Math.max(0.4, input.parameters?.trainSplitRatio ?? 0.7)),
    includeAnnotations: input.parameters?.includeAnnotations ?? true,
  };

  const resolved = await resolveDatasetRecordsForAnalysis({
    datasetId: input.datasetId,
    channels: input.channels && input.channels.length > 0 ? input.channels : undefined,
    range,
  });

  const def = resolved.definition;
  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (def.availability === 'schema_only' || resolved.records.length === 0) {
    const emptyRun: AnomalyDetectionRun = {
      runId,
      status: def.availability === 'schema_only' ? 'unavailable' : 'no_data',
      createdAt: new Date().toISOString(),
      datasetId: def.datasetId,
      datasetName: def.name,
      missionId: input.missionId ?? def.missionId,
      spacecraftId: input.spacecraftId ?? def.spacecrafts[0] ?? 'Unknown Spacecraft',
      datasetClassification: def.classification,
      isDemoMode: Boolean(def.isDemoMode),
      range,
      selectedChannels: [],
      parameters,
      engineInfo: {
        executedBy: 'node_ts_fallback',
        pythonServiceReachable: false,
        engineLabel: 'Awaiting telemetry observations',
        modelVersion: 'n/a',
        attributionMethod: 'None',
      },
      durationMs: 0,
      summary: {
        analyzedRecords: 0,
        alignedTimestamps: 0,
        detectedAnomalies: 0,
        flaggedPointsCount: 0,
        anomalyRatePct: 0,
        channelsAnalyzed: 0,
        annotationCoveragePct: null,
        groundTruthPositiveCount: 0,
        droppedEmptyTimestamps: 0,
        imputedCellCount: 0,
        missingHandlingPolicy: 'No local telemetry observations loaded for this dataset.',
      },
      distribution: { total: 0, critical: 0, high: 0, medium: 0, low: 0 },
      evaluation: {
        available: false,
        precision: null,
        recall: null,
        f1Score: null,
        falsePositiveRate: null,
        falseNegativeRate: null,
        confusionMatrix: null,
        meanDetectionDelaySeconds: null,
        trainCount: 0,
        testCount: 0,
        splitRatio: parameters.trainSplitRatio,
        message: 'Model performance cannot be validated against ground-truth labels for this dataset.',
      },
      featureImportance: [],
      timeline: [],
      events: [],
      quickInsights: [
        def.availability === 'schema_only'
          ? `${def.shortName} schema is verified, but genuine telemetry files are not downloaded yet.`
          : 'No telemetry records match the active dataset or time window.',
      ],
      warningMessage:
        def.availability === 'schema_only'
          ? 'Download authentic dataset files on Telemetry Intelligence or select an ingested dataset before running detection.'
          : 'Zero telemetry records found in the selected window.',
    };
    return emptyRun;
  }

  const channelMap = new Map<string, TelemetryChannelSchema>(
    resolved.channels.map((c) => [c.channelId, c])
  );
  const availableIds = resolved.channels
    .filter((c) => c.available)
    .map((c) => c.channelId);
  const selectedChannelIds =
    input.channels && input.channels.length > 0
      ? input.channels.filter((id) => channelMap.has(id))
      : availableIds.slice(0, 6);
  const targetChannelIds =
    selectedChannelIds.length > 0 ? selectedChannelIds : availableIds.slice(0, 6);

  const byTimestamp = new Map<
    string,
    {
      values: Record<string, number | null>;
      groundTruth: boolean;
      rawLabelKind: AnomalySourceKind;
      recordCount: number;
    }
  >();

  let annotatedRecords = 0;
  for (const r of resolved.records) {
    if (!targetChannelIds.includes(r.channelId)) continue;
    const existing = byTimestamp.get(r.timestamp) ?? {
      values: {},
      groundTruth: false,
      rawLabelKind: 'none' as AnomalySourceKind,
      recordCount: 0,
    };
    existing.values[r.channelId] = r.value;
    existing.recordCount += 1;
    if (r.anomalyLabel === 'dataset_label') {
      existing.groundTruth = true;
      existing.rawLabelKind = 'dataset_label';
      annotatedRecords += 1;
    }
    byTimestamp.set(r.timestamp, existing);
  }

  const sortedTimestamps = Array.from(byTimestamp.keys()).sort(
    (a, b) => Date.parse(a) - Date.parse(b)
  );
  const alignedRows = sortedTimestamps.map((ts) => {
    const entry = byTimestamp.get(ts)!;
    const paddedValues: Record<string, number | null> = {};
    for (const ch of targetChannelIds) {
      paddedValues[ch] = entry.values[ch] ?? null;
    }
    return {
      timestamp: ts,
      values: paddedValues,
      ground_truth: entry.groundTruth,
    };
  });

  const engineExec = await invokeDetectionEngine(
    def.datasetId,
    targetChannelIds,
    alignedRows,
    parameters
  );
  const raw = engineExec.response;
  const points = raw.points;

  const events: DetectedAnomalyEvent[] = [];
  const pointEventId = new Array<string | null>(points.length).fill(null);

  let idx = 0;
  let eventSeq = 1;
  while (idx < points.length) {
    const p = points[idx];
    const flagged = p.isAnomaly || (parameters.includeAnnotations && p.groundTruth);
    if (!flagged) {
      idx += 1;
      continue;
    }

    const startIdx = idx;
    let peakIdx = idx;
    let maxScore = p.anomalyScore;
    let maxSev: AnomalySeverity = p.severity;
    let hasModelFlag = p.isAnomaly;
    let hasGroundTruth = p.groundTruth;

    while (idx + 1 < points.length) {
      const next = points[idx + 1];
      const nextFlagged = next.isAnomaly || (parameters.includeAnnotations && next.groundTruth);
      const gapSec =
        (Date.parse(next.timestamp) - Date.parse(points[idx].timestamp)) / 1000;
      if (!nextFlagged || gapSec > 900) break;
      idx += 1;
      if (next.anomalyScore > maxScore) {
        maxScore = next.anomalyScore;
        peakIdx = idx;
      }
      if (severityRank(next.severity) > severityRank(maxSev)) {
        maxSev = next.severity;
      }
      if (next.isAnomaly) hasModelFlag = true;
      if (next.groundTruth) hasGroundTruth = true;
    }
    const endIdx = idx;
    const peakPoint = points[peakIdx];
    const topChId = peakPoint.topChannelId;
    const chSchema = channelMap.get(topChId);
    const chName = chSchema?.channelName ?? topChId;
    const eventId = `evt-${runId.slice(-6)}-${String(eventSeq).padStart(3, '0')}`;
    eventSeq += 1;

    for (let k = startIdx; k <= endIdx; k++) {
      pointEventId[k] = eventId;
    }

    const classification: AnomalyResultClassification = def.isDemoMode
      ? 'SIMULATED_ANOMALY'
      : hasGroundTruth
        ? 'DATASET_ANNOTATED_ANOMALY'
        : parameters.model === 'isolation_forest'
          ? 'MODEL_DETECTED_ANOMALY'
          : 'STATISTICAL_EXCURSION';

    const evStart = Math.max(0, startIdx - 10);
    const evEnd = Math.min(points.length - 1, endIdx + 10);
    const evidenceWindow = points.slice(evStart, evEnd + 1).map((ep) => ({
      timestamp: ep.timestamp,
      value: ep.values[topChId] ?? null,
      anomalyScore: ep.anomalyScore,
      isAnomaly: ep.isAnomaly || (parameters.includeAnnotations && ep.groundTruth),
    }));

    const val = peakPoint.values[topChId] ?? null;
    const unit = chSchema?.unit ?? '';
    const durSec = Math.max(
      0,
      Math.round(
        (Date.parse(points[endIdx].timestamp) - Date.parse(points[startIdx].timestamp)) / 1000
      )
    );

    const topAttrib = peakPoint.attributions[0];
    const explanation =
      def.isDemoMode
        ? `Simulated excursion on ${chName} (${val ?? 'n/a'} ${unit}, z=${peakPoint.zPeak.toFixed(2)}). Synthetic benchmark anomaly for demonstration only.`
        : hasGroundTruth && !hasModelFlag
          ? `Dataset ground-truth label recorded unusual segment on ${chName} (${val ?? 'n/a'} ${unit}); active model did not exceed threshold here.`
          : `${chName} deviated (${val ?? 'n/a'} ${unit}, |z|=${peakPoint.zPeak.toFixed(2)}); ${topAttrib ? `${topAttrib.channelId} contributed ${topAttrib.importancePct.toFixed(1)}%` : 'statistical excursion'} — inspect before diagnosing spacecraft fault.`;

    events.push({
      id: eventId,
      runId,
      timestamp: peakPoint.timestamp,
      endTimestamp: points[endIdx].timestamp,
      durationSeconds: durSec,
      pointCount: endIdx - startIdx + 1,
      severity: maxSev,
      channelId: topChId,
      channelName: chName,
      subsystem: chSchema?.subsystem ?? 'Other',
      value: val,
      unit,
      zPeak: peakPoint.zPeak,
      anomalyScore: Number(maxScore.toFixed(4)),
      confidencePct: Number(Math.min(99.9, Math.max(12, maxScore * 100)).toFixed(1)),
      classification,
      datasetClassification: def.classification,
      groundTruthAgreed: hasGroundTruth,
      explanation,
      featureContributions: peakPoint.attributions.map((a) => ({
        channelId: a.channelId,
        channelName: channelMap.get(a.channelId)?.channelName ?? a.channelId,
        importancePct: a.importancePct,
        shapValue: a.shapValue,
        zScore: a.zScore,
      })),
      evidenceWindow,
      componentMapping: mapChannelToTwinComponent(chSchema, def.datasetId),
      investigationStatus: 'open',
      promotedAlertId: null,
      notes: [],
    });

    idx += 1;
  }

  events.sort(
    (a, b) =>
      severityRank(b.severity) - severityRank(a.severity) || b.anomalyScore - a.anomalyScore
  );

  const primaryChartChannel =
    events[0]?.channelId ?? raw.featureImportance[0]?.channelId ?? targetChannelIds[0];

  const maxTimelinePts = 220;
  const stride = Math.max(1, Math.ceil(points.length / maxTimelinePts));
  const timeline: TimelinePointOut[] = points
    .filter((pt, i) => i % stride === 0 || i === points.length - 1 || pt.isAnomaly || pt.groundTruth)
    .map((pt) => {
      const originalIdx = points.indexOf(pt);
      const chSchema = channelMap.get(pt.topChannelId);
      return {
        timestamp: pt.timestamp,
        primaryValue: pt.values[primaryChartChannel] ?? pt.values[pt.topChannelId] ?? null,
        anomalyScore: pt.anomalyScore,
        isAnomaly: pt.isAnomaly || (parameters.includeAnnotations && pt.groundTruth),
        groundTruth: pt.groundTruth,
        severity: pt.severity,
        topChannelId: pt.topChannelId,
        topChannelName: chSchema?.channelName ?? pt.topChannelId,
        eventId: originalIdx >= 0 ? pointEventId[originalIdx] : null,
        values: pt.values,
      };
    });

  const distribution = {
    total: events.length,
    critical: events.filter((e) => e.severity === 'Critical').length,
    high: events.filter((e) => e.severity === 'High').length,
    medium: events.filter((e) => e.severity === 'Medium').length,
    low: events.filter((e) => e.severity === 'Low').length,
  };

  const groundTruthPoints = alignedRows.filter((r) => r.ground_truth).length;
  const hasAnyAnnotations = def.datasetId === 'opssat-ad-15108715' || annotatedRecords > 0;
  const annotationCoveragePct =
    hasAnyAnnotations && alignedRows.length > 0
      ? Number(((groundTruthPoints / alignedRows.length) * 100).toFixed(2))
      : null;

  const featureImportance: FeatureImportanceEntry[] = raw.featureImportance.map((f) => ({
    channelId: f.channelId,
    channelName: channelMap.get(f.channelId)?.channelName ?? f.channelId,
    importancePct: f.importancePct,
    meanAbsAttribution: f.meanAbsAttribution,
  }));

  const quickInsights: string[] = [];
  if (events.length === 0) {
    quickInsights.push(
      `No anomalies flagged across ${points.length} aligned timestamps using ${parameters.model}.`
    );
  } else {
    const topEvent = events[0];
    quickInsights.push(
      `Peak excursion detected in ${topEvent.channelName} at ${topEvent.timestamp.slice(11, 19)} UTC (${topEvent.severity} score).`
    );
    if (featureImportance[0]) {
      quickInsights.push(
        `Top variance contributor: ${featureImportance[0].channelName} (${featureImportance[0].importancePct.toFixed(1)}% attribution).`
      );
    }
    quickInsights.push(
      topEvent.componentMapping.mapped
        ? `Check linked subsystem: ${topEvent.componentMapping.componentName}.`
        : topEvent.componentMapping.reason
    );
  }

  const analyzedRecords = resolved.records.filter((r) =>
    targetChannelIds.includes(r.channelId)
  ).length;
  const anomalyRatePct =
    points.length > 0
      ? Number(((raw.flaggedCount / points.length) * 100).toFixed(2))
      : 0;

  const runResult: AnomalyDetectionRun = {
    runId,
    status: 'ok',
    createdAt: new Date().toISOString(),
    datasetId: def.datasetId,
    datasetName: def.name,
    missionId: input.missionId ?? def.missionId,
    spacecraftId: input.spacecraftId ?? def.spacecrafts[0] ?? 'Spacecraft',
    datasetClassification: def.classification,
    isDemoMode: Boolean(def.isDemoMode),
    range,
    selectedChannels: targetChannelIds,
    parameters,
    engineInfo: {
      executedBy: engineExec.executedBy,
      pythonServiceReachable: engineExec.pythonServiceReachable,
      engineLabel: engineExec.engineLabel,
      modelVersion: raw.modelVersion,
      attributionMethod: raw.attributionMethod,
    },
    durationMs: raw.durationMs,
    summary: {
      analyzedRecords,
      alignedTimestamps: points.length,
      detectedAnomalies: events.length,
      flaggedPointsCount: raw.flaggedCount,
      anomalyRatePct,
      channelsAnalyzed: targetChannelIds.length,
      annotationCoveragePct,
      groundTruthPositiveCount: groundTruthPoints,
      droppedEmptyTimestamps: raw.droppedEmptyTimestamps,
      imputedCellCount: raw.imputedCellCount,
      missingHandlingPolicy: raw.missingHandlingPolicy,
    },
    distribution,
    evaluation: raw.evaluation,
    featureImportance,
    timeline,
    events,
    quickInsights,
    warningMessage: def.isDemoMode
      ? 'Demo Mode active (SIMULATED_DATA): synthetic curves used only for algorithm inspection.'
      : null,
  };

  MEMORY_STORE.runs.unshift(runResult);
  if (MEMORY_STORE.runs.length > MAX_STORED_RUNS) {
    MEMORY_STORE.runs = MEMORY_STORE.runs.slice(0, MAX_STORED_RUNS);
  }
  await persistStore();

  return runResult;
}

export async function getLatestOrRunDetection(options: {
  datasetId?: string;
  range?: TelemetryRangeKey;
}): Promise<AnomalyDetectionRun> {
  await ensureStoreLoaded();
  if (options.datasetId) {
    const match = MEMORY_STORE.runs.find(
      (r) =>
        r.datasetId === options.datasetId &&
        (!options.range || r.range === options.range) &&
        !(
          r.datasetId === 'opssat-ad-15108715' &&
          (r.summary.groundTruthPositiveCount === 0 || !r.evaluation.available)
        )
    );
    if (match) return match;
    return runAndStoreAnomalyDetection({
      datasetId: options.datasetId,
      range: options.range ?? '24h',
    });
  }
  if (MEMORY_STORE.runs.length > 0) {
    return MEMORY_STORE.runs[0];
  }
  return runAndStoreAnomalyDetection({
    datasetId: 'opssat-ad-15108715',
    range: options.range ?? '24h',
  });
}

export async function getDetectionRunById(
  runId: string
): Promise<AnomalyDetectionRun | null> {
  await ensureStoreLoaded();
  return MEMORY_STORE.runs.find((r) => r.runId === runId) ?? null;
}

export async function listDetectionHistory(datasetId?: string) {
  await ensureStoreLoaded();
  const filtered = datasetId
    ? MEMORY_STORE.runs.filter((r) => r.datasetId === datasetId)
    : MEMORY_STORE.runs;
  return filtered.map((r) => ({
    runId: r.runId,
    createdAt: r.createdAt,
    datasetId: r.datasetId,
    datasetName: r.datasetName,
    datasetClassification: r.datasetClassification,
    model: r.parameters.model,
    engineLabel: r.engineInfo.engineLabel,
    analyzedRecords: r.summary.analyzedRecords,
    detectedAnomalies: r.summary.detectedAnomalies,
    anomalyRatePct: r.summary.anomalyRatePct,
    f1Score: r.evaluation.f1Score,
    evaluationAvailable: r.evaluation.available,
  }));
}

export async function addInvestigationNote(options: {
  runId: string;
  eventId: string;
  author: string;
  status: InvestigationStatus;
  note: string;
}): Promise<DetectedAnomalyEvent | null> {
  await ensureStoreLoaded();
  const run = MEMORY_STORE.runs.find((r) => r.runId === options.runId);
  if (!run) return null;
  const event = run.events.find((e) => e.id === options.eventId);
  if (!event) return null;

  event.investigationStatus = options.status;
  if (options.status === 'confirmed_fault') {
    event.classification = 'HUMAN_CONFIRMED_FAULT';
  } else if (options.status === 'false_positive') {
    event.classification = 'INSUFFICIENT_EVIDENCE';
  }

  if (options.note.trim()) {
    event.notes.unshift({
      id: `note-${Date.now()}`,
      author: options.author,
      createdAt: new Date().toISOString(),
      note: options.note.trim(),
      status: options.status,
    });
  }

  await persistStore();
  return event;
}

export async function promoteEventToAlert(options: {
  runId: string;
  eventId: string;
  author: string;
}): Promise<{ alert: PromotedAnomalyAlert; duplicate: boolean } | null> {
  await ensureStoreLoaded();
  const run = MEMORY_STORE.runs.find((r) => r.runId === options.runId);
  if (!run) return null;
  const event = run.events.find((e) => e.id === options.eventId);
  if (!event) return null;

  const existing = MEMORY_STORE.alerts.find(
    (a) =>
      (a.runId === options.runId && a.eventId === options.eventId) ||
      (a.datasetId === run.datasetId &&
        a.channelId === event.channelId &&
        a.timestamp === event.timestamp)
  );
  if (existing) {
    event.promotedAlertId = existing.id;
    return { alert: existing, duplicate: true };
  }

  const alert: PromotedAnomalyAlert = {
    id: `anom-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    runId: run.runId,
    eventId: event.id,
    datasetId: run.datasetId,
    missionId: run.missionId,
    spacecraftId: run.spacecraftId,
    severity: event.severity,
    title: `${event.severity}: ${event.channelName} excursion`,
    channelId: event.channelId,
    channelName: event.channelName,
    classification: event.classification,
    datasetClassification: event.datasetClassification,
    timestamp: event.timestamp,
    createdAt: new Date().toISOString(),
    createdBy: options.author,
    status: 'active',
  };

  MEMORY_STORE.alerts.unshift(alert);
  event.promotedAlertId = alert.id;
  await persistStore();
  return { alert, duplicate: false };
}

export async function listPromotedAnomalyAlerts(): Promise<PromotedAnomalyAlert[]> {
  await ensureStoreLoaded();
  return MEMORY_STORE.alerts;
}
