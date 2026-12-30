import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { NEPTUNE_SPEC } from '@/data/celestial/neptune';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readNeptuneState } from './types';

const WIND_COUNT = 72;
const DIAMOND_COUNT = 110;
const _dummy = new THREE.Object3D();

export default function NeptuneLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readNeptuneState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const windRef = useRef<THREE.InstancedMesh | null>(null);
  const diamondRef = useRef<THREE.InstancedMesh | null>(null);
  const timeRef = useRef(0);

  const windSeeds = useMemo(() => {
    const arr: { angle: number; lat: number; r: number; len: number }[] = [];
    for (let i = 0; i < WIND_COUNT; i++) {
      arr.push({
        angle: (i / WIND_COUNT) * Math.PI * 2 + (i % 5) * 0.14,
        lat: ((i % 13) - 6) * 0.21,
        r: 1.56 + (i % 3) * 0.055,
        len: 0.35 + (i % 4) * 0.15,
      });
    }
    return arr;
  }, []);

  const geos = useMemo(
    () => ({
      streak: new THREE.BoxGeometry(0.45, 0.014, 0.012),
      diamond: new THREE.OctahedronGeometry(0.036, 0),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      streak: new THREE.MeshBasicMaterial({
        color: '#BCE7FF',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
      diamond: new THREE.MeshStandardMaterial({
        color: '#E6F9FF',
        emissive: '#7CEBFF',
        emissiveIntensity: 1.05,
        transparent: true,
        opacity: 0.85,
        metalness: 0.8,
        roughness: 0.05,
      }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.35, 6.2);
    camera.lookAt(-0.45, 0, 0);
    return () => {
      geos.streak.dispose();
      geos.diamond.dispose();
      mats.streak.dispose();
      mats.diamond.dispose();
    };
  }, [camera, geos, mats]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;
    const speedNorm = s.windKmh / 650;
    timeRef.current += dt;
    const t = timeRef.current;

    const wInst = windRef.current;
    if (wInst) {
      for (let i = 0; i < WIND_COUNT; i++) {
        const ws = windSeeds[i];
        const a = ws.angle + t * (0.45 + speedNorm * 1.35);
        _dummy.position.set(Math.cos(a) * ws.r, ws.lat, Math.sin(a) * ws.r);
        _dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        _dummy.scale.set(ws.len * (0.65 + speedNorm * 0.9), 1, 1);
        _dummy.updateMatrix();
        wInst.setMatrixAt(i, _dummy.matrix);
      }
      wInst.instanceMatrix.needsUpdate = true;
    }

    const dInst = diamondRef.current;
    if (dInst) {
      dInst.visible = s.diamondRain;
      if (s.diamondRain) {
        for (let i = 0; i < DIAMOND_COUNT; i++) {
          const x = Math.sin(i * 3.17) * 2.1;
          const z = Math.cos(i * 2.41) * 1.0 + 0.6;
          const y = 2.4 - ((t * (1.1 + (i % 5) * 0.2) + i * 0.43) % 4.8);
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(t * 2.6 + i, t * 1.9, 0);
          _dummy.scale.set(0.75 + (i % 3) * 0.22, 1.25 + (i % 3) * 0.25, 0.75 + (i % 3) * 0.22);
          _dummy.updateMatrix();
          dInst.setMatrixAt(i, _dummy.matrix);
        }
        dInst.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="neptune-lab-scene" position={[-0.45, 0, 0]}>
      <ambientLight intensity={0.42} color="#78A2E8" />
      <directionalLight position={[6, 3.5, 5]} intensity={2.2} color="#EEF5FF" />

      <PlanetRenderer
        body={NEPTUNE_SPEC}
        radius={1.52}
        spinBoost={state.windKmh > 1200}
        paused={api.reducedMotion}
      />

      <instancedMesh ref={windRef} args={[geos.streak, mats.streak, WIND_COUNT]} raycast={() => null} />
      <instancedMesh
        ref={diamondRef}
        args={[geos.diamond, mats.diamond, DIAMOND_COUNT]}
        visible={false}
        raycast={() => null}
      />
    </group>
  );
}
