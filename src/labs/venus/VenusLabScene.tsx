import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { VENUS_SPEC } from '@/data/celestial/venus';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readVenusState } from './types';

const RAY_COUNT = 26;
const _dummy = new THREE.Object3D();

export default function VenusLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readVenusState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const raysRef = useRef<THREE.InstancedMesh | null>(null);
  const volcanoGroupRef = useRef<THREE.Group | null>(null);
  const arrowRef = useRef<THREE.Mesh | null>(null);
  const timeRef = useRef(0);

  const geos = useMemo(
    () => ({
      ray: new THREE.BoxGeometry(0.02, 0.26, 0.02),
      volcanoHalo: new THREE.SphereGeometry(0.11, 14, 10),
      volcanoCore: new THREE.SphereGeometry(0.055, 10, 8),
      ring: new THREE.TorusGeometry(2.15, 0.024, 8, 64),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      ray: new THREE.MeshBasicMaterial({
        color: '#FFE066',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      volcanoHalo: new THREE.MeshBasicMaterial({
        color: '#FF5A24',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      volcanoCore: new THREE.MeshBasicMaterial({ color: '#FFE58A' }),
      ring: new THREE.MeshBasicMaterial({ color: '#38D9F5', transparent: true, opacity: 0.85 }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.35, 6.2);
    camera.lookAt(-0.4, 0, 0);
    return () => {
      geos.ray.dispose();
      geos.volcanoHalo.dispose();
      geos.volcanoCore.dispose();
      geos.ring.dispose();
      mats.ray.dispose();
      mats.volcanoHalo.dispose();
      mats.volcanoCore.dispose();
      mats.ring.dispose();
    };
  }, [camera, geos, mats]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    timeRef.current += dt;
    const t = timeRef.current;
    const s = stateRef.current;

    // Animated trapped greenhouse heat rays bouncing under thick clouds
    const inst = raysRef.current;
    if (inst) {
      const visibleRays = Math.max(4, Math.round(4 + s.cloudThickness * (RAY_COUNT - 4)));
      for (let i = 0; i < RAY_COUNT; i++) {
        if (i >= visibleRays) {
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          inst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const theta = (i / visibleRays) * Math.PI * 2;
        const bounce = Math.abs(Math.sin(t * (1.8 + s.cloudThickness * 1.4) + i * 0.7));
        const maxOut = 1.65 + (1 - s.cloudThickness) * 1.35;
        const r = 1.56 + bounce * (maxOut - 1.56);
        _dummy.position.set(Math.cos(theta) * r, Math.sin(theta) * r, Math.sin(i * 1.3) * 0.25);
        _dummy.rotation.set(0, 0, theta - Math.PI * 0.5);
        _dummy.scale.set(1, 0.7 + s.cloudThickness * 0.65, 1);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }

    if (volcanoGroupRef.current) {
      volcanoGroupRef.current.visible = s.radarOn;
      volcanoGroupRef.current.rotation.y -= dt * (s.reverseSpin ? 0.55 : 0.08);
    }

    if (arrowRef.current) {
      arrowRef.current.visible = s.reverseSpin;
      arrowRef.current.rotation.z -= dt * 1.8;
    }
  });

  const effectiveClouds = state.radarOn ? 0.14 : 0.18 + state.cloudThickness * 0.78;

  return (
    <group name="venus-lab-scene" position={[-0.55, -0.05, 0]}>
      <ambientLight intensity={0.44} color="#FFD8A8" />
      <directionalLight position={[6, 3, 5]} intensity={2.2} color="#FFF4DC" />
      <directionalLight position={[-5, -2, -4]} intensity={0.5} color="#B86B32" />

      <PlanetRenderer
        body={VENUS_SPEC}
        radius={1.58}
        cloudOpacity={effectiveClouds}
        spinBoost={state.reverseSpin}
        paused={api.reducedMotion}
      />

      {/* Soft glowing volcanic hotspots visible through clouds when Radar is ON */}
      <group ref={volcanoGroupRef} visible={false}>
        {[
          [0.92, 0.56, 1.15],
          [-1.02, 0.3, 1.14],
          [0.2, -0.9, 1.28],
          [-0.45, 0.95, 1.15],
          [1.24, -0.35, 0.9],
        ].map(([x, y, z], i) => (
          <group key={i} position={[x, y, z]}>
            <mesh geometry={geos.volcanoHalo} material={mats.volcanoHalo} />
            <mesh geometry={geos.volcanoCore} material={mats.volcanoCore} />
          </group>
        ))}
      </group>

      {/* Bouncing thermal rays showing the greenhouse blanket! */}
      <instancedMesh ref={raysRef} args={[geos.ray, mats.ray, RAY_COUNT]} raycast={() => null} />

      {/* Reverse rotation indicator ring */}
      <mesh
        ref={arrowRef}
        geometry={geos.ring}
        material={mats.ring}
        rotation={[Math.PI * 0.5, 0, 0]}
        visible={false}
      />
    </group>
  );
}
