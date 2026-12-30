import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getCelestialBody } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { PlanetRenderer } from './PlanetRenderer';

export const zoomControlRef = { delta: 0 };

export function requestInspectZoom(delta: number): void {
  zoomControlRef.delta += delta;
}

const SCRATCH_DIR = new THREE.Vector3();
const INSPECT_KEY_LIGHT_POS: [number, number, number] = [6, 3.5, 5];

export interface ObjectInspectSceneProps {
  bodyId?: string;
  paused?: boolean;
  spinBoost?: boolean;
  wonderPulseNonce?: number;
  onDirectPlanetTap?: () => void;
}

export function ObjectInspectScene({
  bodyId: bodyIdProp,
  paused = false,
  spinBoost = false,
  wonderPulseNonce = 0,
  onDirectPlanetTap,
}: ObjectInspectSceneProps) {
  const { camera, gl } = useThree();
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
  const pointerDownRef = useRef({ x: 0, y: 0 });
  const lastClientRef = useRef({ x: 0, y: 0 });

  const inspectRadius = body?.visual.inspectRadius ?? 1.5;
  const hasWideRings = Boolean(body?.visual.rings);
  const minDistance = inspectRadius * (hasWideRings ? 2.6 : 2.35);
  const maxDistance = inspectRadius * (hasWideRings ? 6.8 : 6.0);
  const defaultDistance = inspectRadius * (hasWideRings ? 4.95 : 4.4);

  useEffect(() => {
    const dom = gl.domElement;
    const onDown = (e: PointerEvent) => {
      pointerDownRef.current.x = e.clientX;
      pointerDownRef.current.y = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      lastClientRef.current.x = e.clientX;
      lastClientRef.current.y = e.clientY;
    };
    dom.addEventListener('pointerdown', onDown, { passive: true });
    dom.addEventListener('pointerup', onUp, { passive: true });
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
    };
  }, [gl]);

  useEffect(() => {
    zoomControlRef.delta = 0;
    startAzimuthRef.current = null;
    rotatedMarkedRef.current = false;

    camera.position.set(0.15, inspectRadius * (hasWideRings ? 0.95 : 0.42), defaultDistance);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [bodyId, camera, inspectRadius, defaultDistance, hasWideRings]);

  useFrame((_, delta) => {
    if (paused) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);
    const desiredTargetX = isCutawayOpen ? inspectRadius * 0.52 : 0;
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
      <ambientLight intensity={isStar ? 0.55 : 0.42} color="#8FA9E0" />
      <directionalLight
        position={INSPECT_KEY_LIGHT_POS}
        intensity={isStar ? 0.9 : 2.3}
        color="#FFF6E5"
      />
      <directionalLight position={[-5, -2, -5]} intensity={0.68} color="#5880DC" />

      <PlanetRenderer
        body={body}
        radius={inspectRadius}
        cutawayOpen={isCutawayOpen}
        selectedLayerId={selectedLayerId}
        onSelectLayer={(layerId) => selectLayer(layerId, body.id)}
        showPhoton={body.id === 'sun'}
        paused={paused}
        sunWorldPos={INSPECT_KEY_LIGHT_POS}
        spinBoost={spinBoost}
        wonderPulseNonce={wonderPulseNonce}
        onPlanetTap={() => {
          const dx = lastClientRef.current.x - pointerDownRef.current.x;
          const dy = lastClientRef.current.y - pointerDownRef.current.y;
          if (Math.hypot(dx, dy) > 9) return;
          onDirectPlanetTap?.();
        }}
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
