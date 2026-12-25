import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, MutableRefObject, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Rotate3d,
  Shield,
} from 'lucide-react';
import {
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
  type EarthTextureSet,
} from '../assets/earth/realEarthTextures';
import {
  CAMERA_PRESETS,
  SPACECRAFT_SUBSYSTEMS,
  type SpacecraftSubsystem,
  type SubsystemId,
} from '../assets/spacecraft/subsystems';
import { isWebGLAvailable } from '../utils/webgl';
import { SatelliteModel } from './SatelliteModel';

function TwinEarthBackdrop() {
  const earthRef = useRef<THREE.Mesh>(null);
  const [texSet, setTexSet] = useState<EarthTextureSet | null>(() =>
    getLoadedRealEarthTextures()
  );

  useEffect(() => {
    if (texSet) return undefined;
    let active = true;
    loadRealEarthTextures()
      .then((res) => {
        if (active) setTexSet(res);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [texSet]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (earthRef.current) {
      earthRef.current.rotation.y += dt * 0.032;
    }
  });

  return (
    <group position={[-2.85, -1.75, -4.2]}>
      <mesh ref={earthRef}>
        <sphereGeometry args={[2.45, 44, 44]} />
        <meshStandardMaterial
          color={texSet ? '#ffffff' : '#082657'}
          map={texSet?.dayMap ?? null}
          bumpMap={texSet?.bumpMap ?? null}
          bumpScale={0.04}
          roughness={0.76}
          metalness={0.14}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[2.58, 36, 36]} />
        <meshBasicMaterial color="#13AAFF" transparent opacity={0.16} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

function SatelliteThumbnailIcon({ angle }: { angle: number }) {
  return (
    <svg
      viewBox="0 0 36 28"
      className="h-7 w-9 shrink-0"
      style={{ transform: `rotate(${angle}deg)` }}
      aria-hidden="true"
    >
      <rect x="2" y="9" width="11" height="10" rx="1.5" fill="#0B3B82" stroke="#13AAFF" strokeWidth="1" />
      <rect x="23" y="9" width="11" height="10" rx="1.5" fill="#0B3B82" stroke="#13AAFF" strokeWidth="1" />
      <line x1="13" y1="14" x2="23" y2="14" stroke="#85D6FF" strokeWidth="1.2" />
      <rect x="14.5" y="10" width="7" height="8" rx="1.5" fill="#C4D6E8" stroke="#6483A3" strokeWidth="0.8" />
      <circle cx="18" cy="7" r="2" fill="#13AAFF" fillOpacity="0.85" />
    </svg>
  );
}

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface CameraRigProps {
  desiredPosition: [number, number, number];
  controlsRef: RefObject<OrbitControlsHandle | null>;
  shouldInterpolateRef: MutableRefObject<boolean>;
}

function TwinCameraRig({
  desiredPosition,
  controlsRef,
  shouldInterpolateRef,
}: CameraRigProps) {
  const targetVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, rawDelta) => {
    if (!shouldInterpolateRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    targetVec.set(desiredPosition[0], desiredPosition[1], desiredPosition[2]);
    camera.position.lerp(targetVec, Math.min(1, dt * 5));
    if (controlsRef.current) {
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(targetVec) < 0.05) {
      shouldInterpolateRef.current = false;
    }
  });

  return null;
}

export function DigitalTwinSection() {
  const [selectedSubsystem, setSelectedSubsystem] = useState<SubsystemId>('solar');
  const [activePresetId, setActivePresetId] = useState<string>('overview');
  const [cameraPos, setCameraPos] = useState<[number, number, number]>([4.6, 2.1, 4.8]);
  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const shouldInterpolateRef = useRef<boolean>(false);
  const webglReady = useMemo(() => isWebGLAvailable(), []);

  const activeInfo: SpacecraftSubsystem =
    SPACECRAFT_SUBSYSTEMS.find((s) => s.id === selectedSubsystem) ??
    SPACECRAFT_SUBSYSTEMS[0];

  const handleSelectSubsystem = (id: SubsystemId) => {
    setSelectedSubsystem(id);
    const sub = SPACECRAFT_SUBSYSTEMS.find((s) => s.id === id);
    if (sub) {
      setCameraPos(sub.cameraPreset.position);
      shouldInterpolateRef.current = true;
    }
  };

  const handleSelectPreset = (presetId: string, pos: [number, number, number]) => {
    setActivePresetId(presetId);
    setCameraPos(pos);
    shouldInterpolateRef.current = true;
  };

  return (
    <section id="digital-twin" className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="sg-glass-panel overflow-hidden rounded-3xl p-5 sm:p-8 lg:p-10">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="relative flex min-h-[380px] flex-col justify-between overflow-hidden rounded-2xl border border-[#153E63]/80 bg-[#030B1A] sm:min-h-[460px] lg:col-span-6">
              <div className="sg-orbital-grid pointer-events-none absolute inset-0 opacity-75" />

              <div
                className="pointer-events-none absolute inset-0 opacity-90"
                style={{
                  background:
                    'radial-gradient(circle at 20% 82%, rgba(19, 170, 255, 0.34) 0%, rgba(7, 85, 219, 0.18) 32%, transparent 62%)',
                }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute left-1/2 top-1/2 h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#13AAFF]/20"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#13AAFF]/15"
                aria-hidden="true"
              />

              <div className="relative z-20 flex items-start justify-between p-3 sm:p-4">
                <div className="flex flex-col gap-2">
                  {CAMERA_PRESETS.map((preset, idx) => {
                    const active = activePresetId === preset.id;
                    const thumbAngles = [-18, 12, -32, 24];
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id, preset.position)}
                        title={preset.label}
                        className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left text-[11px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                          active
                            ? 'border-[#13AAFF] bg-[#07182B]/90 text-[#EEF6FF] shadow-[0_0_16px_rgba(19,170,255,0.28)]'
                            : 'border-[#153E63]/80 bg-[#061326]/75 text-[#91A9C1] hover:border-[#13AAFF]/50 hover:text-[#EEF6FF]'
                        }`}
                      >
                        <SatelliteThumbnailIcon angle={thumbAngles[idx % thumbAngles.length]} />
                        <span className="hidden sm:inline">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                <span className="rounded-full border border-[#153E63] bg-[#07182B]/85 px-3 py-1 text-[11px] font-medium text-[#91A9C1] backdrop-blur-md">
                  Focused: <strong className="text-[#13AAFF]">{activeInfo.name}</strong>
                </span>
              </div>

              <div className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing">
                {webglReady ? (
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-[#91A9C1]">
                        Initializing 3D Spacecraft Twin...
                      </div>
                    }
                  >
                    <Canvas
                      dpr={[1, 1.5]}
                      camera={{ position: [4.6, 2.1, 4.8], fov: 39 }}
                      gl={{
                        antialias: true,
                        alpha: true,
                        powerPreference: 'default',
                        toneMapping: THREE.ACESFilmicToneMapping,
                        toneMappingExposure: 1.18,
                      }}
                      onCreated={({ gl }) => {
                        gl.domElement.addEventListener('webglcontextlost', (e) => {
                          e.preventDefault();
                        });
                      }}
                    >
                      <ambientLight intensity={0.45} color="#7bb6f7" />
                      <directionalLight position={[6, 5.5, 6]} intensity={2.6} color="#fff7eb" />
                      <directionalLight position={[-5, 3, -5]} intensity={1.35} color="#4dc3ff" />
                      <directionalLight position={[0, -5, 2]} intensity={1.15} color="#1388ff" />

                      <TwinEarthBackdrop />

                      <group rotation={[0.18, -0.45, 0.08]}>
                        <SatelliteModel
                          highlightedSubsystem={selectedSubsystem}
                          onSelectSubsystem={handleSelectSubsystem}
                          autoFloat
                          scale={1.12}
                        />
                      </group>

                      <TwinCameraRig
                        desiredPosition={cameraPos}
                        controlsRef={controlsRef}
                        shouldInterpolateRef={shouldInterpolateRef}
                      />

                      <OrbitControls
                        ref={controlsRef}
                        enablePan={false}
                        enableZoom={false}
                        rotateSpeed={0.75}
                        onStart={() => {
                          shouldInterpolateRef.current = false;
                        }}
                      />
                    </Canvas>
                  </Suspense>
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#91A9C1]">
                    WebGL 3D canvas unavailable in this browser; subsystem controls remain interactive.
                  </div>
                )}
              </div>

              <div className="pointer-events-none relative z-20 flex items-center justify-between px-4 pb-3 pt-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#153E63]/90 bg-[#07182B]/85 px-3 py-1.5 text-xs text-[#91A9C1] backdrop-blur-md">
                  <Rotate3d className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
                  <span>360° Drag to Rotate · Click Parts to Inspect</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between lg:col-span-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#153E63] bg-[#061326] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#13AAFF]">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Spacecraft Digital Twin</span>
                </div>

                <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-[#EEF6FF]">
                  A Virtual Replica.
                  <br />A Real Advantage.
                </h2>

                <p className="mt-3 text-sm leading-relaxed text-[#91A9C1]">
                  Explore a detailed spacecraft representation and investigate its subsystems
                  through connected engineering information.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  {SPACECRAFT_SUBSYSTEMS.map((sub) => {
                    const isSelected = sub.id === selectedSubsystem;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleSelectSubsystem(sub.id)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-left text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF] ${
                          isSelected
                            ? 'border-[#13AAFF] bg-[#0B2340]/90 text-[#EEF6FF] shadow-[0_0_16px_rgba(19,170,255,0.2)]'
                            : 'border-[#153E63]/65 bg-[#061326]/65 text-[#91A9C1] hover:border-[#13AAFF]/50 hover:text-[#EEF6FF]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 font-medium">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              isSelected ? 'text-[#13AAFF]' : 'text-[#0755DB]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{sub.name}</span>
                        </span>
                        <span className="text-[11px] text-[#91A9C1]">Inspect</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 rounded-xl border border-[#153E63] bg-[#040E1E]/90 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#13AAFF]">
                      {activeInfo.shortLabel}
                    </span>
                    <span className="rounded-full border border-[#153E63] bg-[#07182B] px-2 py-0.5 text-[10px] text-[#91A9C1]">
                      Simulated Telemetry
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#91A9C1]">
                    {activeInfo.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#153E63]/60 pt-2 text-xs">
                    <span className="text-[#91A9C1]">{activeInfo.simulatedMetricLabel}</span>
                    <span className="font-semibold text-[#EEF6FF]">
                      {activeInfo.simulatedMetricValue}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <Link
                  to="/digital-twin"
                  className="sg-primary-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
                >
                  <span>Explore 3D Model</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#153E63]/85 bg-[#051123]/85 p-5 lg:col-span-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#EEF6FF]">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span>Health Status</span>
                </div>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-[#91A9C1]">
                  Simulated Preview
                </p>

                <div className="my-5 flex flex-col items-center">
                  <div className="relative flex h-28 w-28 items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="41"
                        fill="none"
                        stroke="#153E63"
                        strokeWidth="8"
                        strokeOpacity="0.45"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="41"
                        fill="none"
                        stroke="url(#sgHealthRing)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray="257.6"
                        strokeDashoffset="14"
                      />
                      <defs>
                        <linearGradient id="sgHealthRing" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#13AAFF" />
                          <stop offset="100%" stopColor="#34D399" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="font-display text-xl font-bold text-[#EEF6FF]">97.3%</span>
                      <span className="text-[10px] font-medium text-emerald-300">Simulated</span>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#91A9C1]">
                  <span>Bus Stability</span>
                  <span className="text-[#13AAFF]">Illustrative</span>
                </div>
                <div className="rounded-xl border border-[#153E63]/70 bg-[#020713]/75 p-2.5">
                  <svg
                    viewBox="0 0 160 54"
                    className="h-14 w-full"
                    role="img"
                    aria-label="Simulated spacecraft bus stability trend sparkline"
                  >
                    <defs>
                      <linearGradient id="sgSparkFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#13AAFF" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#13AAFF" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <line x1="0" y1="18" x2="160" y2="18" stroke="#153E63" strokeOpacity="0.4" strokeDasharray="3 3" />
                    <line x1="0" y1="36" x2="160" y2="36" stroke="#153E63" strokeOpacity="0.4" strokeDasharray="3 3" />
                    <path
                      d="M0,40 L22,34 L45,37 L68,24 L92,28 L115,17 L138,21 L160,12 L160,54 L0,54 Z"
                      fill="url(#sgSparkFill)"
                    />
                    <polyline
                      fill="none"
                      stroke="#13AAFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points="0,40 22,34 45,37 68,24 92,28 115,17 138,21 160,12"
                    />
                  </svg>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#91A9C1]">
                  <Shield className="h-3 w-3 shrink-0 text-[#13AAFF]" aria-hidden="true" />
                  <span>Demonstration values only</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
