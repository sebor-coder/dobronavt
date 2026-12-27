import * as THREE from 'three';

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'specularMap',
  'envMap',
] as const;

function disposeTextureIfOwned(tex: unknown): void {
  if (tex instanceof THREE.Texture && tex.userData?.shared !== true) {
    tex.dispose();
  }
}

export function disposeMaterial(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    if (key in record) {
      disposeTextureIfOwned(record[key]);
    }
  }

  if (material instanceof THREE.ShaderMaterial && material.uniforms) {
    for (const uniform of Object.values(material.uniforms)) {
      disposeTextureIfOwned(uniform?.value);
    }
  }

  material.dispose();
}

/**
 * Safely disposes geometry, material(s), and non-shared textures
 * (`texture.userData?.shared !== true`) inside an Object3D subtree.
 */
export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const withGeo = child as { geometry?: THREE.BufferGeometry };
    if (withGeo.geometry && typeof withGeo.geometry.dispose === 'function') {
      if (withGeo.geometry.userData?.shared !== true) {
        withGeo.geometry.dispose();
      }
    }

    const withMat = child as { material?: THREE.Material | THREE.Material[] };
    if (withMat.material) {
      if (Array.isArray(withMat.material)) {
        for (const mat of withMat.material) {
          disposeMaterial(mat);
        }
      } else {
        disposeMaterial(withMat.material);
      }
    }
  });
}
