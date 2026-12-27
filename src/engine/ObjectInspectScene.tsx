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
const INSPECT_KEY_LIGHT_POS: [number, number, number] = [6, 3.5, 5];

export interface ObjectInspectSceneProps {
  bodyId?: string;
  paused?: boolean;
}

/**
 * Large close-up 3D planet inspection scene with dramatic atlas-grade lighting,
 * full free 360° OrbitControls, quarter-cutaway layer selection, and +/- zoom commands.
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
  const minDistance = inspectRadius * 2.4;
  const maxDistance = inspectRadius * 6.0;
  const defaultDistance = inspectRadius * 4.55;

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

  // Smoothly shift target right when cutaway drawer opens so sphere slides left (clear of drawer)
  // and apply external zoom +/- smoothly without React setState or allocations
  useFrame((_, delta) => {
    if (paused) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);
    const desiredTargetX = isCutawayOpen ? inspectRadius * 0.56 : 0;
    const tDiff = desiredTargetX - controls.target.x;
    if (Math.abs(tDiff) > 0.002) {
      const shift = tDiff * (1 - Math.exp(-7 * dt));
      controls.target.x += shift;
      camera.position.x += shift;
      controls.update();
    }

    if (Math.abs(zoomControlRef.delta) > 0.001) {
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
      {/* Dramatic atlas-grade key + balanced cool blue fill so Mars shadow side stays readable */}
      <ambientLight intensity={isStar ? 0.55 : 0.36} color="#8FA9E0" />
      <directionalLight
        position={INSPECT_KEY_LIGHT_POS}
        intensity={isStar ? 0.9 : 2.25}
        color="#FFF6E5"
      />
      <directionalLight position={[-5, -2, -5]} intensity={0.62} color="#5880DC" />

      <PlanetRenderer
        body={body}
        radius={inspectRadius}
        cutawayOpen={isCutawayOpen}
        selectedLayerId={selectedLayerId}
        onSelectLayer={(layerId) => selectLayer(layerId, body.id)}
        showPhoton={body.id === 'sun'}
        paused={paused}
        sunWorldPos={INSPECT_KEY_LIGHT_POS}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableRotate
        minAzimuthAngle={-Infinity}
        maxAzimuthAngle={Infinity}
        minPolarAngle={0.08}
        maxPolarAngle={Math.PI - 0.08}
        enableZoom
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.76}
        zoomSpeed={0.85}
        minDistance={minDistance}
        maxDistance={maxDistance}
        onStart={handleOrbitStart}
        onChange={handleOrbitChange}
      />
    </group>
  );
}
