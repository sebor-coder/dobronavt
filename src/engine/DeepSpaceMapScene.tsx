import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CELESTIAL_BODIES } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { mapLabelDomRefs, mapLabelHoveredId } from './mapLabelProjection';
import { PlanetRenderer } from './PlanetRenderer';

export const deepSpaceCameraResetRef = { requested: false };

export function resetDeepSpaceCamera(): void {
  deepSpaceCameraResetRef.requested = true;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 3.0, 15.8);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);
const DRAG_CLICK_THRESHOLD_PX = 8;

const DEEP_POSITIONS: Record<string, [number, number, number]> = {
  'black-hole': [-4.4, 0.25, 0.8],
  nebula: [3.8, 1.5, -1.0],
  exoplanet: [3.6, -1.5, 1.4],
  galaxy: [-0.7, 2.35, -3.0],
};

const _proj = new THREE.Vector3();

export interface DeepSpaceMapSceneProps {
  paused?: boolean;
  visible?: boolean;
}

export function DeepSpaceMapScene({ paused = false, visible = false }: DeepSpaceMapSceneProps) {
  const { camera, gl, size } = useThree();
  const openObject = useAppStore((s) => s.openObject);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef({ x: 0, y: 0 });
  const hitGeo = useMemo(() => new THREE.SphereGeometry(1.65, 14, 10), []);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ visible: false }), []);

  const routeLine = useMemo(() => {
    const pts = [
      new THREE.Vector3(...DEEP_POSITIONS.galaxy),
      new THREE.Vector3(...DEEP_POSITIONS['black-hole']),
      new THREE.Vector3(...DEEP_POSITIONS.exoplanet),
      new THREE.Vector3(...DEEP_POSITIONS.nebula),
      new THREE.Vector3(...DEEP_POSITIONS.galaxy),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: '#6C8CE8',
      transparent: true,
      opacity: 0.35,
    });
    return { geo, mat };
  }, []);

  const deepBodies = useMemo(
    () => CELESTIAL_BODIES.filter((b) => b.mapZone === 'deep_space'),
    []
  );

  useEffect(() => {
    return () => {
      hitGeo.dispose();
      hitMat.dispose();
      routeLine.geo.dispose();
      routeLine.mat.dispose();
    };
  }, [hitGeo, hitMat, routeLine]);

  useEffect(() => {
    if (!visible) {
      setHoveredId(null);
      mapLabelHoveredId.current = null;
      return;
    }
    deepSpaceCameraResetRef.requested = false;
    camera.position.copy(DEFAULT_CAM_POS);
    camera.lookAt(DEFAULT_CAM_TARGET);
    if (controlsRef.current) {
      controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
      controlsRef.current.update();
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [camera, visible]);

  useEffect(() => {
    if (!visible) return;
    const dom = gl.domElement;
    const onDown = (e: PointerEvent) => {
      pointerDownRef.current.x = e.clientX;
      pointerDownRef.current.y = e.clientY;
    };
    dom.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      dom.removeEventListener('pointerdown', onDown);
    };
  }, [gl, visible]);

  useFrame((_, delta) => {
    if (paused || !visible) return;
    const dt = Math.min(delta, 0.05);

    if (deepSpaceCameraResetRef.requested && controlsRef.current) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(DEFAULT_CAM_POS, alpha);
      controlsRef.current.target.lerp(DEFAULT_CAM_TARGET, alpha);
      controlsRef.current.update();
      if (camera.position.distanceTo(DEFAULT_CAM_POS) < 0.03) {
        camera.position.copy(DEFAULT_CAM_POS);
        controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
        controlsRef.current.update();
        deepSpaceCameraResetRef.requested = false;
      }
    }

    for (let i = 0; i < deepBodies.length; i++) {
      const body = deepBodies[i];
      const pos = DEEP_POSITIONS[body.id];
      const el = mapLabelDomRefs[body.id];
      if (!pos || !el) continue;
      _proj.set(pos[0], pos[1] - (body.visual.mapScale + 0.55), pos[2]).project(camera);
      const vis = visible && _proj.z >= -1 && _proj.z <= 1;
      if (!vis) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      const px = Math.min(Math.max((_proj.x * 0.5 + 0.5) * size.width, 80), size.width - 80);
      const py = Math.min(Math.max((-_proj.y * 0.5 + 0.5) * size.height, 96), size.height - 150);
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
    }
  });

  return (
    <group name="deep-space-map-scene" visible={visible}>
      <ambientLight intensity={visible ? 0.48 : 0} color="#A4B6FA" />
      <pointLight position={[0, 3, 6]} intensity={visible ? 28 : 0} distance={40} decay={1} color="#E6ECFF" />
      <directionalLight position={[-6, 4, 8]} intensity={visible ? 1.1 : 0} color="#FFE4C2" />

      {visible && (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableRotate
          minAzimuthAngle={-Infinity}
          maxAzimuthAngle={Infinity}
          minPolarAngle={0.18}
          maxPolarAngle={Math.PI - 0.18}
          enableZoom
          minDistance={6.5}
          maxDistance={26}
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
          onStart={() => {
            deepSpaceCameraResetRef.requested = false;
            setHoveredId(null);
            mapLabelHoveredId.current = null;
          }}
        />
      )}

      {/* Subtle route constellation lines connecting all 4 Deep Space worlds */}
      <lineLoop geometry={routeLine.geo} material={routeLine.mat} raycast={() => null} />

      {deepBodies.map((body) => {
        const pos = DEEP_POSITIONS[body.id] ?? [0, 0, 0];
        const isHov = hoveredId === body.id || mapLabelHoveredId.current === body.id;
        return (
          <group key={body.id} position={pos} scale={isHov ? 1.09 : 1}>
            <PlanetRenderer body={body} radius={body.visual.mapScale} paused={paused} />
            <mesh
              geometry={hitGeo}
              material={hitMat}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                if (
                  Math.hypot(
                    e.clientX - pointerDownRef.current.x,
                    e.clientY - pointerDownRef.current.y
                  ) > DRAG_CLICK_THRESHOLD_PX
                ) {
                  return;
                }
                openObject(body.id);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredId(body.id);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHoveredId(null);
                document.body.style.cursor = 'auto';
              }}
            />
          </group>
        );
      })}
    </group>
  );
}
