import {
  type ComponentRef,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  Box,
  Download,
  Focus,
  Grid,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  RotateCw,
  Tag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
  onChangeExplodeFactor: (value: number) => void;
  onToggleLabels: () => void;
  onToggleIsolateSelected: () => void;
  onResetWorkspace: () => void;
}

const CAMERA_PRESETS: Record<CameraPresetKey, { label: string; pos: [number, number, number] }> = {
  reset: { label: 'Reset', pos: [4.7, 2.35, 5.1] },
  fit: { label: 'Fit', pos: [5.4, 2.65, 5.6] },
  front: { label: 'Front', pos: [6.4, 0.25, 0.05] },
  side: { label: 'Side', pos: [0.05, 0.25, 6.4] },
  top: { label: 'Top', pos: [0.05, 6.5, 0.15] },
  bottom: { label: 'Bottom', pos: [0.05, -6.5, 0.15] },
  isometric: { label: 'Isometric', pos: [4.5, 3.4, 4.5] },
};

const MODE_LABELS: Array<{ id: StudioOperatingMode; label: string }> = [
  { id: 'standard', label: 'Standard View' },
  { id: 'exploded', label: 'Exploded View' },
  { id: 'isolation', label: 'Component Isolation' },
  { id: 'wireframe', label: 'Wireframe View' },
  { id: 'subsystem', label: 'Subsystem View' },
];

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
      grad.addColorStop(0.5, '#1966D2');
      grad.addColorStop(1, '#082A60');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);

      ctx.strokeStyle = 'rgba(205, 236, 255, 0.38)';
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
      const val = Math.round(128 + crinkle * 92);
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
  if (isSelected) return { color: '#13AAFF', intensity: 0.75 };
  if (isHovered) return { color: '#38BDF8', intensity: 0.38 };
  if (isSubHighlighted) return { color: '#38BDF8', intensity: 0.45 };
  if (highlightAnomalies && healthState === 'Critical') {
    return { color: '#F43F5E', intensity: 0.85 };
  }
  if (highlightAnomalies && healthState === 'Warning') {
    return { color: '#F59E0B', intensity: 0.65 };
  }
  return { color: '#000000', intensity: 0 };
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
    return { isSelected, dimmed, hl };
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
      <Html position={pos} center distanceFactor={8.5} zIndexRange={[10, 0]} className="pointer-events-none">
        <div
          className={`pointer-events-none whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md transition ${
            isHovered || isSel
              ? 'border-[#13AAFF] bg-[#0755DB]/95 text-[#EEF6FF] shadow-[0_0_12px_rgba(19,170,255,0.55)]'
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
        <ambientLight intensity={0.55} color="#8CC8FF" />
        <directionalLight position={[6, 5, 5]} intensity={2.6} castShadow />
        <Stars radius={50} depth={26} count={1100} factor={2.2} saturation={0} fade />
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
        intensity={2.9}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-5.5, -2.5, -4.5]} intensity={1.25} color="#13AAFF" />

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
          intensity={1.2}
          color="#13AAFF"
          position={[-5, -3, -4]}
          rotation={[0, Math.PI / 4, 0]}
          scale={5}
        />
      </Environment>

      <Stars radius={55} depth={28} count={1150} factor={2.1} saturation={0} fade />

      <group ref={spacecraftRootRef as RefObject<THREE.Group>}>
        {busComp && isVisible(busComp) && (
          <group
            name={busComp.id}
            ref={(el) => {
              partRefs.current[busComp.id] = el;
            }}
            {...getPartHandlers(busComp.id)}
          >
            {(() => {
              const { dimmed, hl } = getVisualState(busComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <>
                  <mesh castShadow receiveShadow rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.56, 0.56, 1.78, 8]} />
                    <meshStandardMaterial
                      color="#A9BDD3"
                      metalness={0.86}
                      roughness={0.22}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                  </mesh>
                  {[-0.82, -0.45, 0.45, 0.82].map((xPos) => (
                    <mesh
                      key={xPos}
                      castShadow
                      rotation={[0, 0, Math.PI / 2]}
                      position={[xPos, 0, 0]}
                    >
                      <cylinderGeometry args={[0.61, 0.61, 0.055, 16]} />
                      <meshStandardMaterial
                        color="#4B637D"
                        metalness={0.9}
                        roughness={0.25}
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
                      position={[0, Math.cos(ang) * 0.6, Math.sin(ang) * 0.6]}
                    >
                      <cylinderGeometry args={[0.02, 0.02, 1.72, 8]} />
                      <meshStandardMaterial
                        color="#7D96B2"
                        metalness={0.9}
                        roughness={0.24}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
                    </mesh>
                  ))}
                  {renderLabel(busComp, [0, -0.78, 0.48])}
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
              const { dimmed, hl } = getVisualState(tcsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <>
                  {[-0.22, 0.22].map((xPos) => (
                    <mesh
                      key={xPos}
                      castShadow
                      receiveShadow
                      rotation={[0, 0, Math.PI / 2]}
                      position={[xPos, 0, 0]}
                    >
                      <cylinderGeometry args={[0.585, 0.585, 0.38, 12]} />
                      <meshStandardMaterial
                        color="#DFA43B"
                        bumpMap={foilBump}
                        bumpScale={0.028}
                        metalness={0.92}
                        roughness={0.2}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                        emissive={hl.color}
                        emissiveIntensity={hl.intensity}
                      />
                    </mesh>
                  ))}
                  <mesh castShadow position={[-0.14, 0, -0.64]}>
                    <boxGeometry args={[0.84, 0.42, 0.05]} />
                    <meshStandardMaterial
                      color="#E5EFF9"
                      metalness={0.78}
                      roughness={0.18}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                      emissive={hl.color}
                      emissiveIntensity={hl.intensity}
                    />
                  </mesh>
                  {[-0.25, 0, 0.25].map((lx) => (
                    <mesh key={lx} position={[lx - 0.14, 0, -0.675]}>
                      <boxGeometry args={[0.14, 0.34, 0.02]} />
                      <meshStandardMaterial
                        color="#94A3B8"
                        metalness={0.85}
                        roughness={0.22}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
                    </mesh>
                  ))}
                  {renderLabel(tcsComp, [-0.18, -0.45, -0.72])}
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
              const { dimmed, hl } = getVisualState(obcComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.15, 0.59, -0.1]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.56, 0.16, 0.4]} />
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
                  </mesh>
                  {[-0.18, -0.06, 0.06, 0.18].map((fx) => (
                    <mesh key={fx} position={[fx, 0.095, 0]}>
                      <boxGeometry args={[0.03, 0.04, 0.34]} />
                      <meshStandardMaterial
                        color="#8FA6BF"
                        metalness={0.88}
                        roughness={0.2}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                      />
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
              const { dimmed, hl } = getVisualState(transponderComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.36, 0.54, 0.26]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.38, 0.16, 0.3]} />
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
                  </mesh>
                  {[-0.08, 0.08].map((rz) => (
                    <mesh key={rz} position={[0.14, 0.09, rz]}>
                      <cylinderGeometry args={[0.024, 0.024, 0.06, 10]} />
                      <meshStandardMaterial color="#F59E0B" metalness={0.92} roughness={0.18} />
                    </mesh>
                  ))}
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
              const { dimmed, hl } = getVisualState(lgaComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.22, 0.64, -0.18]}>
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
                  </mesh>
                  {[-0.14, 0.14].map((zOff) => (
                    <mesh key={zOff} position={[-0.08, 0.26, zOff]} rotation={[0, 0, -0.22]}>
                      <cylinderGeometry args={[0.008, 0.014, 0.44, 8]} />
                      <meshStandardMaterial
                        color="#E2E8F0"
                        metalness={0.9}
                        roughness={0.2}
                        wireframe={wireframe}
                        transparent={dimmed}
                        opacity={opacity}
                        emissive={hl.color}
                        emissiveIntensity={hl.intensity}
                      />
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
              const { dimmed, hl } = getVisualState(batteryComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.28, -0.48, 0.24]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.42, 0.24, 0.34]} />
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
                  </mesh>
                  {[-0.11, 0, 0.11].map((cx) => (
                    <mesh key={cx} position={[cx, -0.11, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.04, 0.04, 0.16, 12]} />
                      <meshStandardMaterial color="#10B981" metalness={0.7} roughness={0.25} />
                    </mesh>
                  ))}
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
              const { dimmed, hl } = getVisualState(pduComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.28, -0.48, -0.22]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.42, 0.24, 0.34]} />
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
                  </mesh>
                  <mesh position={[0, -0.12, 0]}>
                    <boxGeometry args={[0.32, 0.03, 0.06]} />
                    <meshStandardMaterial color="#13AAFF" emissive="#13AAFF" emissiveIntensity={0.45} />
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
              const { dimmed, hl } = getVisualState(dishComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.36, -0.12, 0.78]} rotation={[0.42, 0.28, 0]}>
                  <mesh position={[0, 0.1, -0.22]} rotation={[0.45, 0, 0]}>
                    <cylinderGeometry args={[0.042, 0.055, 0.44, 12]} />
                    <meshStandardMaterial
                      color="#8FA6BF"
                      metalness={0.86}
                      roughness={0.24}
                      wireframe={wireframe}
                      transparent={dimmed}
                      opacity={opacity}
                    />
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
                    <sphereGeometry args={[0.052, 16, 16]} />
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
              const { dimmed, hl } = getVisualState(adcsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.98, 0, 0]}>
                  <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.45, 0.56, 0.28, 16]} />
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
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[0.145, 0, 0]}>
                    <cylinderGeometry args={[0.28, 0.28, 0.04, 24]} />
                    <meshStandardMaterial
                      color="#051C38"
                      emissive="#13AAFF"
                      emissiveIntensity={0.55}
                    />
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
              const { dimmed, hl } = getVisualState(sensorsComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[0.88, 0.34, 0.34]} rotation={[0.4, 0.25, -0.35]}>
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
                  </mesh>
                  <mesh position={[0, 0.175, 0]}>
                    <cylinderGeometry args={[0.1, 0.1, 0.02, 16]} />
                    <meshStandardMaterial
                      color="#0284C7"
                      emissive="#38BDF8"
                      emissiveIntensity={0.85}
                    />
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
              const { dimmed, hl } = getVisualState(propComp);
              const opacity = dimmed ? 0.22 : 1;
              return (
                <group position={[-0.96, 0, 0]}>
                  <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.3, 0.48, 0.28, 20]} />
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
                  {[-0.36, 0.36].map((ry) => (
                    <mesh key={ry} position={[-0.08, ry, 0]} rotation={[0, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.032, 0.048, 0.14, 10]} />
                      <meshStandardMaterial color="#94A3B8" metalness={0.9} roughness={0.2} />
                    </mesh>
                  ))}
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
          const { dimmed, hl } = getVisualState(comp);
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
              <group position={[0, 0, side * 0.64]} rotation={[side * 0.14, 0, 0]}>
                <mesh position={[0, 0, side * 0.34]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.042, 0.056, 0.76, 12]} />
                  <meshStandardMaterial
                    color="#8FA5BD"
                    metalness={0.88}
                    roughness={0.24}
                    wireframe={wireframe}
                    transparent={dimmed}
                    opacity={opacity}
                  />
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
                    </mesh>
                    {[-0.55, 0.55].map((rx) => (
                      <mesh key={rx} position={[rx, 0, 0]}>
                        <boxGeometry args={[0.03, 0.05, 1.04]} />
                        <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.22} />
                      </mesh>
                    ))}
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
  onChangeExplodeFactor,
  onToggleLabels,
  onToggleIsolateSelected,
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
    const t1 = window.setTimeout(() => setLoadProgress(72), 90);
    const t2 = window.setTimeout(() => setLoadProgress(100), 210);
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
    setExportStatus('Serializing GLB...');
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
          setExportStatus('GLB downloaded');
          window.setTimeout(() => setExportStatus(null), 2200);
        }
      },
      () => {
        setExportStatus('GLB export failed');
        window.setTimeout(() => setExportStatus(null), 2500);
      },
      { binary: true }
    );
  };

  const selectedComp = components.find((c) => c.id === selectedComponentId) ?? null;

  return (
    <div
      ref={containerRef}
      className="sg-glass-panel relative flex h-full min-h-[500px] flex-col justify-between overflow-hidden rounded-2xl p-3 lg:min-h-[560px]"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="3D operating modes">
          {MODE_LABELS.map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={operatingMode === mode.id}
              onClick={() => onChangeMode(mode.id)}
              className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                operatingMode === mode.id
                  ? 'border-[#13AAFF] bg-[#0755DB] text-[#EEF6FF]'
                  : 'border-[#153E63] bg-[#061326]/90 text-[#91A9C1] hover:border-[#13AAFF]/60 hover:text-[#EEF6FF]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => triggerPreset(key)}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                activePreset === key
                  ? 'border-[#13AAFF]/70 bg-[#0B2A52] text-[#7AD6FF]'
                  : 'border-[#153E63]/80 bg-[#040E1F] text-[#91A9C1] hover:border-[#13AAFF] hover:text-[#EEF6FF]'
              }`}
            >
              {CAMERA_PRESETS[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative my-2 flex-1 min-h-[420px] overflow-hidden rounded-xl border border-[#153E63]/70 bg-[#020611]">
        {selectedComp && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-[#13AAFF]/45 bg-[#040E1F]/88 px-3 py-1.5 backdrop-blur-md">
            <p className="font-mono text-[9px] uppercase tracking-wider text-[#7AD6FF]">
              Selected · {selectedComp.subsystem}
            </p>
            <p className="text-xs font-bold text-[#EEF6FF]">{selectedComp.name}</p>
          </div>
        )}

        {activeSubsystem && operatingMode === 'subsystem' && (
          <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-xl border border-[#38BDF8]/45 bg-[#040E1F]/88 px-3 py-1.5 backdrop-blur-md">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[#7AD6FF]">
              <Layers className="h-3 w-3" aria-hidden="true" />
              <span>Subsystem Focus: {activeSubsystem}</span>
            </p>
          </div>
        )}

        {loadProgress < 100 && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[#020611]/90 backdrop-blur-sm">
            <p className="font-mono text-xs text-[#7AD6FF]">
              Initializing Spacecraft Mesh Geometry ({loadProgress}%)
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
            camera={{ position: [4.7, 2.35, 5.1], fov: 39 }}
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
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#91A9C1]">
            <Box className="h-9 w-9 text-[#13AAFF]" aria-hidden="true" />
            <p className="font-semibold text-[#EEF6FF]">WebGL Studio Unavailable</p>
            <p>
              Use the Spacecraft Explorer and Component Inspector panels to examine subsystems, telemetry, and anomalies.
            </p>
          </div>
        )}

        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#153E63]/85 bg-[#040E1F]/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              disabled={reducedMotion}
              title="Toggle orbital spin rotation"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                autoRotate && !reducedMotion
                  ? 'bg-[#0755DB] text-[#EEF6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>Rotate</span>
            </button>

            <button
              type="button"
              onClick={() => setDragMode((m) => (m === 'rotate' ? 'pan' : 'rotate'))}
              title="Switch primary mouse button between Orbit Rotate and Pan"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                dragMode === 'pan'
                  ? 'bg-[#0B2D58] text-[#7AD6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Move className="h-3 w-3" aria-hidden="true" />
              <span>{dragMode === 'pan' ? 'Pan Drag' : 'Orbit Drag'}</span>
            </button>

            <button
              type="button"
              onClick={() => setZoomCmd({ id: Date.now() + Math.random(), delta: -0.9 })}
              title="Zoom in"
              aria-label="Zoom in"
              className="rounded-lg p-1 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setZoomCmd({ id: Date.now() + Math.random(), delta: 0.9 })}
              title="Zoom out"
              aria-label="Zoom out"
              className="rounded-lg p-1 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeMode(operatingMode === 'exploded' ? 'standard' : 'exploded')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                operatingMode === 'exploded'
                  ? 'bg-[#0755DB] text-[#EEF6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Box className="h-3 w-3" aria-hidden="true" />
              <span>Exploded</span>
            </button>

            <button
              type="button"
              onClick={onToggleIsolateSelected}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                isolatedId !== null || operatingMode === 'isolation'
                  ? 'bg-[#0755DB] text-[#EEF6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Focus className="h-3 w-3" aria-hidden="true" />
              <span>Isolate</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeMode(operatingMode === 'wireframe' ? 'standard' : 'wireframe')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                operatingMode === 'wireframe'
                  ? 'bg-[#0755DB] text-[#EEF6FF]'
                  : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Grid className="h-3 w-3" aria-hidden="true" />
              <span>Wireframe</span>
            </button>

            <button
              type="button"
              onClick={onToggleLabels}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                showLabels ? 'bg-[#0B2D58] text-[#7AD6FF]' : 'text-[#91A9C1] hover:text-[#EEF6FF]'
              }`}
            >
              <Tag className="h-3 w-3" aria-hidden="true" />
              <span>Labels</span>
            </button>

            <button
              type="button"
              onClick={onResetWorkspace}
              title="Reset workspace camera and operating modes"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-[#91A9C1] hover:text-[#EEF6FF]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen viewport"
              aria-label="Toggle fullscreen viewport"
              className="rounded-lg p-1 text-[#91A9C1] hover:bg-[#071D38] hover:text-[#EEF6FF]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#153E63]/85 bg-[#040E1F]/90 px-2.5 py-1 text-[10px] backdrop-blur-md">
            <label className="flex items-center gap-2 text-[#91A9C1]">
              <span>Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={operatingMode === 'exploded' ? Math.max(0.7, explodeFactor) : explodeFactor}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeExplodeFactor(val);
                  if (val > 0 && operatingMode === 'standard') {
                    onChangeMode('exploded');
                  } else if (val === 0 && operatingMode === 'exploded') {
                    onChangeMode('standard');
                  }
                }}
                aria-label="Exploded view separation"
                className="w-20 accent-[#13AAFF]"
              />
              <span className="w-7 font-mono text-[#7AD6FF]">
                {Math.round(
                  (operatingMode === 'exploded' ? Math.max(0.7, explodeFactor) : explodeFactor) *
                    100
                )}
                %
              </span>
            </label>

            <button
              type="button"
              onClick={handleExportGlb}
              className="inline-flex items-center gap-1 border-l border-[#153E63] pl-2 font-semibold text-[#7AD6FF] hover:underline"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>{exportStatus ?? 'Export .GLB'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#91A9C1]">
        <span>
          Left-drag: {dragMode === 'rotate' ? 'Orbit' : 'Pan'} · Right-drag: Pan · Scroll: Zoom · Click empty space to clear selection
        </span>
        <span className="font-mono text-[#7AD6FF]">{model.shortLabel} · v{model.version}</span>
      </div>
    </div>
  );
}
