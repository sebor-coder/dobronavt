import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CelestialBodySpec } from '@/types';
import { AtmosphereGlow } from './AtmosphereGlow';
import { CutawaySphere } from './CutawaySphere';
import { createSolarSurfaceMaterial } from './SolarShader';
import { usePlanetTextures } from './textures/textureLoader';

const NIGHT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const NIGHT_FRAG = /* glsl */ `
  uniform sampler2D uNightMap;
  uniform vec3 uSunWorldPos;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 sunDir = normalize(uSunWorldPos - vWorldPos);
    float ndotl = dot(normalize(vWorldNormal), sunDir);
    float nightMask = smoothstep(0.18, -0.22, ndotl);

    vec3 raw = texture2D(uNightMap, vUv).rgb;
    // Strip dim dark-blue landmass floor so only amber city lights glow additively
    vec3 city = max(raw - vec3(0.05), vec3(0.0)) * 2.65;
    city *= vec3(1.18, 0.90, 0.56);

    gl_FragColor = vec4(city * nightMask, nightMask);
  }
`;

const DEFAULT_SUN_WORLD_POS: [number, number, number] = [10, 6, 12];

export interface PlanetRendererProps {
  body: CelestialBodySpec;
  radius?: number;
  cutawayOpen?: boolean;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string) => void;
  showPhoton?: boolean;
  paused?: boolean;
  /** World-space position of the illuminating light source (used by Earth's night city lights). */
  sunWorldPos?: [number, number, number];
}

const ISS_BEACON_CYAN = new THREE.Color('#4FD8F7');
const ISS_BEACON_GOLD = new THREE.Color('#FFB534');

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
        Math.sin(tRef.current) * earthRadius * 0.28,
        Math.sin(tRef.current) * r
      );
      orbitRef.current.rotation.y = -tRef.current;
    }
    if (beaconRef.current) {
      beaconRef.current.color.copy(
        Math.sin(tRef.current * 6) > 0.2 ? ISS_BEACON_CYAN : ISS_BEACON_GOLD
      );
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
 * NASA / Solar System Scope atlas-grade 3D planet & star renderer.
 * Instant procedural fallback swapped seamlessly for real WebP maps once loaded.
 */
export function PlanetRenderer({
  body,
  radius,
  cutawayOpen = false,
  selectedLayerId = null,
  onSelectLayer,
  showPhoton = false,
  paused = false,
  sunWorldPos = DEFAULT_SUN_WORLD_POS,
}: PlanetRendererProps) {
  const { visual } = body;
  const r = radius ?? visual.mapScale;
  const isStar = visual.preset === 'star';
  const isEarth = visual.preset === 'terrestrial';
  const isBlackHole = visual.preset === 'black_hole';
  const isMars = body.id === 'mars';
  const isMoon = body.id === 'moon';

  const spinRef = useRef<THREE.Mesh | null>(null);
  const cloudRef = useRef<THREE.Mesh | null>(null);

  const textures = usePlanetTextures(visual.textures.proceduralFallback);

  const earthNormalScale = useMemo(() => new THREE.Vector2(1.4, 1.4), []);

  const geos = useMemo(() => {
    const sphere = new THREE.SphereGeometry(r, 48, 34);
    const night = isEarth ? new THREE.SphereGeometry(r * 1.006, 40, 28) : null;
    const clouds = isEarth ? new THREE.SphereGeometry(r * 1.019, 40, 28) : null;
    const ring = visual.rings
      ? new THREE.RingGeometry(r * visual.rings.innerRadiusRatio, r * visual.rings.outerRadiusRatio, 48)
      : isBlackHole
        ? new THREE.RingGeometry(r * 1.25, r * 2.15, 48)
        : null;
    return { sphere, night, clouds, ring };
  }, [r, isEarth, visual.rings, isBlackHole]);

  // Animated boiling-plasma GLSL material for the Sun
  const solarMat = useMemo(() => {
    if (!isStar) return null;
    return createSolarSurfaceMaterial(textures.map);
    // Intentionally create once per star mount; swap uMap via effect when real WebP loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStar]);

  // Additive dark-side city lights ShaderMaterial for Earth
  const nightMat = useMemo(() => {
    if (!isEarth || !textures.night) return null;
    return new THREE.ShaderMaterial({
      vertexShader: NIGHT_VERT,
      fragmentShader: NIGHT_FRAG,
      uniforms: {
        uNightMap: { value: textures.night },
        uSunWorldPos: { value: new THREE.Vector3(sunWorldPos[0], sunWorldPos[1], sunWorldPos[2]) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    // Swap uniforms via effects to avoid recreating shader programs on light updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEarth]);

  useEffect(() => {
    if (solarMat) {
      solarMat.uniforms.uMap.value = textures.map;
    }
  }, [solarMat, textures.map]);

  useEffect(() => {
    if (nightMat && textures.night) {
      nightMat.uniforms.uNightMap.value = textures.night;
    }
  }, [nightMat, textures.night]);

  useEffect(() => {
    if (nightMat) {
      nightMat.uniforms.uSunWorldPos.value.set(sunWorldPos[0], sunWorldPos[1], sunWorldPos[2]);
    }
  }, [nightMat, sunWorldPos]);

  useEffect(() => {
    return () => {
      geos.sphere.dispose();
      geos.night?.dispose();
      geos.clouds?.dispose();
      geos.ring?.dispose();
    };
  }, [geos]);

  useEffect(() => {
    return () => {
      solarMat?.dispose();
    };
  }, [solarMat]);

  useEffect(() => {
    return () => {
      nightMat?.dispose();
    };
  }, [nightMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);

    if (!cutawayOpen && spinRef.current) {
      spinRef.current.rotation.y += dt * visual.rotationSpeed;
    }
    if (!cutawayOpen && cloudRef.current) {
      cloudRef.current.rotation.y += dt * (visual.rotationSpeed * 1.32);
    }
    if (solarMat) {
      solarMat.uniforms.uTime.value += dt;
    }
  });

  const axialTiltRad = THREE.MathUtils.degToRad(visual.axialTiltDeg);

  return (
    <group rotation={[0, 0, axialTiltRad]} name={`planet-${body.id}`}>
      {/* Intact sphere group (kept mounted with visible toggle to avoid shader hitching) */}
      <group visible={!cutawayOpen}>
        <mesh ref={spinRef} geometry={geos.sphere}>
          {isStar && solarMat ? (
            <primitive object={solarMat} attach="material" />
          ) : isBlackHole ? (
            <meshBasicMaterial color="#0A0E22" />
          ) : isEarth ? (
            <meshPhongMaterial
              key={textures.isReal ? 'earth-real' : 'earth-proc'}
              map={textures.map}
              normalMap={textures.normal}
              normalScale={earthNormalScale}
              specularMap={textures.specular}
              specular="#4A83B8"
              shininess={20}
              emissive="#07122B"
              emissiveIntensity={0.28}
            />
          ) : isMoon ? (
            <meshStandardMaterial
              key={textures.isReal ? 'moon-real' : 'moon-proc'}
              map={textures.map}
              bumpMap={textures.bump}
              bumpScale={0.07}
              roughness={0.95}
              metalness={0.02}
            />
          ) : isMars ? (
            <meshStandardMaterial
              key={textures.isReal ? 'mars-real' : 'mars-proc'}
              map={textures.map}
              bumpMap={textures.bump}
              bumpScale={0.055}
              roughness={0.9}
              metalness={0.02}
            />
          ) : (
            <meshStandardMaterial
              map={textures.map}
              roughness={0.92}
              metalness={0.02}
            />
          )}

          {/* Earth real night-side city lights nested inside spinRef for exact continent alignment */}
          {isEarth && geos.night && nightMat && (
            <mesh geometry={geos.night} material={nightMat} raycast={() => null} />
          )}
        </mesh>

        {/* Earth rotating cloud deck */}
        {isEarth && geos.clouds && textures.clouds && (
          <mesh ref={cloudRef} geometry={geos.clouds} raycast={() => null}>
            {textures.isReal ? (
              <meshStandardMaterial
                key="clouds-real"
                color="#F4F8FF"
                alphaMap={textures.clouds}
                transparent
                opacity={0.78}
                depthWrite={false}
                roughness={0.95}
                metalness={0}
              />
            ) : (
              <meshStandardMaterial
                key="clouds-proc"
                map={textures.clouds}
                transparent
                opacity={0.72}
                depthWrite={false}
                roughness={0.95}
                metalness={0}
              />
            )}
          </mesh>
        )}

        {/* Rings (Stage 2+ ringed giants / black hole accretion disk) */}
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

        {/* Soft BackSide atmosphere/corona halos (zero razor-sharp FrontSide dark-limb rings!) */}
        {isStar ? (
          <>
            <AtmosphereGlow
              radius={r * 1.24}
              color="#FFB238"
              intensity={0.95}
              power={3.8}
              side="back"
              pulseSpeed={1.6}
              pulseAmount={0.07}
              paused={paused}
            />
            <AtmosphereGlow
              radius={r * 1.56}
              color="#FF6E24"
              intensity={0.62}
              power={5.2}
              side="back"
              pulseSpeed={1.05}
              pulseAmount={0.09}
              paused={paused}
            />
          </>
        ) : isEarth ? (
          <AtmosphereGlow
            radius={r * 1.19}
            color="#4DA6FF"
            intensity={0.82}
            power={4.4}
            side="back"
            paused={paused}
          />
        ) : isMars ? (
          <AtmosphereGlow
            radius={r * 1.12}
            color="#E8824F"
            intensity={0.38}
            power={5.0}
            side="back"
            paused={paused}
          />
        ) : visual.atmosphereColorHex ? (
          <AtmosphereGlow
            radius={r * 1.14}
            color={visual.atmosphereColorHex}
            intensity={visual.atmosphereIntensity ?? 0.5}
            power={4.6}
            side="back"
            paused={paused}
          />
        ) : null}
      </group>

      {/* Quarter cutaway view (outer shell uses the live loaded NASA albedo texture!) */}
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
