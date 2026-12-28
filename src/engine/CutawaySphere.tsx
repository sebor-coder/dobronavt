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

function darkenHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

/**
 * Quarter-cutaway (90° missing wedge) built purely with SphereGeometry and
 * clickable RingGeometry semicircular caps — zero CSG, crisp iPad performance.
 *
 * When a layer is selected, non-selected caps dim cleanly while the selected
 * layer pops slightly outward into the open wedge with a glowing cyan-white
 * semicircular selection frame so a 7-year-old instantly sees what is active.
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
  const highlightMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const coreHaloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  // Order layers outer -> inner so innermost core is rendered as a full sphere
  const sortedLayers = useMemo(() => {
    return [...layers].sort((a, b) => b.outerRatio - a.outerRatio);
  }, [layers]);

  const borderThickness = Math.max(0.015, radius * 0.014);

  const layerGeometries = useMemo(() => {
    return sortedLayers.map((layer) => {
      const outerR = Math.max(0.02, radius * layer.outerRatio);
      const innerR = Math.max(0, radius * layer.innerRatio);
      const isCore = layer.innerRatio <= 0.001;
      const bw = borderThickness;

      const shellGeo = isCore
        ? new THREE.SphereGeometry(outerR, 32, 22)
        : new THREE.SphereGeometry(outerR, 40, 28, Math.PI * 0.5, Math.PI * 1.5);

      const capGeo = isCore
        ? new THREE.CircleGeometry(outerR, 32, Math.PI * 0.5, Math.PI)
        : new THREE.RingGeometry(Math.max(0.005, innerR), outerR, 40, 1, Math.PI * 0.5, Math.PI);

      // Glowing border geometries for selected layer highlight
      const borderOuterGeo = isCore
        ? new THREE.RingGeometry(outerR * 1.03, outerR * 1.15, 44)
        : new THREE.RingGeometry(
            Math.max(0.005, outerR - bw * 0.85),
            outerR + bw * 0.85,
            48,
            1,
            Math.PI * 0.5,
            Math.PI
          );

      const borderInnerGeo = isCore
        ? null
        : new THREE.RingGeometry(
            Math.max(0.005, innerR - bw * 0.75),
            innerR + bw * 0.75,
            44,
            1,
            Math.PI * 0.5,
            Math.PI
          );

      const borderEdgeGeo = isCore
        ? null
        : new THREE.PlaneGeometry(bw * 1.65, Math.max(0.01, outerR - innerR));

      const coreHaloGeo = isCore ? new THREE.SphereGeometry(outerR * 1.17, 24, 18) : null;

      return {
        layer,
        outerR,
        innerR,
        isCore,
        shellGeo,
        capGeo,
        borderOuterGeo,
        borderInnerGeo,
        borderEdgeGeo,
        coreHaloGeo,
        dimColorHex: darkenHex(layer.colorHex, isStar ? 0.34 : 0.38),
      };
    });
  }, [sortedLayers, radius, borderThickness, isStar]);

  const wedgeGeo = useMemo(() => {
    return new THREE.SphereGeometry(radius, 32, 24, 0, Math.PI * 0.5);
  }, [radius]);

  const photonGeo = useMemo(() => new THREE.SphereGeometry(radius * 0.055, 12, 10), [radius]);
  const photonMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFF6C2',
        transparent: true,
        opacity: 0.96,
        toneMapped: false,
      }),
    []
  );

  // Shared highlight materials for the currently selected layer
  const highlightMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8BF9FF',
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    []
  );

  const coreHaloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8BF9FF',
        transparent: true,
        opacity: 0.34,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    highlightMatRef.current = highlightMat;
    coreHaloMatRef.current = coreHaloMat;
    return () => {
      for (const item of layerGeometries) {
        item.shellGeo.dispose();
        item.capGeo.dispose();
        item.borderOuterGeo.dispose();
        item.borderInnerGeo?.dispose();
        item.borderEdgeGeo?.dispose();
        item.coreHaloGeo?.dispose();
      }
    };
  }, [layerGeometries, highlightMat, coreHaloMat]);

  useEffect(() => {
    return () => {
      wedgeGeo.dispose();
      photonGeo.dispose();
      photonMat.dispose();
      highlightMat.dispose();
      coreHaloMat.dispose();
    };
  }, [wedgeGeo, photonGeo, photonMat, highlightMat, coreHaloMat]);

  useFrame((state, delta) => {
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
      innerLightRef.current.intensity = (isStar ? 2.1 : 1.25) * p;
    }

    // Gentle living pulse on the selected layer's glowing cyan border
    if (isOpen && selectedLayerId && highlightMatRef.current) {
      const pulse = 0.78 + Math.sin(state.clock.elapsedTime * 5.2) * 0.22;
      highlightMatRef.current.opacity = pulse;
      if (coreHaloMatRef.current) {
        coreHaloMatRef.current.opacity = 0.24 + Math.sin(state.clock.elapsedTime * 4.5) * 0.14;
      }
    }

    if (showPhoton && photonRef.current && p > 0.35) {
      photonPhaseRef.current = (photonPhaseRef.current + dt * 0.24) % 1;
      const t = photonPhaseRef.current;
      // Start photon outside the bright white core border (0.28) so it never looks like a grey dot inside the core
      const rNow = radius * (0.28 + t * 0.74);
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
    // Ignore drag-releases when rotating the 3D cutaway planet
    if (e.delta > 8) return;
    e.stopPropagation();
    onSelectLayer(layerId);
  };

  const hasSelection = isOpen && Boolean(selectedLayerId);

  return (
    <group ref={rootRef} rotation={[0, Math.PI * 0.25, 0]}>
      {/* Warm core point light illuminating the cutaway interior */}
      <pointLight
        ref={innerLightRef}
        color={isStar ? '#FFE6A8' : '#FFBF73'}
        intensity={isOpen ? (isStar ? 2.6 : 1.75) : 0}
        distance={4}
        decay={2}
        position={[WEDGE_OPEN_DIR.x * radius * 0.45, radius * 0.15, WEDGE_OPEN_DIR.z * radius * 0.45]}
      />

      {/* Concentric shell layers + clickable flat semicircular cross-section caps */}
      {layerGeometries.map(
        (
          {
            layer,
            outerR,
            innerR,
            isCore,
            shellGeo,
            capGeo,
            borderOuterGeo,
            borderInnerGeo,
            borderEdgeGeo,
            coreHaloGeo,
            dimColorHex,
          },
          idx
        ) => {
          const isSelected = isOpen && selectedLayerId === layer.id;
          const isDimmed = hasSelection && !isSelected;
          const isOuter = idx === 0;

          const baseCapColor = isDimmed ? dimColorHex : layer.colorHex;
          const emissiveHex = isSelected
            ? layer.emissiveHex ?? layer.colorHex
            : isDimmed
              ? '#050814'
              : layer.emissiveHex ?? '#111626';

          const shellEmissiveIntensity = isSelected
            ? 0.95
            : isDimmed
              ? isStar
                ? 0.08
                : 0.01
              : isStar
                ? 0.58
                : layer.emissiveHex
                  ? 0.32
                  : 0.04;

          const capEmissiveIntensity = isSelected
            ? 1.05
            : isDimmed
              ? 0.01
              : isStar
                ? 0.55
                : 0.24;

          // Slight offset so overlapping outer ring faces never z-fight on iPad GPU
          const capOffset = (layerGeometries.length - idx) * 0.0022;
          // Pop selected cap cleanly into the open (-X, +Z) wedge
          const popOffset = isSelected ? 0.034 : 0;
          const borderZ = 0.012;
          const midEdgeY = (innerR + outerR) * 0.5;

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
                    color={isDimmed ? '#6E7A94' : '#FFFFFF'}
                    roughness={isStar ? 0.45 : 0.78}
                    metalness={0.04}
                    emissive={isStar ? '#FF9420' : '#000000'}
                    emissiveMap={isStar ? outerMap : undefined}
                    emissiveIntensity={
                      isSelected
                        ? isStar
                          ? 1.15
                          : 0
                        : isDimmed
                          ? isStar
                            ? 0.26
                            : 0
                          : isStar
                            ? 0.88
                            : 0
                    }
                    side={THREE.DoubleSide}
                  />
                ) : (
                  <meshStandardMaterial
                    color={isDimmed ? dimColorHex : layer.colorHex}
                    emissive={emissiveHex}
                    emissiveIntensity={shellEmissiveIntensity}
                    roughness={layer.highlightEffect === 'molten' || isStar ? 0.42 : 0.72}
                    metalness={0.08}
                    side={isCore ? THREE.FrontSide : THREE.DoubleSide}
                  />
                )}
              </mesh>

              {/* Inner core unmistakable glowing cyan halo when selected */}
              {isCore && isSelected && coreHaloGeo && (
                <group>
                  <mesh geometry={coreHaloGeo} material={coreHaloMat} raycast={() => null} />
                  <mesh
                    geometry={borderOuterGeo}
                    material={highlightMat}
                    position={[0, 0, outerR * 0.08]}
                    raycast={() => null}
                  />
                  <mesh
                    geometry={borderOuterGeo}
                    material={highlightMat}
                    position={[-outerR * 0.08, 0, 0]}
                    rotation={[0, Math.PI * 0.5, 0]}
                    raycast={() => null}
                  />
                </group>
              )}

              {/* Flat semicircular cross-section caps for non-core concentric shells */}
              {!isCore && (
                <>
                  {/* Cap 1: z = 0 (-X half-plane), normal faces +Z into the open wedge */}
                  <group position={[0, 0, capOffset + popOffset]} rotation={[0, 0, 0]}>
                    <mesh
                      geometry={capGeo}
                      userData={{ layerId: layer.id }}
                      onClick={handleLayerPointerDown(layer.id)}
                    >
                      <meshStandardMaterial
                        color={baseCapColor}
                        emissive={emissiveHex}
                        emissiveIntensity={capEmissiveIntensity}
                        roughness={isSelected ? 0.35 : 0.62}
                        metalness={0.05}
                        side={THREE.DoubleSide}
                      />
                    </mesh>

                    {isSelected && (
                      <group position={[0, 0, borderZ]}>
                        <mesh
                          geometry={borderOuterGeo}
                          material={highlightMat}
                          raycast={() => null}
                        />
                        {borderInnerGeo && (
                          <mesh
                            geometry={borderInnerGeo}
                            material={highlightMat}
                            raycast={() => null}
                          />
                        )}
                        {borderEdgeGeo && (
                          <>
                            <mesh
                              geometry={borderEdgeGeo}
                              material={highlightMat}
                              position={[0, midEdgeY, 0]}
                              raycast={() => null}
                            />
                            <mesh
                              geometry={borderEdgeGeo}
                              material={highlightMat}
                              position={[0, -midEdgeY, 0]}
                              raycast={() => null}
                            />
                          </>
                        )}
                      </group>
                    )}
                  </group>

                  {/* Cap 2: x = 0 (+Z half-plane), normal faces -X into the open wedge */}
                  <group
                    position={[-(capOffset + popOffset), 0, 0]}
                    rotation={[0, Math.PI * 0.5, 0]}
                  >
                    <mesh
                      geometry={capGeo}
                      userData={{ layerId: layer.id }}
                      onClick={handleLayerPointerDown(layer.id)}
                    >
                      <meshStandardMaterial
                        color={baseCapColor}
                        emissive={emissiveHex}
                        emissiveIntensity={capEmissiveIntensity}
                        roughness={isSelected ? 0.35 : 0.62}
                        metalness={0.05}
                        side={THREE.DoubleSide}
                      />
                    </mesh>

                    {isSelected && (
                      <group position={[0, 0, -borderZ]}>
                        <mesh
                          geometry={borderOuterGeo}
                          material={highlightMat}
                          raycast={() => null}
                        />
                        {borderInnerGeo && (
                          <mesh
                            geometry={borderInnerGeo}
                            material={highlightMat}
                            raycast={() => null}
                          />
                        )}
                        {borderEdgeGeo && (
                          <>
                            <mesh
                              geometry={borderEdgeGeo}
                              material={highlightMat}
                              position={[0, midEdgeY, 0]}
                              raycast={() => null}
                            />
                            <mesh
                              geometry={borderEdgeGeo}
                              material={highlightMat}
                              position={[0, -midEdgeY, 0]}
                              raycast={() => null}
                            />
                          </>
                        )}
                      </group>
                    )}
                  </group>
                </>
              )}
            </group>
          );
        }
      )}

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
