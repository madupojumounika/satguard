import * as THREE from 'three';

export interface ProceduralEarthTextures {
  dayMap: THREE.CanvasTexture;
  nightLightsMap: THREE.CanvasTexture;
  cloudsMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  oceanMaskMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmFast(x: number, y: number): number {
  return smoothNoise(x, y) * 0.62 + smoothNoise(x * 2.1, y * 2.1) * 0.38;
}

export function createProceduralEarthTextures(): ProceduralEarthTextures {
  const width = 256;
  const height = 128;

  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = width;
  dayCanvas.height = height;
  const dayCtx = dayCanvas.getContext('2d')!;

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = width;
  nightCanvas.height = height;
  const nightCtx = nightCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bumpCtx = bumpCanvas.getContext('2d')!;

  const oceanCanvas = document.createElement('canvas');
  oceanCanvas.width = width;
  oceanCanvas.height = height;
  const oceanCtx = oceanCanvas.getContext('2d')!;

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = width;
  cloudCanvas.height = height;
  const cloudCtx = cloudCanvas.getContext('2d')!;

  const dayData = dayCtx.createImageData(width, height);
  const nightData = nightCtx.createImageData(width, height);
  const bumpData = bumpCtx.createImageData(width, height);
  const oceanData = oceanCtx.createImageData(width, height);
  const cloudData = cloudCtx.createImageData(width, height);

  for (let py = 0; py < height; py += 1) {
    const v = py / height;
    const polarFactor = Math.abs(v - 0.5) * 2;

    for (let px = 0; px < width; px += 1) {
      const u = px / width;
      const idx = (py * width + px) * 4;
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * 2.1 + 3.4;
      const nz = Math.sin(angle) * 2.1 + 1.8;
      const ny = v * 4.0;

      const elevation = fbmFast(nx + ny * 0.25, nz + ny * 0.85);
      const isIce = polarFactor > 0.85;
      const isLand = elevation > 0.52;

      dayData.data[idx] = isIce ? 220 : isLand ? 34 : 8;
      dayData.data[idx + 1] = isIce ? 236 : isLand ? 82 : 38;
      dayData.data[idx + 2] = isIce ? 250 : isLand ? 58 : 108;
      dayData.data[idx + 3] = 255;

      const bump = isLand ? 160 : 20;
      bumpData.data[idx] = bump;
      bumpData.data[idx + 1] = bump;
      bumpData.data[idx + 2] = bump;
      bumpData.data[idx + 3] = 255;

      const ocean = isLand || isIce ? 0 : 255;
      oceanData.data[idx] = ocean;
      oceanData.data[idx + 1] = ocean;
      oceanData.data[idx + 2] = ocean;
      oceanData.data[idx + 3] = 255;

      const light = isLand && !isIce && elevation < 0.62 && hash2D(px, py) > 0.88 ? 220 : 0;
      nightData.data[idx] = light;
      nightData.data[idx + 1] = Math.round(light * 0.78);
      nightData.data[idx + 2] = Math.round(light * 0.42);
      nightData.data[idx + 3] = 255;

      const cNoise = fbmFast(nx * 1.7, nz * 1.7 + ny * 1.3);
      const cAlpha = cNoise > 0.56 ? Math.min(200, Math.round((cNoise - 0.56) * 520)) : 0;
      cloudData.data[idx] = 232;
      cloudData.data[idx + 1] = 244;
      cloudData.data[idx + 2] = 255;
      cloudData.data[idx + 3] = cAlpha;
    }
  }

  dayCtx.putImageData(dayData, 0, 0);
  nightCtx.putImageData(nightData, 0, 0);
  bumpCtx.putImageData(bumpData, 0, 0);
  oceanCtx.putImageData(oceanData, 0, 0);
  cloudCtx.putImageData(cloudData, 0, 0);

  const dayMap = new THREE.CanvasTexture(dayCanvas);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  dayMap.wrapS = THREE.RepeatWrapping;

  const nightLightsMap = new THREE.CanvasTexture(nightCanvas);
  nightLightsMap.colorSpace = THREE.SRGBColorSpace;
  nightLightsMap.wrapS = THREE.RepeatWrapping;

  const cloudsMap = new THREE.CanvasTexture(cloudCanvas);
  cloudsMap.colorSpace = THREE.SRGBColorSpace;
  cloudsMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const oceanMaskMap = new THREE.CanvasTexture(oceanCanvas);
  oceanMaskMap.wrapS = THREE.RepeatWrapping;

  return {
    dayMap,
    nightLightsMap,
    cloudsMap,
    bumpMap,
    oceanMaskMap,
    dispose: () => {
      dayMap.dispose();
      nightLightsMap.dispose();
      cloudsMap.dispose();
      bumpMap.dispose();
      oceanMaskMap.dispose();
    },
  };
}
