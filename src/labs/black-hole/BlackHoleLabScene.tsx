import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BLACK_HOLE_SPEC } from '@/data/celestial/black-hole';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readBlackHoleState } from './types';

const SEGMENTS = 48;

function fillRayCurve(
  arr: Float32Array,
  heightRatio: number,
  massive: boolean
): { captured: boolean } {
  const massFactor = massive ? 1.38 : 1.0;
  const startY = 0.2 + heightRatio * 1.48;
  const captured = startY < 0.88 * massFactor;
  for (let i = 0; i < SEGMENTS; i++) {
    const t = i / (SEGMENTS - 1);
    if (captured) {
      // Spiral inward right past the event horizon!
      const x = -3.4 + t * 3.4;
      const pull = Math.pow(t, 2.0);
      const y = startY * (1 - pull);
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = 0.12;
    } else {
      // Smooth gravitational lensing curve bending clearly above the Black Hole
      const x = -3.6 + t * 7.2;
      const dist = Math.hypot(x, startY);
      const bend = (massFactor * 1.15) / Math.max(0.85, dist);
      arr[i * 3] = x;
      arr[i * 3 + 1] = startY - bend * Math.exp(-(x * x) * 0.24) + 0.35;
      arr[i * 3 + 2] = 0.12;
    }
  }
  return { captured };
}

export default function BlackHoleLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readBlackHoleState(labState);
  const photonRef = useRef<THREE.Mesh | null>(null);
  const photonAgeRef = useRef(0);
  const lastFireRef = useRef(state.fireNonce);

  const rayBuf = useMemo(() => {
    const positions = new Float32Array(SEGMENTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#FFE066', transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    return { positions, geo, mat, line };
  }, []);

  const photonGeo = useMemo(() => new THREE.SphereGeometry(0.11, 14, 10), []);
  const photonMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#FFF7B8' }), []);

  useEffect(() => {
    camera.position.set(0, 0.45, 8.2);
    camera.lookAt(-0.45, 0.15, 0);
    return () => {
      rayBuf.geo.dispose();
      rayBuf.mat.dispose();
      photonGeo.dispose();
      photonMat.dispose();
    };
  }, [camera, rayBuf, photonGeo, photonMat]);

  useEffect(() => {
    const { captured } = fillRayCurve(rayBuf.positions, state.beamHeight, state.massive);
    (rayBuf.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    rayBuf.mat.color.set(captured ? '#FF8266' : '#5CF2FF');
  }, [rayBuf, state.beamHeight, state.massive]);

  useEffect(() => {
    if (state.fireNonce !== lastFireRef.current) {
      lastFireRef.current = state.fireNonce;
      photonAgeRef.current = 0;
    }
  }, [state.fireNonce]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    photonAgeRef.current += dt * 0.72;
    const p = photonAgeRef.current % 1;
    const idx = Math.min(SEGMENTS - 1, Math.floor(p * (SEGMENTS - 1)));
    if (photonRef.current) {
      photonRef.current.position.set(
        rayBuf.positions[idx * 3],
        rayBuf.positions[idx * 3 + 1],
        rayBuf.positions[idx * 3 + 2]
      );
    }
  });

  const scale = state.massive ? 1.24 : 1.0;

  return (
    <group name="black-hole-lab-scene" position={[-0.45, -0.05, 0]}>
      <ambientLight intensity={0.45} color="#A4B6FA" />
      <directionalLight position={[6, 4, 5]} intensity={1.8} color="#FFE4C2" />

      <group scale={scale}>
        <PlanetRenderer body={BLACK_HOLE_SPEC} radius={1.0} paused={api.reducedMotion} />
      </group>

      <primitive object={rayBuf.line} />
      <mesh ref={photonRef} geometry={photonGeo} material={photonMat} />
    </group>
  );
}
