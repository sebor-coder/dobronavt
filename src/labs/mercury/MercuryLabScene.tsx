import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MERCURY_SPEC } from '@/data/celestial/mercury';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readMercuryState } from './types';

export default function MercuryLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readMercuryState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const planetGroupRef = useRef<THREE.Group | null>(null);
  const heatMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const frostMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const iceCrownRef = useRef<THREE.Group | null>(null);
  const astroRef = useRef<THREE.Group | null>(null);
  const lightRef = useRef<THREE.DirectionalLight | null>(null);
  const jumpTimerRef = useRef(99);
  const lastJumpNonceRef = useRef(state.jumpNonce);

  const geos = useMemo(
    () => ({
      shell: new THREE.SphereGeometry(1.72, 28, 20),
      iceRim: new THREE.RingGeometry(0.24, 0.38, 32),
      iceDisk: new THREE.CircleGeometry(0.26, 28),
      body: new THREE.CapsuleGeometry(0.085, 0.14, 6, 10),
      helmet: new THREE.SphereGeometry(0.095, 14, 10),
      visor: new THREE.SphereGeometry(0.068, 12, 8),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      iceRim: new THREE.MeshBasicMaterial({
        color: '#8CF4FF',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
      iceDisk: new THREE.MeshStandardMaterial({
        color: '#B8FAFF',
        emissive: '#38D9F5',
        emissiveIntensity: 0.9,
        roughness: 0.18,
      }),
      suit: new THREE.MeshStandardMaterial({ color: '#F4F7FC', roughness: 0.45 }),
      visor: new THREE.MeshStandardMaterial({ color: '#FFB84D', metalness: 0.6, roughness: 0.2 }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.4, 6.2);
    camera.lookAt(-0.4, 0, 0);
    return () => {
      geos.shell.dispose();
      geos.iceRim.dispose();
      geos.iceDisk.dispose();
      geos.body.dispose();
      geos.helmet.dispose();
      geos.visor.dispose();
      mats.iceRim.dispose();
      mats.iceDisk.dispose();
      mats.suit.dispose();
      mats.visor.dispose();
    };
  }, [camera, geos, mats]);

  useEffect(() => {
    if (state.jumpNonce !== lastJumpNonceRef.current) {
      lastJumpNonceRef.current = state.jumpNonce;
      jumpTimerRef.current = 0;
    }
  }, [state.jumpNonce]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;
    const t = clock.getElapsedTime();

    // Rotate Sun light from right-front (+430°C day) to left-back (−180°C night)
    const angle = 0.35 + s.dayNight * 2.55;
    if (lightRef.current) {
      lightRef.current.position.set(Math.cos(angle) * 7.5, 1.4, Math.sin(angle) * 7.5);
    }

    if (heatMatRef.current) {
      const heat = Math.max(0, 1 - s.dayNight * 1.55);
      heatMatRef.current.opacity = heat * (0.2 + Math.sin(t * 5) * 0.05);
    }

    if (frostMatRef.current) {
      const frost = Math.max(0, (s.dayNight - 0.35) / 0.65);
      frostMatRef.current.opacity = frost * 0.22;
    }

    if (iceCrownRef.current) {
      iceCrownRef.current.visible = s.iceRevealed;
      iceCrownRef.current.rotation.y += dt * 0.8;
    }

    if (astroRef.current) {
      if (jumpTimerRef.current < 1.8) {
        jumpTimerRef.current += dt;
        const p = Math.min(1, jumpTimerRef.current / 1.8);
        const h = Math.sin(p * Math.PI) * 1.15;
        astroRef.current.position.y = 1.54 + h;
        astroRef.current.visible = true;
      } else {
        astroRef.current.position.y = 1.54;
        astroRef.current.visible = true;
      }
    }
  });

  return (
    <group name="mercury-lab-scene" position={[-0.55, -0.05, 0]}>
      <ambientLight intensity={0.28} color="#7A96CC" />
      <directionalLight ref={lightRef} position={[7, 1.4, 3]} intensity={3.1} color="#FFF0D2" />
      <directionalLight position={[-5, -2, -4]} intensity={0.45} color="#4A6FA8" />

      <group ref={planetGroupRef}>
        <PlanetRenderer body={MERCURY_SPEC} radius={1.6} paused={api.reducedMotion} />

        {/* Heat shimmer glow (day) */}
        <mesh geometry={geos.shell} raycast={() => null}>
          <meshBasicMaterial
            ref={heatMatRef}
            color="#FF7A2F"
            transparent
            opacity={0.18}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Frost chill glow (night) */}
        <mesh geometry={geos.shell} scale={[1.01, 1.01, 1.01]} raycast={() => null}>
          <meshBasicMaterial
            ref={frostMatRef}
            color="#7AE8FF"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Polar shadowed ice crater seated cleanly on north pole */}
        <group ref={iceCrownRef} position={[0, 1.59, 0.14]} rotation={[-Math.PI * 0.44, 0, 0]} visible={false}>
          <mesh geometry={geos.iceDisk} material={mats.iceDisk} />
          <mesh geometry={geos.iceRim} material={mats.iceRim} position={[0, 0, 0.01]} />
        </group>

        {/* Cute astronaut anchored right on Mercury's upper rim with gold visor */}
        <group ref={astroRef} position={[0.62, 1.54, 0.25]} rotation={[0, 0, -0.34]} scale={[0.78, 0.78, 0.78]}>
          <mesh geometry={geos.body} material={mats.suit} />
          <mesh geometry={geos.helmet} material={mats.suit} position={[0, 0.2, 0]} />
          <mesh geometry={geos.visor} material={mats.visor} position={[0, 0.2, 0.055]} />
        </group>
      </group>
    </group>
  );
}
