import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ArrowRight,
  Atom,
  BrainCircuit,
  Database,
  Globe,
  LineChart,
  Server,
} from 'lucide-react';
import {
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
  type EarthTextureSet,
} from '../assets/earth/realEarthTextures';
import { isWebGLAvailable } from '../utils/webgl';

interface ArchNode {
  layer: string;
  title: string;
  stack: string;
  side: 'left' | 'right';
  icon: ComponentType<{ className?: string }>;
}

const ARCH_NODES: ArchNode[] = [
  {
    layer: 'Frontend Layer',
    title: 'Frontend',
    stack: 'React + TypeScript',
    side: 'left',
    icon: Atom,
  },
  {
    layer: '3D Visualization Layer',
    title: '3D Visualization',
    stack: 'Three.js + CesiumJS',
    side: 'left',
    icon: Globe,
  },
  {
    layer: 'Analytics Layer',
    title: 'Analytics',
    stack: 'Recharts + GSAP',
    side: 'left',
    icon: LineChart,
  },
  {
    layer: 'Backend Layer',
    title: 'Backend',
    stack: 'Node.js + Express',
    side: 'right',
    icon: Server,
  },
  {
    layer: 'AI Intelligence Layer',
    title: 'AI Intelligence',
    stack: 'Python + FastAPI + scikit-learn',
    side: 'right',
    icon: BrainCircuit,
  },
  {
    layer: 'Data Layer',
    title: 'Database',
    stack: 'MongoDB',
    side: 'right',
    icon: Database,
  },
];

const STACK_LAYERS = [
  { name: 'Frontend & 3D Presentation', accent: 'from-[#13AAFF]/35 to-[#0755DB]/25' },
  { name: 'API & Telemetry Gateway', accent: 'from-[#13AAFF]/28 to-[#0755DB]/20' },
  { name: 'AI Fault & Anomaly Engine', accent: 'from-[#13AAFF]/22 to-[#0755DB]/15' },
  { name: 'Telemetry Store & Analytics', accent: 'from-[#13AAFF]/18 to-[#0755DB]/10' },
];

function MiniArchEarth() {
  const globeRef = useRef<THREE.Mesh>(null);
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

  useFrame((_, delta) => {
    if (globeRef.current) {
      globeRef.current.rotation.y += delta * 0.28;
    }
  });

  return (
    <group>
      <mesh ref={globeRef}>
        <sphereGeometry args={[1.15, 40, 40]} />
        <meshStandardMaterial
          color={texSet ? '#ffffff' : '#082657'}
          map={texSet?.dayMap ?? null}
          bumpMap={texSet?.bumpMap ?? null}
          bumpScale={0.03}
          roughness={0.72}
          metalness={0.14}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.23, 32, 32]} />
        <meshBasicMaterial color="#13AAFF" transparent opacity={0.18} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

export function TechnologyArchitecture() {
  const leftNodes = ARCH_NODES.filter((n) => n.side === 'left');
  const rightNodes = ARCH_NODES.filter((n) => n.side === 'right');
  const webglReady = useMemo(() => isWebGLAvailable(), []);

  return (
    <section id="architecture" className="relative z-10 px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="sg-glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10">
          <div className="sg-orbital-grid pointer-events-none absolute inset-0 opacity-60" />

          <div className="relative z-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#EEF6FF] sm:text-4xl">
                Technology Architecture
              </h2>
              <p className="mt-1.5 text-sm text-[#91A9C1] sm:text-base">
                Built with Modern Technologies.
              </p>
            </div>

            <Link
              to="/research"
              className="sg-secondary-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#EEF6FF] sm:text-sm"
            >
              <span>Explore Full Architecture</span>
              <ArrowRight className="h-4 w-4 text-[#13AAFF]" aria-hidden="true" />
            </Link>
          </div>

          <div className="relative z-10 mt-10 grid items-center gap-8 lg:grid-cols-12">
            <div className="flex flex-col gap-4 lg:col-span-4">
              {leftNodes.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.title}
                    className="sg-glass-card relative flex items-center gap-3.5 rounded-2xl p-4"
                  >
                    <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#13AAFF]">
                        {node.layer}
                      </span>
                      <h3 className="font-display text-sm font-bold text-[#EEF6FF]">
                        {node.title}
                      </h3>
                      <p className="text-xs text-[#91A9C1]">{node.stack}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="relative flex flex-col items-center justify-center py-6 lg:col-span-4">
              <svg
                viewBox="0 0 360 260"
                className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
                aria-hidden="true"
              >
                <path
                  d="M0,44 C65,44 75,92 125,92"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
                <path
                  d="M0,130 L115,130"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.7"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
                <path
                  d="M0,216 C65,216 75,168 125,168"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
                <path
                  d="M360,44 C295,44 285,92 235,92"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
                <path
                  d="M360,130 L245,130"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.7"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
                <path
                  d="M360,216 C295,216 285,168 235,168"
                  fill="none"
                  stroke="#13AAFF"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  className="sg-flow-line"
                />
              </svg>

              <div className="relative z-10 mb-3 h-24 w-24 overflow-hidden rounded-full shadow-[0_0_40px_rgba(19,170,255,0.45)]">
                {webglReady ? (
                  <Suspense
                    fallback={
                      <div className="flex h-full w-full items-center justify-center rounded-full border border-[#13AAFF]/50 bg-[#061326]">
                        <Globe className="h-10 w-10 text-[#13AAFF]" aria-hidden="true" />
                      </div>
                    }
                  >
                    <Canvas
                      dpr={[1, 2]}
                      camera={{ position: [0, 0, 3.3], fov: 40 }}
                      gl={{ antialias: true, alpha: true }}
                    >
                      <ambientLight intensity={0.45} color="#7bb6f7" />
                      <directionalLight position={[-3, 2.5, 4]} intensity={2.2} color="#fff7eb" />
                      <directionalLight position={[3, -2, -2]} intensity={0.9} color="#13AAFF" />
                      <MiniArchEarth />
                    </Canvas>
                  </Suspense>
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-full border border-[#13AAFF]/50 bg-[#061326]">
                    <Globe className="h-10 w-10 text-[#EEF6FF]" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="relative z-10 flex w-full max-w-[230px] flex-col items-center gap-2">
                {STACK_LAYERS.map((plane, idx) => (
                  <div
                    key={plane.name}
                    className={`w-full rounded-xl border border-[#13AAFF]/40 bg-gradient-to-r ${plane.accent} px-3 py-2 text-center shadow-[0_6px_18px_rgba(2,7,19,0.75)] backdrop-blur-md`}
                    style={{
                      transform: `perspective(600px) rotateX(18deg) scale(${1 - idx * 0.02})`,
                    }}
                  >
                    <span className="text-[11px] font-semibold tracking-wide text-[#EEF6FF]">
                      {plane.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4 lg:col-span-4">
              {rightNodes.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.title}
                    className="sg-glass-card relative flex items-center gap-3.5 rounded-2xl p-4"
                  >
                    <div className="sg-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#13AAFF]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#13AAFF]">
                        {node.layer}
                      </span>
                      <h3 className="font-display text-sm font-bold text-[#EEF6FF]">
                        {node.title}
                      </h3>
                      <p className="text-xs text-[#91A9C1]">{node.stack}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
