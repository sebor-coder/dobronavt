import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { URANUS_SPEC } from '@/data/celestial/uranus';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readUranusState } from './types';

const SNOW_COUNT = 120;
const _dummy = new THREE.Object3D();

const URANUS_ZERO_TILT = {
  ...URANUS_SPEC,
  visual: {
    ...URANUS_SPEC.visual,
    axialTiltDeg: 0,
  },
};

export default function UranusLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readUranusState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const tiltGroupRef = useRef<THREE.Group | null>(null);
  const lightRef = useRef<THREE.DirectionalLight | null>(null);
  const snowRef = useRef<THREE.InstancedMesh | null>(null);
  const timeRef = useRef(0);

  const geos = useMemo(
    () => ({
      axis: new THREE.CylinderGeometry(0.032, 0.032, 4.1, 8),
      flake: new THREE.OctahedronGeometry(0.055, 0),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      axis: new THREE.MeshBasicMaterial({ color: '#FFE082', transparent: true, opacity: 0.9 }),
      flake: new THREE.MeshBasicMaterial({ color: '#BFF9FF', transparent: true, opacity: 0.85 }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.55, 6.4);
    camera.lookAt(-0.4, 0, 0);
    return () => {
      geos.axis.dispose();
      geos.flake.dispose();
      mats.axis.dispose();
      mats.flake.dispose();
    };
  }, [camera, geos, mats]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    timeRef.current += dt;
    const t = timeRef.current;
    const s = stateRef.current;

    if (tiltGroupRef.current) {
      const targetZ = THREE.MathUtils.degToRad(s.tiltDeg);
      tiltGroupRef.current.rotation.z += (targetZ - tiltGroupRef.current.rotation.z) * Math.min(1, dt * 6);
    }

    if (lightRef.current) {
      const targetX = s.halfOrbit ? -7 : 7;
      lightRef.current.position.x += (targetX - lightRef.current.position.x) * Math.min(1, dt * 4);
    }

    const inst = snowRef.current;
    if (inst) {
      inst.visible = s.windOn;
      if (s.windOn) {
        for (let i = 0; i < SNOW_COUNT; i++) {
          const x = ((t * 2.2 + i * 0.43) % 7) - 3.5;
          const y = Math.sin(i * 1.9 + t * 1.5) * 1.85;
          const z = Math.cos(i * 2.7) * 1.75;
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(t + i, t * 0.7, 0);
          _dummy.scale.setScalar(0.6 + (i % 4) * 0.25);
          _dummy.updateMatrix();
          inst.setMatrixAt(i, _dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="uranus-lab-scene" position={[-0.5, 0, 0]}>
      <ambientLight intensity={0.34} color="#7DA0C4" />
      <directionalLight ref={lightRef} position={[7, 0.8, 3]} intensity={2.8} color="#FFF4DC" />

      <group ref={tiltGroupRef}>
        <PlanetRenderer body={URANUS_ZERO_TILT} radius={1.36} paused={api.reducedMotion} />
        {/* Bright golden spin axis rod so tilt is crystal clear */}
        <mesh geometry={geos.axis} material={mats.axis} raycast={() => null} />
      </group>

      <instancedMesh ref={snowRef} args={[geos.flake, mats.flake, SNOW_COUNT]} visible={false} raycast={() => null} />
    </group>
  );
}
