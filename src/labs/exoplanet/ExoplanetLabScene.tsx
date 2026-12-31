import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { usePlanetTextures } from '@/engine/textures/textureLoader';
import type { MiniLabSceneProps } from '@/types/lab';
import { readExoplanetState, type ExoSurface } from './types';

const SURFACE_COLORS: Record<ExoSurface, { base: string; emissive: string; atmo: string }> = {
  ocean: { base: '#1E88E5', emissive: '#0B3E75', atmo: '#64D8FF' },
  ice: { base: '#C8F2FF', emissive: '#4A89B0', atmo: '#9CEBFF' },
  lava: { base: '#E85A24', emissive: '#992208', atmo: '#FFA047' },
  green: { base: '#38B87E', emissive: '#114A32', atmo: '#75F0BE' },
};

function createExoRingTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(156,245,236,0)');
    g.addColorStop(0.2, 'rgba(156,245,236,0.72)');
    g.addColorStop(0.48, 'rgba(156,245,236,0.2)');
    g.addColorStop(0.76, 'rgba(156,245,236,0.62)');
    g.addColorStop(1, 'rgba(156,245,236,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildRadialRing(innerR: number, outerR: number): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, 72, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const span = outerR - innerR;
  for (let i = 0; i < pos.count; i++) {
    const dist = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, (dist - innerR) / span, 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

export default function ExoplanetLabScene({ labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readExoplanetState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const tex = usePlanetTextures('exoplanet');

  const planetRef = useRef<THREE.Mesh | null>(null);
  const scanRingRef = useRef<THREE.Mesh | null>(null);
  const moon0Ref = useRef<THREE.Mesh | null>(null);
  const moon1Ref = useRef<THREE.Mesh | null>(null);
  const moon2Ref = useRef<THREE.Mesh | null>(null);
  const scanAgeRef = useRef(99);
  const lastScanRef = useRef(state.scanNonce);
  const timeRef = useRef(0);

  const ringTex = useMemo(() => createExoRingTex(), []);
  const geos = useMemo(
    () => ({
      planet: new THREE.SphereGeometry(1.38, 44, 30),
      atmo: new THREE.SphereGeometry(1.54, 32, 22),
      ring: buildRadialRing(1.72, 2.38),
      moon: new THREE.SphereGeometry(0.15, 16, 12),
      scan: new THREE.TorusGeometry(1.62, 0.036, 10, 56),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      planet: new THREE.MeshStandardMaterial({
        color: '#1E88E5',
        emissive: '#0B3E75',
        emissiveIntensity: 0.35,
        roughness: 0.55,
        metalness: 0.12,
      }),
      atmo: new THREE.MeshBasicMaterial({
        color: '#64D8FF',
        transparent: true,
        opacity: 0.18,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      ring: new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      moon: new THREE.MeshStandardMaterial({ color: '#DDE4EE', roughness: 0.85 }),
      scan: new THREE.MeshBasicMaterial({
        color: '#2EE6A6',
        transparent: true,
        opacity: 0.9,
      }),
    }),
    [ringTex]
  );

  useEffect(() => {
    camera.position.set(0, 1.35, 7.9);
    camera.lookAt(-0.78, 0, 0);
    return () => {
      ringTex.dispose();
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [camera, ringTex, geos, mats]);

  useEffect(() => {
    const col = SURFACE_COLORS[state.surface];
    mats.planet.map = tex.map;
    mats.planet.color.set(col.base);
    mats.planet.emissive.set(col.emissive);
    mats.planet.needsUpdate = true;
    mats.atmo.color.set(col.atmo);
  }, [state.surface, mats, tex.map]);

  useEffect(() => {
    if (state.scanNonce !== lastScanRef.current) {
      lastScanRef.current = state.scanNonce;
      scanAgeRef.current = 0;
    }
  }, [state.scanNonce]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    timeRef.current += dt;
    const t = timeRef.current;
    const s = stateRef.current;

    if (planetRef.current) {
      planetRef.current.rotation.y += dt * 0.25;
    }

    const moonRefs = [moon0Ref, moon1Ref, moon2Ref];
    for (let i = 0; i < 3; i++) {
      const m = moonRefs[i].current;
      if (!m) continue;
      m.visible = i < s.moonsCount;
      if (m.visible) {
        const a = t * (0.65 + i * 0.25) + i * 2.1;
        const dist = 2.1 + i * 0.45;
        m.position.set(Math.cos(a) * dist, Math.sin(a * 0.7 + i) * 0.4, Math.sin(a) * dist);
      }
    }

    if (scanRingRef.current) {
      if (scanAgeRef.current < 1.35) {
        scanAgeRef.current += dt;
        const p = scanAgeRef.current / 1.35;
        scanRingRef.current.visible = true;
        scanRingRef.current.position.y = Math.cos(p * Math.PI) * 1.55;
        mats.scan.opacity = Math.sin(p * Math.PI) * 0.92;
      } else {
        scanRingRef.current.visible = false;
      }
    }
  });

  return (
    <group name="exoplanet-lab-scene" position={[-0.78, -0.05, 0]}>
      <ambientLight intensity={0.44} color="#A6C4F0" />
      <directionalLight position={[6, 4, 5]} intensity={2.2} color="#FFF4DC" />

      <mesh ref={planetRef} geometry={geos.planet} material={mats.planet} />
      <mesh geometry={geos.atmo} material={mats.atmo} raycast={() => null} />
      <mesh
        geometry={geos.ring}
        material={mats.ring}
        rotation={[-Math.PI * 0.42, 0.16, 0]}
        visible={state.ringsOn}
        raycast={() => null}
      />

      <mesh ref={moon0Ref} geometry={geos.moon} material={mats.moon} />
      <mesh ref={moon1Ref} geometry={geos.moon} material={mats.moon} />
      <mesh ref={moon2Ref} geometry={geos.moon} material={mats.moon} />

      <mesh
        ref={scanRingRef}
        geometry={geos.scan}
        material={mats.scan}
        rotation={[Math.PI * 0.5, 0, 0]}
        visible={false}
      />
    </group>
  );
}
