import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ArrowRight, Rocket } from 'lucide-react';
import {
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
  type EarthTextureSet,
} from '../assets/earth/realEarthTextures';
import { isWebGLAvailable } from '../utils/webgl';

function HorizonScene() {
  const earthRef = useRef<THREE.Mesh>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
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
      earthRef.current.rotation.y += dt * 0.03;
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += dt * 0.04;
    }
  });

  return (
    <>
      <ambientLight intensity={0.45} color="#63a4ff" />
      <directionalLight position={[-5, 5, 5]} intensity={3.2} color="#fff9f0" />
      <directionalLight position={[4, 2, 2]} intensity={1.35} color="#38bdf8" />

      <group position={[0, -10.55, -1.4]} scale={[1.25, 1, 1]}>
        <mesh ref={earthRef}>
          <sphereGeometry args={[10.8, 72, 64]} />
          <meshStandardMaterial
            color={texSet ? '#ffffff' : '#082657'}
            map={texSet?.dayMap ?? null}
            bumpMap={texSet?.bumpMap ?? null}
            bumpScale={0.04}
            roughness={0.72}
            metalness={0.14}
          />
        </mesh>
        {texSet && (
          <mesh ref={cloudsRef}>
            <sphereGeometry args={[10.87, 64, 56]} />
            <meshStandardMaterial
              map={texSet.cloudsMap}
              transparent
              opacity={0.68}
              depthWrite={false}
            />
          </mesh>
        )}
        <mesh>
          <sphereGeometry args={[11.15, 64, 56]} />
          <meshBasicMaterial color="#13AAFF" transparent opacity={0.22} side={THREE.BackSide} />
        </mesh>
      </group>
    </>
  );
}

export function CTASection() {
  const webglReady = useMemo(() => isWebGLAvailable(), []);

  return (
    <section
      id="cta"
      className="relative z-10 overflow-hidden px-4 pb-36 pt-16 sm:px-6 lg:px-8 lg:pb-44 lg:pt-24"
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[310px] overflow-hidden"
        aria-hidden="true"
      >
        {webglReady ? (
          <Suspense fallback={null}>
            <Canvas
              dpr={[1, 1.5]}
              camera={{ position: [0, 0.4, 6.2], fov: 42 }}
              gl={{
                antialias: true,
                alpha: true,
                powerPreference: 'default',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.24,
              }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault();
                });
              }}
            >
              <HorizonScene />
            </Canvas>
          </Suspense>
        ) : (
          <div
            className="absolute -bottom-60 left-1/2 h-[440px] w-[1440px] -translate-x-1/2 rounded-[100%] border-t-2 border-[#13AAFF]/80"
            style={{
              background:
                'radial-gradient(ellipse at 50% 0%, rgba(19, 170, 255, 0.34) 0%, rgba(7, 85, 219, 0.2) 38%, rgba(2, 7, 19, 0.96) 76%)',
              boxShadow: '0 -24px 90px rgba(19, 170, 255, 0.42)',
            }}
          />
        )}

        <div
          className="absolute inset-x-0 top-0 h-20"
          style={{
            background: 'linear-gradient(180deg, #020713 0%, rgba(2,7,19,0) 100%)',
          }}
        />

        <div className="absolute bottom-3 right-[11%] flex flex-col items-center">
          <div
            className="absolute -bottom-5 h-24 w-44 rounded-full blur-xl"
            style={{
              background:
                'radial-gradient(circle, rgba(255, 244, 200, 0.92) 0%, rgba(251, 191, 36, 0.42) 45%, transparent 78%)',
            }}
          />
          <svg
            viewBox="0 0 44 120"
            className="relative h-32 w-12 rotate-[12deg] drop-shadow-[0_0_20px_rgba(255,220,130,0.9)]"
          >
            <defs>
              <linearGradient id="sgRocketBody" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#CBD5E1" />
                <stop offset="50%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#64748B" />
              </linearGradient>
              <linearGradient id="sgExhaust" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="30%" stopColor="#FEF08A" />
                <stop offset="68%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="rgba(245,158,11,0)" />
              </linearGradient>
            </defs>
            <path d="M22 4 L27 20 L27 52 L17 52 L17 20 Z" fill="url(#sgRocketBody)" />
            <polygon points="17,42 11,54 17,52" fill="#64748B" />
            <polygon points="27,42 33,54 27,52" fill="#64748B" />
            <path d="M18 52 L26 52 L32 116 L12 116 Z" fill="url(#sgExhaust)" />
          </svg>
        </div>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl">
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#EEF6FF] sm:text-3xl lg:text-4xl">
            Together for a Smarter Space Future
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#91A9C1]">
            Join SatGuard AI in building a safer, more intelligent space ecosystem.
          </p>

          <div className="mt-6">
            <Link
              to="/auth"
              className="sg-primary-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-[#EEF6FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13AAFF]"
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
              <span>Get Started Free</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
