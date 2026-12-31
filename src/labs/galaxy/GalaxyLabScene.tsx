import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AtmosphereGlow } from '@/engine/AtmosphereGlow';
import type { MiniLabSceneProps } from '@/types/lab';
import { readGalaxyState } from './types';

const STAR_COUNT = 1200;

function createStarDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(24, 24, 1, 24, 24, 23);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export default function GalaxyLabScene({ labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readGalaxyState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const pointsRef = useRef<THREE.Points | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const homeBeaconRef = useRef<THREE.Group | null>(null);

  const buffers = useMemo(() => {
    const spiral = new Float32Array(STAR_COUNT * 3);
    const sphere = new Float32Array(STAR_COUNT * 3);
    const ring = new Float32Array(STAR_COUNT * 3);
    const current = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);

    const cCore = new THREE.Color('#FFF1B8');
    const cArm = new THREE.Color('#5CB8FF');
    const cEdge = new THREE.Color('#B48CFF');
    const tmp = new THREE.Color();

    let s = 900123;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < STAR_COUNT; i++) {
      const f = Math.pow(rng(), 0.72);
      const arm = i % 3;
      const dist = f * 3.1;
      const ang = f * 4.8 + (arm * Math.PI * 2) / 3 + (rng() - 0.5) * 0.55;
      spiral[i * 3] = Math.cos(ang) * dist;
      spiral[i * 3 + 1] = (rng() - 0.5) * 0.25 * (1 - f * 0.65);
      spiral[i * 3 + 2] = Math.sin(ang) * dist;

      // Elliptical sphere galaxy
      const rSph = Math.pow(rng(), 0.55) * 2.25;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      sphere[i * 3] = rSph * Math.sin(ph) * Math.cos(th);
      sphere[i * 3 + 1] = rSph * Math.cos(ph) * 0.8;
      sphere[i * 3 + 2] = rSph * Math.sin(ph) * Math.sin(th);

      // Ring galaxy
      const aR = rng() * Math.PI * 2;
      const rR = i < STAR_COUNT * 0.2 ? rng() * 0.65 : 2.1 + rng() * 0.65;
      ring[i * 3] = Math.cos(aR) * rR;
      ring[i * 3 + 1] = (rng() - 0.5) * 0.16;
      ring[i * 3 + 2] = Math.sin(aR) * rR;

      current[i * 3] = spiral[i * 3];
      current[i * 3 + 1] = spiral[i * 3 + 1];
      current[i * 3 + 2] = spiral[i * 3 + 2];

      if (f < 0.22) tmp.copy(cCore);
      else if (f < 0.72) tmp.copy(cCore).lerp(cArm, (f - 0.22) / 0.5);
      else tmp.copy(cArm).lerp(cEdge, (f - 0.72) / 0.28);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(current, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starTex = createStarDotTexture();
    const mat = new THREE.PointsMaterial({
      size: 0.14,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { spiral, sphere, ring, current, geo, mat, starTex };
  }, []);

  const geos = useMemo(
    () => ({
      core: new THREE.SphereGeometry(0.42, 20, 16),
      beacon: new THREE.SphereGeometry(0.065, 12, 10),
      beaconRing: new THREE.RingGeometry(0.11, 0.155, 28),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      core: new THREE.MeshBasicMaterial({ color: '#FFF2B8' }),
      beacon: new THREE.MeshBasicMaterial({ color: '#2EE6A6' }),
      beaconRing: new THREE.MeshBasicMaterial({
        color: '#2EE6A6',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 4.1, 8.8);
    camera.lookAt(-0.7, 0, 0);
    return () => {
      buffers.starTex.dispose();
      buffers.geo.dispose();
      buffers.mat.dispose();
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [camera, buffers, geos, mats]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;

    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.14 * s.spinSpeed;
    }

    // Smoothly morph all 1200 star positions directly in-place (ZERO allocations!)
    const target =
      s.shape === 'sphere' ? buffers.sphere : s.shape === 'ring' ? buffers.ring : buffers.spiral;
    const posAttr = buffers.geo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const alpha = Math.min(1, dt * 3.8);
    let moved = false;
    for (let i = 0; i < STAR_COUNT * 3; i++) {
      const diff = target[i] - arr[i];
      if (Math.abs(diff) > 0.002) {
        arr[i] += diff * alpha;
        moved = true;
      }
    }
    if (moved) {
      posAttr.needsUpdate = true;
    }

    if (homeBeaconRef.current) {
      homeBeaconRef.current.visible = s.showHome;
      if (s.showHome) {
        const pulse = 1 + Math.sin(clock.getElapsedTime() * 4.5) * 0.18;
        homeBeaconRef.current.scale.setScalar(pulse);
      }
    }
  });

  return (
    <group name="galaxy-lab-scene" position={[-0.75, 0, 0]}>
      <group ref={groupRef} rotation={[0.28, 0, 0.12]}>
        <points ref={pointsRef} geometry={buffers.geo} material={buffers.mat} raycast={() => null} />
        <mesh geometry={geos.core} material={mats.core} scale={[0.72, 0.56, 0.72]} />
        <AtmosphereGlow radius={0.95} color="#FFD27A" intensity={0.9} power={3.4} side="back" />
        {/* Home beacon: Sun & Earth live on the outer spiral arm — cleanly left of HUD! */}
        <group ref={homeBeaconRef} position={[-1.35, 0.08, 1.35]} visible={false}>
          <mesh geometry={geos.beacon} material={mats.beacon} />
          <mesh
            geometry={geos.beaconRing}
            material={mats.beaconRing}
            rotation={[-Math.PI * 0.5, 0, 0]}
          />
        </group>
      </group>
    </group>
  );
}
