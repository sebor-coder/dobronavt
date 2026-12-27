import type * as THREE from 'three';
import type { ProceduralTextureId } from '@/types';
import {
  type ExtendedProceduralTextureId,
  generateProceduralTexture,
} from './procedural';

const MAX_CACHE_SIZE = 8;

const textureCache = new Map<ExtendedProceduralTextureId, THREE.CanvasTexture>();

export interface PlanetTextureBundle {
  map: THREE.CanvasTexture;
  clouds?: THREE.CanvasTexture;
  night?: THREE.CanvasTexture;
}

function getCachedTexture(id: ExtendedProceduralTextureId): THREE.CanvasTexture {
  const existing = textureCache.get(id);
  if (existing) {
    // Refresh LRU order (delete + re-insert moves key to end)
    textureCache.delete(id);
    textureCache.set(id, existing);
    return existing;
  }

  if (textureCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = textureCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestTex = textureCache.get(oldestKey);
      textureCache.delete(oldestKey);
      oldestTex?.dispose();
    }
  }

  const created = generateProceduralTexture(id);
  textureCache.set(id, created);
  return created;
}

/**
 * Returns procedural CanvasTextures instantaneously (zero network dependency,
 * zero black-ball failure mode) using an LRU cache capped at 8 textures.
 */
export function getPlanetTextures(id: ProceduralTextureId): PlanetTextureBundle {
  const map = getCachedTexture(id);
  if (id === 'earth') {
    return {
      map,
      clouds: getCachedTexture('earth_clouds'),
      night: getCachedTexture('earth_night'),
    };
  }
  return { map };
}

export function disposeTextureCache(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
