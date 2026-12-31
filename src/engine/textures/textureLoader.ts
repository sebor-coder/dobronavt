import { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { ProceduralTextureId } from '@/types';
import {
  type ExtendedProceduralTextureId,
  generateProceduralTexture,
} from './procedural';

const MAX_PROCEDURAL_CACHE_SIZE = 18;

const proceduralCache = new Map<ExtendedProceduralTextureId, THREE.CanvasTexture>();
const realTextureCache = new Map<string, THREE.Texture>();
const pendingTextureCache = new Map<string, Promise<THREE.Texture>>();
const realBundleCache = new Map<ProceduralTextureId, PlanetTextureBundle>();
const pendingBundleCache = new Map<ProceduralTextureId, Promise<PlanetTextureBundle | null>>();

let sharedLoader: THREE.TextureLoader | null = null;

function getLoader(): THREE.TextureLoader {
  if (!sharedLoader) {
    sharedLoader = new THREE.TextureLoader();
  }
  return sharedLoader;
}

function getTextureUrl(filename: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}textures/${filename}`;
}

export interface PlanetTextureBundle {
  map: THREE.Texture;
  clouds?: THREE.Texture;
  night?: THREE.Texture;
  normal?: THREE.Texture;
  bump?: THREE.Texture;
  specular?: THREE.Texture;
  ring?: THREE.Texture;
  /** True once real NASA / Solar System Scope WebP maps are active. */
  isReal: boolean;
}

interface RealTextureSpec {
  map: string;
  clouds?: string;
  night?: string;
  normal?: string;
  bump?: string;
  specular?: string;
  ring?: string;
}

const REAL_TEXTURE_MANIFEST: Partial<Record<ProceduralTextureId, RealTextureSpec>> = {
  earth: {
    map: 'earth_day.webp',
    night: 'earth_night.webp',
    clouds: 'earth_clouds.webp',
    normal: 'earth_normal.webp',
    specular: 'earth_specular.webp',
  },
  moon: {
    map: 'moon_albedo.webp',
    bump: 'moon_bump.webp',
  },
  mars: {
    map: 'mars_albedo.webp',
    bump: 'mars_bump.webp',
  },
  sun: {
    map: 'sun_albedo.webp',
  },
  mercury: {
    map: 'mercury_albedo.webp',
    bump: 'mercury_bump.webp',
  },
  venus: {
    map: 'venus_surface.webp',
    clouds: 'venus_clouds.webp',
  },
  jupiter: {
    map: 'jupiter_albedo.webp',
  },
  saturn: {
    map: 'saturn_albedo.webp',
    ring: 'saturn_ring.webp',
  },
  uranus: {
    map: 'uranus_albedo.webp',
  },
  neptune: {
    map: 'neptune_albedo.webp',
  },
};

function configureTexture(tex: THREE.Texture, srgb: boolean, filename: string): THREE.Texture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData = {
    ...(tex.userData ?? {}),
    shared: true,
    filename,
  };
  return tex;
}

function loadSingleTextureAsync(filename: string, srgb = true): Promise<THREE.Texture> {
  const key = `${filename}:${srgb ? 'srgb' : 'linear'}`;
  const cached = realTextureCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const pending = pendingTextureCache.get(key);
  if (pending) {
    return pending;
  }

  const url = getTextureUrl(filename);
  const promise = new Promise<THREE.Texture>((resolve, reject) => {
    getLoader().load(
      url,
      (tex) => {
        const configured = configureTexture(tex, srgb, filename);
        realTextureCache.set(key, configured);
        pendingTextureCache.delete(key);
        resolve(configured);
      },
      undefined,
      (err) => {
        pendingTextureCache.delete(key);
        reject(err);
      }
    );
  });

  pendingTextureCache.set(key, promise);
  return promise;
}

function loadRealBundleAsync(id: ProceduralTextureId): Promise<PlanetTextureBundle | null> {
  const existing = realBundleCache.get(id);
  if (existing) {
    return Promise.resolve(existing);
  }

  const spec = REAL_TEXTURE_MANIFEST[id];
  if (!spec) {
    return Promise.resolve(null);
  }

  const pending = pendingBundleCache.get(id);
  if (pending) {
    return pending;
  }

  const promise = (async (): Promise<PlanetTextureBundle | null> => {
    try {
      const [map, clouds, night, normal, bump, specular, ring] = await Promise.all([
        loadSingleTextureAsync(spec.map, true),
        spec.clouds ? loadSingleTextureAsync(spec.clouds, true).catch(() => undefined) : Promise.resolve(undefined),
        spec.night ? loadSingleTextureAsync(spec.night, true).catch(() => undefined) : Promise.resolve(undefined),
        spec.normal ? loadSingleTextureAsync(spec.normal, false).catch(() => undefined) : Promise.resolve(undefined),
        spec.bump ? loadSingleTextureAsync(spec.bump, false).catch(() => undefined) : Promise.resolve(undefined),
        spec.specular ? loadSingleTextureAsync(spec.specular, false).catch(() => undefined) : Promise.resolve(undefined),
        spec.ring ? loadSingleTextureAsync(spec.ring, true).catch(() => undefined) : Promise.resolve(undefined),
      ]);

      const bundle: PlanetTextureBundle = {
        map,
        clouds,
        night,
        normal,
        bump,
        specular,
        ring,
        isReal: true,
      };
      realBundleCache.set(id, bundle);
      return bundle;
    } catch {
      // Keep procedural fallback silently on network/decode error
      return null;
    } finally {
      pendingBundleCache.delete(id);
    }
  })();

  pendingBundleCache.set(id, promise);
  return promise;
}

function getCachedProceduralTexture(id: ExtendedProceduralTextureId): THREE.CanvasTexture {
  const existing = proceduralCache.get(id);
  if (existing) {
    proceduralCache.delete(id);
    proceduralCache.set(id, existing);
    return existing;
  }

  if (proceduralCache.size >= MAX_PROCEDURAL_CACHE_SIZE) {
    const oldestKey = proceduralCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestTex = proceduralCache.get(oldestKey);
      proceduralCache.delete(oldestKey);
      oldestTex?.dispose();
    }
  }

  const created = generateProceduralTexture(id);
  created.userData = { ...(created.userData ?? {}), shared: true, proceduralId: id };
  proceduralCache.set(id, created);
  return created;
}

/**
 * Returns procedural CanvasTextures instantaneously (zero network dependency,
 * zero black-ball failure mode) using an LRU cache capped at 8 textures.
 */
export function getPlanetTextures(id: ProceduralTextureId): PlanetTextureBundle {
  const map = getCachedProceduralTexture(id);
  if (id === 'earth') {
    return {
      map,
      clouds: getCachedProceduralTexture('earth_clouds'),
      night: getCachedProceduralTexture('earth_night'),
      isReal: false,
    };
  }
  return { map, isReal: false };
}

/**
 * Returns the cached real NASA/Solar System Scope bundle immediately if ready,
 * otherwise returns the procedural fallback instantaneously and swaps in the real
 * WebP textures smoothly once loaded.
 */
export function usePlanetTextures(id: ProceduralTextureId): PlanetTextureBundle {
  const [bundle, setBundle] = useState<PlanetTextureBundle>(
    () => realBundleCache.get(id) ?? getPlanetTextures(id)
  );

  useEffect(() => {
    const cachedReal = realBundleCache.get(id);
    if (cachedReal) {
      setBundle(cachedReal);
      return;
    }

    setBundle(getPlanetTextures(id));

    if (!REAL_TEXTURE_MANIFEST[id]) {
      return;
    }

    let cancelled = false;
    void loadRealBundleAsync(id).then((loaded) => {
      if (!cancelled && loaded) {
        setBundle(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return bundle;
}

/**
 * Loads and caches a single WebP texture from `public/textures/<filename>`.
 * Returns null until loaded (never throws; graceful fallback).
 */
export function useSingleTexture(filename: string, srgb = true): THREE.Texture | null {
  const key = `${filename}:${srgb ? 'srgb' : 'linear'}`;
  const [texture, setTexture] = useState<THREE.Texture | null>(
    () => realTextureCache.get(key) ?? null
  );

  useEffect(() => {
    const cached = realTextureCache.get(key);
    if (cached) {
      setTexture(cached);
      return;
    }

    let cancelled = false;
    void loadSingleTextureAsync(filename, srgb)
      .then((loaded) => {
        if (!cancelled) {
          setTexture(loaded);
        }
      })
      .catch(() => {
        // Leave null so callers keep procedural fallback cleanly
      });

    return () => {
      cancelled = true;
    };
  }, [filename, srgb, key]);

  return texture;
}

export function disposeTextureCache(): void {
  for (const tex of proceduralCache.values()) {
    tex.dispose();
  }
  proceduralCache.clear();

  for (const tex of realTextureCache.values()) {
    tex.dispose();
  }
  realTextureCache.clear();
  pendingTextureCache.clear();
  realBundleCache.clear();
  pendingBundleCache.clear();
}
