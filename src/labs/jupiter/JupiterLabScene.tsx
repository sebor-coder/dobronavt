import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_ISS_SPEC } from '@/data/celestial/earth-iss';
import { JUPITER_SPEC } from '@/data/celestial/jupiter';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import type { MiniLabSceneProps } from '@/types/lab';
import { readJupiterState } from './types';

export default function JupiterLabScene({ api, labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readJupiterState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const flashRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const asteroidRef = useRef<THREE.Mesh | null>(null);
  const gravityRingRef = useRef<THREE.Mesh | null>(null);
  const flashAgeRef = useRef(99);
  const astAgeRef = useRef(99);
  const lastLightRef = useRef(state.lightningNonce);
  const lastAstRef = useRef(state.asteroidNonce);

  const geos = useMemo(
    () => ({
      bolt: new THREE.SphereGeometry(0.45, 12, 10),
      asteroid: new THREE.DodecahedronGeometry(0.24, 1),
      shieldRing: new THREE.RingGeometry(1.42, 1.54, 48),
    }),
    []
  );
  const mats = useMemo(
    () => ({
      asteroid: new THREE.MeshStandardMaterial({ color: '#9D8F82', roughness: 0.9 }),
      shield: new THREE.MeshBasicMaterial({
        color: '#38D9F5',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.35, 6.8);
    camera.lookAt(-0.4, 0, 0);
    return () => {
      geos.bolt.dispose();
      geos.asteroid.dispose();
      geos.shieldRing.dispose();
      mats.asteroid.dispose();
      mats.shield.dispose();
    };
  }, [camera, geos, mats]);

  useEffect(() => {
    if (state.lightningNonce !== lastLightRef.current) {
      lastLightRef.current = state.lightningNonce;
      flashAgeRef.current = 0;
    }
  }, [state.lightningNonce]);

  useEffect(() => {
    if (state.asteroidNonce !== lastAstRef.current) {
      lastAstRef.current = state.asteroidNonce;
      astAgeRef.current = 0;
    }
  }, [state.asteroidNonce]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;

    if (flashRef.current) {
      if (flashAgeRef.current < 0.75) {
        flashAgeRef.current += dt;
        const p = flashAgeRef.current / 0.75;
        flashRef.current.opacity = Math.max(0, Math.abs(Math.sin(p * Math.PI * 5)) * (1 - p));
      } else {
        flashRef.current.opacity = 0;
      }
    }

    if (gravityRingRef.current) {
      gravityRingRef.current.visible = s.mode === 'shield';
      gravityRingRef.current.rotation.z += dt * 0.6;
    }

    if (asteroidRef.current && s.mode === 'shield') {
      if (astAgeRef.current < 2.6) {
        astAgeRef.current += dt;
        const p = astAgeRef.current / 2.6;
        // Curved slingshot deflected away from Earth (on the left) by Jupiter's massive gravity!
        const x = 3.2 - p * 4.8 + Math.sin(p * Math.PI) * -0.9;
        const y = -1.6 + p * 3.1 + Math.pow(p, 2) * 1.45;
        asteroidRef.current.position.set(x, y, 0.6);
        asteroidRef.current.rotation.x += dt * 4.0;
        asteroidRef.current.rotation.y += dt * 3.0;
        asteroidRef.current.visible = true;
      } else {
        asteroidRef.current.visible = false;
      }
    }
  });

  return (
    <group name="jupiter-lab-scene" position={[-0.45, 0, 0]}>
      <ambientLight intensity={0.44} color="#8BA6E6" />
      <directionalLight position={[6, 3, 5]} intensity={2.25} color="#FFF6E5" />

      {state.mode === 'storm' ? (
        <group>
          <PlanetRenderer
            body={JUPITER_SPEC}
            radius={1.85}
            spinBoost={state.stormSpeed > 1.8}
            paused={api.reducedMotion}
          />
          {/* Lightning flash over the storm belt */}
          <mesh geometry={geos.bolt} position={[0.45, -0.25, 1.75]}>
            <meshBasicMaterial
              ref={flashRef}
              color="#FFF6A8"
              transparent
              opacity={0}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          {/* Scale-compare Earth right beside the Great Red Spot */}
          {state.compareEarth && (
            <group position={[0.38, -0.35, 2.08]}>
              <PlanetRenderer body={EARTH_ISS_SPEC} radius={0.28} paused={api.reducedMotion} />
            </group>
          )}
        </group>
      ) : (
        <group>
          {/* Shield mode: Jupiter in center pulling away asteroids from Earth on the left */}
          <group position={[0.4, 0, 0]}>
            <PlanetRenderer body={JUPITER_SPEC} radius={1.2} paused={api.reducedMotion} />
            <mesh
              ref={gravityRingRef}
              geometry={geos.shieldRing}
              material={mats.shield}
              rotation={[Math.PI * 0.4, 0, 0]}
            />
          </group>
          <group position={[-2.35, 0.25, 0.2]}>
            <PlanetRenderer body={EARTH_ISS_SPEC} radius={0.34} paused={api.reducedMotion} />
          </group>
          <mesh
            ref={asteroidRef}
            geometry={geos.asteroid}
            material={mats.asteroid}
            visible={false}
          />
        </group>
      )}
    </group>
  );
}
