import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getCelestialBody } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { PlanetRenderer } from './PlanetRenderer';

/**
 * Shared store-free ref for external HUD zoom +/- buttons.
 * Positive delta zooms IN (closer), negative delta zooms OUT (farther).
 */
export const zoomControlRef = { delta: 0 };

export function requestInspectZoom(delta: number): void {
  zoomControlRef.delta += delta;
}

const SCRATCH_DIR = new THREE.Vector3();

export interface ObjectInspectSceneProps {
  bodyId?: string;
  paused?: boolean;
}

/**
 * Large close-up 3D planet inspection scene with damped OrbitControls,
 * quarter-cutaway layer selection, and external +/- zoom command support.
 */
export function ObjectInspectScene({ bodyId: bodyIdProp, paused = false }: ObjectInspectSceneProps) {
  const { camera } = useThree();
  const storeBodyId = useAppStore((s) => s.selectedBodyId);
  const isCutawayOpen = useAppStore((s) => s.isCutawayOpen);
  const selectedLayerId = useAppStore((s) => s.selectedLayerId);
  const selectLayer = useAppStore((s) => s.selectLayer);
  const markPlanetRotated = useAppStore((s) => s.markPlanetRotated);

  const bodyId = bodyIdProp ?? storeBodyId;
  const body = getCelestialBody(bodyId ?? null);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const startAzimuthRef = useRef<number | null>(null);
  const rotatedMarkedRef = useRef(false);

  const inspectRadius = body?.visual.inspectRadius ?? 1.55;
  const minDistance = inspectRadius * 1.9;
  const maxDistance = inspectRadius * 4.8;
  const defaultDistance = inspectRadius * 3.05;

  // Position camera smoothly on object switch
  useEffect(() => {
    zoomControlRef.delta = 0;
    startAzimuthRef.current = null;
    rotatedMarkedRef.current = false;

    camera.position.set(0.15, inspectRadius * 0.42, defaultDistance);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [bodyId, camera, inspectRadius, defaultDistance]);

  // Apply external zoom +/- smoothly in useFrame without React setState or allocations
  useFrame((_, delta) => {
    if (paused) return;
    const controls = controlsRef.current;
    if (!controls) return;

    if (Math.abs(zoomControlRef.delta) > 0.001) {
      const dt = Math.min(delta, 0.05);
      const step = zoomControlRef.delta * (1 - Math.exp(-10 * dt));
      zoomControlRef.delta -= step;

      SCRATCH_DIR.subVectors(camera.position, controls.target);
      const dist = SCRATCH_DIR.length();
      const nextDist = THREE.MathUtils.clamp(dist - step, minDistance, maxDistance);
      SCRATCH_DIR.normalize().multiplyScalar(nextDist);
      camera.position.copy(controls.target).add(SCRATCH_DIR);
      controls.update();
    }
  });

  if (!body) return null;

  const isStar = body.visual.preset === 'star';

  const handleOrbitStart = () => {
    if (controlsRef.current && startAzimuthRef.current === null) {
      startAzimuthRef.current = controlsRef.current.getAzimuthalAngle();
    }
  };

  const handleOrbitChange = () => {
    if (rotatedMarkedRef.current || !controlsRef.current) return;
    if (startAzimuthRef.current === null) {
      startAzimuthRef.current = controlsRef.current.getAzimuthalAngle();
      return;
    }
    const diff = Math.abs(controlsRef.current.getAzimuthalAngle() - startAzimuthRef.current);
    if (diff > 0.14) {
      rotatedMarkedRef.current = true;
      markPlanetRotated(body.id);
    }
  };

  return (
    <group name={`inspect-scene-${body.id}`}>
      {/* Studio-balanced cosmic lighting for crisp planetary relief & cutaway layers */}
      <ambientLight intensity={isStar ? 0.85 : 0.42} color="#B8CCF5" />
      <directionalLight position={[5.2, 3.8, 6.2]} intensity={isStar ? 1.1 : 1.75} color="#FFF8EC" />
      <directionalLight position={[-5.5, -2.5, -4.5]} intensity={0.48} color="#4A72D4" />
      <hemisphereLight args={['#94B6F0', '#1E254D', 0.36]} />

      <PlanetRenderer
        body={body}
        radius={inspectRadius}
        cutawayOpen={isCutawayOpen}
        selectedLayerId={selectedLayerId}
        onSelectLayer={(layerId) => selectLayer(layerId, body.id)}
        showPhoton={body.id === 'sun'}
        paused={paused}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.72}
        zoomSpeed={0.85}
        minDistance={minDistance}
        maxDistance={maxDistance}
        onStart={handleOrbitStart}
        onChange={handleOrbitChange}
      />
    </group>
  );
}
