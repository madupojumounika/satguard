import fs from 'node:fs/promises';
import path from 'node:path';
import type { DataClassification } from './orbitalService.js';
import {
  CHANNEL_META,
  getSimulatedTelemetry,
  getThresholdAlerts,
  type TelemetryChannel,
  type TimeRangeKey,
} from './telemetryService.js';

export type HealthState =
  | 'Healthy'
  | 'Warning'
  | 'Critical'
  | 'Unknown'
  | 'No Telemetry Available';

export type TwinTelemetryChannel = TelemetryChannel | 'power';

export type SubsystemCategory =
  | 'Structure and Bus'
  | 'Electrical Power System'
  | 'Solar Array System'
  | 'Battery System'
  | 'Communication System'
  | 'Antenna Assembly'
  | 'Thermal Control System'
  | 'Attitude Determination and Control'
  | 'Onboard Computer'
  | 'Sensors'
  | 'Propulsion System';

export const SUBSYSTEM_ORDER: SubsystemCategory[] = [
  'Structure and Bus',
  'Electrical Power System',
  'Solar Array System',
  'Battery System',
  'Communication System',
  'Antenna Assembly',
  'Thermal Control System',
  'Attitude Determination and Control',
  'Onboard Computer',
  'Sensors',
  'Propulsion System',
];

export type TwinMeshKey =
  | 'bus'
  | 'pdu'
  | 'solar-port'
  | 'solar-stbd'
  | 'battery-pack'
  | 'comms-transponder'
  | 'hga-dish'
  | 'lga-omni'
  | 'tcs'
  | 'adcs-wheels'
  | 'obc'
  | 'sensors-suite'
  | 'propulsion';

export interface TwinComponentSpec {
  id: string;
  meshKey: TwinMeshKey;
  name: string;
  subsystem: SubsystemCategory;
  description: string;
  modelReference: string;
  channels: TwinTelemetryChannel[];
}

export interface SpacecraftModelDefinition {
  id: string;
  name: string;
  shortLabel: string;
  version: string;
  source: string;
  format: string;
  assetUrl: string | null;
  isIllustrative: boolean;
  disclaimer: string;
  limitations: string[];
  subsystems: SubsystemCategory[];
  components: TwinComponentSpec[];
}

export interface ComponentLatestMetric {
  channel: TwinTelemetryChannel;
  label: string;
  value: number;
  unit: string;
  nominalRange: [number, number];
  status: HealthState;
  classification: DataClassification;
}

export interface ComponentHealthDetail {
  id: string;
  meshKey: TwinMeshKey;
  name: string;
  subsystem: SubsystemCategory;
  description: string;
  modelReference: string;
  healthState: HealthState;
  assessmentTimestamp: string;
  telemetryAvailable: boolean;
  telemetryStatusLabel: string;
  channels: TwinTelemetryChannel[];
  latestMetrics: ComponentLatestMetric[];
  trend: Array<{ label: string; value: number }>;
  trendUnit: string | null;
  aiAssessment: {
    status: 'Supported' | 'Unavailable';
    classification: DataClassification;
    summary: string;
    confidence: number | null;
    uncertainty: number | null;
    disclaimer: string;
  };
  evidenceReferences: string[];
  anomalyIds: string[];
}

export interface TwinAnomalyMapping {
  id: string;
  severity: 'Critical' | 'Warning' | 'Information';
  title: string;
  timestamp: string;
  classification: DataClassification;
  affectedChannels: TwinTelemetryChannel[];
  mappedComponentIds: string[];
  mappingStatus: 'mapped' | 'unmapped';
  mappingExplanation: string;
  evidence: string;
  possibleCauses: string[];
  confidence: number;
  uncertainty: number;
  aiClassification: DataClassification;
  rule: string;
  diagnosisSummary: string;
}

export interface TwinEventRecord {
  id: string;
  timestamp: string;
  componentId: string;
  componentName: string;
  eventType: 'anomaly' | 'selection' | 'mode-change' | 'telemetry-sync';
  summary: string;
  classification: DataClassification;
}

export interface InvestigationRecord {
  id: string;
  createdAt: string;
  author: string;
  componentId: string;
  componentName: string;
  anomalyId?: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  note: string;
}

export interface TwinTelemetryPoint {
  timestamp: string;
  label: string;
  temperature: number;
  voltage: number;
  current: number;
  power: number;
  batterySoc: number;
  commsSnr: number;
}

export interface TwinChannelMeta {
  key: TwinTelemetryChannel;
  label: string;
  unit: string;
  nominalRange: [number, number];
}

export const TWIN_CHANNEL_META: Record<TwinTelemetryChannel, TwinChannelMeta> = {
  ...CHANNEL_META,
  power: {
    key: 'power',
    label: 'Bus Power (Derived V·I)',
    unit: 'W',
    nominalRange: [95, 148],
  },
};

const REFERENCE_COMPONENTS: TwinComponentSpec[] = [
  {
    id: 'bus',
    meshKey: 'bus',
    name: 'Spacecraft Primary Bus & Truss',
    subsystem: 'Structure and Bus',
    description:
      'Hexagonal primary honeycomb structural frame, longitudinal load struts, and payload separation adapter ring.',
    modelReference: 'SG-BUS-HEX-01',
    channels: [],
  },
  {
    id: 'pdu',
    meshKey: 'pdu',
    name: 'Power Distribution Unit (PDU)',
    subsystem: 'Electrical Power System',
    description:
      'Regulated 28 V DC primary bus switching matrix, solid-state current limiters, and voltage-rail busbar.',
    modelReference: 'SG-EPS-PDU-02',
    channels: ['voltage', 'power'],
  },
  {
    id: 'solar-port',
    meshKey: 'solar-port',
    name: 'Solar Array Wing — Port (-Y)',
    subsystem: 'Solar Array System',
    description:
      'Articulated dual-panel triple-junction photovoltaic array with aluminum deployment yoke and drive actuator.',
    modelReference: 'SG-SOL-PORT-03',
    channels: ['current'],
  },
  {
    id: 'solar-stbd',
    meshKey: 'solar-stbd',
    name: 'Solar Array Wing — Starboard (+Y)',
    subsystem: 'Solar Array System',
    description:
      'Redundant articulated dual-panel photovoltaic wing feeding the regulated main power bus.',
    modelReference: 'SG-SOL-STBD-04',
    channels: ['current'],
  },
  {
    id: 'battery-pack',
    meshKey: 'battery-pack',
    name: 'Li-Ion Energy Storage Bank',
    subsystem: 'Battery System',
    description:
      'Modular lithium-ion cell pack providing orbital eclipse energy reserve and depth-of-discharge regulation.',
    modelReference: 'SG-BAT-LI-05',
    channels: ['batterySoc'],
  },
  {
    id: 'comms-transponder',
    meshKey: 'comms-transponder',
    name: 'X/S-Band RF Transponder Assembly',
    subsystem: 'Communication System',
    description:
      'Dual-frequency telemetry downlink modulator, low-noise amplifier, and RF diplexer bay.',
    modelReference: 'SG-COM-RF-06',
    channels: ['commsSnr'],
  },
  {
    id: 'hga-dish',
    meshKey: 'hga-dish',
    name: 'High-Gain Parabolic Dish Antenna',
    subsystem: 'Antenna Assembly',
    description:
      'Steerable gimbaled Ka/X-band parabolic reflector with tripod feed struts for high-rate science downlink.',
    modelReference: 'SG-ANT-HGA-07',
    channels: ['commsSnr'],
  },
  {
    id: 'lga-omni',
    meshKey: 'lga-omni',
    name: 'Low-Gain S-Band Omni Antennas',
    subsystem: 'Antenna Assembly',
    description:
      'Hemispherical helical beacon and dual dorsal command whip antennas for safe-mode TT&C reception.',
    modelReference: 'SG-ANT-LGA-08',
    channels: [],
  },
  {
    id: 'tcs',
    meshKey: 'tcs',
    name: 'Thermal Control, MLI & Louver Radiators',
    subsystem: 'Thermal Control System',
    description:
      'Multi-layer gold Kapton insulation blankets, variable thermal louvers, heat pipes, and dorsal radiator panel.',
    modelReference: 'SG-TCS-RAD-09',
    channels: ['temperature'],
  },
  {
    id: 'adcs-wheels',
    meshKey: 'adcs-wheels',
    name: 'ADCS & Three-Axis Reaction Wheels',
    subsystem: 'Attitude Determination and Control',
    description:
      'Three orthogonal momentum/reaction wheel housings and magnetorquer rods for nadir stabilization.',
    modelReference: 'SG-ADCS-RW-10',
    channels: [],
  },
  {
    id: 'obc',
    meshKey: 'obc',
    name: 'Onboard Flight Computer (OBC)',
    subsystem: 'Onboard Computer',
    description:
      'Radiation-hardened dual-core avionics unit with thermal fin stack executing FDIR and CCSDS framing.',
    modelReference: 'SG-OBC-CPU-11',
    channels: [],
  },
  {
    id: 'sensors-suite',
    meshKey: 'sensors-suite',
    name: 'Optical Star Tracker & Sun/IR Sensors',
    subsystem: 'Sensors',
    description:
      'Baffled star tracker optical head, coarse sun sensors, and Earth-horizon infrared attitude sensor.',
    modelReference: 'SG-SNS-OPT-12',
    channels: [],
  },
  {
    id: 'propulsion',
    meshKey: 'propulsion',
    name: 'Orbit Maintenance Propulsion Module',
    subsystem: 'Propulsion System',
    description:
      'Aft monopropellant thruster bell nozzle, RCS attitude quads, and spherical propellant tank assembly.',
    modelReference: 'SG-PRP-THR-13',
    channels: [],
  },
];

function deriveSubsystems(components: TwinComponentSpec[]): SubsystemCategory[] {
  const present = new Set(components.map((c) => c.subsystem));
  return SUBSYSTEM_ORDER.filter((s) => present.has(s));
}

const CUBESAT_EXCLUDED = new Set(['propulsion', 'hga-dish']);
const CUBESAT_COMPONENTS = REFERENCE_COMPONENTS.filter((c) => !CUBESAT_EXCLUDED.has(c.id));

export const SPACECRAFT_MODELS: SpacecraftModelDefinition[] = [
  {
    id: 'illustrative-leo-bus',
    name: 'SatGuard Illustrative Reference Spacecraft (LEO 3-Axis Bus)',
    shortLabel: 'Illustrative Reference LEO Bus',
    version: '2.1.0',
    source: 'SatGuard Procedural PBR + GLB 2.0 Reference Engine',
    format: 'Procedural PBR / GLTF-Compatible (.glb export)',
    assetUrl: null,
    isIllustrative: true,
    disclaimer:
      'Illustrative Reference Spacecraft — Not a Mission-Specific Digital Twin. Subcomponents represent generic aerospace engineering architecture rather than exact hardware of a specific cataloged vehicle.',
    limitations: [
      'Unmapped subsystems (Structure, OBC, ADCS, Sensors, Propulsion, LGA) display No Telemetry Available until spacecraft-specific channels are ingested.',
      'Benchmark telemetry stream is simulated demonstration data until historical ESA / OPS-SAT dataset ingestion is connected.',
      'AI fault causes represent diagnostic hypotheses with uncertainty scores, never confirmed physical failures.',
    ],
    subsystems: deriveSubsystems(REFERENCE_COMPONENTS),
    components: REFERENCE_COMPONENTS,
  },
  {
    id: 'cubesat-tech-demo',
    name: 'Compact 12U SmallSat Reference Bus Architecture',
    shortLabel: 'Compact SmallSat Reference Bus',
    version: '1.4.0',
    source: 'SatGuard Procedural PBR + GLB 2.0 Reference Engine',
    format: 'Procedural PBR / GLTF-Compatible (.glb export)',
    assetUrl: null,
    isIllustrative: true,
    disclaimer:
      'Illustrative Reference Spacecraft — Not a Mission-Specific Digital Twin. Compact small-satellite configuration without high-gain parabolic dish or main propulsion module.',
    limitations: [
      'Omits High-Gain Dish Antenna and Propulsion Module to reflect small-bus geometry.',
      'Telemetry mapping covers Power, Solar, Battery, RF Transponder, and Thermal channels only.',
    ],
    subsystems: deriveSubsystems(CUBESAT_COMPONENTS),
    components: CUBESAT_COMPONENTS,
  },
];

const INVESTIGATIONS_PATH = path.resolve(process.cwd(), '.data', 'twin-investigations.json');
const EVENTS_PATH = path.resolve(process.cwd(), '.data', 'twin-events.json');

function evaluateChannelHealth(channel: TwinTelemetryChannel, value: number): HealthState {
  const [min, max] = TWIN_CHANNEL_META[channel].nominalRange;
  const critOffsets: Record<TwinTelemetryChannel, number> = {
    temperature: 2.5,
    voltage: 0.5,
    current: 0.6,
    power: 18,
    batterySoc: 10,
    commsSnr: 1.0,
  };
  const offset = critOffsets[channel];

  if (value >= min && value <= max) return 'Healthy';
  if (value < min - offset || value > max + offset) return 'Critical';
  return 'Warning';
}

export async function readTwinInvestigations(): Promise<InvestigationRecord[]> {
  try {
    const raw = await fs.readFile(INVESTIGATIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as InvestigationRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function appendTwinInvestigation(input: {
  author: string;
  componentId: string;
  componentName: string;
  anomalyId?: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  note: string;
}): Promise<InvestigationRecord> {
  const existing = await readTwinInvestigations();
  const record: InvestigationRecord = {
    id: `inv-${Date.now()}`,
    createdAt: new Date().toISOString(),
    author: input.author,
    componentId: input.componentId,
    componentName: input.componentName,
    anomalyId: input.anomalyId,
    status: input.status,
    note: input.note,
  };
  const next = [record, ...existing].slice(0, 100);
  await fs.mkdir(path.dirname(INVESTIGATIONS_PATH), { recursive: true });
  await fs.writeFile(INVESTIGATIONS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return record;
}

export async function readTwinEvents(): Promise<TwinEventRecord[]> {
  try {
    const raw = await fs.readFile(EVENTS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as TwinEventRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function appendTwinEvent(input: {
  componentId: string;
  componentName: string;
  eventType: TwinEventRecord['eventType'];
  summary: string;
  classification?: DataClassification;
}): Promise<TwinEventRecord> {
  const existing = await readTwinEvents();
  const record: TwinEventRecord = {
    id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    componentId: input.componentId,
    componentName: input.componentName,
    eventType: input.eventType,
    summary: input.summary,
    classification: input.classification ?? 'DERIVED_DATA',
  };
  const next = [record, ...existing].slice(0, 120);
  await fs.mkdir(path.dirname(EVENTS_PATH), { recursive: true });
  await fs.writeFile(EVENTS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return record;
}

export function getSpacecraftModels() {
  return SPACECRAFT_MODELS.map((m) => ({
    id: m.id,
    name: m.name,
    shortLabel: m.shortLabel,
    version: m.version,
    source: m.source,
    format: m.format,
    assetUrl: m.assetUrl,
    isIllustrative: m.isIllustrative,
    disclaimer: m.disclaimer,
    limitations: m.limitations,
    subsystems: m.subsystems,
    componentCount: m.components.length,
  }));
}

export function getSpacecraftModelById(modelId?: string): SpacecraftModelDefinition | null {
  if (!modelId) return SPACECRAFT_MODELS[0];
  return SPACECRAFT_MODELS.find((m) => m.id === modelId) ?? null;
}

function enrichTelemetryPoints(range: TimeRangeKey, satLabel: string) {
  const raw = getSimulatedTelemetry(range, satLabel);
  const points: TwinTelemetryPoint[] = raw.points.map((pt) => ({
    ...pt,
    power: Number((pt.voltage * pt.current).toFixed(2)),
  }));
  return {
    status: raw.status,
    classification: raw.classification,
    source: raw.source,
    generatedAt: raw.generatedAt,
    note: raw.note,
    channels: Object.values(TWIN_CHANNEL_META),
    points,
  };
}

function buildAnomalies(
  model: SpacecraftModelDefinition,
  satLabel: string,
  telemetry: ReturnType<typeof enrichTelemetryPoints>
): TwinAnomalyMapping[] {
  const alertsRes = getThresholdAlerts(satLabel);
  const modelIds = new Set(model.components.map((c) => c.id));
  const anomalies: TwinAnomalyMapping[] = [];

  for (const a of alertsRes.alerts) {
    if (a.severity !== 'Critical' && a.severity !== 'Warning') continue;
    if (a.id === 'alert-thermal-peak') {
      const mapped = modelIds.has('tcs') ? ['tcs'] : [];
      anomalies.push({
        id: a.id,
        severity: a.severity,
        title: a.title,
        timestamp: a.timestamp,
        classification: a.classification,
        affectedChannels: ['temperature'],
        mappedComponentIds: mapped,
        mappingStatus: mapped.length > 0 ? 'mapped' : 'unmapped',
        mappingExplanation:
          mapped.length > 0
            ? 'Channel THERM_CORE mapped via verified model telemetry registry to Thermal Control & Louver Radiators.'
            : 'Model component metadata does not include a mapped thermal assembly.',
        evidence:
          'Radiator core temperature peaked at 31.2 °C (+3.2 °C above 28.0 °C nominal ceiling; threshold > 30.0 °C).',
        possibleCauses: [
          'Elevated solar beta angle increasing absorbed thermal flux on sunlit flank',
          'Transient louver actuator opening lag during simulated peak window',
        ],
        confidence: 0.76,
        uncertainty: 0.24,
        aiClassification: 'AI_ESTIMATE',
        rule: a.rule,
        diagnosisSummary:
          'Possible thermal rejection saturation hypothesis; inspect radiator trend before assuming hardware failure.',
      });
    } else if (a.id === 'alert-voltage-sag') {
      const mapped = ['pdu', 'battery-pack'].filter((id) => modelIds.has(id));
      anomalies.push({
        id: a.id,
        severity: a.severity,
        title: a.title,
        timestamp: a.timestamp,
        classification: a.classification,
        affectedChannels: ['voltage', 'power'],
        mappedComponentIds: mapped,
        mappingStatus: mapped.length > 0 ? 'mapped' : 'unmapped',
        mappingExplanation:
          mapped.length > 0
            ? 'Channel BUS_VOLTAGE mapped to Power Distribution Unit and Li-Ion Energy Storage Bank.'
            : 'Unable to resolve component mapping in active model.',
        evidence:
          'Primary bus rail dipped to 27.1 V (nominal 27.5–29.0 V) coincident with 159.9 W derived load spike.',
        possibleCauses: [
          'Peak transmitter or payload load draw during simulated benchmark interval',
          'Transient battery discharge voltage droop under elevated current draw',
        ],
        confidence: 0.69,
        uncertainty: 0.31,
        aiClassification: 'AI_ESTIMATE',
        rule: a.rule,
        diagnosisSummary:
          'Correlated bus voltage sag and solar current surge; inspect EPS load scheduling.',
      });
    }
  }

  const lowestSnrPoint = telemetry.points.reduce(
    (min, pt) => (pt.commsSnr < min.commsSnr ? pt : min),
    telemetry.points[telemetry.points.length - 1]
  );
  if (lowestSnrPoint && lowestSnrPoint.commsSnr < 10.0) {
    anomalies.push({
      id: 'anom-rf-attenuation-unmapped',
      severity: 'Information',
      title: `Downlink SNR Margin Dip (${lowestSnrPoint.commsSnr} dB)`,
      timestamp: lowestSnrPoint.timestamp,
      classification: telemetry.classification,
      affectedChannels: ['commsSnr'],
      mappedComponentIds: [],
      mappingStatus: 'unmapped',
      mappingExplanation:
        'Affected physical component cannot be uniquely isolated: SNR attenuation may originate from atmospheric path loss, ground station elevation, or onboard RF chain.',
      evidence: `Observed Comms SNR dropped to ${lowestSnrPoint.commsSnr} dB below 10.0 dB nominal lower bound without corresponding transponder fault flag.`,
      possibleCauses: [
        'Low ground-station elevation geometry or atmospheric attenuation along slant path',
        'Possible antenna pointing offset (cannot be verified without attitude telemetry)',
      ],
      confidence: 0.48,
      uncertainty: 0.52,
      aiClassification: 'AI_ESTIMATE',
      rule: 'Documented Rule: COMMS_SNR < 10.0 dB',
      diagnosisSummary:
        'Unmapped link-margin anomaly; hardware isolation unavailable without attitude and ground pass metadata.',
    });
  }

  return anomalies;
}

export async function buildDigitalTwinState(options: {
  modelId?: string;
  scenario?: 'benchmark' | 'no-telemetry';
  range?: TimeRangeKey;
  satelliteLabel?: string;
}) {
  const model = getSpacecraftModelById(options.modelId) ?? SPACECRAFT_MODELS[0];
  const scenario = options.scenario === 'no-telemetry' ? 'no-telemetry' : 'benchmark';
  const range: TimeRangeKey =
    options.range === '15m' || options.range === '30m' ? options.range : '60m';
  const satLabel = options.satelliteLabel || model.shortLabel;
  const nowIso = new Date().toISOString();

  const storedEvents = await readTwinEvents();
  const investigations = await readTwinInvestigations();

  if (scenario === 'no-telemetry') {
    const components: ComponentHealthDetail[] = model.components.map((comp) => ({
      id: comp.id,
      meshKey: comp.meshKey,
      name: comp.name,
      subsystem: comp.subsystem,
      description: comp.description,
      modelReference: comp.modelReference,
      healthState: comp.channels.length === 0 ? 'No Telemetry Available' : 'Unknown',
      assessmentTimestamp: nowIso,
      telemetryAvailable: false,
      telemetryStatusLabel: 'No live or benchmark stream attached',
      channels: comp.channels,
      latestMetrics: [],
      trend: [],
      trendUnit: null,
      aiAssessment: {
        status: 'Unavailable',
        classification: 'UNAVAILABLE_DATA',
        summary: 'AI health assessment suspended: no telemetry observations are available.',
        confidence: null,
        uncertainty: null,
        disclaimer: 'Missing telemetry is never inferred as Healthy.',
      },
      evidenceReferences: [],
      anomalyIds: [],
    }));

    return {
      model: {
        id: model.id,
        name: model.name,
        shortLabel: model.shortLabel,
        version: model.version,
        source: model.source,
        format: model.format,
        assetUrl: model.assetUrl,
        isIllustrative: model.isIllustrative,
        disclaimer: model.disclaimer,
        limitations: model.limitations,
        subsystems: model.subsystems,
        componentCount: model.components.length,
      },
      scenario,
      classification: 'UNAVAILABLE_DATA' as DataClassification,
      generatedAt: nowIso,
      telemetry: null,
      components,
      anomalies: [] as TwinAnomalyMapping[],
      healthSummary: {
        healthyCount: 0,
        warningCount: 0,
        criticalCount: 0,
        unknownOrMissingCount: components.length,
        classification: 'UNAVAILABLE_DATA' as DataClassification,
        note: 'No telemetry channels available for health scoring.',
      },
      eventHistory: storedEvents,
      investigations,
    };
  }

  const telemetry = enrichTelemetryPoints(range, satLabel);
  const anomalies = buildAnomalies(model, satLabel, telemetry);

  const components: ComponentHealthDetail[] = model.components.map((comp) => {
    if (comp.channels.length === 0) {
      return {
        id: comp.id,
        meshKey: comp.meshKey,
        name: comp.name,
        subsystem: comp.subsystem,
        description: comp.description,
        modelReference: comp.modelReference,
        healthState: 'No Telemetry Available',
        assessmentTimestamp: telemetry.generatedAt,
        telemetryAvailable: false,
        telemetryStatusLabel: 'No telemetry sensors mapped to this assembly',
        channels: [],
        latestMetrics: [],
        trend: [],
        trendUnit: null,
        aiAssessment: {
          status: 'Unavailable',
          classification: 'UNAVAILABLE_DATA',
          summary:
            'Component has no mapped telemetry channels in the active dataset. Health state cannot be assumed Healthy.',
          confidence: null,
          uncertainty: null,
          disclaimer: 'Physical status unverified due to missing channel mapping.',
        },
        evidenceReferences: [],
        anomalyIds: [],
      };
    }

    const latestMetrics = comp.channels.map((ch) => {
      const peakOrLatest = telemetry.points.reduce((worst, pt) => {
        const st = evaluateChannelHealth(ch, pt[ch]);
        const currentWorstSt = evaluateChannelHealth(ch, worst[ch]);
        const rank: Record<HealthState, number> = {
          Critical: 4,
          Warning: 3,
          Healthy: 2,
          Unknown: 1,
          'No Telemetry Available': 0,
        };
        return rank[st] > rank[currentWorstSt] ? pt : worst;
      }, telemetry.points[telemetry.points.length - 1]);

      const val = peakOrLatest[ch];
      const meta = TWIN_CHANNEL_META[ch];
      return {
        channel: ch,
        label: meta.label,
        value: val,
        unit: meta.unit,
        nominalRange: meta.nominalRange,
        status: evaluateChannelHealth(ch, val),
        classification:
          ch === 'power' ? ('DERIVED_DATA' as DataClassification) : telemetry.classification,
      };
    });

    const primaryChannel = comp.channels[0];
    const hasCritical = latestMetrics.some((m) => m.status === 'Critical');
    const hasWarning = latestMetrics.some((m) => m.status === 'Warning');
    const healthState: HealthState = hasCritical
      ? 'Critical'
      : hasWarning
        ? 'Warning'
        : 'Healthy';

    const linkedAnomalies = anomalies.filter((an) =>
      an.mappedComponentIds.includes(comp.id)
    );
    const primaryAnom = linkedAnomalies[0];

    return {
      id: comp.id,
      meshKey: comp.meshKey,
      name: comp.name,
      subsystem: comp.subsystem,
      description: comp.description,
      modelReference: comp.modelReference,
      healthState,
      assessmentTimestamp: telemetry.generatedAt,
      telemetryAvailable: true,
      telemetryStatusLabel: `${comp.channels.length} mapped channel${comp.channels.length > 1 ? 's' : ''} (${telemetry.classification === 'SIMULATED_DATA' ? 'Simulated Benchmark' : 'Historical'})`,
      channels: comp.channels,
      latestMetrics,
      trend: telemetry.points.map((pt) => ({
        label: pt.label,
        value: pt[primaryChannel],
      })),
      trendUnit: TWIN_CHANNEL_META[primaryChannel].unit,
      aiAssessment: primaryAnom
        ? {
            status: 'Supported',
            classification: 'AI_ESTIMATE',
            summary: primaryAnom.diagnosisSummary,
            confidence: primaryAnom.confidence,
            uncertainty: primaryAnom.uncertainty,
            disclaimer:
              'AI-inferred possible cause based on threshold deviation; not a confirmed physical failure.',
          }
        : {
            status: 'Supported',
            classification: 'DERIVED_DATA',
            summary: 'All mapped benchmark channels stayed within documented nominal thresholds.',
            confidence: 0.88,
            uncertainty: 0.12,
            disclaimer: 'Rule-based nominal threshold evaluation.',
          },
      evidenceReferences: [
        ...linkedAnomalies.map((an) => `${an.id} (${an.rule})`),
        ...latestMetrics.map(
          (m) =>
            `${m.label}: ${m.value} ${m.unit} (Nominal ${m.nominalRange[0]}–${m.nominalRange[1]} ${m.unit})`
        ),
      ],
      anomalyIds: linkedAnomalies.map((an) => an.id),
    };
  });

  const derivedEvents: TwinEventRecord[] = [
    ...anomalies.map((an) => ({
      id: `evt-${an.id}`,
      timestamp: an.timestamp,
      componentId: an.mappedComponentIds[0] ?? 'unmapped',
      componentName:
        components.find((c) => c.id === an.mappedComponentIds[0])?.name ??
        'Unmapped Channel',
      eventType: 'anomaly' as const,
      summary: `${an.severity}: ${an.title}`,
      classification: an.classification,
    })),
    {
      id: `evt-sync-${telemetry.generatedAt}`,
      timestamp: telemetry.generatedAt,
      componentId: 'pdu',
      componentName: 'Power Distribution Unit (PDU)',
      eventType: 'telemetry-sync' as const,
      summary: `Evaluated ${range} benchmark telemetry window across 6 telemetry/derived channels.`,
      classification: 'DERIVED_DATA' as DataClassification,
    },
    ...storedEvents,
  ];

  const healthyCount = components.filter((c) => c.healthState === 'Healthy').length;
  const warningCount = components.filter((c) => c.healthState === 'Warning').length;
  const criticalCount = components.filter((c) => c.healthState === 'Critical').length;
  const unknownOrMissingCount = components.filter(
    (c) => c.healthState === 'No Telemetry Available' || c.healthState === 'Unknown'
  ).length;

  return {
    model: {
      id: model.id,
      name: model.name,
      shortLabel: model.shortLabel,
      version: model.version,
      source: model.source,
      format: model.format,
      assetUrl: model.assetUrl,
      isIllustrative: model.isIllustrative,
      disclaimer: model.disclaimer,
      limitations: model.limitations,
      subsystems: model.subsystems,
      componentCount: model.components.length,
    },
    scenario,
    classification: telemetry.classification,
    generatedAt: telemetry.generatedAt,
    telemetry,
    components,
    anomalies,
    healthSummary: {
      healthyCount,
      warningCount,
      criticalCount,
      unknownOrMissingCount,
      classification: 'DERIVED_DATA' as DataClassification,
      note: 'Derived strictly from components with mapped telemetry; unmapped components remain excluded from Healthy counts.',
    },
    eventHistory: derivedEvents,
    investigations,
  };
}
