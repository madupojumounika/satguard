export type SubsystemId =
  | 'solar'
  | 'comms'
  | 'power'
  | 'thermal'
  | 'obc'
  | 'adcs';

export interface SpacecraftSubsystem {
  id: SubsystemId;
  name: string;
  shortLabel: string;
  simulatedMetricLabel: string;
  simulatedMetricValue: string;
  description: string;
  cameraPreset: {
    position: [number, number, number];
  };
}

export const SPACECRAFT_SUBSYSTEMS: SpacecraftSubsystem[] = [
  {
    id: 'solar',
    name: 'Solar Panels',
    shortLabel: 'Dual-Wing Photovoltaic Arrays',
    simulatedMetricLabel: 'Simulated Array Output',
    simulatedMetricValue: '1,420 W (Illustrative)',
    description:
      'Articulated triple-junction solar wings orient toward solar incidence to supply primary orbital bus power and charge storage cells.',
    cameraPreset: { position: [4.8, 2.2, 4.6] },
  },
  {
    id: 'comms',
    name: 'Communication System',
    shortLabel: 'X-Band High-Gain Parabolic Dish',
    simulatedMetricLabel: 'Simulated Link Margin',
    simulatedMetricValue: '+8.4 dB (Illustrative)',
    description:
      'Gimbaled high-gain parabolic dish and S-band transponders manage downlink telemetry framing and command uplink.',
    cameraPreset: { position: [2.2, 1.5, 3.8] },
  },
  {
    id: 'power',
    name: 'Power Management',
    shortLabel: 'EPS & Li-Ion Bus Regulation',
    simulatedMetricLabel: 'Simulated Bus Voltage',
    simulatedMetricValue: '28.2 V DC (Illustrative)',
    description:
      'Electrical Power Subsystem distributes regulated rails across payload electronics and monitors depth-of-discharge during eclipse.',
    cameraPreset: { position: [-3.4, 1.8, 3.4] },
  },
  {
    id: 'thermal',
    name: 'Thermal Control',
    shortLabel: 'MLI Shielding & Louver Radiators',
    simulatedMetricLabel: 'Simulated Core Temp',
    simulatedMetricValue: '24.6 °C (Illustrative)',
    description:
      'Multi-layer gold Kapton insulation and active heat-pipe radiators stabilize avionics temperatures across sunlit and eclipse passes.',
    cameraPreset: { position: [-3.8, -1.1, 3.6] },
  },
  {
    id: 'obc',
    name: 'Onboard Computer',
    shortLabel: 'Radiation-Hardened Flight Processor',
    simulatedMetricLabel: 'Simulated CPU Load',
    simulatedMetricValue: '34.1% (Illustrative)',
    description:
      'Redundant flight processor executes guidance logic, telemetry packet compression, and edge anomaly pre-screening.',
    cameraPreset: { position: [2.8, 2.4, 3.2] },
  },
  {
    id: 'adcs',
    name: 'Attitude Control',
    shortLabel: 'Star Trackers & Reaction Wheels',
    simulatedMetricLabel: 'Simulated Pointing Error',
    simulatedMetricValue: '0.04° (Illustrative)',
    description:
      'Three-axis reaction wheels, magnetorquers, and optical star trackers preserve nadir-pointing orbital stability.',
    cameraPreset: { position: [0.6, 3.4, 4.2] },
  },
];

export const CAMERA_PRESETS = [
  { id: 'overview', label: 'Full Assembly', position: [4.6, 2.1, 4.8] as [number, number, number] },
  { id: 'solar', label: 'Solar Wings', position: [5.4, 2.8, 3.1] as [number, number, number] },
  { id: 'comms', label: 'Dish & Optics', position: [1.9, 1.3, 4.1] as [number, number, number] },
  { id: 'bus', label: 'Core & Thrusters', position: [-3.7, 1.5, -3.5] as [number, number, number] },
];
