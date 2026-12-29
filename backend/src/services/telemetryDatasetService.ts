import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import type { DataClassification } from './orbitalService.js';
import {
  computeDataQuality,
  generateQuickInsights,
  OPSSAT_CHANNEL_CATALOG,
  parseEsaBenchmarkCsv,
  parseOperatorTelemetryCsv,
  parseOpsSatSegmentsCsv,
  type DataQualityMetrics,
  type NormalizedTelemetryRecord,
  type TelemetryChannelSchema,
  type TelemetryQuickInsight,
  type TelemetrySubsystem,
} from './telemetryParsers.js';
import {
  cancelActiveDownload,
  clearZenodoMetadataCache,
  downloadAndVerifyZenodoFile,
  extractBoundedCsvFromZip,
  fetchZenodoRecordMetadata,
  getAvailableDiskBytes,
  getDatasetsStorageRoot,
  getDownloadStatus,
  updateDownloadStatus,
  type DownloadJobStatus,
  type ZenodoFileMeta,
} from './zenodoDownloadService.js';

export type DatasetAvailability = 'available' | 'schema_only' | 'unavailable';
export type TelemetryRangeKey = '1h' | '6h' | '12h' | '24h' | '7d' | 'custom';

export interface TelemetryDatasetDefinition {
  datasetId: string;
  name: string;
  shortName: string;
  version: string;
  missionId: string;
  missions: string[];
  spacecrafts: string[];
  classification: DataClassification;
  isDemoMode?: boolean;
  license: string;
  sourceName: string;
  recordUrl: string;
  schemaSummary: string;
  limitations: string[];
  availability: DatasetAvailability;
  lastRetrievedAt: string | null;
  observationPeriod: { start: string | null; end: string | null };
  zenodoFiles?: ZenodoFileMeta[];
  downloadedFiles?: Array<{
    fileKey: string;
    sizeBytes: number;
    checksumVerified: boolean;
    computedChecksum: string | null;
    downloadedAt: string;
  }>;
  downloadStatus?: DownloadJobStatus;
  availableRanges: TelemetryRangeKey[];
}

interface DatasetRuntimeStore {
  definition: TelemetryDatasetDefinition;
  channels: TelemetryChannelSchema[];
  records: NormalizedTelemetryRecord[];
}

const ZENODO_RECORD_MAP: Record<string, string> = {
  'esa-ad-12528696': '12528696',
  'opssat-ad-15108715': '15108715',
};

const ZENODO_META_STORE = new Map<
  string,
  { fetchedAt: string; files: ZenodoFileMeta[]; license: string }
>();
const INGESTED_CACHE = new Map<
  string,
  { records: NormalizedTelemetryRecord[]; channels: TelemetryChannelSchema[]; rejectedRows: number }
>();
const CUSTOM_DATASETS = new Map<string, DatasetRuntimeStore>();
let cachedSimStore: DatasetRuntimeStore | null = null;

export function clearTelemetryDatasetCaches() {
  INGESTED_CACHE.clear();
  ZENODO_META_STORE.clear();
  CUSTOM_DATASETS.clear();
  clearZenodoMetadataCache();
  cachedSimStore = null;
}

async function readBoundedCsvHead(
  filePath: string,
  maxBytes = 12 * 1024 * 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    const rs = createReadStream(filePath, { start: 0, end: maxBytes - 1, encoding: 'utf8' });
    let content = '';
    rs.on('data', (chunk) => {
      content += String(chunk);
    });
    rs.on('end', () => {
      const statCut = content.length >= maxBytes - 4;
      if (statCut) {
        const lastNl = content.lastIndexOf('\n');
        resolve(lastNl > 0 ? content.slice(0, lastNl) : content);
      } else {
        resolve(content);
      }
    });
    rs.on('error', reject);
  });
}

async function readBalancedOpsSatCsv(
  filePath: string,
  maxPerChannel = 2500,
  maxChannels = 12
): Promise<string> {
  const rl = readline.createInterface({
    input: createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let header = '';
  const selectedLines: string[] = [];
  const counts = new Map<string, number>();
  let chCol = 1;
  let lineNo = 0;

  try {
    for await (const line of rl) {
      if (!line.trim()) continue;
      if (lineNo === 0) {
        header = line;
        const headers = line.split(',').map((h) => h.trim().toLowerCase());
        const idx = headers.indexOf('channel');
        if (idx >= 0) chCol = idx;
        lineNo += 1;
        continue;
      }
      lineNo += 1;
      const parts = line.split(',');
      const ch = (parts[chCol] ?? '').trim();
      if (!ch) continue;

      const cur = counts.get(ch) ?? 0;
      if (cur < maxPerChannel && (counts.has(ch) || counts.size < maxChannels)) {
        counts.set(ch, cur + 1);
        selectedLines.push(line);
      }

      if (
        counts.size >= 9 &&
        Array.from(counts.values()).every((c) => c >= maxPerChannel)
      ) {
        rl.close();
        break;
      }
      if (lineNo > 600000) {
        rl.close();
        break;
      }
    }
  } finally {
    rl.close();
  }

  return header ? [header, ...selectedLines].join('\n') : '';
}

function buildSimulatedBenchmarkStore(): DatasetRuntimeStore {
  const now = new Date();
  now.setSeconds(0, 0);
  const nowMs = now.getTime();
  const totalHours = 24 * 7;
  const stepMin = 30;
  const totalSteps = (totalHours * 60) / stepMin;

  const channelSpecs: Array<{
    channelId: string;
    channelName: string;
    subsystem: TelemetrySubsystem;
    unit: string;
    nominalRange: [number, number];
    description: string;
  }> = [
    {
      channelId: 'therm_bus',
      channelName: 'Temperature (Bus)',
      subsystem: 'Thermal',
      unit: '°C',
      nominalRange: [18, 28],
      description: 'Simulated Demo Mode primary bus thermistor (30-min cadence).',
    },
    {
      channelId: 'therm_payload',
      channelName: 'Temperature (Payload)',
      subsystem: 'Thermal',
      unit: '°C',
      nominalRange: [15, 29],
      description: 'Simulated Demo Mode payload deck thermal sensor.',
    },
    {
      channelId: 'therm_solar',
      channelName: 'Temperature (Solar Panel)',
      subsystem: 'Thermal',
      unit: '°C',
      nominalRange: [-45, 72],
      description: 'Simulated Demo Mode solar array structural temperature.',
    },
    {
      channelId: 'pwr_bat_volt',
      channelName: 'Battery Voltage',
      subsystem: 'Electrical Power',
      unit: 'V',
      nominalRange: [27.5, 29.2],
      description: 'Simulated Demo Mode Li-Ion bus voltage.',
    },
    {
      channelId: 'pwr_bat_curr',
      channelName: 'Battery Current',
      subsystem: 'Electrical Power',
      unit: 'A',
      nominalRange: [1.5, 5.4],
      description: 'Simulated Demo Mode charge/discharge current.',
    },
    {
      channelId: 'pwr_consumption',
      channelName: 'Power Consumption',
      subsystem: 'Electrical Power',
      unit: 'W',
      nominalRange: [40, 145],
      description: 'Simulated Demo Mode total bus load consumption.',
    },
    {
      channelId: 'pwr_bat_soc',
      channelName: 'Battery State of Charge',
      subsystem: 'Electrical Power',
      unit: '%',
      nominalRange: [75, 98],
      description: 'Simulated Demo Mode orbital energy reserve.',
    },
    {
      channelId: 'comm_signal',
      channelName: 'Signal Strength (SNR)',
      subsystem: 'Communication',
      unit: 'dB',
      nominalRange: [10.0, 15.0],
      description: 'Simulated Demo Mode S/X-band link margin.',
    },
    {
      channelId: 'comm_datarate',
      channelName: 'Downlink Data Rate',
      subsystem: 'Communication',
      unit: 'Mbps',
      nominalRange: [1.2, 4.8],
      description: 'Simulated Demo Mode frame downlink throughput.',
    },
    {
      channelId: 'comm_pkt_loss',
      channelName: 'Packet Loss Ratio',
      subsystem: 'Communication',
      unit: '%',
      nominalRange: [0, 1.5],
      description: 'Simulated Demo Mode Reed-Solomon uncorrectable frame loss.',
    },
    {
      channelId: 'adcs_roll',
      channelName: 'Attitude Roll Error',
      subsystem: 'Attitude and Control',
      unit: 'deg',
      nominalRange: [-0.25, 0.25],
      description: 'Simulated Demo Mode body X-axis pointing error.',
    },
    {
      channelId: 'adcs_pitch',
      channelName: 'Attitude Pitch Error',
      subsystem: 'Attitude and Control',
      unit: 'deg',
      nominalRange: [-0.25, 0.25],
      description: 'Simulated Demo Mode body Y-axis pointing error.',
    },
    {
      channelId: 'obc_cpu',
      channelName: 'OBC Processor Load',
      subsystem: 'Onboard Computer',
      unit: '%',
      nominalRange: [18, 65],
      description: 'Simulated Demo Mode flight processor CPU load.',
    },
    {
      channelId: 'prop_tank_press',
      channelName: 'Propellant Tank Pressure',
      subsystem: 'Propulsion',
      unit: 'bar',
      nominalRange: [17.0, 21.5],
      description: 'Simulated Demo Mode manifold ullage pressure.',
    },
  ];

  const records: NormalizedTelemetryRecord[] = [];
  const startIso = new Date(nowMs - totalHours * 3600 * 1000).toISOString();
  const endIso = new Date(nowMs).toISOString();

  for (let step = 0; step <= totalSteps; step += 1) {
    const tsMs = nowMs - (totalSteps - step) * stepMin * 60 * 1000;
    const tsIso = new Date(tsMs).toISOString();
    const orbitPhase = (step * stepMin) / 92.5;
    const wave = Math.sin(orbitPhase * Math.PI * 2);
    const cosWave = Math.cos(orbitPhase * Math.PI * 2);

    const isMissingThermalWindow = step === totalSteps - 5 || step === totalSteps - 6;
    const isThermalSpike = step === totalSteps - 10;
    const isVoltageSag = step === totalSteps - 10 || step === totalSteps - 22;
    const isCommsFade = step === totalSteps - 34;

    const rawValues: Record<string, number | null> = {
      therm_bus: isMissingThermalWindow
        ? null
        : Number((22.4 + wave * 2.1 + (isThermalSpike ? 7.8 : 0)).toFixed(2)),
      therm_payload: Number((23.9 + cosWave * 1.9 + (isThermalSpike ? 5.2 : 0)).toFixed(2)),
      therm_solar: Number((18.0 + wave * 42.0).toFixed(1)),
      pwr_bat_volt: Number((28.3 + wave * 0.32 - (isVoltageSag ? 1.25 : 0)).toFixed(2)),
      pwr_bat_curr: Number((3.4 + wave * 0.8 + (isVoltageSag ? 1.9 : 0)).toFixed(2)),
      pwr_consumption: Number((62.0 + Math.abs(wave) * 18.0 + (isVoltageSag ? 54 : 0)).toFixed(1)),
      pwr_bat_soc: Number((88.2 + cosWave * 5.1 - (isVoltageSag ? 6.4 : 0)).toFixed(1)),
      comm_signal: Number((12.8 + wave * 1.1 - (isCommsFade ? 4.3 : 0)).toFixed(2)),
      comm_datarate: Number((3.2 + cosWave * 0.6 - (isCommsFade ? 1.9 : 0)).toFixed(2)),
      comm_pkt_loss: Number((0.15 + Math.abs(wave) * 0.2 + (isCommsFade ? 2.8 : 0)).toFixed(2)),
      adcs_roll: Number((0.04 * wave).toFixed(3)),
      adcs_pitch: Number((0.05 * cosWave).toFixed(3)),
      obc_cpu: Number((34.5 + Math.abs(wave) * 9.0 + (isThermalSpike ? 14 : 0)).toFixed(1)),
      prop_tank_press: Number((19.4 - step * 0.0008 + wave * 0.12).toFixed(2)),
    };

    for (const spec of channelSpecs) {
      const val = rawValues[spec.channelId];
      const flags = val === null ? (['MISSING_VALUE'] as const) : (['VALID'] as const);
      let anomalyLabel: NormalizedTelemetryRecord['anomalyLabel'] = 'none';
      let anomalyDetail: string | null = null;

      if (spec.channelId === 'therm_bus' && isThermalSpike) {
        anomalyLabel = 'simulated_threshold';
        anomalyDetail = 'Demo Mode simulated THERM_BUS > 28.0°C excursion (+7.8°C)';
      } else if (spec.channelId === 'pwr_bat_volt' && isVoltageSag) {
        anomalyLabel = 'simulated_threshold';
        anomalyDetail = 'Demo Mode simulated PWR_BAT_VOLT < 27.5V load transient';
      } else if (spec.channelId === 'comm_signal' && isCommsFade) {
        anomalyLabel = 'algorithmic_zscore';
        anomalyDetail = 'Algorithmic >2.5σ SNR fade detected in Demo Mode';
      }

      records.push({
        id: `sim-${spec.channelId}-${step}`,
        datasetId: 'satguard-benchmark-sim',
        datasetVersion: '1.2.0-demo',
        missionId: 'SG-DEMO-BENCHMARK',
        spacecraftId: 'SatGuard Illustrative Bus',
        sourceRecordId: `demo-tick-${step}-${spec.channelId}`,
        channelId: spec.channelId,
        channelName: spec.channelName,
        subsystem: spec.subsystem,
        timestamp: tsIso,
        value: val,
        unit: spec.unit,
        qualityFlags: [...flags],
        dataClassification: 'SIMULATED_DATA',
        anomalyLabel,
        anomalyDetail,
        sourceMetadata: {
          sourceName: 'Demo Mode — Synthetic Multi-Subsystem Benchmark',
          license: 'Synthetic Benchmark (Demo Mode Only)',
        },
        rawRecord: {
          tick: step,
          timestamp: tsIso,
          channel: spec.channelId,
          value: val,
          unit: spec.unit,
          demoMode: true,
        },
      });
    }
  }

  const channels: TelemetryChannelSchema[] = channelSpecs.map((spec) => {
    const chRows = records.filter((r) => r.channelId === spec.channelId);
    const missingCount = chRows.filter((r) => r.value === null).length;
    return {
      channelId: spec.channelId,
      channelName: spec.channelName,
      subsystem: spec.subsystem,
      unit: spec.unit,
      available: true,
      description: spec.description,
      sampleCount: chRows.length,
      missingPct: Number(((missingCount / Math.max(1, chRows.length)) * 100).toFixed(2)),
      nominalRange: spec.nominalRange,
      expectedIntervalSec: stepMin * 60,
    };
  });

  return {
    definition: {
      datasetId: 'satguard-benchmark-sim',
      name: 'Demo Mode — Synthetic Multi-Subsystem Benchmark',
      shortName: 'Demo Mode (Simulated)',
      version: '1.2.0-demo',
      missionId: 'SG-DEMO-BENCHMARK',
      missions: ['SG-DEMO-BENCHMARK'],
      spacecrafts: ['SatGuard Illustrative Bus'],
      classification: 'SIMULATED_DATA',
      isDemoMode: true,
      license: 'Synthetic Demo Mode Only (Never Live Telemetry)',
      sourceName: 'SatGuard Demo Mode Simulator',
      recordUrl: '',
      schemaSummary:
        'Demo Mode: 14 synthetic channels across all 6 subsystems with 30-min cadence and 2 missing-value gaps. Strictly isolated as SIMULATED_DATA.',
      limitations: [
        'DEMO MODE ONLY: All values are synthetic benchmark curves labeled SIMULATED_DATA.',
        'Switch to OPS-SAT-AD (Zenodo 15108715) or ESA-AD (Zenodo 12528696) for genuine public spacecraft telemetry.',
      ],
      availability: 'available',
      lastRetrievedAt: now.toISOString(),
      observationPeriod: { start: startIso, end: endIso },
      availableRanges: ['1h', '6h', '12h', '24h', '7d', 'custom'],
    },
    channels,
    records,
  };
}

function getEsaSchemaPlaceholders(): TelemetryChannelSchema[] {
  return [
    {
      channelId: 'channel_41',
      channelName: 'channel_41 (Anonymized Target)',
      subsystem: 'Attitude and Control',
      unit: 'norm (anonymized)',
      available: false,
      description:
        'ESA-AD Mission 1 target channel (76 channels total, 58 target). Download ESA archive (~3.8 GB with confirmation) or import an extract CSV.',
      sampleCount: 0,
      missingPct: 0,
      nominalRange: null,
      expectedIntervalSec: 30,
      isTarget: true,
    },
    {
      channelId: 'channel_44',
      channelName: 'channel_44 (Anonymized Target)',
      subsystem: 'Thermal',
      unit: 'norm (anonymized)',
      available: false,
      description: 'ESA-AD Mission 1 target channel paired with labels.csv anomaly intervals.',
      sampleCount: 0,
      missingPct: 0,
      nominalRange: null,
      expectedIntervalSec: 30,
      isTarget: true,
    },
    {
      channelId: 'channel_46',
      channelName: 'channel_46 (Anonymized Target)',
      subsystem: 'Electrical Power',
      unit: 'norm (anonymized)',
      available: false,
      description:
        'ESA-AD Mission 1/2 target channel. Names and units are anonymized by ESA.',
      sampleCount: 0,
      missingPct: 0,
      nominalRange: null,
      expectedIntervalSec: 30,
      isTarget: true,
    },
  ];
}

function getOpsSatSchemaPlaceholders(): TelemetryChannelSchema[] {
  return Object.entries(OPSSAT_CHANNEL_CATALOG).map(([channelId, info]) => ({
    channelId,
    channelName: info.name,
    subsystem: info.subsystem,
    unit: info.unit,
    available: false,
    description: `${info.description} Click "Download Dataset" to fetch authentic segments.csv from Zenodo 15108715.`,
    sampleCount: 0,
    missingPct: 0,
    nominalRange: null,
    expectedIntervalSec: 60,
  }));
}

async function readDownloadedMetadataFiles(datasetId: string) {
  const dir = path.join(getDatasetsStorageRoot(), datasetId);
  const downloadedFiles: NonNullable<TelemetryDatasetDefinition['downloadedFiles']> = [];
  try {
    const entries = await fs.readdir(dir);
    for (const file of entries.filter((e) => e.endsWith('.meta.json'))) {
      try {
        const raw = JSON.parse(await fs.readFile(path.join(dir, file), 'utf8')) as {
          fileKey?: string;
          sizeBytes?: number;
          checksumVerified?: boolean;
          computedChecksum?: string | null;
          downloadedAt?: string;
        };
        downloadedFiles.push({
          fileKey: raw.fileKey ?? file.replace('.meta.json', ''),
          sizeBytes: Number(raw.sizeBytes ?? 0),
          checksumVerified: Boolean(raw.checksumVerified),
          computedChecksum: raw.computedChecksum ?? null,
          downloadedAt: raw.downloadedAt ?? '',
        });
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return downloadedFiles;
}

async function parseAndCacheLocalDatasetFiles(datasetId: string): Promise<{
  records: NormalizedTelemetryRecord[];
  channels: TelemetryChannelSchema[];
  rejectedRows: number;
} | null> {
  if (INGESTED_CACHE.has(datasetId)) {
    return INGESTED_CACHE.get(datasetId)!;
  }

  const rootDir = getDatasetsStorageRoot();
  const dirs = [
    path.join(rootDir, datasetId),
    path.join(rootDir, datasetId === 'esa-ad-12528696' ? 'esa-ad' : 'ops-sat-ad'),
  ];

  for (const dir of dirs) {
    try {
      const entries = await fs.readdir(dir);
      const csvFiles = entries.filter((f) => f.toLowerCase().endsWith('.csv'));
      const zipFiles = entries.filter((f) => f.toLowerCase().endsWith('.zip'));

      if (datasetId === 'opssat-ad-15108715') {
        let csvText: string | null = null;
        let sourceFileName = 'segments.csv';
        if (csvFiles.length > 0) {
          sourceFileName =
            csvFiles.find((f) => f.toLowerCase().includes('segment')) ?? csvFiles[0];
          csvText = await readBalancedOpsSatCsv(path.join(dir, sourceFileName));
        } else if (zipFiles.length > 0) {
          const extracted = await extractBoundedCsvFromZip(path.join(dir, zipFiles[0]), {
            maxEntries: 2,
          });
          const match =
            extracted.find((e) => e.fileName.toLowerCase().includes('segment')) ?? extracted[0];
          if (match) {
            csvText = match.content;
            sourceFileName = match.fileName;
          }
        }

        if (csvText) {
          const parsed = parseOpsSatSegmentsCsv(csvText, {
            datasetId,
            datasetVersion: 'Zenodo 15108715',
            missionId: 'OPS-SAT-AD',
            spacecraftId: 'OPS-SAT (NORAD 44878)',
            classification: 'HISTORICAL_REAL_DATA',
            sourceName: `OPSSAT-AD (${sourceFileName})`,
            recordUrl: 'https://zenodo.org/records/15108715',
            license: 'CC BY 4.0',
            maxRows: 25000,
          });
          if (parsed.records.length > 0) {
            const payload = {
              records: parsed.records,
              channels: parsed.channels,
              rejectedRows: parsed.rejectedRows,
            };
            INGESTED_CACHE.set(datasetId, payload);
            return payload;
          }
        }
      }

      if (datasetId === 'esa-ad-12528696') {
        let dataCsv: string | null = null;
        let labelsCsv: string | null = null;
        let sourceFileName = 'ESA-Mission1';

        if (csvFiles.length > 0) {
          const lblFile = csvFiles.find((f) => f.toLowerCase().includes('label'));
          const dataFile = csvFiles.find((f) => f !== lblFile) ?? csvFiles[0];
          sourceFileName = dataFile;
          dataCsv = await readBoundedCsvHead(path.join(dir, dataFile));
          if (lblFile) {
            labelsCsv = await readBoundedCsvHead(path.join(dir, lblFile), 2 * 1024 * 1024);
          }
        } else if (zipFiles.length > 0) {
          const extracted = await extractBoundedCsvFromZip(path.join(dir, zipFiles[0]), {
            maxEntries: 3,
          });
          const lblEntry = extracted.find((e) => e.fileName.toLowerCase().includes('label'));
          const dataEntry = extracted.find((e) => e !== lblEntry) ?? extracted[0];
          if (dataEntry) {
            dataCsv = dataEntry.content;
            sourceFileName = `${zipFiles[0]}/${dataEntry.fileName}`;
          }
          if (lblEntry) labelsCsv = lblEntry.content;
        }

        if (dataCsv) {
          const parsed = parseEsaBenchmarkCsv(dataCsv, labelsCsv, {
            datasetId,
            datasetVersion: 'Zenodo 12528696',
            missionId: 'ESA-Mission1',
            spacecraftId: 'ESA Mission 1 (Anonymized)',
            classification: 'HISTORICAL_REAL_DATA',
            sourceName: `ESA-AD (${sourceFileName})`,
            recordUrl: 'https://zenodo.org/records/12528696',
            license: 'CC BY 3.0 IGO',
            maxRows: 20000,
          });
          if (parsed.records.length > 0) {
            const payload = {
              records: parsed.records,
              channels: parsed.channels,
              rejectedRows: parsed.rejectedRows,
            };
            INGESTED_CACHE.set(datasetId, payload);
            return payload;
          }
        }
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function resolveDatasetStore(datasetId?: string): Promise<DatasetRuntimeStore> {
  const id = datasetId || 'opssat-ad-15108715';

  if (CUSTOM_DATASETS.has(id)) {
    return CUSTOM_DATASETS.get(id)!;
  }

  if (id === 'esa-ad-12528696') {
    const parsed = await parseAndCacheLocalDatasetFiles(id);
    const zenMeta = ZENODO_META_STORE.get(id);
    const downloadedFiles = await readDownloadedMetadataFiles(id);
    const timestamps = parsed?.records.map((r) => r.timestamp).sort() ?? [];
    const jobStatus = getDownloadStatus(id);

    return {
      definition: {
        datasetId: 'esa-ad-12528696',
        name: 'ESA Anomaly Dataset (ESA-AD)',
        shortName: 'ESA-AD (Zenodo 12528696)',
        version: 'Zenodo 12528696',
        missionId: 'ESA-Mission1',
        missions: ['ESA-Mission1', 'ESA-Mission2'],
        spacecrafts: ['ESA-Mission1 (76ch)', 'ESA-Mission2 (100ch)'],
        classification: parsed ? 'HISTORICAL_REAL_DATA' : 'UNAVAILABLE_DATA',
        isDemoMode: false,
        license: zenMeta?.license ?? 'CC BY 3.0 IGO (ESA / Airbus / KP Labs)',
        sourceName: 'Zenodo Record 12528696',
        recordUrl: 'https://zenodo.org/records/12528696',
        schemaSummary:
          'Genuine ESA spacecraft benchmark archives (ESA-Mission1.zip ~3.8 GB, ESA-Mission2.zip ~4.1 GB, ESA-Mission3.zip ~3.7 GB). Channel IDs & physical units are anonymized by ESA.',
        limitations: [
          'Official Zenodo archives exceed 3.7 GB each; large-file download requires explicit user confirmation and sufficient disk space.',
          'Channel names and physical units are anonymized by ESA (norm units) for spacecraft operational security.',
        ],
        availability: parsed ? 'available' : 'schema_only',
        lastRetrievedAt:
          downloadedFiles[0]?.downloadedAt ?? zenMeta?.fetchedAt ?? null,
        observationPeriod: {
          start: timestamps[0] ?? null,
          end: timestamps[timestamps.length - 1] ?? null,
        },
        zenodoFiles: zenMeta?.files ?? [
          {
            key: 'ESA-Mission1.zip',
            sizeBytes: 3800 * 1024 * 1024,
            checksum: 'md5:80750189d171f5f398fb3d96c49df12b',
            checksumAlgorithm: 'md5',
            expectedHash: '80750189d171f5f398fb3d96c49df12b',
            downloadUrl:
              'https://zenodo.org/records/12528696/files/ESA-Mission1.zip?download=1',
            isLargeFile: true,
          },
          {
            key: 'ESA-Mission2.zip',
            sizeBytes: 4100 * 1024 * 1024,
            checksum: 'md5:0b7505b7f0731ca037ee889ca2a520ce',
            checksumAlgorithm: 'md5',
            expectedHash: '0b7505b7f0731ca037ee889ca2a520ce',
            downloadUrl:
              'https://zenodo.org/records/12528696/files/ESA-Mission2.zip?download=1',
            isLargeFile: true,
          },
        ],
        downloadedFiles,
        downloadStatus: jobStatus,
        availableRanges: parsed ? ['1h', '6h', '12h', '24h', '7d', 'custom'] : [],
      },
      channels: parsed?.channels ?? getEsaSchemaPlaceholders(),
      records: parsed?.records ?? [],
    };
  }

  if (id === 'opssat-ad-15108715') {
    const parsed = await parseAndCacheLocalDatasetFiles(id);
    const zenMeta = ZENODO_META_STORE.get(id);
    const downloadedFiles = await readDownloadedMetadataFiles(id);
    const timestamps = parsed?.records.map((r) => r.timestamp).sort() ?? [];
    const jobStatus = getDownloadStatus(id);

    return {
      definition: {
        datasetId: 'opssat-ad-15108715',
        name: 'OPS-SAT Anomaly Detection Dataset (OPSSAT-AD)',
        shortName: 'OPS-SAT (Zenodo 15108715)',
        version: 'Zenodo 15108715',
        missionId: 'OPS-SAT-AD',
        missions: ['OPS-SAT-AD'],
        spacecrafts: ['OPS-SAT (NORAD 44878)'],
        classification: parsed ? 'HISTORICAL_REAL_DATA' : 'UNAVAILABLE_DATA',
        isDemoMode: false,
        license: zenMeta?.license ?? 'CC BY 4.0 (Dataset) / MIT (Code)',
        sourceName: 'Zenodo Record 15108715',
        recordUrl: 'https://zenodo.org/records/15108715',
        schemaSummary:
          'Authentic OPS-SAT CubeSat ADCS telemetry (segments.csv) covering 9 real channels: CADC0872-0874 magnetometers & CADC0884-0894 photodiodes. Archived historical data (never live feed).',
        limitations: [
          'Only Attitude and Control (magnetometer + photodiode) channels are present in OPSSAT-AD segments.csv.',
          'Thermal, Electrical Power, Communication, OBC, and Propulsion remain unavailable when viewing OPS-SAT.',
        ],
        availability: parsed ? 'available' : 'schema_only',
        lastRetrievedAt:
          downloadedFiles[0]?.downloadedAt ?? zenMeta?.fetchedAt ?? null,
        observationPeriod: {
          start: timestamps[0] ?? null,
          end: timestamps[timestamps.length - 1] ?? null,
        },
        zenodoFiles: zenMeta?.files,
        downloadedFiles,
        downloadStatus: jobStatus,
        availableRanges: parsed ? ['1h', '6h', '12h', '24h', '7d', 'custom'] : [],
      },
      channels: parsed?.channels ?? getOpsSatSchemaPlaceholders(),
      records: parsed?.records ?? [],
    };
  }

  if (!cachedSimStore) {
    cachedSimStore = buildSimulatedBenchmarkStore();
  }
  return cachedSimStore;
}

export async function listDatasets(): Promise<TelemetryDatasetDefinition[]> {
  const stores = await Promise.all([
    resolveDatasetStore('opssat-ad-15108715'),
    resolveDatasetStore('esa-ad-12528696'),
    resolveDatasetStore('satguard-benchmark-sim'),
    ...Array.from(CUSTOM_DATASETS.values()).map((s) => Promise.resolve(s)),
  ]);
  return stores.map((s) => s.definition);
}

export async function getDatasetDetails(datasetId: string) {
  const knownIds = ['opssat-ad-15108715', 'esa-ad-12528696', 'satguard-benchmark-sim'];
  if (!knownIds.includes(datasetId) && !CUSTOM_DATASETS.has(datasetId)) {
    return null;
  }
  const store = await resolveDatasetStore(datasetId);
  return {
    dataset: store.definition,
    channels: store.channels,
  };
}

export async function syncZenodoMetadata(datasetId: string) {
  const recordId = ZENODO_RECORD_MAP[datasetId];
  if (!recordId) {
    throw new Error('Only Zenodo datasets support remote Zenodo metadata sync.');
  }

  const meta = await fetchZenodoRecordMetadata(recordId, true);
  ZENODO_META_STORE.set(datasetId, {
    fetchedAt: meta.retrievedAt,
    files: meta.files,
    license: meta.license,
  });

  const updated = await resolveDatasetStore(datasetId);
  return {
    dataset: updated.definition,
    record: meta,
    files: meta.files,
  };
}

export async function startZenodoDatasetDownload(
  datasetId: string,
  options?: {
    fileKey?: string;
    confirmLargeDownload?: boolean;
    overwrite?: boolean;
  }
) {
  const recordId = ZENODO_RECORD_MAP[datasetId];
  if (!recordId) {
    throw new Error('Only Zenodo datasets support remote archive downloading.');
  }

  const meta = await fetchZenodoRecordMetadata(recordId, false);
  ZENODO_META_STORE.set(datasetId, {
    fetchedAt: meta.retrievedAt,
    files: meta.files,
    license: meta.license,
  });

  if (meta.files.length === 0) {
    throw new Error(`Zenodo record ${recordId} exposed zero downloadable files.`);
  }

  const targetFile =
    (options?.fileKey
      ? meta.files.find((f) => f.key === options.fileKey)
      : undefined) ??
    meta.files.find((f) => f.key.toLowerCase().includes('segment') && f.key.endsWith('.csv')) ??
    meta.files.find((f) => f.key.toLowerCase().endsWith('.csv')) ??
    meta.files[0];

  const targetDir = path.join(getDatasetsStorageRoot(), datasetId);
  const availableDiskBytes = await getAvailableDiskBytes(targetDir);

  if (targetFile.isLargeFile && !options?.confirmLargeDownload) {
    const status = updateDownloadStatus(datasetId, {
      phase: 'awaiting_confirmation',
      fileKey: targetFile.key,
      downloadedBytes: 0,
      totalBytes: targetFile.sizeBytes,
      progressPct: 0,
      availableDiskBytes,
      checksumAlgorithm: targetFile.checksumAlgorithm,
      expectedChecksum: targetFile.expectedHash,
      error: `Explicit confirmation required to download ${targetFile.key} (${(
        targetFile.sizeBytes /
        (1024 * 1024 * 1024)
      ).toFixed(2)} GB).`,
    });
    return {
      requiresConfirmation: true,
      file: targetFile,
      availableDiskBytes,
      status,
    };
  }

  updateDownloadStatus(datasetId, {
    phase: 'downloading',
    fileKey: targetFile.key,
    downloadedBytes: 0,
    totalBytes: targetFile.sizeBytes,
    progressPct: 0,
    availableDiskBytes,
    checksumAlgorithm: targetFile.checksumAlgorithm,
    expectedChecksum: targetFile.expectedHash,
    computedChecksum: null,
    checksumVerified: null,
    duplicateSkipped: false,
    validationStatus: 'pending',
    ingestionStatus: 'pending',
    error: null,
    startedAt: new Date().toISOString(),
    completedAt: null,
  });

  console.info(
    `[SatGuard Telemetry] Starting download for ${datasetId}: ${targetFile.key} (${targetFile.sizeBytes} bytes) from ${targetFile.downloadUrl}`
  );

  const runPipeline = async () => {
    const dlResult = await downloadAndVerifyZenodoFile({
      datasetId,
      file: targetFile,
      confirmLargeDownload: options?.confirmLargeDownload,
      overwrite: options?.overwrite,
    });

    INGESTED_CACHE.delete(datasetId);
    const parsed = await parseAndCacheLocalDatasetFiles(datasetId);
    if (!parsed || parsed.records.length === 0) {
      updateDownloadStatus(datasetId, {
        phase: 'failed',
        ingestionStatus: 'failed',
        error: `Downloaded ${targetFile.key}, but no matching telemetry rows could be parsed into ${datasetId} schema.`,
        completedAt: new Date().toISOString(),
      });
      return;
    }

    updateDownloadStatus(datasetId, {
      phase: 'completed',
      progressPct: 100,
      downloadedBytes: dlResult.sizeBytes,
      totalBytes: dlResult.sizeBytes,
      computedChecksum: dlResult.computedChecksum,
      checksumVerified: dlResult.checksumVerified,
      duplicateSkipped: dlResult.duplicateSkipped,
      validationStatus: dlResult.checksumVerified ? 'verified' : 'unverified',
      ingestionStatus: 'ingested',
      ingestedRecords: parsed.records.length,
      ingestedChannels: parsed.channels.length,
      rejectedRows: parsed.rejectedRows,
      error: null,
      completedAt: new Date().toISOString(),
    });
  };

  const bgPromise = runPipeline().catch((err) => {
    console.error(`[SatGuard Telemetry] Download/ingestion failed for ${datasetId}:`, err);
  });

  if (targetFile.sizeBytes < 25 * 1024 * 1024) {
    await bgPromise;
  }

  return {
    requiresConfirmation: false,
    file: targetFile,
    availableDiskBytes,
    status: getDownloadStatus(datasetId),
  };
}

export function getZenodoDownloadStatus(datasetId: string): DownloadJobStatus {
  return getDownloadStatus(datasetId);
}

export function cancelZenodoDownload(datasetId: string): boolean {
  return cancelActiveDownload(datasetId);
}

export async function importTelemetryDataset(input: {
  datasetId?: string;
  name: string;
  schemaType: 'opssat' | 'esa' | 'generic';
  classification: DataClassification;
  missionId: string;
  spacecraftId: string;
  csvText: string;
  labelsCsvText?: string;
}) {
  const targetId =
    input.datasetId ||
    `import-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

  const parsed =
    input.schemaType === 'opssat'
      ? parseOpsSatSegmentsCsv(input.csvText, {
          datasetId: targetId,
          datasetVersion: 'Imported CSV',
          missionId: input.missionId || 'OPS-SAT-AD',
          spacecraftId: input.spacecraftId || 'OPS-SAT',
          classification: input.classification,
          sourceName: input.name,
          recordUrl: 'https://zenodo.org/records/15108715',
          license: 'CC BY 4.0',
        })
      : input.schemaType === 'esa'
        ? parseEsaBenchmarkCsv(input.csvText, input.labelsCsvText ?? null, {
            datasetId: targetId,
            datasetVersion: 'Imported ESA CSV',
            missionId: input.missionId || 'ESA-Mission1',
            spacecraftId: input.spacecraftId || 'ESA Spacecraft',
            classification: input.classification,
            sourceName: input.name,
            recordUrl: 'https://zenodo.org/records/12528696',
            license: 'CC BY 3.0 IGO',
          })
        : parseOperatorTelemetryCsv(input.csvText, {
            datasetId: targetId,
            datasetVersion: 'Imported v1.0',
            missionId: input.missionId || 'OPERATOR-MISSION',
            spacecraftId: input.spacecraftId || 'Operator Spacecraft',
            classification: input.classification,
            sourceName: input.name,
            license: 'Operator Supplied',
          });

  if (parsed.records.length === 0) {
    throw new Error(parsed.warnings[0] || 'No valid telemetry records found in CSV input.');
  }

  if (targetId === 'esa-ad-12528696' || targetId === 'opssat-ad-15108715') {
    const dir = path.join(getDatasetsStorageRoot(), targetId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, targetId === 'opssat-ad-15108715' ? 'segments.csv' : 'telemetry.csv'),
      input.csvText,
      'utf8'
    );
    if (input.labelsCsvText) {
      await fs.writeFile(path.join(dir, 'labels.csv'), input.labelsCsvText, 'utf8');
    }
    INGESTED_CACHE.delete(targetId);
    const store = await resolveDatasetStore(targetId);
    return {
      dataset: store.definition,
      ingestedRecords: parsed.records.length,
      rejectedRows: parsed.rejectedRows,
      channelsCount: parsed.channels.length,
    };
  }

  const timestamps = parsed.records.map((r) => r.timestamp).sort();
  const def: TelemetryDatasetDefinition = {
    datasetId: targetId,
    name: input.name,
    shortName: input.name,
    version: '1.0 (Imported)',
    missionId: input.missionId || 'OPERATOR-MISSION',
    missions: [input.missionId || 'OPERATOR-MISSION'],
    spacecrafts: [input.spacecraftId || 'Operator Spacecraft'],
    classification: input.classification,
    isDemoMode: false,
    license: 'User / Operator Imported CSV',
    sourceName: input.name,
    recordUrl: '',
    schemaSummary: `${parsed.channels.length} ingested channels across ${parsed.records.length} normalized observations.`,
    limitations: ['Operator-imported CSV subset stored for telemetry analysis.'],
    availability: 'available',
    lastRetrievedAt: new Date().toISOString(),
    observationPeriod: {
      start: timestamps[0] ?? null,
      end: timestamps[timestamps.length - 1] ?? null,
    },
    availableRanges: ['1h', '6h', '12h', '24h', '7d', 'custom'],
  };

  CUSTOM_DATASETS.set(targetId, {
    definition: def,
    channels: parsed.channels,
    records: parsed.records,
  });

  return {
    dataset: def,
    ingestedRecords: parsed.records.length,
    rejectedRows: parsed.rejectedRows,
    channelsCount: parsed.channels.length,
  };
}

function filterRecordsByQuery(
  records: NormalizedTelemetryRecord[],
  options: {
    channels?: string[];
    range?: TelemetryRangeKey;
    startIso?: string;
    endIso?: string;
    subsystem?: string;
    classification?: string;
    q?: string;
  }
): NormalizedTelemetryRecord[] {
  let out = records;

  if (options.channels && options.channels.length > 0) {
    const chSet = new Set(options.channels);
    out = out.filter((r) => chSet.has(r.channelId));
  }

  if (options.subsystem && options.subsystem !== 'all') {
    out = out.filter((r) => r.subsystem === options.subsystem);
  }

  if (options.classification && options.classification !== 'all') {
    out = out.filter((r) => r.dataClassification === options.classification);
  }

  if (options.q && options.q.trim()) {
    const q = options.q.trim().toLowerCase();
    out = out.filter(
      (r) =>
        r.channelName.toLowerCase().includes(q) ||
        r.channelId.toLowerCase().includes(q) ||
        r.subsystem.toLowerCase().includes(q) ||
        r.sourceRecordId.toLowerCase().includes(q) ||
        (r.anomalyDetail && r.anomalyDetail.toLowerCase().includes(q))
    );
  }

  if (out.length === 0) return out;

  const maxTs = out.reduce((max, r) => {
    const t = Date.parse(r.timestamp);
    return t > max ? t : max;
  }, 0);

  if (options.startIso || options.endIso) {
    const startMs = options.startIso ? Date.parse(options.startIso) : Number.NEGATIVE_INFINITY;
    const endMs = options.endIso ? Date.parse(options.endIso) : Number.POSITIVE_INFINITY;
    return out.filter((r) => {
      const t = Date.parse(r.timestamp);
      return t >= startMs && t <= endMs;
    });
  }

  const rangeHours: Record<Exclude<TelemetryRangeKey, 'custom'>, number> = {
    '1h': 1,
    '6h': 6,
    '12h': 12,
    '24h': 24,
    '7d': 24 * 7,
  };
  const rng = options.range && options.range !== 'custom' ? options.range : '24h';
  const cutoff = maxTs - rangeHours[rng] * 3600 * 1000;
  return out.filter((r) => Date.parse(r.timestamp) >= cutoff);
}

export async function queryTelemetryChannels(datasetId?: string) {
  const store = await resolveDatasetStore(datasetId);
  return {
    datasetId: store.definition.datasetId,
    classification: store.definition.classification,
    availability: store.definition.availability,
    channels: store.channels,
  };
}

export async function queryTelemetrySummary(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options);
  const quality = computeDataQuality(filtered, store.channels);

  const avgFor = (chId: string): { value: number | null; unit: string | null } => {
    const chRecords = filtered.filter(
      (r): r is NormalizedTelemetryRecord & { value: number } =>
        r.channelId === chId && r.value !== null
    );
    if (chRecords.length === 0) return { value: null, unit: null };
    const mean = chRecords.reduce((s, r) => s + r.value, 0) / chRecords.length;
    return { value: Number(mean.toFixed(2)), unit: chRecords[0].unit };
  };

  const activeChannelIds = new Set(filtered.map((r) => r.channelId));
  const anomalyCount = filtered.filter((r) => r.anomalyLabel !== 'none').length;

  return {
    datasetId: store.definition.datasetId,
    classification: store.definition.classification,
    availability: store.definition.availability,
    isDemoMode: Boolean(store.definition.isDemoMode),
    range: options.range ?? '24h',
    metrics: {
      totalRecords: filtered.length,
      activeChannels: activeChannelIds.size,
      totalSchemaChannels: store.channels.length,
      completenessPct: filtered.length > 0 ? quality.completenessPct : null,
      anomalyCount,
      avgTemperature: avgFor('therm_bus'),
      avgPower: avgFor('pwr_consumption'),
      avgBatterySoc: avgFor('pwr_bat_soc'),
      avgSignalStrength: avgFor('comm_signal'),
    },
    source: store.definition.sourceName,
    processedAt: new Date().toISOString(),
  };
}

export async function queryTelemetrySeries(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
  maxPoints?: number;
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const selectedChannels =
    options.channels && options.channels.length > 0
      ? options.channels
      : store.channels.filter((c) => c.available).slice(0, 3).map((c) => c.channelId);

  const filtered = filterRecordsByQuery(store.records, {
    ...options,
    channels: selectedChannels,
  });

  const timestamps = Array.from(new Set(filtered.map((r) => r.timestamp))).sort();
  const maxPoints = Math.min(400, Math.max(20, options.maxPoints ?? 180));
  const stride = Math.max(1, Math.ceil(timestamps.length / maxPoints));

  const byTs = new Map<string, Record<string, number | null>>();
  const annotations: Array<{
    timestamp: string;
    channelId: string;
    channelName: string;
    value: number | null;
    kind: NormalizedTelemetryRecord['anomalyLabel'];
    detail: string;
  }> = [];

  for (const r of filtered) {
    const row = byTs.get(r.timestamp) ?? {};
    row[r.channelId] = r.value;
    byTs.set(r.timestamp, row);
    if (r.anomalyLabel !== 'none') {
      annotations.push({
        timestamp: r.timestamp,
        channelId: r.channelId,
        channelName: r.channelName,
        value: r.value,
        kind: r.anomalyLabel,
        detail: r.anomalyDetail ?? r.anomalyLabel,
      });
    }
  }

  const sampledTimestamps = timestamps.filter((ts, idx) => {
    if (idx % stride === 0 || idx === timestamps.length - 1) return true;
    const vals = byTs.get(ts);
    if (vals && Object.values(vals).some((v) => v === null)) return true;
    return annotations.some((a) => a.timestamp === ts);
  });

  const points = sampledTimestamps.map((ts) => ({
    timestamp: ts,
    ...(byTs.get(ts) ?? {}),
  }));

  return {
    datasetId: store.definition.datasetId,
    classification: store.definition.classification,
    availability: store.definition.availability,
    channels: store.channels.filter((c) => selectedChannels.includes(c.channelId)),
    points,
    annotations,
    downsampled: timestamps.length > sampledTimestamps.length,
    rawTimestampCount: timestamps.length,
  };
}

export async function queryTelemetryRecords(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
  subsystem?: string;
  classification?: string;
  q?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options);

  const sorted = [...filtered].sort((a, b) => {
    const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
    return options.sortDir === 'asc' ? diff : -diff;
  });

  const limit = Math.min(100, Math.max(1, options.limit ?? 15));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, options.page ?? 1));
  const startIdx = (page - 1) * limit;

  return {
    datasetId: store.definition.datasetId,
    classification: store.definition.classification,
    records: sorted.slice(startIdx, startIdx + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

export async function queryTelemetryRecordById(recordId: string, datasetId?: string) {
  const stores = datasetId
    ? [await resolveDatasetStore(datasetId)]
    : [
        await resolveDatasetStore('opssat-ad-15108715'),
        await resolveDatasetStore('esa-ad-12528696'),
        await resolveDatasetStore('satguard-benchmark-sim'),
        ...Array.from(CUSTOM_DATASETS.values()),
      ];

  for (const store of stores) {
    const match = store.records.find((r) => r.id === recordId);
    if (match) return match;
  }
  return null;
}

export async function queryTelemetryAnomalies(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options);
  const flagged = filtered.filter((r) => r.anomalyLabel !== 'none');

  return {
    datasetId: store.definition.datasetId,
    datasetName: store.definition.name,
    classification: store.definition.classification,
    isDemoMode: Boolean(store.definition.isDemoMode),
    totalEvaluated: filtered.length,
    anomalies: flagged.map((r) => ({
      id: `anom-${r.id}`,
      recordId: r.id,
      timestamp: r.timestamp,
      channelId: r.channelId,
      channelName: r.channelName,
      subsystem: r.subsystem,
      value: r.value,
      unit: r.unit,
      kind: r.anomalyLabel,
      detail: r.anomalyDetail ?? r.anomalyLabel,
      classification: r.dataClassification,
      source: r.sourceMetadata.sourceName,
    })),
  };
}

export async function queryTelemetryDataQualityAndInsights(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
}): Promise<{
  datasetId: string;
  classification: DataClassification;
  source: string;
  quality: DataQualityMetrics;
  insights: TelemetryQuickInsight[];
}> {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options);
  const quality = computeDataQuality(filtered, store.channels);
  const insights = generateQuickInsights(filtered, store.channels, quality);

  return {
    datasetId: store.definition.datasetId,
    classification: store.definition.classification,
    source: store.definition.sourceName,
    quality,
    insights,
  };
}

export async function buildTelemetryExport(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
  format: 'csv' | 'json';
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options).slice(0, 5000);
  const exportedAt = new Date().toISOString();

  if (options.format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `${store.definition.datasetId}-telemetry.json`,
      body: JSON.stringify(
        {
          datasetName: store.definition.name,
          datasetId: store.definition.datasetId,
          dataClassification: store.definition.classification,
          source: store.definition.sourceName,
          license: store.definition.license,
          exportedAt,
          appliedFilters: {
            channels: options.channels ?? 'all',
            range: options.range ?? '24h',
          },
          recordCount: filtered.length,
          records: filtered,
        },
        null,
        2
      ),
    };
  }

  const headerComments = [
    `# Dataset: ${store.definition.name}`,
    `# Classification: ${store.definition.classification}`,
    `# Source: ${store.definition.sourceName}`,
    `# ExportedAt: ${exportedAt}`,
    `# Filters: channels=${options.channels?.join('|') || 'all'}, range=${options.range ?? '24h'}`,
    'timestamp,missionId,spacecraftId,channelId,channelName,subsystem,value,unit,qualityFlags,dataClassification,anomalyLabel,source',
  ];

  const rows = filtered.map((r) =>
    [
      r.timestamp,
      r.missionId,
      `"${r.spacecraftId.replace(/"/g, '""')}"`,
      r.channelId,
      `"${r.channelName.replace(/"/g, '""')}"`,
      `"${r.subsystem}"`,
      r.value === null ? '' : String(r.value),
      `"${r.unit}"`,
      `"${r.qualityFlags.join(';')}"`,
      r.dataClassification,
      r.anomalyLabel,
      `"${r.sourceMetadata.sourceName.replace(/"/g, '""')}"`,
    ].join(',')
  );

  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${store.definition.datasetId}-telemetry.csv`,
    body: [...headerComments, ...rows].join('\n'),
  };
}

export async function resolveDatasetRecordsForAnalysis(options: {
  datasetId?: string;
  channels?: string[];
  range?: TelemetryRangeKey;
  startIso?: string;
  endIso?: string;
}) {
  const store = await resolveDatasetStore(options.datasetId);
  const filtered = filterRecordsByQuery(store.records, options);
  return {
    definition: store.definition,
    channels: store.channels,
    records: filtered,
  };
}
