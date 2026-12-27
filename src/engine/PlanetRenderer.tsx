import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CelestialBodySpec } from '@/types';
import { AtmosphereGlow } from './AtmosphereGlow';
import { CutawaySphere } from './CutawaySphere';
import { getPlanetTextures } from './textures/textureLoader';

export interface PlanetRendererProps {
  body: CelestialBodySpec;
  radius?: number;
  cutawayOpen?: boolean;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string) => void;
  showPhoton?: boolean;
  paused?: boolean;
}

/**
 * Tiny friendly ISS orbital station prop (core module + truss + solar arrays).
 * Strictly zero weapon shapes — warm research outpost aesthetic.
 */
function IssOrbitalProp({ earthRadius, paused = false }: { earthRadius: number; paused?: boolean }) {
  const orbitRef = useRef<THREE.Group | null>(null);
  const beaconRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const tRef = useRef(0.4);

  const geos = useMemo(() => {
    const core = new THREE.CylinderGeometry(earthRadius * 0.022, earthRadius * 0.022, earthRadius * 0.11, 10);
    const truss = new THREE.BoxGeometry(earthRadius * 0.19, earthRadius * 0.012, earthRadius * 0.012);
    const panel = new THREE.BoxGeometry(earthRadius * 0.055, earthRadius * 0.004, earthRadius * 0.13);
    const beacon = new THREE.SphereGeometry(earthRadius * 0.013, 8, 8);
    return { core, truss, panel, beacon };
  }, [earthRadius]);

  const mats = useMemo(() => {
    const hull = new THREE.MeshStandardMaterial({
      color: '#E6ECF5',
      roughness: 0.35,
      metalness: 0.55,
      emissive: '#3C547A',
      emissiveIntensity: 0.25,
    });
    const solar = new THREE.MeshStandardMaterial({
      color: '#2B62B8',
      roughness: 0.25,
      metalness: 0.65,
      emissive: '#1D4F9C',
      emissiveIntensity: 0.45,
    });
    const beacon = new THREE.MeshBasicMaterial({ color: '#4FD8F7' });
    return { hull, solar, beacon };
  }, []);

  useEffect(() => {
    beaconRef.current = mats.beacon;
    return () => {
      geos.core.dispose();
      geos.truss.dispose();
      geos.panel.dispose();
      geos.beacon.dispose();
      mats.hull.dispose();
      mats.solar.dispose();
      mats.beacon.dispose();
    };
  }, [geos, mats]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    tRef.current += dt * 0.52;
    if (orbitRef.current) {
      const r = earthRadius * 1.28;
      orbitRef.current.position.set(
        Math.cos(tRef.current) * r,
        Math.sin(tRef.current * 1.0) * earthRadius * 0.28,
        Math.sin(tRef.current) * r
      );
      orbitRef.current.rotation.y = -tRef.current;
    }
    if (beaconRef.current) {
      beaconRef.current.color.set(Math.sin(tRef.current * 6) > 0.2 ? '#4FD8F7' : '#FFB534');
    }
  });

  return (
    <group ref={orbitRef} name="iss-station-prop">
      <mesh geometry={geos.core} material={mats.hull} rotation={[0, 0, Math.PI * 0.5]} />
      <mesh geometry={geos.truss} material={mats.hull} />
      <mesh geometry={geos.panel} material={mats.solar} position={[-earthRadius * 0.072, 0, 0]} />
      <mesh geometry={geos.panel} material={mats.solar} position={[earthRadius * 0.072, 0, 0]} />
      <mesh geometry={geos.beacon} material={mats.beacon} position={[0, earthRadius * 0.025, 0]} />
    </group>
  );
}

/**
 * Declarative 3D planet/star renderer driven entirely by CelestialBodySpec.
 * Switches cleanly between intact sphere and CutawaySphere via `visible` flags.
 */
export function PlanetRenderer({
  body,
  radius,
  cutawayOpen = false,
  selectedLayerId = null,
  onSelectLayer,
  showPhoton = false,
  paused = false,
}: PlanetRendererProps) {
  const { visual } = body;
  const r = radius ?? visual.mapScale;
  const isStar = visual.preset === 'star';
  const isEarth = visual.preset === 'terrestrial';
  const isBlackHole = visual.preset === 'black_hole';
  const isMars = body.id === 'mars';

  const spinRef = useRef<THREE.Mesh | null>(null);
  const cloudRef = useRef<THREE.Mesh | null>(null);
  const starMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const pulseRef = useRef(0);

  const textures = useMemo(() => {
    return getPlanetTextures(visual.textures.proceduralFallback);
  }, [visual.textures.proceduralFallback]);

  const geos = useMemo(() => {
    const sphere = new THREE.SphereGeometry(r, 44, 32);
    const clouds = new THREE.SphereGeometry(r * 1.022, 36, 24);
    const ring = visual.rings
      ? new THREE.RingGeometry(r * visual.rings.innerRadiusRatio, r * visual.rings.outerRadiusRatio, 48)
      : isBlackHole
        ? new THREE.RingGeometry(r * 1.25, r * 2.15, 48)
        : null;
    return { sphere, clouds, ring };
  }, [r, visual.rings, isBlackHole]);

  useEffect(() => {
    return () => {
      geos.sphere.dispose();
      geos.clouds.dispose();
      geos.ring?.dispose();
    };
  }, [geos]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    pulseRef.current += dt;

    if (!cutawayOpen && spinRef.current) {
      spinRef.current.rotation.y += dt * visual.rotationSpeed;
    }
    if (!cutawayOpen && cloudRef.current) {
      cloudRef.current.rotation.y += dt * (visual.rotationSpeed * 1.32);
    }
    if (isStar && starMatRef.current) {
      starMatRef.current.emissiveIntensity = 1.08 + Math.sin(pulseRef.current * 2.1) * 0.09;
    }
  });

  const axialTiltRad = THREE.MathUtils.degToRad(visual.axialTiltDeg);

  return (
    <group rotation={[0, 0, axialTiltRad]} name={`planet-${body.id}`}>
      {/* Intact sphere group (kept mounted with visible toggle to avoid shader hitching) */}
      <group visible={!cutawayOpen}>
        <mesh ref={spinRef} geometry={geos.sphere}>
          {isStar ? (
            <meshStandardMaterial
              ref={starMatRef}
              map={textures.map}
              emissive="#FF9E2B"
              emissiveMap={textures.map}
              emissiveIntensity={1.18}
              roughness={0.5}
              metalness={0}
              toneMapped
            />
          ) : isBlackHole ? (
            <meshBasicMaterial color="#0A0E22" />
          ) : (
            <meshStandardMaterial
              map={textures.map}
              roughness={isEarth ? 0.68 : 0.92}
              metalness={isEarth ? 0.06 : 0.02}
              emissive={isEarth ? '#0E2952' : '#0B1128'}
              emissiveIntensity={isEarth ? 0.14 : 0}
            />
          )}
        </mesh>

        {/* Earth translucent cloud deck */}
        {isEarth && textures.clouds && (
          <mesh ref={cloudRef} geometry={geos.clouds} raycast={() => null}>
            <meshStandardMaterial
              map={textures.clouds}
              transparent
              opacity={0.78}
              depthWrite={false}
              roughness={0.95}
              metalness={0}
            />
          </mesh>
        )}

        {/* Rings (Saturn / Stage 2+ ringed giants / black hole accretion disk) */}
        {geos.ring && (visual.rings || isBlackHole) && (
          <mesh
            geometry={geos.ring}
            rotation={[Math.PI * 0.5 + THREE.MathUtils.degToRad(visual.rings?.tiltDeg ?? 18), 0, 0]}
            raycast={() => null}
          >
            <meshStandardMaterial
              color={visual.rings?.tintHex ?? '#FF9E30'}
              emissive={isBlackHole ? '#FF7024' : '#3A3122'}
              emissiveIntensity={isBlackHole ? 0.95 : 0.15}
              transparent
              opacity={visual.rings?.opacity ?? 0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Atmospheric Fresnel glow / double corona for Sun */}
        {isStar ? (
          <>
            <AtmosphereGlow
              radius={r * 1.15}
              color="#FF9E30"
              intensity={0.92}
              power={2.1}
              side="back"
              pulseSpeed={1.6}
              pulseAmount={0.08}
              paused={paused}
            />
            <AtmosphereGlow
              radius={r * 1.38}
              color="#FF6B2B"
              intensity={0.48}
              power={3.1}
              side="back"
              pulseSpeed={1.05}
              pulseAmount={0.11}
              paused={paused}
            />
          </>
        ) : visual.atmosphereColorHex ? (
          <AtmosphereGlow
            radius={isMars ? r * 1.075 : r * 1.11}
            color={visual.atmosphereColorHex}
            intensity={visual.atmosphereIntensity ?? (isMars ? 0.42 : 0.85)}
            power={isMars ? 3.2 : 2.5}
            side="back"
            paused={paused}
          />
        ) : null}
      </group>

      {/* Quarter cutaway view (rendered only when body has cutaway layers) */}
      {body.cutawayLayers.length > 0 && (
        <group visible={cutawayOpen}>
          <CutawaySphere
            radius={r}
            layers={body.cutawayLayers}
            outerMap={textures.map}
            isStar={isStar}
            isOpen={cutawayOpen}
            selectedLayerId={selectedLayerId}
            onSelectLayer={onSelectLayer ?? (() => {})}
            showPhoton={showPhoton || body.id === 'sun'}
            paused={paused}
          />
        </group>
      )}

      {/* Tiny cute ISS station orbiting Earth */}
      {visual.orbitingPropId === 'iss' && !cutawayOpen && (
        <IssOrbitalProp earthRadius={r} paused={paused} />
      )}
    </group>
  );
}
