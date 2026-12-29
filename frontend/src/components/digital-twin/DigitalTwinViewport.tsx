import {
  type ComponentRef,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Edges,
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  Stars,
} from '@react-three/drei';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  Box,
  Camera,
  Download,
  Focus,
  Grid,
  Maximize2,
  Minimize2,
  MousePointer2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createProceduralEarthTextures } from '../../assets/earth/proceduralEarthTextures';
import {
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
  type EarthTextureSet,
} from '../../assets/earth/realEarthTextures';
import type {
  CameraPresetKey,
  ComponentHealthDetail,
  HealthState,
  SpacecraftModelSummary,
  StudioOperatingMode,
  SubsystemCategory,
  TwinMeshKey,
} from '../../types/digitalTwin';
import { isWebGLAvailable } from '../../utils/webgl';

interface DigitalTwinViewportProps {
  model: SpacecraftModelSummary;
  components: ComponentHealthDetail[];
  selectedComponentId: string | null;
  activeSubsystem: SubsystemCategory | null;
  hiddenIds: string[];
  isolatedId: string | null;
  operatingMode: StudioOperatingMode;
  explodeFactor: number;
  showLabels: boolean;
  highlightAnomalies: boolean;
  resetSignal: number;
  onSelectComponent: (id: string | null) => void;
  onChangeMode: (mode: StudioOperatingMode) => void;
  onResetWorkspace: () => void;
}

const CAMERA_PRESETS: Record<CameraPresetKey, { label: string; pos: [number, number, number] }> = {
  reset: { label: 'Reset', pos: [4.3, 2.0, 4.9] },
  fit: { label: 'Fit', pos: [5.2, 2.4, 5.5] },
  front: { label: 'Front', pos: [6.2, 0.3, 0.05] },
  side: { label: 'Side', pos: [0.05, 0.3, 6.2] },
  top: { label: 'Top', pos: [0.05, 6.4, 0.15] },
  bottom: { label: 'Bottom', pos: [0.05, -6.4, 0.15] },
  isometric: { label: 'Isometric', pos: [4.4, 3.2, 4.4] },
};

const EXPLODE_VECTORS: Record<TwinMeshKey, [number, number, number]> = {
  bus: [0, 0, 0],
  pdu: [0.25, -0.95, -0.35],
  'solar-port': [0, 0, -1.65],
  'solar-stbd': [0, 0, 1.65],
  'battery-pack': [-0.35, -0.95, 0.45],
  'comms-transponder': [-0.3, 0.85, 0.65],
  'hga-dish': [0.55, 0.55, 1.15],
  'lga-omni': [-0.15, 1.15, -0.1],
  tcs: [-0.25, 0, -1.1],
  'adcs-wheels': [1.05, -0.15, 0.2],
  obc: [0.25, 1.05, -0.2],
  'sensors-suite': [1.2, 0.45, 0.55],
  propulsion: [-1.35, 0, 0],
};

let cachedSolarTex: THREE.CanvasTexture | null = null;
let cachedFoilBump: THREE.CanvasTexture | null = null;

function getSolarCellTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSolarTex) return cachedSolarTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#06193E';
  ctx.fillRect(0, 0, 512, 256);

  const cols = 10;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 256 / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = c * cw;
      const y = r * ch;
      const grad = ctx.createLinearGradient(x, y, x + cw, y + ch);
      grad.addColorStop(0, '#0D4397');
      grad.addColorStop(0.5, '#1B6AE0');
      grad.addColorStop(1, '#082A60');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);

      ctx.strokeStyle = 'rgba(205, 236, 255, 0.4)';
      ctx.lineWidth = 1;
      for (let line = 1; line <= 3; line += 1) {
        const ly = y + (ch / 4) * line;
        ctx.beginPath();
        ctx.moveTo(x + 3, ly);
        ctx.lineTo(x + cw - 3, ly);
        ctx.stroke();
      }
    }
  }

  ctx.strokeStyle = '#9BB8D6';
  ctx.lineWidth = 2.5;
  for (let c = 0; c <= cols; c += 1) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, 256);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r += 1) {
    ctx.beginPath();
    ctx.moveTo(0, r * ch);
    ctx.lineTo(512, r * ch);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedSolarTex = tex;
  return tex;
}

function getKaptonBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedFoilBump) return cachedFoilBump;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const idx = (y * 128 + x) * 4;
      const crinkle =
        Math.sin(x * 0.35 + Math.cos(y * 0.25) * 2.1) *
        Math.cos(y * 0.35 + Math.sin(x * 0.27) * 2.0);
      const val = Math.round(128 + crinkle * 95);
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedFoilBump = tex;
  return tex;
}

function getThrusterBellGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i += 1) {
    const t = i / 12;
    const r = 0.08 + Math.pow(t, 0.72) * 0.17;
    const y = -t * 0.34;
    points.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(points, 24);
}

function getHighlightTone(
  isSelected: boolean,
  isHovered: boolean,
  isSubHighlighted: boolean,
  healthState: HealthState,
  highlightAnomalies: boolean
): { color: string; intensity: number } {
  if (isSelected) return { color: '#13AAFF', intensity: 0.45 };
  if (isHovered) return { color: '#38BDF8', intensity: 0.28 };
  if (isSubHighlighted) return { color: '#38BDF8', intensity: 0.35 };
  if (highlightAnomalies && healthState === 'Critical') {
    return { color: '#F43F5E', intensity: 0.72 };
  }
  if (highlightAnomalies && healthState === 'Warning') {
    return { color: '#F59E0B', intensity: 0.55 };
  }
  return { color: '#000000', intensity: 0 };
}

function OrbitalEarthHorizon({
  reducedMotion,
  onClearSelection,
}: {
  reducedMotion: boolean;
  onClearSelection: () => void;
}) {
  const earthRef = useRef<THREE.Mesh>(null);
  const procedural = useMemo(() => createProceduralEarthTextures(), []);
  const [realSet, setRealSet] = useState<EarthTextureSet | null>(() =>
    getLoadedRealEarthTextures()
  );

  useEffect(() => {
    let active = true;
    if (!realSet) {
      loadRealEarthTextures()
        .then((set) => {
          if (active) setRealSet(set);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [realSet]);

  useEffect(() => {
    return () => {
      procedural.dispose();
    };
  }, [procedural]);

  useFrame((_, delta) => {
    if (!reducedMotion && earthRef.current) {
      earthRef.current.rotation.y += delta * 0.012;
    }
  });

  const dayMap = realSet?.dayMap ?? procedural.dayMap;
  const cloudsMap = realSet?.cloudsMap ?? procedural.cloudsMap;

  return (
    <group
      position={[-1.4, -14.2, -5.2]}
      onClick={() => onClearSelection()}
    >
      <mesh ref={earthRef}>
        <sphereGeometry args={[12.5, 48, 48]} />
        <meshStandardMaterial
          map={dayMap}
          roughness={0.85}
          metalness={0.05}
        />
      </mesh>
      <mesh scale={1.006}>
        <sphereGeometry args={[12.5, 48, 48]} />
        <meshStandardMaterial
          map={cloudsMap}
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </mesh>
      <mesh scale={1.028}>
        <sphereGeometry args={[12.5, 48, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          vertexShader={`
            varying vec3 vNormal;
            void main() {
              vNormal = normalize(normalMatrix * normal);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec3 vNormal;
            void main() {
              float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.8);
              gl_FragColor = vec4(0.14, 0.65, 1.0, 1.0) * intensity * 1.15;
            }
          `}
        />
      </mesh>
    </group>
  );
}

function SpacecraftStudioScene({
  modelAssetUrl,
  components,
  selectedComponentId,
  activeSubsystem,
  hiddenIds,
  isolatedId,
  operatingMode,
  explodeFactor,
  showLabels,
  highlightAnomalies,
  autoRotate,
  dragMode,
  cameraCmd,
  zoomCmd,
  reducedMotion,
  spacecraftRootRef,
  controlsRef,
  onSelectComponent,
}: {
  modelAssetUrl: string | null;
  components: ComponentHealthDetail[];
  selectedComponentId: string | null;
  activeSubsystem: SubsystemCategory | null;
  hiddenIds: string[];
  isolatedId: string | null;
  operatingMode: StudioOperatingMode;
  explodeFactor: number;
  showLabels: boolean;
  highlightAnomalies: boolean;
  autoRotate: boolean;
  dragMode: 'rotate' | 'pan';
  cameraCmd: { id: number; pos: [number, number, number] } | null;
  zoomCmd: { id: number; delta: number } | null;
  reducedMotion: boolean;
  spacecraftRootRef: RefObject<THREE.Group | null>;
  controlsRef: RefObject<ComponentRef<typeof OrbitControls> | null>;
  onSelectComponent: (id: string | null) => void;
}) {
  const { camera } = useThree();
  const lastCamIdRef = useRef(0);
  const lastZoomIdRef = useRef(0);
  const partRefs = useRef<Record<string, THREE.Group | null>>({});
  const solarTex = useMemo(() => getSolarCellTexture(), []);
  const foilBump = useMemo(() => getKaptonBumpTexture(), []);
  const thrusterGeom = useMemo(() => getThrusterBellGeometry(), []);
  const [loadedGltfScene, setLoadedGltfScene] = useState<THREE.Group | null>(null);
  const [hoveredComponentId, setHoveredComponentId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useEffect(() => {
    if (!modelAssetUrl) {
      setLoadedGltfScene(null);
      return;
    }
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      modelAssetUrl,
      (gltf) => {
        if (!cancelled) setLoadedGltfScene(gltf.scene);
      },
      undefined,
      () => {
        if (!cancelled) setLoadedGltfScene(null);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [modelAssetUrl]);

  useEffect(() => {
    if (!cameraCmd || cameraCmd.id === lastCamIdRef.current) return;
    lastCamIdRef.current = cameraCmd.id;
    camera.position.set(...cameraCmd.pos);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [cameraCmd, camera, controlsRef]);

  useEffect(() => {
    if (!zoomCmd || zoomCmd.id === lastZoomIdRef.current) return;
    lastZoomIdRef.current = zoomCmd.id;
    const target = controlsRef.current?.target ?? new THREE.Vector3(0, 0, 0);
    const offset = camera.position.clone().sub(target);
    const nextDist = THREE.MathUtils.clamp(offset.length() + zoomCmd.delta, 2.0, 12.5);
    offset.setLength(nextDist);
    camera.position.copy(target).add(offset);
    controlsRef.current?.update();
  }, [zoomCmd, camera, controlsRef]);

  const effectiveExplode =
    operatingMode === 'exploded' ? Math.max(0.7, explodeFactor) : explodeFactor;

  useFrame((_, delta) => {
    const dt = reducedMotion ? 1 : Math.min(delta, 0.05) * 7.5;
    for (const comp of components) {
      const grp = partRefs.current[comp.id];
      if (!grp) continue;
      const vec = EXPLODE_VECTORS[comp.meshKey] ?? [0, 0, 0];
      const tx = vec[0] * effectiveExplode;
      const ty = vec[1] * effectiveExplode;
      const tz = vec[2] * effectiveExplode;
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, tx, Math.min(1, dt));
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, ty, Math.min(1, dt));
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, tz, Math.min(1, dt));
    }
  });

  const compMap = useMemo(() => {
    const m = new Map<TwinMeshKey, ComponentHealthDetail>();
    for (const c of components) m.set(c.meshKey, c);
    return m;
  }, [components]);

  const wireframe = operatingMode === 'wireframe';

  const isVisible = (comp?: ComponentHealthDetail) => {
    if (!comp) return false;
    if (hiddenIds.includes(comp.id)) return false;
    if (isolatedId && isolatedId !== comp.id) return false;
    return true;
  };

  const getVisualState = (comp: ComponentHealthDetail) => {
    const isSelected = comp.id === selectedComponentId;
    const isHovered = comp.id === hoveredComponentId;
    const inActiveSub =
      operatingMode === 'subsystem' && activeSubsystem === comp.subsystem;
    const dimmed =
      operatingMode === 'subsystem' &&
      activeSubsystem !== null &&
      activeSubsystem !== comp.subsystem;
    const hl = getHighlightTone(
      isSelected,
      isHovered,
      inActiveSub && !isSelected,
      comp.healthState,
      highlightAnomalies
    );
    return { isSelected, isHovered, dimmed, hl };
  };

  const getPartHandlers = (id: string) => ({
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onSelectComponent(id);
    },
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHoveredComponentId(id);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHoveredComponentId((prev) => (prev === id ? null : prev));
      document.body.style.cursor = 'auto';
    },
  });

  const renderLabel = (comp: ComponentHealthDetail, pos: [number, number, number]) => {
    const isHovered = comp.id === hoveredComponentId;
    const isSel = comp.id === selectedComponentId;
    if (!showLabels && !isHovered) return null;
    if (!isVisible(comp)) return null;
    return (
      <Html
        position={pos}
        center
        distanceFactor={8.2}
        zIndexRange={[10, 0]}
        className="pointer-events-none"
      >
        <div
          className={`pointer-events-none whitespace-nowrap rounded-lg border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-md transition ${
            isHovered || isSel
              ? 'border-[#38BDF8] bg-[#04152D]/92 text-[#EEF6FF] shadow-[0_0_14px_rgba(19,170,255,0.5)]'
              : 'border-[#153E63] bg-[#040E1F]/85 text-[#91A9C1]'
          }`}
        >
          {comp.name}
        </div>
      </Html>
    );
  };

  const busComp = compMap.get('bus');
  const pduComp = compMap.get('pdu');
  const portSolar = compMap.get('solar-port');
  const stbdSolar = compMap.get('solar-stbd');
  const batteryComp = compMap.get('battery-pack');
  const transponderComp = compMap.get('comms-transponder');
  const dishComp = compMap.get('hga-dish');
  const lgaComp = compMap.get('lga-omni');
  const tcsComp = compMap.get('tcs');
  const adcsComp = compMap.get('adcs-wheels');
  const obcComp = compMap.get('obc');
  const sensorsComp = compMap.get('sensors-suite');
  const propComp = compMap.get('propulsion');

  if (loadedGltfScene) {
    return (
      <>
        <ambientLight intensity={0.5} color="#8CC8FF" />
        <directionalLight position={[6, 5, 5]} intensity={2.7} castShadow />
        <Stars radius={55} depth={26} count={1200} factor={2.1} saturation={0} fade />
        <OrbitalEarthHorizon
          reducedMotion={reducedMotion}
          onClearSelection={() => onSelectComponent(null)}
        />
        <group ref={spacecraftRootRef as RefObject<THREE.Group>}>
          <primitive object={loadedGltfScene} />
        </group>
        <OrbitControls
          ref={controlsRef as RefObject<ComponentRef<typeof OrbitControls>>}
          enableDamping
          dampingFactor={0.08}
          autoRotate={autoRotate && !reducedMotion}
          autoRotateSpeed={0.9}
          minDistance={2.0}
          maxDistance={12.5}
        />
      </>
    );
  }

  return (
    <>
      <ambientLight intensity={0.48} color="#8CC8FF" />
      <directionalLight
        position={[6.5, 5.2, 5.0]}
        intensity={3.0}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-5.5, -2.5, -4.5]} intensity={1.35} color="#13AAFF" />

      <Environment resolution={128}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#FFFFFF"
          position={[5, 4, 5]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[6, 4, 1]}
        />
        <Lightformer
          form="ring"
          intensity={1.3}
          color="#13AAFF"
          position={[-5, -3, -4]}
          rotation={[0, Math.PI / 4, 0]}
          scale={5}
        />
      </Environment>

      <Stars radius={58} depth={28} count={1300} factor={2.1} saturation={0} fade />

      <OrbitalEarthHorizon
        reducedMotion={reducedMotion}
        onClearSelection={() => onSelectComponent(null)}
      />

      <group ref={spacecraftRootRef as RefObject<THREE.Group>} rotation={[0.14, -0.32, 0.08]}>
        {busComp && isVisible(busComp) && (
          <group
            name={busComp.id}
            ref={(el) => {
              partRefs.current[busComp.id] = el;
            }}
            {...getPartHandlers(busComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(busComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[1.38, 1.08, 1.06]} />
                    <meshStandardMaterial
                      color="#D49B35"
                      bumpMap={foilBump}
                      bumpScale={0.025}
                      metalness={0.88}
                      roughness={0.22}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && (
                      <Edges threshold={12} color="#38BDF8" />
                    )}
                  </mesh>
                  {[-0.68, 0.68].map((xPos) => (
                    <mesh key={xPos} castShadow position={[xPos, 0, 0]}>
                      <boxGeometry args={[0.07, 1.14, 1.12]} />
                      <meshStandardMaterial
                        color="#647B96"
                        metalness={0.9}
                        roughness={0.24}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
                    </mesh>
                  ))}
                  {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang) => (
                    <mesh
                      key={ang}
                      rotation={[0, 0, Math.PI / 2]}
                      position={[0, Math.cos(ang) * 0.54, Math.sin(ang) * 0.54]}
                    >
                      <cylinderGeometry args={[0.024, 0.024, 1.42, 8]} />
                      <meshStandardMaterial
                        color="#94A3B8"
                        metalness={0.9}
                        roughness={0.22}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
                    </mesh>
                  ))}
                  {renderLabel(busComp, [0, 0.85, 0.52])}
                </>
              );
            })()}
          </group>
        )}

        {tcsComp && isVisible(tcsComp) && (
          <group
            name={tcsComp.id}
            ref={(el) => {
              partRefs.current[tcsComp.id] = el;
            }}
            {...getPartHandlers(tcsComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(tcsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <>
                  <mesh castShadow position={[0, 0, -0.59]}>
                    <boxGeometry args={[1.05, 0.72, 0.06]} />
                    <meshStandardMaterial
                      color="#E5EFF9"
                      metalness={0.8}
                      roughness={0.18}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                  </mesh>
                  {[-0.3, 0, 0.3].map((lx) => (
                    <mesh key={lx} position={[lx, 0, -0.635]}>
                      <boxGeometry args={[0.16, 0.56, 0.025]} />
                      <meshStandardMaterial
                        color="#94A3B8"
                        metalness={0.86}
                        roughness={0.22}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
                    </mesh>
                  ))}
                  {renderLabel(tcsComp, [-0.15, -0.45, -0.68])}
                </>
              );
            })()}
          </group>
        )}

        {obcComp && isVisible(obcComp) && (
          <group
            name={obcComp.id}
            ref={(el) => {
              partRefs.current[obcComp.id] = el;
            }}
            {...getPartHandlers(obcComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(obcComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.15, 0.62, -0.05]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.58, 0.16, 0.44]} />
                    <meshStandardMaterial
                      color="#1E3A5F"
                      metalness={0.82}
                      roughness={0.26}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                  </mesh>
                  {[-0.18, -0.06, 0.06, 0.18].map((fx) => (
                    <mesh key={fx} position={[fx, 0.095, 0]}>
                      <boxGeometry args={[0.03, 0.04, 0.36]} />
                      <meshStandardMaterial color="#8FA6BF" metalness={0.88} roughness={0.2} />
                    </mesh>
                  ))}
                  {renderLabel(obcComp, [0, 0.28, 0])}
                </group>
              );
            })()}
          </group>
        )}

        {transponderComp && isVisible(transponderComp) && (
          <group
            name={transponderComp.id}
            ref={(el) => {
              partRefs.current[transponderComp.id] = el;
            }}
            {...getPartHandlers(transponderComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(transponderComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.38, 0.6, 0.24]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.38, 0.15, 0.3]} />
                    <meshStandardMaterial
                      color="#274060"
                      metalness={0.84}
                      roughness={0.22}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                  </mesh>
                  {renderLabel(transponderComp, [-0.15, 0.25, 0.1])}
                </group>
              );
            })()}
          </group>
        )}

        {lgaComp && isVisible(lgaComp) && (
          <group
            name={lgaComp.id}
            ref={(el) => {
              partRefs.current[lgaComp.id] = el;
            }}
            {...getPartHandlers(lgaComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(lgaComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.32, 0.72, -0.22]}>
                  <mesh position={[0, 0.12, 0]}>
                    <cylinderGeometry args={[0.04, 0.08, 0.22, 14]} />
                    <meshStandardMaterial
                      color="#CBD5E1"
                      metalness={0.88}
                      roughness={0.22}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={15} color="#38BDF8" />}
                  </mesh>
                  {[-0.14, 0.14].map((zOff) => (
                    <mesh key={zOff} position={[-0.08, 0.26, zOff]} rotation={[0, 0, -0.22]}>
                      <cylinderGeometry args={[0.008, 0.014, 0.44, 8]} />
                      <meshStandardMaterial color="#E2E8F0" metalness={0.9} roughness={0.2} />
                    </mesh>
                  ))}
                  {renderLabel(lgaComp, [-0.1, 0.56, 0])}
                </group>
              );
            })()}
          </group>
        )}

        {batteryComp && isVisible(batteryComp) && (
          <group
            name={batteryComp.id}
            ref={(el) => {
              partRefs.current[batteryComp.id] = el;
            }}
            {...getPartHandlers(batteryComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(batteryComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.3, -0.58, 0.24]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.42, 0.22, 0.34]} />
                    <meshStandardMaterial
                      color="#134E4A"
                      metalness={0.78}
                      roughness={0.26}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                  </mesh>
                  {renderLabel(batteryComp, [-0.12, -0.35, 0.15])}
                </group>
              );
            })()}
          </group>
        )}

        {pduComp && isVisible(pduComp) && (
          <group
            name={pduComp.id}
            ref={(el) => {
              partRefs.current[pduComp.id] = el;
            }}
            {...getPartHandlers(pduComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(pduComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.3, -0.58, -0.22]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.42, 0.22, 0.34]} />
                    <meshStandardMaterial
                      color="#312E81"
                      metalness={0.78}
                      roughness={0.26}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                  </mesh>
                  {renderLabel(pduComp, [0.14, -0.35, -0.14])}
                </group>
              );
            })()}
          </group>
        )}

        {dishComp && isVisible(dishComp) && (
          <group
            name={dishComp.id}
            ref={(el) => {
              partRefs.current[dishComp.id] = el;
            }}
            {...getPartHandlers(dishComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(dishComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.36, 0.52, 0.72]} rotation={[-0.36, 0.28, 0]}>
                  <mesh position={[0, -0.1, -0.22]} rotation={[0.45, 0, 0]}>
                    <cylinderGeometry args={[0.042, 0.055, 0.44, 12]} />
                    <meshStandardMaterial color="#8FA6BF" metalness={0.86} roughness={0.24} />
                  </mesh>
                  <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
                    <sphereGeometry args={[0.52, 32, 18, 0, Math.PI * 2, 0, 0.94]} />
                    <meshStandardMaterial
                      color="#E5EFF9"
                      metalness={0.82}
                      roughness={0.18}
                      side={THREE.DoubleSide}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={18} color="#38BDF8" />}
                  </mesh>
                  {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang) => (
                    <mesh
                      key={ang}
                      position={[Math.cos(ang) * 0.18, Math.sin(ang) * 0.18, 0.2]}
                      rotation={[-Math.sin(ang) * 0.42, Math.cos(ang) * 0.42, 0]}
                    >
                      <cylinderGeometry args={[0.01, 0.01, 0.44, 8]} />
                      <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.2} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0, 0.38]}>
                    <sphereGeometry args={[0.05, 16, 16]} />
                    <meshStandardMaterial color="#13AAFF" emissive="#13AAFF" emissiveIntensity={1.1} />
                  </mesh>
                  {renderLabel(dishComp, [0, 0.45, 0.42])}
                </group>
              );
            })()}
          </group>
        )}

        {adcsComp && isVisible(adcsComp) && (
          <group
            name={adcsComp.id}
            ref={(el) => {
              partRefs.current[adcsComp.id] = el;
            }}
            {...getPartHandlers(adcsComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(adcsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.84, 0, 0]}>
                  <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.42, 0.52, 0.26, 16]} />
                    <meshStandardMaterial
                      color="#5D7490"
                      metalness={0.88}
                      roughness={0.24}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={15} color="#38BDF8" />}
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[0.135, 0, 0]}>
                    <cylinderGeometry args={[0.26, 0.26, 0.04, 24]} />
                    <meshStandardMaterial color="#051C38" emissive="#13AAFF" emissiveIntensity={0.55} />
                  </mesh>
                  {renderLabel(adcsComp, [0.22, -0.58, 0])}
                </group>
              );
            })()}
          </group>
        )}

        {sensorsComp && isVisible(sensorsComp) && (
          <group
            name={sensorsComp.id}
            ref={(el) => {
              partRefs.current[sensorsComp.id] = el;
            }}
            {...getPartHandlers(sensorsComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(sensorsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.78, 0.36, 0.36]} rotation={[0.4, 0.25, -0.35]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.13, 0.08, 0.34, 16]} />
                    <meshStandardMaterial
                      color="#334155"
                      metalness={0.86}
                      roughness={0.22}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={15} color="#38BDF8" />}
                  </mesh>
                  <mesh position={[0, 0.175, 0]}>
                    <cylinderGeometry args={[0.1, 0.1, 0.02, 16]} />
                    <meshStandardMaterial color="#0284C7" emissive="#38BDF8" emissiveIntensity={0.85} />
                  </mesh>
                  {renderLabel(sensorsComp, [0.15, 0.38, 0.15])}
                </group>
              );
            })()}
          </group>
        )}

        {propComp && isVisible(propComp) && (
          <group
            name={propComp.id}
            ref={(el) => {
              partRefs.current[propComp.id] = el;
            }}
            {...getPartHandlers(propComp.id)}
          >
            {(() => {
              const { isSelected, isHovered, dimmed, hl } = getVisualState(propComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.84, 0, 0]}>
                  <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.28, 0.46, 0.26, 20]} />
                    <meshStandardMaterial
                      color="#475569"
                      metalness={0.9}
                      roughness={0.24}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                    {(isSelected || isHovered) && <Edges threshold={15} color="#38BDF8" />}
                  </mesh>
                  <mesh
                    geometry={thrusterGeom}
                    position={[-0.12, 0, 0]}
                    rotation={[0, 0, -Math.PI / 2]}
                  >
                    <meshStandardMaterial
                      color="#1E293B"
                      metalness={0.94}
                      roughness={0.24}
                      side={THREE.DoubleSide}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                  </mesh>
                  {renderLabel(propComp, [-0.32, 0.56, 0])}
                </group>
              );
            })()}
          </group>
        )}

        {[
          { comp: portSolar, side: -1 },
          { comp: stbdSolar, side: 1 },
        ].map(({ comp, side }) => {
          if (!comp || !isVisible(comp)) return null;
          const { isSelected, isHovered, dimmed, hl } = getVisualState(comp);
          const opacity = dimmed ? 0.22 : 1;
          return (
            <group
              key={comp.id}
              name={comp.id}
              ref={(el) => {
                partRefs.current[comp.id] = el;
              }}
              {...getPartHandlers(comp.id)}
            >
              <group position={[0, 0, side * 0.58]} rotation={[side * 0.14, 0, 0]}>
                <mesh position={[0, 0, side * 0.34]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.042, 0.056, 0.76, 12]} />
                  <meshStandardMaterial color="#8FA5BD" metalness={0.88} roughness={0.24} />
                </mesh>
                {[1.22, 2.34].map((dist) => (
                  <group key={dist} position={[0, 0, side * dist]}>
                    <mesh castShadow receiveShadow>
                      <boxGeometry args={[1.08, 0.034, 1.02]} />
                      <meshStandardMaterial
                        map={solarTex}
                        color="#FFFFFF"
                        metalness={0.7}
                        roughness={0.18}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                        emissive={hl.intensity > 0 ? hl.color : '#0B2E66'}
                        emissiveIntensity={hl.intensity > 0 ? hl.intensity : 0.22}
                      />
                      {(isSelected || isHovered) && <Edges threshold={12} color="#38BDF8" />}
                    </mesh>
                  </group>
                ))}
                {renderLabel(comp, [0, 0.38, side * 1.75])}
              </group>
            </group>
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef as RefObject<ComponentRef<typeof OrbitControls>>}
        enableDamping
        dampingFactor={0.08}
        autoRotate={autoRotate && !reducedMotion}
        autoRotateSpeed={0.85}
        minDistance={2.0}
        maxDistance={12.5}
        mouseButtons={{
          LEFT: dragMode === 'rotate' ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: dragMode === 'rotate' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
        }}
      />
    </>
  );
}

export function DigitalTwinViewport({
  model,
  components,
  selectedComponentId,
  activeSubsystem,
  hiddenIds,
  isolatedId,
  operatingMode,
  explodeFactor,
  showLabels,
  highlightAnomalies,
  resetSignal,
  onSelectComponent,
  onChangeMode,
  onResetWorkspace,
}: DigitalTwinViewportProps) {
  const [webglReady] = useState(() => isWebGLAvailable());
  const [reducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [loadProgress, setLoadProgress] = useState<number>(100);
  const [autoRotate, setAutoRotate] = useState(false);
  const [dragMode, setDragMode] = useState<'rotate' | 'pan'>('rotate');
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('reset');
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [cameraCmd, setCameraCmd] = useState<{
    id: number;
    pos: [number, number, number];
  } | null>(null);
  const [zoomCmd, setZoomCmd] = useState<{ id: number; delta: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const spacecraftRootRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  useEffect(() => {
    setLoadProgress(25);
    const t1 = window.setTimeout(() => setLoadProgress(72), 80);
    const t2 = window.setTimeout(() => setLoadProgress(100), 190);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [model.id]);

  useEffect(() => {
    if (resetSignal > 0) {
      setActivePreset('reset');
      setCameraCmd({ id: Date.now() + Math.random(), pos: CAMERA_PRESETS.reset.pos });
      setAutoRotate(false);
      setDragMode('rotate');
    }
  }, [resetSignal]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const triggerPreset = (key: CameraPresetKey) => {
    setActivePreset(key);
    setCameraMenuOpen(false);
    const base = CAMERA_PRESETS[key].pos;
    const distScale = operatingMode === 'exploded' && key === 'fit' ? 1.25 : 1;
    setCameraCmd({
      id: Date.now() + Math.random(),
      pos: [base[0] * distScale, base[1] * distScale, base[2] * distScale],
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen(false);
    }
  };

  const handleExportGlb = () => {
    if (!spacecraftRootRef.current) return;
    setExportStatus('Exporting...');
    const exporter = new GLTFExporter();
    exporter.parse(
      spacecraftRootRef.current,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${model.id}-reference.glb`;
          link.click();
          URL.revokeObjectURL(url);
          setExportStatus('GLB Ready');
          window.setTimeout(() => setExportStatus(null), 2000);
        }
      },
      () => {
        setExportStatus('Export Failed');
        window.setTimeout(() => setExportStatus(null), 2000);
      },
      { binary: true }
    );
  };

  return (
    <div
      ref={containerRef}
      className="sg-glass-panel relative flex h-full min-h-[480px] flex-col overflow-hidden rounded-2xl border border-[#153E63]/80 bg-[#020611] lg:min-h-[540px]"
    >
      <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-3">
        <div className="pointer-events-auto relative flex items-center gap-1 rounded-xl border border-[#153E63]/85 bg-[#041024]/90 p-1 shadow-[0_8px_28px_rgba(2,7,19,0.75)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => setDragMode((m) => (m === 'rotate' ? 'pan' : 'rotate'))}
            title={dragMode === 'rotate' ? 'Selection & Orbit Mode (click to toggle Pan)' : 'Pan Drag Active'}
            aria-label="Toggle select or pan mode"
            className={`rounded-lg p-1.5 transition ${
              dragMode === 'rotate'
                ? 'bg-[#0755DB] text-[#EEF6FF]'
                : 'text-[#7AD6FF] hover:bg-[#071D38]'
            }`}
          >
            <MousePointer2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((p) => !p)}
            disabled={reducedMotion}
            title="Toggle spacecraft orbital rotation"
            aria-label="Toggle spacecraft rotation"
            className={`rounded-lg p-1.5 transition ${
              autoRotate && !reducedMotion
                ? 'bg-[#0755DB] text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
            }`}
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setZoomCmd({ id: Date.now() + Math.random(), delta: -0.9 })}
            title="Zoom in"
            aria-label="Zoom in"
            className="rounded-lg p-1.5 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setZoomCmd({ id: Date.now() + Math.random(), delta: 0.9 })}
            title="Zoom out"
            aria-label="Zoom out"
            className="rounded-lg p-1.5 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeMode(operatingMode === 'exploded' ? 'standard' : 'exploded')
            }
            title="Toggle Exploded View"
            aria-label="Toggle Exploded View"
            className={`rounded-lg p-1.5 transition ${
              operatingMode === 'exploded'
                ? 'bg-[#0755DB] text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
            }`}
          >
            <Box className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeMode(operatingMode === 'isolation' ? 'standard' : 'isolation')
            }
            title="Isolate Selected Component"
            aria-label="Isolate Selected Component"
            className={`rounded-lg p-1.5 transition ${
              isolatedId !== null || operatingMode === 'isolation'
                ? 'bg-[#0755DB] text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
            }`}
          >
            <Focus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setCameraMenuOpen((o) => !o)}
            title="Camera View Presets"
            aria-label="Camera View Presets"
            className={`rounded-lg p-1.5 transition ${
              cameraMenuOpen
                ? 'bg-[#07264D] text-[#7AD6FF]'
                : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
            }`}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeMode(operatingMode === 'wireframe' ? 'standard' : 'wireframe')
            }
            title="Toggle Wireframe Mode"
            aria-label="Toggle Wireframe Mode"
            className={`rounded-lg p-1.5 transition ${
              operatingMode === 'wireframe'
                ? 'bg-[#0755DB] text-[#EEF6FF]'
                : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
            }`}
          >
            <Grid className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen Viewport"
            aria-label="Toggle Fullscreen Viewport"
            className="rounded-lg p-1.5 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {cameraMenuOpen && (
            <div className="absolute right-0 top-11 z-30 flex flex-wrap gap-1 rounded-xl border border-[#153E63] bg-[#040E1F]/95 p-1.5 shadow-xl backdrop-blur-md">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => triggerPreset(key)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                    activePreset === key
                      ? 'bg-[#0755DB] text-[#EEF6FF]'
                      : 'text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]'
                  }`}
                >
                  {CAMERA_PRESETS[key].label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-[480px] w-full">
        {loadProgress < 100 && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#020611]/90 backdrop-blur-sm">
            <p className="font-mono text-xs text-[#7AD6FF]">
              Initializing Spacecraft Digital Twin ({loadProgress}%)
            </p>
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[#0B2240]">
              <div
                className="h-full bg-[#13AAFF] transition-all duration-150"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
          </div>
        )}

        {webglReady ? (
          <Canvas
            shadows
            dpr={[1, 1.5]}
            camera={{ position: [4.3, 2.0, 4.9], fov: 38 }}
            gl={{ antialias: true, alpha: false, powerPreference: 'default' }}
            onPointerMissed={() => onSelectComponent(null)}
            onCreated={({ gl }) => {
              gl.setClearColor('#020611', 1);
              gl.domElement.addEventListener(
                'webglcontextlost',
                (e) => e.preventDefault(),
                false
              );
            }}
          >
            <SpacecraftStudioScene
              modelAssetUrl={model.assetUrl}
              components={components}
              selectedComponentId={selectedComponentId}
              activeSubsystem={activeSubsystem}
              hiddenIds={hiddenIds}
              isolatedId={isolatedId}
              operatingMode={operatingMode}
              explodeFactor={explodeFactor}
              showLabels={showLabels}
              highlightAnomalies={highlightAnomalies}
              autoRotate={autoRotate}
              dragMode={dragMode}
              cameraCmd={cameraCmd}
              zoomCmd={zoomCmd}
              reducedMotion={reducedMotion}
              spacecraftRootRef={spacecraftRootRef}
              controlsRef={controlsRef}
              onSelectComponent={onSelectComponent}
            />
          </Canvas>
        ) : (
          <div className="flex h-full min-h-[480px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#91A9C1]">
            <Box className="h-9 w-9 text-[#13AAFF]" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">WebGL Studio Unavailable</p>
            <p>
              Use the Spacecraft Explorer and Component Details panels to inspect subsystems and telemetry.
            </p>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 px-2 py-1 text-[10px] backdrop-blur-md">
          {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => triggerPreset(key)}
              className={`rounded px-1.5 py-0.5 font-medium transition ${
                activePreset === key
                  ? 'bg-[#0755DB] text-[#EEF6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              {CAMERA_PRESETS[key].label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#153E63]/75 bg-[#040E1F]/80 px-2.5 py-1 text-[10px] backdrop-blur-md">
          <button
            type="button"
            onClick={onResetWorkspace}
            className="inline-flex items-center gap-1 text-[#91A9C1] hover:text-[#EEF6FF]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset Camera</span>
          </button>
          <span className="text-[#153E63]">|</span>
          <button
            type="button"
            onClick={handleExportGlb}
            className="inline-flex items-center gap-1 font-semibold text-[#7AD6FF] hover:underline"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>{exportStatus ?? 'Export .GLB'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
