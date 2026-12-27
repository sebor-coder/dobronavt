import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { CutawayLayerSpec } from '@/types';

export interface CutawaySphereProps {
  radius: number;
  layers: CutawayLayerSpec[];
  outerMap?: THREE.Texture;
  isStar?: boolean;
  isOpen: boolean;
  selectedLayerId: string | null;
  onSelectLayer: (layerId: string) => void;
  showPhoton?: boolean;
  paused?: boolean;
}

const WEDGE_OPEN_DIR = new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2);
const SCRATCH_VEC = new THREE.Vector3();

/**
 * Quarter-cutaway (90° missing wedge) built purely with SphereGeometry and
 * clickable RingGeometry semicircular caps — zero CSG, crisp iPad performance.
 *
 * SphereGeometry(r, 40, 28, Math.PI * 0.5, Math.PI * 1.5) leaves phi ∈ [0, π/2] open,
 * whose edges lie exactly on:
 *   - phi = π/2 -> +Z half-plane (x = 0)
 *   - phi = 2π  -> -X half-plane (z = 0)
 * Rotating the cutaway group by +π/4 aligns the missing quarter directly toward +Z.
 */
export function CutawaySphere({
  radius,
  layers,
  outerMap,
  isStar = false,
  isOpen,
  selectedLayerId,
  onSelectLayer,
  showPhoton = false,
  paused = false,
}: CutawaySphereProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const wedgeRef = useRef<THREE.Group | null>(null);
  const wedgeMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const innerLightRef = useRef<THREE.PointLight | null>(null);
  const photonRef = useRef<THREE.Mesh | null>(null);
  const openProgressRef = useRef(isOpen ? 1 : 0);
  const photonPhaseRef = useRef(0);

  // Order layers outer -> inner so innermost core is rendered as a full sphere
  const sortedLayers = useMemo(() => {
    return [...layers].sort((a, b) => b.outerRatio - a.outerRatio);
  }, [layers]);

  const layerGeometries = useMemo(() => {
    return sortedLayers.map((layer) => {
      const outerR = Math.max(0.02, radius * layer.outerRatio);
      const innerR = Math.max(0, radius * layer.innerRatio);
      const isCore = layer.innerRatio <= 0.001;

      const shellGeo = isCore
        ? new THREE.SphereGeometry(outerR, 32, 22)
        : new THREE.SphereGeometry(outerR, 40, 28, Math.PI * 0.5, Math.PI * 1.5);

      const capGeo = isCore
        ? new THREE.CircleGeometry(outerR, 32, Math.PI * 0.5, Math.PI)
        : new THREE.RingGeometry(Math.max(0.005, innerR), outerR, 36, 1, Math.PI * 0.5, Math.PI);

      // Edge 1 (phi = π/2 -> +Z half-plane): rotate -π/2 around Y maps -X half to -Z, so use +π/2!
      // Verify: R_y(+π/2) * (x, y, 0) = (0, y, -x). For x <= 0 (-X), -x >= 0 (+Z)! Exact!
      return { layer, outerR, innerR, isCore, shellGeo, capGeo };
    });
  }, [sortedLayers, radius]);

  const wedgeGeo = useMemo(() => {
    return new THREE.SphereGeometry(radius, 32, 24, 0, Math.PI * 0.5);
  }, [radius]);

  const photonGeo = useMemo(() => new THREE.SphereGeometry(radius * 0.055, 12, 10), [radius]);
  const photonMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFF9D6',
        transparent: true,
        opacity: 0.96,
      }),
    []
  );

  // Dispose imperatively created geometries and materials when rebuilt or unmounted
  useEffect(() => {
    return () => {
      for (const item of layerGeometries) {
        item.shellGeo.dispose();
        item.capGeo.dispose();
      }
      wedgeGeo.dispose();
      photonGeo.dispose();
      photonMat.dispose();
    };
  }, [layerGeometries, wedgeGeo, photonGeo, photonMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    const target = isOpen ? 1 : 0;
    const speed = 7.2; // ~0.45s smooth open/close
    const alpha = 1 - Math.exp(-speed * dt);
    openProgressRef.current += (target - openProgressRef.current) * alpha;
    if (Math.abs(target - openProgressRef.current) < 0.002) {
      openProgressRef.current = target;
    }

    const p = openProgressRef.current;

    if (wedgeRef.current) {
      SCRATCH_VEC.copy(WEDGE_OPEN_DIR).multiplyScalar(p * radius * 0.42);
      wedgeRef.current.position.copy(SCRATCH_VEC);
      wedgeRef.current.visible = p < 0.985;
    }
    if (wedgeMatRef.current) {
      wedgeMatRef.current.opacity = 1 - p;
      wedgeMatRef.current.transparent = p > 0.01;
    }
    if (innerLightRef.current) {
      innerLightRef.current.intensity = (isStar ? 3.2 : 1.9) * p;
    }

    if (showPhoton && photonRef.current && p > 0.35) {
      photonPhaseRef.current = (photonPhaseRef.current + dt * 0.24) % 1;
      const t = photonPhaseRef.current;
      // Gentle zigzag inside dense radiative zone, then smooth outward beam
      const rNow = radius * (0.1 + t * 0.94);
      const zig = Math.sin(t * Math.PI * 10) * radius * 0.045 * (1 - t * 0.7);
      const yLift = (t - 0.1) * radius * 0.18 + Math.cos(t * Math.PI * 7) * radius * 0.03;
      SCRATCH_VEC.copy(WEDGE_OPEN_DIR).multiplyScalar(rNow);
      photonRef.current.position.set(
        SCRATCH_VEC.x + zig,
        SCRATCH_VEC.y + yLift,
        SCRATCH_VEC.z + zig * 0.5
      );
      photonRef.current.visible = true;
    } else if (photonRef.current) {
      photonRef.current.visible = false;
    }
  });

  const handleLayerPointerDown = (layerId: string) => (e: ThreeEvent<MouseEvent>) => {
    if (!isOpen) return;
    e.stopPropagation();
    onSelectLayer(layerId);
  };

  return (
    <group ref={rootRef} rotation={[0, Math.PI * 0.25, 0]}>
      {/* Warm core point light illuminating the cutaway interior */}
      <pointLight
        ref={innerLightRef}
        color={isStar ? '#FFE6A8' : '#FFBF73'}
        intensity={isOpen ? (isStar ? 3.2 : 1.9) : 0}
        distance={4}
        decay={2}
        position={[WEDGE_OPEN_DIR.x * radius * 0.45, radius * 0.15, WEDGE_OPEN_DIR.z * radius * 0.45]}
      />

      {/* Concentric shell layers + clickable flat semicircular cross-section caps */}
      {layerGeometries.map(({ layer, isCore, shellGeo, capGeo }, idx) => {
        const isSelected = selectedLayerId === layer.id;
        const isOuter = idx === 0;
        const emissiveHex = layer.emissiveHex ?? (isSelected ? layer.colorHex : '#111626');
        const emissiveIntensity = isSelected
          ? 0.78
          : isStar
            ? 0.58
            : layer.emissiveHex
              ? 0.34
              : 0.04;

        // Slight offset so overlapping outer ring faces never z-fight on iPad GPU
        const capOffset = (layerGeometries.length - idx) * 0.0018;

        return (
          <group key={layer.id} userData={{ layerId: layer.id }}>
            {/* Curved shell */}
            <mesh
              geometry={shellGeo}
              userData={{ layerId: layer.id }}
              onClick={handleLayerPointerDown(layer.id)}
            >
              {isOuter && outerMap ? (
                <meshStandardMaterial
                  map={outerMap}
                  color="#FFFFFF"
                  roughness={isStar ? 0.45 : 0.82}
                  metalness={0.04}
                  emissive={isStar ? '#FF9420' : emissiveHex}
                  emissiveMap={isStar ? outerMap : undefined}
                  emissiveIntensity={isStar ? 0.92 : isSelected ? 0.45 : 0.05}
                  side={THREE.DoubleSide}
                />
              ) : (
                <meshStandardMaterial
                  color={layer.colorHex}
                  emissive={emissiveHex}
                  emissiveIntensity={emissiveIntensity}
                  roughness={layer.highlightEffect === 'molten' || isStar ? 0.42 : 0.72}
                  metalness={0.08}
                  side={isCore ? THREE.FrontSide : THREE.DoubleSide}
                />
              )}
            </mesh>

            {/* Flat semicircular cross-section caps for non-core concentric shells */}
            {!isCore && (
              <>
                {/* Cap at phi = 2π (-X half-plane) */}
                <mesh
                  geometry={capGeo}
                  position={[0, 0, capOffset]}
                  rotation={[0, 0, 0]}
                  userData={{ layerId: layer.id }}
                  onClick={handleLayerPointerDown(layer.id)}
                >
                  <meshStandardMaterial
                    color={layer.colorHex}
                    emissive={emissiveHex}
                    emissiveIntensity={isSelected ? 0.88 : isStar ? 0.62 : 0.25}
                    roughness={0.55}
                    metalness={0.05}
                    side={THREE.DoubleSide}
                  />
                </mesh>

                {/* Cap at phi = π/2 (+Z half-plane) */}
                <mesh
                  geometry={capGeo}
                  position={[capOffset, 0, 0]}
                  rotation={[0, Math.PI * 0.5, 0]}
                  userData={{ layerId: layer.id }}
                  onClick={handleLayerPointerDown(layer.id)}
                >
                  <meshStandardMaterial
                    color={layer.colorHex}
                    emissive={emissiveHex}
                    emissiveIntensity={isSelected ? 0.88 : isStar ? 0.62 : 0.25}
                    roughness={0.55}
                    metalness={0.05}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}

      {/* Animated sliding 90° outer quarter wedge (fades away as cutaway opens) */}
      <group ref={wedgeRef}>
        <mesh geometry={wedgeGeo}>
          <meshStandardMaterial
            ref={wedgeMatRef}
            map={outerMap}
            color={outerMap ? '#FFFFFF' : sortedLayers[0]?.colorHex ?? '#8AA0C8'}
            roughness={isStar ? 0.42 : 0.8}
            metalness={0.04}
            emissive={isStar ? '#FF9420' : '#0B1128'}
            emissiveMap={isStar ? outerMap : undefined}
            emissiveIntensity={isStar ? 0.9 : 0}
            transparent
            opacity={1}
          />
        </mesh>
      </group>

      {/* Slow solar photon escaping from the core outward when showPhoton is true */}
      {showPhoton && (
        <mesh ref={photonRef} geometry={photonGeo} material={photonMat} visible={false} />
      )}
    </group>
  );
}
