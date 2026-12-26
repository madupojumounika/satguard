import type { DataClassification } from './orbitalService.js';

export type TelemetryChannel = 'temperature' | 'voltage' | 'current' | 'batterySoc' | 'commsSnr';
export type TimeRangeKey = '15m' | '30m' | '60m';

export interface TelemetryPoint {
  timestamp: string;
  label: string;
  temperature: number;
  voltage: number;
  current: number;
  batterySoc: number;
  commsSnr: number;
}

export interface ChannelMetadata {
  key: TelemetryChannel;
  label: string;
  unit: string;
  nominalRange: [number, number];
}

export interface MissionAlert {
  id: string;
  severity: 'Critical' | 'Warning' | 'Information';
  title: string;
  affectedTarget: string;
  timestamp: string;
  classification: DataClassification;
  rule: string;
}

export interface HealthAssessment {
  status: 'ok' | 'unavailable';
  classification: DataClassification;
  method: string;
  source: string;
  timestamp: string;
  overallScore: number | null;
  categories: {
    healthyPct: number;
    warningPct: number;
    criticalPct: number;
  } | null;
  trend: Array<{ label: string; score: number }>;
  note: string;
}

export const CHANNEL_META: Record<TelemetryChannel, ChannelMetadata> = {
  temperature: { key: 'temperature', label: 'Temperature', unit: '°C', nominalRange: [18, 28] },
  voltage: { key: 'voltage', label: 'Bus Voltage', unit: 'V', nominalRange: [27.5, 29.0] },
  current: { key: 'current', label: 'Solar Current', unit: 'A', nominalRange: [3.2, 5.4] },
  batterySoc: { key: 'batterySoc', label: 'Battery SoC', unit: '%', nominalRange: [75, 98] },
  commsSnr: { key: 'commsSnr', label: 'Comms SNR', unit: 'dB', nominalRange: [10.0, 14.5] },
};

const BASE_SAMPLES: Array<{
  offsetMin: number;
  temperature: number;
  voltage: number;
  current: number;
  batterySoc: number;
  commsSnr: number;
}> = [
  { offsetMin: -60, temperature: 21.8, voltage: 28.4, current: 4.1, batterySoc: 92, commsSnr: 12.6 },
  { offsetMin: -55, temperature: 22.1, voltage: 28.4, current: 4.2, batterySoc: 91, commsSnr: 12.5 },
  { offsetMin: -50, temperature: 22.5, voltage: 28.3, current: 4.2, batterySoc: 91, commsSnr: 12.4 },
  { offsetMin: -45, temperature: 22.9, voltage: 28.3, current: 4.3, batterySoc: 90, commsSnr: 12.3 },
  { offsetMin: -40, temperature: 23.4, voltage: 28.2, current: 4.4, batterySoc: 90, commsSnr: 12.1 },
  { offsetMin: -35, temperature: 24.2, voltage: 28.1, current: 4.6, batterySoc: 89, commsSnr: 11.9 },
  { offsetMin: -30, temperature: 25.6, voltage: 27.9, current: 4.9, batterySoc: 88, commsSnr: 11.4 },
  { offsetMin: -25, temperature: 28.4, voltage: 27.4, current: 5.6, batterySoc: 85, commsSnr: 10.2 },
  { offsetMin: -20, temperature: 31.2, voltage: 27.1, current: 5.9, batterySoc: 83, commsSnr: 9.6 },
  { offsetMin: -15, temperature: 27.8, voltage: 27.6, current: 5.2, batterySoc: 85, commsSnr: 10.8 },
  { offsetMin: -10, temperature: 25.1, voltage: 28.0, current: 4.6, batterySoc: 87, commsSnr: 11.6 },
  { offsetMin: -5, temperature: 23.7, voltage: 28.2, current: 4.3, batterySoc: 88, commsSnr: 12.1 },
  { offsetMin: 0, temperature: 23.1, voltage: 28.3, current: 4.2, batterySoc: 89, commsSnr: 12.4 },
];

function formatUtcLabel(d: Date): string {
  return d.toISOString().slice(11, 16);
}

export function getSimulatedTelemetry(
  range: TimeRangeKey = '60m',
  satelliteLabel = 'SatGuard Benchmark Twin (Simulated)'
) {
  const now = new Date();
  const minOffset = range === '15m' ? -15 : range === '30m' ? -30 : -60;

  const points: TelemetryPoint[] = BASE_SAMPLES.filter((s) => s.offsetMin >= minOffset).map(
    (s) => {
      const ts = new Date(now.getTime() + s.offsetMin * 60 * 1000);
      return {
        timestamp: ts.toISOString(),
        label: formatUtcLabel(ts),
        temperature: s.temperature,
        voltage: s.voltage,
        current: s.current,
        batterySoc: s.batterySoc,
        commsSnr: s.commsSnr,
      };
    }
  );

  return {
    status: 'ok' as const,
    classification: 'SIMULATED_DATA' as DataClassification,
    source: `Simulated Benchmark Dataset · ${satelliteLabel}`,
    generatedAt: now.toISOString(),
    channels: Object.values(CHANNEL_META),
    points,
    note: 'Simulated demonstration telemetry scenario — clearly distinguished from live spacecraft downlink.',
  };
}

export function getThresholdAlerts(satelliteLabel = 'Simulated Benchmark Twin'): {
  classification: DataClassification;
  generatedAt: string;
  alerts: MissionAlert[];
} {
  const telemetry = getSimulatedTelemetry('60m', satelliteLabel);
  const alerts: MissionAlert[] = [];

  const peakTempPoint = telemetry.points.reduce((max, p) =>
    p.temperature > max.temperature ? p : max
  );
  if (peakTempPoint.temperature > 30) {
    alerts.push({
      id: 'alert-thermal-peak',
      severity: 'Critical',
      title: `Thermal Threshold Exceeded (${peakTempPoint.temperature}°C > 30°C)`,
      affectedTarget: `${satelliteLabel} · Thermal Control`,
      timestamp: peakTempPoint.timestamp,
      classification: 'SIMULATED_DATA',
      rule: 'Documented Rule: THERM_CORE > 30.0°C',
    });
  }

  const lowVoltPoint = telemetry.points.find((p) => p.voltage < 27.5);
  if (lowVoltPoint) {
    alerts.push({
      id: 'alert-voltage-sag',
      severity: 'Warning',
      title: `Bus Voltage Below Nominal Band (${lowVoltPoint.voltage}V < 27.5V)`,
      affectedTarget: `${satelliteLabel} · Power Management`,
      timestamp: lowVoltPoint.timestamp,
      classification: 'SIMULATED_DATA',
      rule: 'Documented Rule: BUS_V < 27.5V',
    });
  }

  alerts.push({
    id: 'alert-benchmark-sync',
    severity: 'Information',
    title: 'Benchmark Telemetry Threshold Evaluation Completed',
    affectedTarget: 'SatGuard Benchmark Engine',
    timestamp: telemetry.generatedAt,
    classification: 'DERIVED_DATA',
    rule: 'Scheduled Pipeline Audit',
  });

  return {
    classification: 'DERIVED_DATA',
    generatedAt: telemetry.generatedAt,
    alerts,
  };
}

export function getHealthAssessment(includeSimulated = true): HealthAssessment {
  const now = new Date();
  if (!includeSimulated) {
    return {
      status: 'unavailable',
      classification: 'UNAVAILABLE_DATA',
      method: 'Live operator telemetry required',
      source: 'No live spacecraft telemetry stream connected',
      timestamp: now.toISOString(),
      overallScore: null,
      categories: null,
      trend: [],
      note: 'Health scoring requires connected telemetry. Enable the labeled simulation scenario to preview threshold scoring.',
    };
  }

  const telemetry = getSimulatedTelemetry('60m');
  let totalChecks = 0;
  let healthyChecks = 0;
  let warningChecks = 0;
  let criticalChecks = 0;

  const trend = telemetry.points.map((pt) => {
    let ptHealthy = 0;
    const checks: Array<{ val: number; min: number; max: number; critOffset: number }> = [
      { val: pt.temperature, min: 18, max: 28, critOffset: 2.5 },
      { val: pt.voltage, min: 27.5, max: 29.0, critOffset: 0.5 },
      { val: pt.current, min: 3.2, max: 5.4, critOffset: 0.6 },
      { val: pt.batterySoc, min: 75, max: 98, critOffset: 10 },
      { val: pt.commsSnr, min: 10.0, max: 14.5, critOffset: 1.0 },
    ];

    for (const c of checks) {
      totalChecks += 1;
      if (c.val >= c.min && c.val <= c.max) {
        healthyChecks += 1;
        ptHealthy += 1;
      } else if (c.val < c.min - c.critOffset || c.val > c.max + c.critOffset) {
        criticalChecks += 1;
      } else {
        warningChecks += 1;
      }
    }

    return {
      label: pt.label,
      score: Math.round((ptHealthy / checks.length) * 100),
    };
  });

  const healthyPct = Number(((healthyChecks / totalChecks) * 100).toFixed(1));
  const warningPct = Number(((warningChecks / totalChecks) * 100).toFixed(1));
  const criticalPct = Number(((criticalChecks / totalChecks) * 100).toFixed(1));

  return {
    status: 'ok',
    classification: 'SIMULATED_DATA',
    method: 'Weighted Channel Threshold Compliance (5 channels × 13 samples)',
    source: 'SatGuard Simulated Benchmark Dataset',
    timestamp: now.toISOString(),
    overallScore: healthyPct,
    categories: {
      healthyPct,
      warningPct,
      criticalPct,
    },
    trend,
    note: 'Calculated strictly from documented threshold compliance on the labeled simulated benchmark dataset.',
  };
}
