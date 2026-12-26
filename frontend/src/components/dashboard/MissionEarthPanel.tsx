import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line, OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { AlertCircle, ArrowRight, Globe2, RefreshCw } from 'lucide-react';
import {
  type EarthTextureSet,
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
} from '../../assets/earth/realEarthTextures';
import { isWebGLAvailable } from '../../utils/webgl';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { OrbitalFeedResponse, PropagatedSatellite } from '../../types/mission';
import { DataClassificationBadge } from './DataClassificationBadge';

interface MissionEarthPanelProps {
  orbitalFeed: OrbitalFeedResponse | null;
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

const EARTH_RADIUS = 1.65;

function latLonAltToVec3(latDeg: number, lonDeg: number, altKm: number): [number, number, number] {
  const r = EARTH_RADIUS + Math.min(0.58, Math.max(0.2, altKm / 3400));
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  return [
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  ];
}

function DashboardEarthScene({
  satellites,
  selectedNoradId,
  onSelectSatellite,
  reducedMotion,
}: {
  satellites: PropagatedSatellite[];
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
  reducedMotion: boolean;
}) {
  const [textures, setTextures] = useState<EarthTextureSet | null>(() =>
    getLoadedRealEarthTextures()
  );
  const earthGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);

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
          glowColor: { value: new THREE.Color('#28B4FF') },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vPositionNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vPositionNormal = normalize((modelViewMatrix * vec4(position, 1.0)).xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 glowColor;
          varying vec3 vNormal;
          varying vec3 vPositionNormal;
          void main() {
            float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
            gl_FragColor = vec4(glowColor, 1.0) * clamp(intensity * 1.1, 0.0, 0.82);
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

  useFrame((_state, delta) => {
    if (reducedMotion) return;
    if (earthGroupRef.current) {
      earthGroupRef.current.rotation.y += delta * 0.045;
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.015;
    }
  });

  const orbitLines = useMemo(
    () =>
      satellites.map((sat) => {
        const isSelected = sat.noradId === selectedNoradId;
        const rawPoints = sat.trajectory.map((pt) =>
          latLonAltToVec3(pt.lat, pt.lon, pt.altKm)
        );
        if (rawPoints.length > 1) {
          rawPoints.push(rawPoints[0]);
        }
        return {
          sat,
          isSelected,
          position: latLonAltToVec3(sat.latitudeDeg, sat.longitudeDeg, sat.altitudeKm),
          points: rawPoints,
        };
      }),
    [satellites, selectedNoradId]
  );

  return (
    <>
      <ambientLight intensity={0.42} color="#6ea8ff" />
      <directionalLight position={[6, 3.5, 5]} intensity={2.6} color="#EEF6FF" />
      <pointLight position={[-6, -2, -4]} intensity={0.9} color="#13AAFF" />
      <Stars radius={40} depth={25} count={1100} factor={2.5} saturation={0} fade />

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
            emissiveIntensity={textures?.nightLightsMap ? 0.45 : 0}
            color={textures?.dayMap ? '#ffffff' : '#0b2c59'}
            roughness={0.72}
            metalness={0.12}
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

        {orbitLines.map(({ sat, isSelected, position, points }) => (
          <group key={sat.noradId}>
            {points.length >= 2 && (
              <Line
                points={points}
                color={isSelected ? '#38BDF8' : '#155E99'}
                lineWidth={isSelected ? 1.8 : 0.9}
                transparent
                opacity={isSelected ? 0.92 : 0.36}
              />
            )}
            <mesh
              position={position}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSatellite(sat.noradId);
              }}
            >
              <sphereGeometry args={[isSelected ? 0.056 : 0.038, 14, 14]} />
              <meshStandardMaterial
                color={isSelected ? '#EEF6FF' : '#13AAFF'}
                emissive={isSelected ? '#38BDF8' : '#0755DB'}
                emissiveIntensity={isSelected ? 2.4 : 1.1}
              />
            </mesh>
          </group>
        ))}
      </group>

      <OrbitControls
        enablePan={false}
        enableZoom
        minDistance={2.8}
        maxDistance={7.2}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
      />
    </>
  );
}

export function MissionEarthPanel({
  orbitalFeed,
  selectedNoradId,
  onSelectSatellite,
  isLoading,
  error,
  onRetry,
}: MissionEarthPanelProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [webglReady] = useState(() => isWebGLAvailable());
  const satellites = orbitalFeed?.satellites ?? [];
  const selectedSat =
    satellites.find((s) => s.noradId === selectedNoradId) ?? satellites[0] ?? null;

  return (
    <section
      aria-label="Mission Overview 3D Earth"
      className="sg-glass-panel relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#13AAFF] shadow-[0_0_10px_#13AAFF]" />
          <h2 className="font-display text-sm font-semibold text-[#EEF6FF] sm:text-base">
            Mission Overview
          </h2>
          {orbitalFeed && (
            <DataClassificationBadge classification={orbitalFeed.classification} compact />
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#91A9C1]">
          <span>
            {orbitalFeed?.status === 'ok'
              ? 'Source: CelesTrak TLE (SGP4)'
              : 'Orbital Catalog Status'}
          </span>
          <Link
            to="/orbital-intelligence"
            className="inline-flex items-center gap-1 rounded-full border border-[#153E63] bg-[#061326]/90 px-3 py-1 text-xs font-medium text-[#EEF6FF] transition hover:border-[#13AAFF] hover:text-[#7AD6FF]"
          >
            <span>View 3D Earth</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#13AAFF]" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="relative my-2 flex-1 min-h-[235px] overflow-hidden rounded-xl border border-[#153E63]/55 bg-[#020713]/95">
        {isLoading && satellites.length === 0 ? (
          <div className="flex h-[245px] flex-col items-center justify-center gap-2 text-xs text-[#91A9C1]">
            <RefreshCw className="h-6 w-6 animate-spin text-[#13AAFF]" aria-hidden="true" />
            <span>Fetching CelesTrak orbital elements &amp; running SGP4 propagation...</span>
          </div>
        ) : webglReady ? (
          <div className="h-[250px] w-full sm:h-[270px]">
            <Canvas
              dpr={[1, 1.5]}
              camera={{ position: [0, 0.7, 4.45], fov: 40 }}
              gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener(
                  'webglcontextlost',
                  (e) => e.preventDefault(),
                  false
                );
              }}
            >
              <DashboardEarthScene
                satellites={satellites}
                selectedNoradId={selectedSat?.noradId ?? null}
                onSelectSatellite={onSelectSatellite}
                reducedMotion={reducedMotion}
              />
            </Canvas>
          </div>
        ) : (
          <div className="flex h-[245px] flex-col items-center justify-center gap-2 p-4 text-center text-xs text-[#91A9C1]">
            <Globe2 className="h-8 w-8 text-[#13AAFF]" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">WebGL Unavailable in Browser</p>
            <p>Interactive 3D Earth requires WebGL hardware acceleration.</p>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3.5 sm:flex-row sm:items-end">
          <div className="pointer-events-auto max-w-[270px] space-y-1.5 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 p-3 backdrop-blur-md">
            <p className="font-display text-base font-bold text-[#EEF6FF]">
              {selectedSat ? selectedSat.name : 'Earth in Focus'}
            </p>
            <p className="text-[11px] leading-snug text-[#91A9C1]">
              {selectedSat
                ? `NORAD ${selectedSat.noradId} · Lat ${selectedSat.latitudeDeg.toFixed(1)}°, Lon ${selectedSat.longitudeDeg.toFixed(1)}°`
                : 'Drag to rotate or scroll to zoom. Click any satellite node.'}
            </p>
            <p className="text-[10px] text-[#7AD6FF]/90">
              Propagated via SGP4 from published CelesTrak TLEs — not live GPS telemetry.
            </p>
          </div>

          <div className="pointer-events-auto mt-2 flex flex-col gap-2 sm:mt-0 sm:w-48">
            <div className="rounded-xl border border-[#153E63]/80 bg-[#061326]/85 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] text-[#91A9C1]">
                <span>Propagated Satellites</span>
                <DataClassificationBadge
                  classification={orbitalFeed?.status === 'ok' ? 'DERIVED_DATA' : 'UNAVAILABLE_DATA'}
                  compact
                />
              </div>
              <p className="mt-1 font-display text-lg font-bold text-[#EEF6FF]">
                {orbitalFeed?.status === 'ok' ? `${satellites.length} Cataloged` : 'Unavailable'}
              </p>
            </div>

            <div className="rounded-xl border border-[#153E63]/80 bg-[#061326]/85 px-3 py-2 backdrop-blur-md">
              <p className="text-[11px] text-[#91A9C1]">Selected Orbit (SGP4)</p>
              {selectedSat ? (
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#EEF6FF]">
                    {selectedSat.altitudeKm.toFixed(1)} km
                  </span>
                  <span className="font-mono text-[11px] text-[#7AD6FF]">
                    {selectedSat.orbitalPeriodMin.toFixed(1)} min · {selectedSat.inclinationDeg.toFixed(1)}°
                  </span>
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-[#91A9C1]">No active catalog entry</p>
              )}
            </div>
          </div>
        </div>

        {(error || orbitalFeed?.status === 'unavailable') && (
          <div className="absolute right-3 top-3 z-20 flex max-w-xs items-center gap-2 rounded-xl border border-rose-400/40 bg-[#07182B]/95 px-3 py-2 text-[11px] text-rose-200 shadow-lg">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span className="flex-1">
              {error || orbitalFeed?.error || 'CelesTrak TLE catalog currently unreachable.'}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md border border-rose-400/45 px-2 py-0.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#91A9C1]">
        <span>
          {orbitalFeed?.note ||
            'Drag globe to inspect orbital planes · Click satellite nodes to switch focus'}
        </span>
        {orbitalFeed?.fetchedAt && (
          <span className="font-mono text-[10px] text-[#7AD6FF]">
            Epoch Sync: {orbitalFeed.fetchedAt.slice(0, 19).replace('T', ' ')} UTC
          </span>
        )}
      </div>
    </section>
  );
}
