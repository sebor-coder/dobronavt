import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_ISS_SPEC } from '@/data/celestial/earth-iss';
import { MARS_SPEC } from '@/data/celestial/mars';
import { SATURN_SPEC } from '@/data/celestial/saturn';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readSaturnState } from './types';

const ICE_COUNT = 360;
const _dummy = new THREE.Object3D();

export default function SaturnLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readSaturnState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const iceRef = useRef<THREE.InstancedMesh | null>(null);
  const shepherdRef = useRef<THREE.Mesh | null>(null);
  const gapRingRef = useRef<THREE.Mesh | null>(null);
  const dropGroupRef = useRef<THREE.Group | null>(null);
  const foamRing1Ref = useRef<THREE.Mesh | null>(null);
  const foamRing2Ref = useRef<THREE.Mesh | null>(null);
  const angleRef = useRef(0);
  const dropAgeRef = useRef(0);
  const lastDropNonceRef = useRef(state.dropNonce);

  const iceSeeds = useMemo(() => {
    const arr: { r: number; angle: number; speed: number; size: number; y: number }[] = [];
    let s = 424242;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < ICE_COUNT; i++) {
      const band = rng();
      const r = band < 0.56 ? 1.82 + rng() * 0.64 : 2.66 + rng() * 0.54;
      arr.push({
        r,
        angle: rng() * Math.PI * 2,
        speed: 0.24 + (1 / r) * 0.6,
        size: 0.018 + rng() * 0.028,
        y: (rng() - 0.5) * 0.035,
      });
    }
    return arr;
  }, []);

  const geos = useMemo(
    () => ({
      ice: new THREE.IcosahedronGeometry(1, 0),
      moon: new THREE.SphereGeometry(0.105, 16, 12),
      gapRing: new THREE.RingGeometry(2.49, 2.62, 72),
      water: new THREE.CylinderGeometry(3.15, 3.0, 2.0, 48),
      waterTop: new THREE.CircleGeometry(3.15, 48),
      waterRim: new THREE.RingGeometry(3.08, 3.19, 64),
      foam1: new THREE.RingGeometry(0.72, 0.88, 48),
      foam2: new THREE.RingGeometry(1.06, 1.18, 48),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      ice: new THREE.MeshStandardMaterial({
        color: '#F4F8FF',
        emissive: '#B6D9FF',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.85,
        roughness: 0.2,
      }),
      moon: new THREE.MeshStandardMaterial({
        color: '#F7F2E8',
        emissive: '#59E8FF',
        emissiveIntensity: 0.35,
        roughness: 0.75,
      }),
      gapRing: new THREE.MeshBasicMaterial({
        color: '#4FD8F7',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      water: new THREE.MeshStandardMaterial({
        color: '#0D4B8C',
        transparent: true,
        opacity: 0.44,
        roughness: 0.14,
        metalness: 0.2,
        depthWrite: false,
      }),
      waterTop: new THREE.MeshStandardMaterial({
        color: '#2296E6',
        emissive: '#0F4B85',
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.58,
        roughness: 0.1,
        metalness: 0.25,
        side: THREE.DoubleSide,
      }),
      waterRim: new THREE.MeshBasicMaterial({
        color: '#9BE9FF',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
      foam: new THREE.MeshBasicMaterial({
        color: '#E6FBFF',
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 1.85, 6.9);
    camera.lookAt(-0.45, -0.05, 0);
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [camera, geos, mats]);

  useEffect(() => {
    if (state.dropNonce !== lastDropNonceRef.current) {
      lastDropNonceRef.current = state.dropNonce;
      dropAgeRef.current = 0;
    }
  }, [state.dropNonce]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;
    const t = clock.getElapsedTime();

    if (s.mode === 'rings') {
      angleRef.current += dt * s.ringSpeed;
      const inst = iceRef.current;
      if (inst) {
        for (let i = 0; i < ICE_COUNT; i++) {
          const d = iceSeeds[i];
          const gapPush = s.shepherdOn && d.r > 2.42 && d.r < 2.68 ? (d.r < 2.55 ? -0.14 : 0.16) : 0;
          const rr = d.r + gapPush;
          const a = d.angle + angleRef.current * d.speed;
          _dummy.position.set(Math.cos(a) * rr, d.y, Math.sin(a) * rr);
          _dummy.rotation.set(a, a * 0.6, 0);
          _dummy.scale.setScalar(d.size);
          _dummy.updateMatrix();
          inst.setMatrixAt(i, _dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      }

      if (shepherdRef.current) {
        shepherdRef.current.visible = s.shepherdOn;
        const sa = angleRef.current * 0.78;
        shepherdRef.current.position.set(Math.cos(sa) * 2.55, 0.01, Math.sin(sa) * 2.55);
      }

      if (gapRingRef.current) {
        gapRingRef.current.visible = s.shepherdOn;
      }
    } else if (dropGroupRef.current && s.droppedBody) {
      dropAgeRef.current += dt;
      const elapsed = dropAgeRef.current;
      const dropY = 2.0;
      if (s.droppedBody === 'saturn') {
        const settle = Math.min(1, elapsed / 0.9);
        const y = dropY * (1 - settle) + (-0.08 + Math.sin(t * 3.0) * 0.11) * settle;
        dropGroupRef.current.position.set(0, y, 0);
        dropGroupRef.current.rotation.z = Math.sin(t * 2.0) * 0.08;
      } else {
        const sink = Math.min(1, elapsed / 1.4);
        const y = dropY * (1 - sink) + -1.25 * sink;
        dropGroupRef.current.position.set(0, y, 0);
        dropGroupRef.current.rotation.z = 0;
      }

      // Gentle animated water ripples radiating from splash point
      if (foamRing1Ref.current && foamRing2Ref.current) {
        const p1 = (t * 0.55) % 1;
        const p2 = (t * 0.55 + 0.5) % 1;
        foamRing1Ref.current.scale.setScalar(0.95 + p1 * 1.45);
        foamRing2Ref.current.scale.setScalar(0.95 + p2 * 1.65);
        foamRing1Ref.current.visible = true;
        foamRing2Ref.current.visible = true;
      }
    }
  });

  return (
    <group name="saturn-lab-scene" position={[-0.45, 0, 0]}>
      <ambientLight intensity={0.48} color="#9BB6EB" />
      <directionalLight position={[6, 5, 5]} intensity={2.25} color="#FFF6E5" />

      {state.mode === 'rings' ? (
        <group rotation={[0.28, 0, 0.22]}>
          {/* Real Cassini radial-UV golden ring texture + fine shimmering 3D ice motes */}
          <PlanetRenderer body={SATURN_SPEC} radius={1.26} paused={api.reducedMotion} />
          <instancedMesh ref={iceRef} args={[geos.ice, mats.ice, ICE_COUNT]} raycast={() => null} />
          <mesh
            ref={gapRingRef}
            geometry={geos.gapRing}
            material={mats.gapRing}
            rotation={[-Math.PI * 0.5, 0, 0]}
            visible={false}
          />
          <mesh ref={shepherdRef} geometry={geos.moon} material={mats.moon} visible={false} />
        </group>
      ) : (
        <group position={[0, -0.45, 0]}>
          {/* Translucent layered cosmic ocean with bright waterline rim & ripples */}
          <mesh geometry={geos.water} material={mats.water} position={[0, -1.02, 0]} />
          <mesh
            geometry={geos.waterTop}
            material={mats.waterTop}
            position={[0, 0.0, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          <mesh
            geometry={geos.waterRim}
            material={mats.waterRim}
            position={[0, 0.015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          <mesh
            ref={foamRing1Ref}
            geometry={geos.foam1}
            material={mats.foam}
            position={[0, 0.025, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          />
          <mesh
            ref={foamRing2Ref}
            geometry={geos.foam2}
            material={mats.foam}
            position={[0, 0.022, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          />

          {/* Dropped planet */}
          <group ref={dropGroupRef} position={[0, 1.5, 0]}>
            {state.droppedBody === 'earth' && (
              <PlanetRenderer body={EARTH_ISS_SPEC} radius={0.62} paused={api.reducedMotion} />
            )}
            {state.droppedBody === 'mars' && (
              <PlanetRenderer body={MARS_SPEC} radius={0.46} paused={api.reducedMotion} />
            )}
            {state.droppedBody === 'saturn' && (
              <PlanetRenderer body={SATURN_SPEC} radius={0.76} paused={api.reducedMotion} />
            )}
          </group>
        </group>
      )}
    </group>
  );
}
