import { type ComponentRef, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  AlertCircle,
  Crosshair,
  Globe2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Satellite,
} from 'lucide-react';
import {
  type EarthTextureSet,
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
} from '../../assets/earth/realEarthTextures';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { PropagatedSatellite } from '../../types/mission';
import type { OrbitalCatalogResponse, OrbitPredictionPoint } from '../../types/orbital';
import { isWebGLAvailable } from '../../utils/webgl';
import { DataClassificationBadge } from '../dashboard/DataClassificationBadge';

interface OrbitalEarthPanelProps {
  catalog: OrbitalCatalogResponse | null;
  satellites: PropagatedSatellite[];
  selectedSatellite: PropagatedSatellite | null;
  predictionPoints: OrbitPredictionPoint[];
  activePredictionPoint: OrbitPredictionPoint | null;
  invalidSelectionError: string | null;
  isLoading: boolean;
  error: string | null;
  onSelectSatellite: (noradId: number) => void;
  onRetry: () => void;
}

const EARTH_RADIUS = 1.56;
const EARTH_SPIN_RAD_PER_SEC = 0.015;
const SIDEREAL_DAY_MIN = 1436.07;
const FORWARD_Z = new THREE.Vector3(0, 0, 1);

let cachedSolarTexture: THREE.CanvasTexture | null = null;

function getSolarCellTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSolarTexture) return cachedSolarTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0D3678';
  ctx.fillRect(0, 0, 128, 64);

  ctx.fillStyle = '#1652B8';
  for (let x = 4; x < 124; x += 20) {
    for (let y = 4; y < 60; y += 14) {
      ctx.fillRect(x, y, 16, 11);
    }
  }

  ctx.strokeStyle = '#6BC4FF';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, 126, 62);
  ctx.strokeStyle = 'rgba(138, 212, 255, 0.55)';
  for (let x = 22; x < 120; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.lineTo(x, 62);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSolarTexture = tex;
  return tex;
}

function orbitalPointToVec3(
  sat: PropagatedSatellite,
  trueAnomalyRad: number,
  planeIndex: number
): THREE.Vector3 {
  const baseAlt = Math.max(250, sat.altitudeKm);
  const altLayer =
    baseAlt > 3000
      ? 0.54 + Math.min(0.4, (baseAlt - 3000) / 42000)
      : 0.34 + (baseAlt / 2500) * 0.22 + (planeIndex % 4) * 0.05;
  const semiVis = EARTH_RADIUS + altLayer;
  const eVis = Math.min(0.28, Math.max(0, sat.eccentricity));
  const r = (semiVis * (1 - eVis * eVis)) / (1 + eVis * Math.cos(trueAnomalyRad));

  const inc = (sat.inclinationDeg * Math.PI) / 180;
  const raan = (sat.raanDeg * Math.PI) / 180;
  const argp = (sat.argPerigeeDeg * Math.PI) / 180;
  const u = argp + trueAnomalyRad;

  const x = r * (Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(inc));
  const z = -r * (Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(inc));
  const y = r * (Math.sin(u) * Math.sin(inc));

  return new THREE.Vector3(x, y, z);
}

function buildOrbitRing(sat: PropagatedSatellite, planeIndex: number): [number, number, number][] {
  const segments = 96;
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const nu = (i / segments) * Math.PI * 2;
    const v = orbitalPointToVec3(sat, nu, planeIndex);
    pts.push([v.x, v.y, v.z]);
  }
  return pts;
}

function MiniSpacecraftMarker({
  position,
  tangent,
  isSelected,
  isDebris,
  groupRef,
  onSelect,
}: {
  position: [number, number, number];
  tangent: THREE.Vector3;
  isSelected: boolean;
  isDebris: boolean;
  groupRef?: (el: THREE.Group | null) => void;
  onSelect: () => void;
}) {
  const quaternion = useMemo(() => {
    const q = new THREE.Quaternion();
    const dir = tangent.clone().normalize();
    if (dir.lengthSq() > 0.001) {
      q.setFromUnitVectors(FORWARD_Z, dir);
    }
    return q;
  }, [tangent]);

  const solarTex = useMemo(() => getSolarCellTexture(), []);
  const scale = isSelected ? 2.15 : 1.65;
  const accentColor = isSelected ? '#7AD6FF' : isDebris ? '#FBBF24' : '#38BDF8';

  return (
    <group
      ref={groupRef}
      position={position}
      quaternion={quaternion}
      scale={[scale, scale, scale]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.145, 0.005, 8, 32]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.78} />
        </mesh>
      )}

      {isDebris ? (
        <mesh>
          <dodecahedronGeometry args={[0.042, 0]} />
          <meshStandardMaterial
            color="#92400E"
            emissive="#F59E0B"
            emissiveIntensity={isSelected ? 0.55 : 0.25}
            metalness={0.6}
            roughness={0.45}
          />
        </mesh>
      ) : (
        <>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.026, 0.03, 0.095, 16]} />
            <meshStandardMaterial
              color="#E2E8F0"
              metalness={0.82}
              roughness={0.22}
              emissive={accentColor}
              emissiveIntensity={isSelected ? 0.25 : 0.08}
            />
          </mesh>

          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0285, 0.0285, 0.028, 16]} />
            <meshStandardMaterial
              color="#D99B26"
              metalness={0.88}
              roughness={0.24}
            />
          </mesh>

          <mesh position={[0, 0, -0.056]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.022, 0.022, 12]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.28} />
          </mesh>

          <mesh position={[0, 0.036, 0.015]} rotation={[0.35, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.006, 0.012, 16]} />
            <meshStandardMaterial color="#F1F5F9" metalness={0.65} roughness={0.2} />
          </mesh>

          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0055, 0.0055, 0.34, 8]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.25} />
          </mesh>

          <mesh position={[-0.105, 0, 0]} rotation={[0.28, 0, 0]}>
            <boxGeometry args={[0.135, 0.007, 0.058]} />
            <meshStandardMaterial
              map={solarTex}
              color="#FFFFFF"
              emissive="#13AAFF"
              emissiveIntensity={isSelected ? 0.38 : 0.16}
              metalness={0.45}
              roughness={0.22}
            />
          </mesh>

          <mesh position={[0.105, 0, 0]} rotation={[0.28, 0, 0]}>
            <boxGeometry args={[0.135, 0.007, 0.058]} />
            <meshStandardMaterial
              map={solarTex}
              color="#FFFFFF"
              emissive="#13AAFF"
              emissiveIntensity={isSelected ? 0.38 : 0.16}
              metalness={0.45}
              roughness={0.22}
            />
          </mesh>

          <mesh position={[0, 0.026, -0.025]}>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshBasicMaterial color={isSelected ? '#FFFFFF' : '#38BDF8'} />
          </mesh>
        </>
      )}
    </group>
  );
}

interface CameraCommand {
  id: number;
  type: 'reset' | 'zoomIn' | 'zoomOut' | 'focus';
}

function OrbitalSceneContent({
  satellites,
  selectedSatellite,
  predictionPoints,
  activePredictionPoint,
  onSelectSatellite,
  reducedMotion,
  cameraCommand,
  controlsRef,
}: {
  satellites: PropagatedSatellite[];
  selectedSatellite: PropagatedSatellite | null;
  predictionPoints: OrbitPredictionPoint[];
  activePredictionPoint: OrbitPredictionPoint | null;
  onSelectSatellite: (noradId: number) => void;
  reducedMotion: boolean;
  cameraCommand: CameraCommand | null;
  controlsRef: RefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  const [textures, setTextures] = useState<EarthTextureSet | null>(() =>
    getLoadedRealEarthTextures()
  );
  const earthGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const satGroupRefs = useRef<Record<number, THREE.Group | null>>({});
  const timelapseSecRef = useRef(0);
  const { camera } = useThree();
  const lastCmdIdRef = useRef(0);

  useEffect(() => {
    let active = true;
    if (!textures) {
      loadRealEarthTextures()
        .then((loaded) => {
          if (active) setTextures(loaded);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [textures]);

  const atmosphereMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          glowColor: { value: new THREE.Color('#38BDF8') },
        },
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 glowColor;
          varying vec3 vNormal;
          void main() {
            float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
            gl_FragColor = vec4(glowColor, 1.0) * clamp(intensity * 1.25, 0.0, 0.9);
          }
        `,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      atmosphereMaterial.dispose();
    };
  }, [atmosphereMaterial]);

  const displayedSatellites = useMemo(() => {
    const uniquePlanes: PropagatedSatellite[] = [];
    if (selectedSatellite) uniquePlanes.push(selectedSatellite);

    for (const sat of satellites) {
      if (uniquePlanes.length >= 8) break;
      if (sat.noradId === selectedSatellite?.noradId) continue;
      const distinctIncl = uniquePlanes.every(
        (existing) =>
          Math.abs(existing.inclinationDeg - sat.inclinationDeg) > 4 ||
          Math.abs(existing.raanDeg - sat.raanDeg) > 22
      );
      if (distinctIncl) {
        uniquePlanes.push(sat);
      }
    }

    for (const sat of satellites) {
      if (uniquePlanes.length >= 8) break;
      if (!uniquePlanes.some((u) => u.noradId === sat.noradId)) {
        uniquePlanes.push(sat);
      }
    }

    return uniquePlanes;
  }, [satellites, selectedSatellite]);

  const predictionAdvanceRad = useMemo(() => {
    if (!activePredictionPoint || !selectedSatellite || predictionPoints.length < 2) {
      return 0;
    }
    const idx = predictionPoints.findIndex((p) => p.timestamp === activePredictionPoint.timestamp);
    if (idx <= 0) return 0;
    const t0 = Date.parse(predictionPoints[0].timestamp);
    const tNow = Date.parse(activePredictionPoint.timestamp);
    if (Number.isNaN(t0) || Number.isNaN(tNow) || selectedSatellite.orbitalPeriodMin <= 0) {
      return 0;
    }
    const elapsedMin = (tNow - t0) / 60000;
    return (elapsedMin / selectedSatellite.orbitalPeriodMin) * Math.PI * 2;
  }, [activePredictionPoint, predictionPoints, selectedSatellite]);

  const orbitItems = useMemo(
    () =>
      displayedSatellites.map((sat, idx) => {
        const isSelected = sat.noradId === selectedSatellite?.noradId;
        const baseNu = (sat.meanAnomalyDeg * Math.PI) / 180;
        const nu = isSelected ? baseNu + predictionAdvanceRad : baseNu;
        const posVec = orbitalPointToVec3(sat, nu, idx);
        const nextVec = orbitalPointToVec3(sat, nu + 0.08, idx);
        const tangent = nextVec.clone().sub(posVec);
        const ringPoints = buildOrbitRing(sat, idx);

        return {
          sat,
          isSelected,
          ringPoints,
          position: [posVec.x, posVec.y, posVec.z] as [number, number, number],
          tangent,
        };
      }),
    [displayedSatellites, selectedSatellite?.noradId, predictionAdvanceRad]
  );

  useEffect(() => {
    if (!cameraCommand || cameraCommand.id === lastCmdIdRef.current) return;
    lastCmdIdRef.current = cameraCommand.id;
    const controls = controlsRef.current;

    if (cameraCommand.type === 'reset') {
      camera.position.set(0, 0.85, 4.35);
      if (controls) {
        controls.target.set(0, 0, 0);
        controls.update();
      }
      return;
    }

    if (cameraCommand.type === 'zoomIn') {
      const len = camera.position.length();
      camera.position.setLength(Math.max(2.2, len * 0.8));
      controls?.update();
      return;
    }

    if (cameraCommand.type === 'zoomOut') {
      const len = camera.position.length();
      camera.position.setLength(Math.min(8.0, len * 1.22));
      controls?.update();
      return;
    }

    if (cameraCommand.type === 'focus' && selectedSatellite) {
      const liveGroup = satGroupRefs.current[selectedSatellite.noradId];
      if (liveGroup) {
        const camPos = liveGroup.position.clone().normalize().multiplyScalar(3.05);
        camera.position.copy(camPos);
        if (controls) {
          controls.target.set(0, 0, 0);
          controls.update();
        }
        return;
      }
      const targetItem = orbitItems.find((item) => item.isSelected);
      if (targetItem) {
        const vec = new THREE.Vector3(...targetItem.position);
        const camPos = vec.normalize().multiplyScalar(3.05);
        camera.position.copy(camPos);
        if (controls) {
          controls.target.set(0, 0, 0);
          controls.update();
        }
      }
    }
  }, [cameraCommand, camera, controlsRef, selectedSatellite, orbitItems]);

  useFrame((_state, delta) => {
    if (reducedMotion) return;
    const clampedDelta = Math.min(delta, 0.1);
    timelapseSecRef.current += clampedDelta;

    if (earthGroupRef.current && !activePredictionPoint) {
      earthGroupRef.current.rotation.y += clampedDelta * EARTH_SPIN_RAD_PER_SEC;
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += clampedDelta * 0.008;
    }

    for (let idx = 0; idx < orbitItems.length; idx += 1) {
      const item = orbitItems[idx];
      const satObj = satGroupRefs.current[item.sat.noradId];
      if (!satObj) continue;

      if (item.isSelected && activePredictionPoint) {
        const baseNu = (item.sat.meanAnomalyDeg * Math.PI) / 180;
        const nu = baseNu + predictionAdvanceRad;
        const pos = orbitalPointToVec3(item.sat, nu, idx);
        const nextPos = orbitalPointToVec3(item.sat, nu + 0.06, idx);
        const dir = nextPos.sub(pos).normalize();
        satObj.position.copy(pos);
        if (dir.lengthSq() > 0.001) satObj.quaternion.setFromUnitVectors(FORWARD_Z, dir);
      } else {
        const baseNu = (item.sat.meanAnomalyDeg * Math.PI) / 180;
        const periodMin = Math.max(45, item.sat.orbitalPeriodMin);
        const angularSpeed = EARTH_SPIN_RAD_PER_SEC * (SIDEREAL_DAY_MIN / periodMin);
        const nu = baseNu + timelapseSecRef.current * angularSpeed;
        const pos = orbitalPointToVec3(item.sat, nu, idx);
        const nextPos = orbitalPointToVec3(item.sat, nu + 0.06, idx);
        const dir = nextPos.sub(pos).normalize();
        satObj.position.copy(pos);
        if (dir.lengthSq() > 0.001) satObj.quaternion.setFromUnitVectors(FORWARD_Z, dir);
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.62} color="#8CC8FF" />
      <directionalLight position={[6.5, 3.8, 5.5]} intensity={2.85} color="#EEF6FF" />
      <pointLight position={[-5.5, -2.0, -4.5]} intensity={1.15} color="#13AAFF" />
      <Stars radius={45} depth={26} count={1350} factor={2.6} saturation={0} fade />

      <group ref={earthGroupRef}>
        <mesh>
          <sphereGeometry args={[EARTH_RADIUS, 48, 48]} />
          <meshStandardMaterial
            map={textures?.dayMap ?? null}
            bumpMap={textures?.bumpMap ?? null}
            bumpScale={0.03}
            roughnessMap={textures?.oceanMaskMap ?? null}
            emissiveMap={textures?.nightLightsMap ?? null}
            emissive={new THREE.Color('#ffaa55')}
            emissiveIntensity={textures?.nightLightsMap ? 0.42 : 0}
            color={textures?.dayMap ? '#ffffff' : '#0b2c59'}
            roughness={0.68}
            metalness={0.1}
          />
        </mesh>

        {textures?.cloudsMap && (
          <mesh ref={cloudsRef}>
            <sphereGeometry args={[EARTH_RADIUS + 0.025, 40, 40]} />
            <meshStandardMaterial
              map={textures.cloudsMap}
              transparent
              opacity={0.34}
              depthWrite={false}
            />
          </mesh>
        )}

        <mesh material={atmosphereMaterial}>
          <sphereGeometry args={[EARTH_RADIUS + 0.14, 40, 40]} />
        </mesh>
      </group>

      {orbitItems.map(({ sat, isSelected, ringPoints, position, tangent }) => {
        const isDebris = sat.category === 'Debris' || sat.objectType === 'DEBRIS';

        return (
          <group key={sat.noradId}>
            <Line
              points={ringPoints}
              color={isSelected ? '#7AD6FF' : isDebris ? '#F59E0B' : '#13AAFF'}
              lineWidth={isSelected ? 1.85 : 1.05}
              dashed
              dashSize={isSelected ? 0.14 : 0.09}
              gapSize={isSelected ? 0.08 : 0.09}
              transparent
              opacity={isSelected ? 0.96 : 0.46}
            />

            {isSelected && (
              <Line
                points={ringPoints}
                color="#38BDF8"
                lineWidth={0.9}
                transparent
                opacity={0.28}
              />
            )}

            <MiniSpacecraftMarker
              groupRef={(el) => {
                satGroupRefs.current[sat.noradId] = el;
              }}
              position={position}
              tangent={tangent}
              isSelected={isSelected}
              isDebris={isDebris}
              onSelect={() => onSelectSatellite(sat.noradId)}
            />
          </group>
        );
      })}

      <OrbitControls
        ref={controlsRef as RefObject<ComponentRef<typeof OrbitControls>>}
        enablePan={false}
        enableZoom
        minDistance={2.2}
        maxDistance={8.0}
        rotateSpeed={0.55}
        zoomSpeed={0.75}
      />
    </>
  );
}

export function OrbitalEarthPanel({
  catalog,
  satellites,
  selectedSatellite,
  predictionPoints,
  activePredictionPoint,
  invalidSelectionError,
  isLoading,
  error,
  onSelectSatellite,
  onRetry,
}: OrbitalEarthPanelProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [webglReady] = useState(() => isWebGLAvailable());
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  useEffect(() => {
    const handleFs = () => {
      setIsFullscreen(document.fullscreenElement === panelRef.current);
    };
    document.addEventListener('fullscreenchange', handleFs);
    return () => document.removeEventListener('fullscreenchange', handleFs);
  }, []);

  const issueCameraCommand = (type: CameraCommand['type']) => {
    setCameraCommand({ id: Date.now() + Math.random(), type });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && panelRef.current) {
        await panelRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen(false);
    }
  };

  const displayAlt = activePredictionPoint?.altKm ?? selectedSatellite?.altitudeKm;
  const diag = catalog?.diagnostics;
  const isStaleFallback = diag?.cacheState === 'stale_fallback';

  return (
    <section
      ref={panelRef}
      aria-label="Interactive 3D Orbital Visualization"
      className="sg-glass-panel relative flex min-h-[385px] flex-col justify-between overflow-hidden rounded-2xl p-3.5 sm:min-h-[415px]"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#153E63] bg-[#061326]/90 px-2.5 py-1 text-[11px] font-medium text-[#EEF6FF]">
            <span
              className={`h-2 w-2 rounded-full ${
                catalog?.status === 'ok'
                  ? isStaleFallback
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                  : 'bg-rose-400'
              }`}
            />
            SGP4 Orbital View
          </span>
          <DataClassificationBadge
            classification={catalog?.classification ?? 'UNAVAILABLE_DATA'}
            compact
          />
          {diag && (
            <span className="rounded-full border border-[#153E63] bg-[#061326]/90 px-2 py-0.5 font-mono text-[10px] text-[#7AD6FF]">
              Propagated: {diag.propagatedSuccessCount} ok
              {diag.propagatedFailureCount > 0 ? ` / ${diag.propagatedFailureCount} failed` : ''}
            </span>
          )}
          {selectedSatellite?.isStale && (
            <span className="rounded-full border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              Stale TLE Epoch (&gt;7d)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit 3D viewport fullscreen' : 'Enter 3D viewport fullscreen'}
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen 3D View'}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#153E63] bg-[#061326]/90 px-2.5 text-xs text-[#91A9C1] transition hover:border-[#13AAFF] hover:text-[#EEF6FF]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
        </button>
      </div>

      <div className="relative my-2 flex-1 min-h-[310px] overflow-hidden rounded-xl border border-[#153E63]/55 bg-[#020713]/95">
        {isLoading && satellites.length === 0 ? (
          <div className="flex h-full min-h-[310px] flex-col items-center justify-center gap-2 text-xs text-[#91A9C1]">
            <RefreshCw className="h-6 w-6 animate-spin text-[#13AAFF]" aria-hidden="true" />
            <span>Loading orbital catalog and propagating SGP4 orbits...</span>
          </div>
        ) : webglReady ? (
          <div className="h-[320px] w-full sm:h-[355px]">
            <Canvas
              dpr={[1, 1.5]}
              camera={{ position: [0, 0.85, 4.35], fov: 42 }}
              gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener(
                  'webglcontextlost',
                  (e) => e.preventDefault(),
                  false
                );
              }}
            >
              <OrbitalSceneContent
                satellites={satellites}
                selectedSatellite={selectedSatellite}
                predictionPoints={predictionPoints}
                activePredictionPoint={activePredictionPoint}
                onSelectSatellite={onSelectSatellite}
                reducedMotion={reducedMotion}
                cameraCommand={cameraCommand}
                controlsRef={controlsRef}
              />
            </Canvas>
          </div>
        ) : (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#91A9C1]">
            <Globe2 className="h-8 w-8 text-[#13AAFF]" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">WebGL Context Unavailable</p>
            <p>Use the 2D Orbital Tracks map or Satellite Tracking table below.</p>
          </div>
        )}

        <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => issueCameraCommand('focus')}
            disabled={!selectedSatellite}
            title="Focus camera on selected satellite"
            aria-label="Focus camera on selected satellite"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/90 bg-[#061326]/90 text-[#EEF6FF] backdrop-blur-md transition hover:border-[#13AAFF] hover:text-[#7AD6FF] disabled:opacity-40"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand('zoomIn')}
            title="Zoom in"
            aria-label="Zoom in 3D Earth"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/90 bg-[#061326]/90 text-[#EEF6FF] backdrop-blur-md transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand('zoomOut')}
            title="Zoom out"
            aria-label="Zoom out 3D Earth"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/90 bg-[#061326]/90 text-[#EEF6FF] backdrop-blur-md transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand('reset')}
            title="Reset camera view"
            aria-label="Reset camera view"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#153E63]/90 bg-[#061326]/90 text-[#EEF6FF] backdrop-blur-md transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
          >
            <Globe2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {(error || catalog?.status === 'unavailable' || isStaleFallback || invalidSelectionError) && (
          <div
            className={`absolute right-3 top-3 z-20 flex max-w-xs items-center gap-2 rounded-xl border px-3 py-2 text-[11px] shadow-xl ${
              isStaleFallback && !invalidSelectionError && !error
                ? 'border-amber-400/45 bg-[#07182B]/95 text-amber-200'
                : 'border-rose-400/45 bg-[#07182B]/95 text-rose-200'
            }`}
          >
            <AlertCircle
              className={`h-4 w-4 shrink-0 ${
                isStaleFallback && !invalidSelectionError && !error
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
              aria-hidden="true"
            />
            <span className="flex-1">
              {invalidSelectionError ||
                error ||
                catalog?.error ||
                'Orbital feed unavailable.'}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md border border-current/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-white/10"
            >
              Retry
            </button>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-end justify-between gap-2">
          {selectedSatellite ? (
            <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-[#153E63]/85 bg-[#040E1F]/88 px-3.5 py-2.5 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#153E63] bg-[#07182B] text-[#13AAFF]">
                <Satellite className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-[#EEF6FF]">
                    {selectedSatellite.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                      selectedSatellite.objectType === 'DEBRIS'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selectedSatellite.objectType === 'DEBRIS'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                    />
                    {selectedSatellite.objectType}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[#91A9C1]">
                  Alt:{' '}
                  <span className="text-[#EEF6FF]">
                    {typeof displayAlt === 'number' ? displayAlt.toFixed(1) : '--'} km
                  </span>{' '}
                  | Incl:{' '}
                  <span className="text-[#EEF6FF]">
                    {selectedSatellite.inclinationDeg.toFixed(2)}°
                  </span>{' '}
                  | Period:{' '}
                  <span className="text-[#EEF6FF]">
                    {selectedSatellite.orbitalPeriodMin.toFixed(1)} min
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto rounded-xl border border-[#153E63]/80 bg-[#040E1F]/88 px-3.5 py-2 text-xs text-[#91A9C1]">
              {satellites.length === 0 && !isLoading
                ? 'No satellites match current filters.'
                : 'Select a satellite node on the globe or in Satellite Tracking.'}
            </div>
          )}

          <span className="hidden rounded-lg border border-[#153E63]/70 bg-[#040E1F]/85 px-2.5 py-1 text-[10px] text-[#7AD6FF] sm:inline-block">
            Keplerian timelapse (proportional SGP4 periods) — not live GPS telemetry
          </span>
        </div>
      </div>
    </section>
  );
}
