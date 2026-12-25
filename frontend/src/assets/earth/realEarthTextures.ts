import * as THREE from 'three';

export interface EarthTextureSet {
  dayMap: THREE.Texture;
  nightLightsMap: THREE.Texture;
  cloudsMap: THREE.Texture;
  bumpMap: THREE.Texture;
  oceanMaskMap: THREE.Texture;
  dispose: () => void;
}

const REAL_TEXTURE_URLS = {
  dayMap: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg',
  nightLightsMap: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
  bumpMap: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png',
  oceanMaskMap: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png',
  cloudsMap:
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_clouds_1024.png',
};

let cachedRealSet: EarthTextureSet | null = null;
let cachedRealPromise: Promise<EarthTextureSet> | null = null;

function loadRemoteTexture(
  loader: THREE.TextureLoader,
  url: string,
  srgb: boolean
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(err)
    );
  });
}

export function getLoadedRealEarthTextures(): EarthTextureSet | null {
  return cachedRealSet;
}

export function loadRealEarthTextures(): Promise<EarthTextureSet> {
  if (cachedRealSet) return Promise.resolve(cachedRealSet);
  if (cachedRealPromise) return cachedRealPromise;

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  cachedRealPromise = Promise.all([
    loadRemoteTexture(loader, REAL_TEXTURE_URLS.dayMap, true),
    loadRemoteTexture(loader, REAL_TEXTURE_URLS.nightLightsMap, true),
    loadRemoteTexture(loader, REAL_TEXTURE_URLS.bumpMap, false),
    loadRemoteTexture(loader, REAL_TEXTURE_URLS.oceanMaskMap, false),
    loadRemoteTexture(loader, REAL_TEXTURE_URLS.cloudsMap, true),
  ])
    .then(([dayMap, nightLightsMap, bumpMap, oceanMaskMap, cloudsMap]) => {
      cachedRealSet = {
        dayMap,
        nightLightsMap,
        cloudsMap,
        bumpMap,
        oceanMaskMap,
        dispose: () => {},
      };
      return cachedRealSet;
    })
    .catch((err) => {
      cachedRealPromise = null;
      throw err;
    });

  return cachedRealPromise;
}

if (typeof window !== 'undefined') {
  void loadRealEarthTextures().catch(() => {});
}
