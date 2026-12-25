import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { SubsystemId } from '../assets/spacecraft/subsystems';

interface SatelliteModelProps {
  highlightedSubsystem?: SubsystemId | null;
  onSelectSubsystem?: (id: SubsystemId) => void;
  autoFloat?: boolean;
  scale?: number;
}

let cachedSolarTexture: THREE.CanvasTexture | null = null;
let cachedFoilBump: THREE.CanvasTexture | null = null;

function getSolarCellTexture(): THREE.CanvasTexture {
  if (cachedSolarTexture) return cachedSolarTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#06193d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cols = 10;
  const rows = 4;
  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = c * cellW;
      const y = r * cellH;
      const grad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
      grad.addColorStop(0, '#0d3f8f');
      grad.addColorStop(0.45, '#1962cc');
      grad.addColorStop(1, '#092b63');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      ctx.strokeStyle = 'rgba(205, 236, 255, 0.36)';
      ctx.lineWidth = 1;
      for (let line = 1; line <= 3; line += 1) {
        const ly = y + (cellH / 4) * line;
        ctx.beginPath();
        ctx.moveTo(x + 3, ly);
        ctx.lineTo(x + cellW - 3, ly);
        ctx.stroke();
      }
    }
  }

  ctx.strokeStyle = '#9bb8d6';
  ctx.lineWidth = 3;
  for (let c = 0; c <= cols; c += 1) {
    ctx.beginPath();
    ctx.moveTo(c * cellW, 0);
    ctx.lineTo(c * cellW, canvas.height);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r += 1) {
    ctx.beginPath();
    ctx.moveTo(0, r * cellH);
    ctx.lineTo(canvas.width, r * cellH);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedSolarTexture = tex;
  return tex;
}

function getFoilBumpTexture(): THREE.CanvasTexture {
  if (cachedFoilBump) return cachedFoilBump;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);

  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const idx = (y * 128 + x) * 4;
      const crinkle =
        Math.sin(x * 0.34 + Math.cos(y * 0.25) * 2.2) *
        Math.cos(y * 0.36 + Math.sin(x * 0.28) * 2.0);
      const val = Math.round(128 + crinkle * 90);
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

export function SatelliteModel({
  highlightedSubsystem = null,
  onSelectSubsystem,
  autoFloat = false,
  scale = 1,
}: SatelliteModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const solarTexture = useMemo(() => getSolarCellTexture(), []);
  const foilBump = useMemo(() => getFoilBumpTexture(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (autoFloat && rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 0.9) * 0.055;
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.4 + Math.sin(t * 3.5) * 0.9;
    }
  });

  const handleClick = (id: SubsystemId) => (e: ThreeEvent<MouseEvent>) => {
    if (!onSelectSubsystem) return;
    e.stopPropagation();
    onSelectSubsystem(id);
  };

  const highlightEmissive = (id: SubsystemId) =>
    highlightedSubsystem === id ? '#13AAFF' : '#000000';
  const highlightIntensity = (id: SubsystemId) =>
    highlightedSubsystem === id ? 0.6 : 0;

  return (
    <group ref={rootRef} scale={scale}>
      <group>
        <mesh
          castShadow
          receiveShadow
          rotation={[0, 0, Math.PI / 2]}
          onClick={handleClick('power')}
        >
          <cylinderGeometry args={[0.58, 0.58, 1.72, 16]} />
          <meshStandardMaterial
            color="#b9cade"
            metalness={0.86}
            roughness={0.22}
            emissive={highlightEmissive('power')}
            emissiveIntensity={highlightIntensity('power')}
          />
        </mesh>

        {[-0.32, 0.24].map((xPos) => (
          <mesh
            key={xPos}
            rotation={[0, 0, Math.PI / 2]}
            position={[xPos, 0, 0]}
            onClick={handleClick('thermal')}
          >
            <cylinderGeometry args={[0.605, 0.605, 0.44, 12]} />
            <meshStandardMaterial
              color="#dfa43b"
              bumpMap={foilBump}
              bumpScale={0.025}
              metalness={0.9}
              roughness={0.22}
              emissive={highlightEmissive('thermal')}
              emissiveIntensity={highlightIntensity('thermal')}
            />
          </mesh>
        ))}

        {[-0.76, -0.55, -0.06, 0.49, 0.82].map((xPos) => (
          <mesh key={xPos} rotation={[0, 0, Math.PI / 2]} position={[xPos, 0, 0]}>
            <cylinderGeometry args={[0.63, 0.63, 0.055, 24]} />
            <meshStandardMaterial color="#506982" metalness={0.9} roughness={0.24} />
          </mesh>
        ))}

        {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((angle) => (
          <mesh
            key={angle}
            rotation={[0, 0, Math.PI / 2]}
            position={[0, Math.cos(angle) * 0.62, Math.sin(angle) * 0.62]}
          >
            <cylinderGeometry args={[0.022, 0.022, 1.56, 8]} />
            <meshStandardMaterial color="#7b93ad" metalness={0.88} roughness={0.24} />
          </mesh>
        ))}

        <group position={[0.08, 0.58, 0]} onClick={handleClick('obc')}>
          <mesh>
            <boxGeometry args={[0.68, 0.16, 0.52]} />
            <meshStandardMaterial
              color="#223b57"
              metalness={0.8}
              roughness={0.28}
              emissive={highlightedSubsystem === 'obc' ? '#13AAFF' : '#0b2c4d'}
              emissiveIntensity={highlightedSubsystem === 'obc' ? 0.8 : 0.25}
            />
          </mesh>
          {[-0.2, 0.2].map((zOff) => (
            <mesh key={zOff} position={[-0.22, 0.28, zOff]} rotation={[0, 0, -0.2]}>
              <cylinderGeometry args={[0.008, 0.012, 0.45, 6]} />
              <meshStandardMaterial color="#cbdcf0" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>

        <mesh position={[-0.22, 0, -0.61]} onClick={handleClick('thermal')}>
          <boxGeometry args={[0.72, 0.38, 0.07]} />
          <meshStandardMaterial
            color="#e3edf7"
            metalness={0.75}
            roughness={0.18}
            emissive={highlightEmissive('thermal')}
            emissiveIntensity={highlightIntensity('thermal')}
          />
        </mesh>

        <group position={[-0.98, 0, 0]} onClick={handleClick('adcs')}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.28, 0.48, 0.28, 20]} />
            <meshStandardMaterial
              color="#4f6178"
              metalness={0.92}
              roughness={0.22}
              emissive={highlightEmissive('adcs')}
              emissiveIntensity={highlightIntensity('adcs')}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.18, 0, 0]}>
            <cylinderGeometry args={[0.19, 0.3, 0.22, 20, 1, true]} />
            <meshStandardMaterial
              color="#222d3b"
              metalness={0.95}
              roughness={0.25}
              side={THREE.DoubleSide}
            />
          </mesh>
          {[0.45, -0.45].map((yPos) => (
            <mesh key={yPos} position={[0.05, yPos, 0]}>
              <cylinderGeometry args={[0.03, 0.05, 0.1, 10]} />
              <meshStandardMaterial color="#8fa5bd" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>

        <group position={[0.98, 0, 0]} onClick={handleClick('adcs')}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.45, 0.58, 0.28, 24]} />
            <meshStandardMaterial
              color="#697f99"
              metalness={0.88}
              roughness={0.24}
              emissive={highlightEmissive('adcs')}
              emissiveIntensity={highlightIntensity('adcs')}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.15, 0, 0]}>
            <torusGeometry args={[0.34, 0.04, 12, 28]} />
            <meshStandardMaterial color="#a6bad0" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.14, 0, 0]}>
            <cylinderGeometry args={[0.29, 0.29, 0.04, 28]} />
            <meshStandardMaterial
              color="#051c38"
              metalness={0.96}
              roughness={0.08}
              emissive="#13AAFF"
              emissiveIntensity={highlightedSubsystem === 'adcs' ? 1.0 : 0.42}
            />
          </mesh>
        </group>
      </group>

      <group
        position={[0.32, -0.34, 0.78]}
        rotation={[0.52, 0.24, 0]}
        onClick={handleClick('comms')}
      >
        <mesh position={[0, 0.16, -0.24]} rotation={[0.5, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 0.5, 10]} />
          <meshStandardMaterial color="#8fa6bf" metalness={0.88} roughness={0.24} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <sphereGeometry args={[0.54, 32, 18, 0, Math.PI * 2, 0, 0.96]} />
          <meshStandardMaterial
            color="#e3ecf5"
            metalness={0.82}
            roughness={0.18}
            side={THREE.DoubleSide}
            emissive={highlightEmissive('comms')}
            emissiveIntensity={highlightIntensity('comms')}
          />
        </mesh>
        {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((a) => (
          <mesh
            key={a}
            position={[Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.22]}
            rotation={[Math.sin(a) * 0.55, -Math.cos(a) * 0.55, 0]}
          >
            <cylinderGeometry args={[0.012, 0.012, 0.44, 6]} />
            <meshStandardMaterial color="#9db4cc" metalness={0.88} roughness={0.25} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.055, 0.24, 12]} />
          <meshStandardMaterial color="#425870" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, 0.49]}>
          <sphereGeometry args={[0.045, 14, 14]} />
          <meshStandardMaterial
            color="#13AAFF"
            emissive="#13AAFF"
            emissiveIntensity={1.1}
          />
        </mesh>
      </group>

      <mesh ref={beaconRef} position={[0.1, 0.69, 0]}>
        <sphereGeometry args={[0.038, 12, 12]} />
        <meshStandardMaterial color="#13AAFF" emissive="#13AAFF" emissiveIntensity={1.6} />
      </mesh>

      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[0, 0, side * 0.66]}
          rotation={[side * 0.12, 0, 0]}
          onClick={handleClick('solar')}
        >
          <mesh position={[0, 0, side * 0.34]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.052, 0.76, 12]} />
            <meshStandardMaterial color="#8fa5bd" metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, side * 0.68]}>
            <boxGeometry args={[0.72, 0.05, 0.06]} />
            <meshStandardMaterial color="#7087a1" metalness={0.88} roughness={0.26} />
          </mesh>

          {[1.22, 2.34].map((dist) => (
            <group key={dist} position={[0, 0, side * dist]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[1.04, 0.032, 1.02]} />
                <meshStandardMaterial
                  map={solarTexture}
                  metalness={0.74}
                  roughness={0.14}
                  emissive={highlightedSubsystem === 'solar' ? '#13AAFF' : '#08204a'}
                  emissiveIntensity={highlightedSubsystem === 'solar' ? 0.6 : 0.24}
                />
              </mesh>
              <mesh>
                <boxGeometry args={[1.07, 0.024, 1.05]} />
                <meshStandardMaterial
                  color="#8ba6c4"
                  metalness={0.88}
                  roughness={0.25}
                  wireframe
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
