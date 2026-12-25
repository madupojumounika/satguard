import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  getLoadedRealEarthTextures,
  loadRealEarthTextures,
  type EarthTextureSet,
} from '../assets/earth/realEarthTextures';
import type { ScrollStoryState } from '../hooks/useScrollProgress';
import { isWebGLAvailable } from '../utils/webgl';
import { SatelliteModel } from './SatelliteModel';

interface EarthSceneProps {
  storyStateRef: MutableRefObject<ScrollStoryState>;
}

const EARTH_SURFACE_VERTEX = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewNormal;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const EARTH_SURFACE_FRAGMENT = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uOceanMask;
  uniform sampler2D uBumpMap;
  uniform vec3 uSunDir;
  uniform float uTextureMix;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float hC = texture2D(uBumpMap, vUv).r;
    float hR = texture2D(uBumpMap, vUv + vec2(0.001, 0.0)).r;
    float hU = texture2D(uBumpMap, vUv + vec2(0.0, 0.001)).r;
    vec3 terrainN = normalize(N + vec3((hC - hR) * 0.85 * uTextureMix, (hC - hU) * 0.85 * uTextureMix, 0.0));

    float ndotl = dot(terrainN, L);
    float dayMix = smoothstep(-0.16, 0.2, ndotl);
    float diffuse = max(0.0, ndotl);

    vec3 baseSphereColor = vec3(0.025, 0.11, 0.28);
    vec3 dayColor = mix(baseSphereColor, texture2D(uDayMap, vUv).rgb, uTextureMix);
    vec3 nightLights = texture2D(uNightMap, vUv).rgb * uTextureMix;
    float oceanMask = mix(1.0, texture2D(uOceanMask, vUv).r, uTextureMix);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 46.0) * oceanMask * dayMix * 0.42;

    vec3 nightAmbient = dayColor * vec3(0.05, 0.1, 0.22);
    float nightMask = 1.0 - smoothstep(-0.24, 0.12, ndotl);
    vec3 nightColor = nightAmbient + nightLights * nightMask * 1.45;

    vec3 sunlitColor = dayColor * (0.18 + diffuse * 1.24) + vec3(1.0, 0.95, 0.86) * spec;

    float terminator = exp(-pow(ndotl * 4.8, 2.0));
    vec3 scatterBand = vec3(0.16, 0.56, 1.0) * terminator * 0.18;

    vec3 surface = mix(nightColor, sunlitColor, dayMix) + scatterBand;

    float fresnel = pow(1.0 - max(0.0, dot(normalize(vViewNormal), vec3(0.0, 0.0, 1.0))), 3.1);
    surface += vec3(0.1, 0.68, 1.0) * fresnel * (0.42 + dayMix * 0.72);

    gl_FragColor = vec4(surface, 1.0);
  }
`;

const ATMOSPHERE_VERTEX = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOSPHERE_FRAGMENT = `
  varying vec3 vNormal;
  uniform float uIntensity;
  uniform float uPower;
  uniform vec3 uColor;
  void main() {
    float intensity = pow(0.69 - dot(vNormal, vec3(0.0, 0.0, 1.0)), uPower);
    gl_FragColor = vec4(uColor, 1.0) * max(0.0, intensity) * uIntensity;
  }
`;

function createDummyTexture(r: number, g: number, b: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

function createSunFlareTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 3, 256, 256, 256);
  grad.addColorStop(0, 'rgba(255, 252, 240, 1)');
  grad.addColorStop(0.08, 'rgba(255, 232, 190, 0.92)');
  grad.addColorStop(0.24, 'rgba(255, 196, 130, 0.44)');
  grad.addColorStop(0.5, 'rgba(19, 170, 255, 0.2)');
  grad.addColorStop(1, 'rgba(2, 7, 19, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const streak = ctx.createLinearGradient(0, 256, 512, 256);
  streak.addColorStop(0, 'rgba(19, 170, 255, 0)');
  streak.addColorStop(0.32, 'rgba(140, 215, 255, 0.2)');
  streak.addColorStop(0.5, 'rgba(255, 246, 225, 0.62)');
  streak.addColorStop(0.68, 'rgba(140, 215, 255, 0.2)');
  streak.addColorStop(1, 'rgba(19, 170, 255, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, 250, 512, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function HeroPlanetarySystem({ storyStateRef }: EarthSceneProps) {
  const earthGroupRef = useRef<THREE.Group>(null);
  const earthMeshRef = useRef<THREE.Mesh>(null);
  const cloudsMeshRef = useRef<THREE.Mesh>(null);
  const satelliteGroupRef = useRef<THREE.Group>(null);

  const { camera } = useThree();
  const isMobile = storyStateRef.current.isMobile;

  const dummyTex = useMemo(() => createDummyTexture(8, 32, 80), []);
  const [realTextures, setRealTextures] = useState<EarthTextureSet | null>(() =>
    getLoadedRealEarthTextures()
  );
  const sunFlareTexture = useMemo(() => createSunFlareTexture(), []);
  const sunDirection = useMemo(() => new THREE.Vector3(-0.74, 0.48, 0.46).normalize(), []);

  useEffect(() => {
    if (realTextures) return undefined;
    let active = true;
    loadRealEarthTextures()
      .then((res) => {
        if (active) setRealTextures(res);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [realTextures]);

  const earthMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: EARTH_SURFACE_VERTEX,
        fragmentShader: EARTH_SURFACE_FRAGMENT,
        uniforms: {
          uDayMap: { value: realTextures?.dayMap ?? dummyTex },
          uNightMap: { value: realTextures?.nightLightsMap ?? dummyTex },
          uOceanMask: { value: realTextures?.oceanMaskMap ?? dummyTex },
          uBumpMap: { value: realTextures?.bumpMap ?? dummyTex },
          uSunDir: { value: sunDirection },
          uTextureMix: { value: realTextures ? 1.0 : 0.0 },
        },
      }),
    [sunDirection, dummyTex]
  );

  useEffect(() => {
    if (!realTextures) return;
    earthMaterial.uniforms.uDayMap.value = realTextures.dayMap;
    earthMaterial.uniforms.uNightMap.value = realTextures.nightLightsMap;
    earthMaterial.uniforms.uOceanMask.value = realTextures.oceanMaskMap;
    earthMaterial.uniforms.uBumpMap.value = realTextures.bumpMap;
    earthMaterial.needsUpdate = true;
  }, [earthMaterial, realTextures]);

  const innerAtmosphereMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX,
        fragmentShader: ATMOSPHERE_FRAGMENT,
        uniforms: {
          uIntensity: { value: 1.75 },
          uPower: { value: 3.3 },
          uColor: { value: new THREE.Color('#2bc0ff') },
        },
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  const outerAtmosphereMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX,
        fragmentShader: ATMOSPHERE_FRAGMENT,
        uniforms: {
          uIntensity: { value: 0.8 },
          uPower: { value: 2.1 },
          uColor: { value: new THREE.Color('#0755DB') },
        },
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      dummyTex.dispose();
      sunFlareTexture.dispose();
      earthMaterial.dispose();
      innerAtmosphereMat.dispose();
      outerAtmosphereMat.dispose();
    };
  }, [dummyTex, sunFlareTexture, earthMaterial, innerAtmosphereMat, outerAtmosphereMat]);

  const orbitPoints = useMemo(() => {
    const pts: [number, number, number][] = [];
    const radius = 5.4;
    const segments = 128;
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      pts.push([Math.cos(a) * radius, Math.sin(a) * 0.9, Math.sin(a) * radius]);
    }
    return pts;
  }, []);

  const targetCamPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const { progress, reducedMotion, isMobile: mobile } = storyStateRef.current;
    const elapsed = clock.getElapsedTime();
    const rotStep = reducedMotion ? 0 : dt;

    if (realTextures && earthMaterial.uniforms.uTextureMix.value < 1) {
      earthMaterial.uniforms.uTextureMix.value = Math.min(
        1,
        earthMaterial.uniforms.uTextureMix.value + dt * 2.5
      );
    }

    if (earthMeshRef.current) {
      earthMeshRef.current.rotation.y += rotStep * 0.032;
    }
    if (cloudsMeshRef.current) {
      cloudsMeshRef.current.rotation.y += rotStep * 0.044;
    }

    if (satelliteGroupRef.current) {
      const bob = reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.1;
      const sway = reducedMotion ? 0 : Math.cos(elapsed * 0.32) * 0.07;
      if (mobile) {
        satelliteGroupRef.current.position.set(-0.55 + sway, 4.15 + bob, 1.5);
      } else {
        satelliteGroupRef.current.position.set(-1.15 + sway, 4.45 + bob, 1.65);
      }
      satelliteGroupRef.current.rotation.set(
        0.32,
        -0.58 + (reducedMotion ? 0 : elapsed * 0.15),
        -0.24
      );
    }

    const heroScroll = Math.min(1, progress / 0.22);
    const camX = mobile ? 0.1 : THREE.MathUtils.lerp(0, 0.25, heroScroll);
    const camY = THREE.MathUtils.lerp(0.18, 0.38, heroScroll);
    const camZ = THREE.MathUtils.lerp(7.2, 6.85, heroScroll);

    targetCamPos.set(camX, camY, camZ);
    camera.position.lerp(targetCamPos, reducedMotion ? 1 : Math.min(1, dt * 6));
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <color attach="background" args={['#020713']} />

      <ambientLight intensity={0.28} color="#4d88c9" />
      <directionalLight position={[-6.5, 4.4, 4.8]} intensity={3.2} color="#fff7eb" />
      <directionalLight position={[5, 2, -4]} intensity={1.1} color="#4dc3ff" />
      <directionalLight position={[1.5, -5.0, 2.5]} intensity={1.35} color="#1388ff" />

      <Stars
        radius={48}
        depth={30}
        count={isMobile ? 900 : 1800}
        factor={2.4}
        saturation={0.2}
        fade
        speed={0.15}
      />

      <group
        ref={earthGroupRef}
        position={isMobile ? [1.75, -3.05, -0.75] : [3.45, -2.85, -0.6]}
      >
        <mesh ref={earthMeshRef} material={earthMaterial} rotation={[0.18, 2.65, -0.18]}>
          <sphereGeometry args={[4.35, isMobile ? 44 : 64, isMobile ? 44 : 64]} />
        </mesh>

        {realTextures && (
          <mesh ref={cloudsMeshRef} rotation={[0.18, 2.65, -0.18]}>
            <sphereGeometry args={[4.4, isMobile ? 40 : 56, isMobile ? 40 : 56]} />
            <meshStandardMaterial
              map={realTextures.cloudsMap}
              transparent
              opacity={0.74}
              roughness={0.92}
              depthWrite={false}
            />
          </mesh>
        )}

        <mesh material={innerAtmosphereMat}>
          <sphereGeometry args={[4.66, isMobile ? 36 : 52, isMobile ? 36 : 52]} />
        </mesh>
        <mesh material={outerAtmosphereMat}>
          <sphereGeometry args={[4.88, isMobile ? 32 : 48, isMobile ? 32 : 48]} />
        </mesh>

        <sprite position={[-3.05, 2.95, 1.35]} scale={[4.1, 4.1, 1]}>
          <spriteMaterial
            map={sunFlareTexture}
            blending={THREE.AdditiveBlending}
            transparent
            depthWrite={false}
            opacity={0.95}
          />
        </sprite>

        <Line
          points={orbitPoints}
          color="#24bdff"
          lineWidth={1.35}
          transparent
          opacity={0.42}
        />

        <group ref={satelliteGroupRef}>
          <SatelliteModel scale={isMobile ? 0.44 : 0.62} />
        </group>
      </group>
    </>
  );
}

export function EarthScene({ storyStateRef }: EarthSceneProps) {
  const webglReady = useMemo(() => isWebGLAvailable(), []);

  if (!webglReady) {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#020713]"
        aria-hidden="true"
      >
        <div
          className="absolute -bottom-64 right-[-15%] h-[760px] w-[1100px] rounded-full opacity-80"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(19, 170, 255, 0.42) 0%, rgba(7, 85, 219, 0.25) 35%, rgba(2, 7, 19, 0) 70%)',
          }}
        />
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#020713]" aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.18, 7.2], fov: 40, near: 0.1, far: 100 }}
        gl={{
          antialias: true,
          powerPreference: 'default',
          alpha: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.16,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
          });
        }}
      >
        <HeroPlanetarySystem storyStateRef={storyStateRef} />
      </Canvas>
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(2,7,19,0.72) 0%, rgba(2,7,19,0.28) 48%, rgba(2,7,19,0.08) 100%), linear-gradient(180deg, transparent 70%, #020713 100%)',
        }}
      />
    </div>
  );
}
