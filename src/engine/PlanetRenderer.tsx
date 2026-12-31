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
  /** Multiplies spin speed interactively when toggled in Inspect HUD. */
  spinBoost?: boolean;
  /** Increment to trigger a lively tactile 3D wonder pulse ring + spring boing on the planet. */
  wonderPulseNonce?: number;
  /** Optional Venus cloud opacity override (0..1) for cloud-blanket lab / wonder reveal. */
  cloudOpacity?: number;
  /** Optional custom callback when user taps directly on the intact planet mesh. */
  onPlanetTap?: (worldPoint: THREE.Vector3) => void;
}

const ISS_BEACON_CYAN = new THREE.Color('#4FD8F7');
const ISS_BEACON_GOLD = new THREE.Color('#FFB534');

function createAccretionDiskTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 108, 256, 256, 254);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.14, 'rgba(255, 240, 180, 0.96)');
    grad.addColorStop(0.32, 'rgba(255, 168, 52, 0.85)');
    grad.addColorStop(0.62, 'rgba(210, 82, 24, 0.35)');
    grad.addColorStop(1, 'rgba(120, 20, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftRingBandTexture(tintHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const col = new THREE.Color(tintHex);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    grad.addColorStop(0.18, `rgba(${r},${g},${b},0.65)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.22)`);
    grad.addColorStop(0.72, `rgba(${r},${g},${b},0.58)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlowDotSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.68)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildRadialRingGeometry(
  innerR: number,
  outerR: number,
  thetaSegments = 72
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, thetaSegments, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const span = Math.max(0.0001, outerR - innerR);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dist = Math.hypot(x, y);
    uv.setXY(i, (dist - innerR) / span, 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Tiny friendly ISS orbital station prop (core module + truss + solar arrays).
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
 * 4 tiny Galilean moons orbiting Jupiter (Io, Europa, Ganymede, Callisto).
 */
function JupiterMoons({ radius, paused = false }: { radius: number; paused?: boolean }) {
  const m0 = useRef<THREE.Mesh | null>(null);
  const m1 = useRef<THREE.Mesh | null>(null);
  const m2 = useRef<THREE.Mesh | null>(null);
  const m3 = useRef<THREE.Mesh | null>(null);
  const angleRef = useRef(0);

  const geo = useMemo(() => new THREE.SphereGeometry(1, 10, 8), []);
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#E8C964', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#DCE9F2', roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: '#B5ABA0', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#8C8175', roughness: 0.95 }),
    ],
    []
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      mats.forEach((m) => m.dispose());
    };
  }, [geo, mats]);

  useFrame((_, delta) => {
    if (paused) return;
    angleRef.current += Math.min(delta, 0.05) * 0.55;
    const t = angleRef.current;
    const specs = [
      { ref: m0, r: radius * 1.32, spd: 1.4, phase: 0.2, s: radius * 0.042 },
      { ref: m1, r: radius * 1.48, spd: 1.0, phase: 2.0, s: radius * 0.036 },
      { ref: m2, r: radius * 1.66, spd: 0.72, phase: 4.1, s: radius * 0.052 },
      { ref: m3, r: radius * 1.84, spd: 0.5, phase: 5.5, s: radius * 0.046 },
    ];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (!sp.ref.current) continue;
      const a = t * sp.spd + sp.phase;
      sp.ref.current.position.set(Math.cos(a) * sp.r, Math.sin(a * 0.5) * radius * 0.06, Math.sin(a) * sp.r);
      sp.ref.current.scale.setScalar(sp.s);
    }
  });

  return (
    <group name="jupiter-moons">
      <mesh ref={m0} geometry={geo} material={mats[0]} raycast={() => null} />
      <mesh ref={m1} geometry={geo} material={mats[1]} raycast={() => null} />
      <mesh ref={m2} geometry={geo} material={mats[2]} raycast={() => null} />
      <mesh ref={m3} geometry={geo} material={mats[3]} raycast={() => null} />
    </group>
  );
}

/**
 * NASA / Solar System Scope atlas-grade 3D planet & star renderer.
 * Supports all 10 Solar System bodies, radial-UV Saturn/Uranus rings, and tactile 3D wonder pulses.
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
  spinBoost = false,
  wonderPulseNonce = 0,
  cloudOpacity,
  onPlanetTap,
}: PlanetRendererProps) {
  const { visual } = body;
  const r = radius ?? visual.mapScale;
  const isStar = visual.preset === 'star';
  const isEarth = visual.preset === 'terrestrial';
  const isBlackHole = visual.preset === 'black_hole';
  const isNebula = visual.preset === 'nebula';
  const isGalaxy = visual.preset === 'galaxy';
  const isMars = body.id === 'mars';
  const isMoon = body.id === 'moon';
  const isMercury = body.id === 'mercury';
  const isVenus = body.id === 'venus';
  const isJupiter = body.id === 'jupiter';
  const isSaturn = body.id === 'saturn';

  const rootRef = useRef<THREE.Group | null>(null);
  const spinRef = useRef<THREE.Mesh | null>(null);
  const cloudRef = useRef<THREE.Mesh | null>(null);
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const pulseMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const pulseAgeRef = useRef<number>(99);
  const prevNonceRef = useRef<number>(wonderPulseNonce);

  const textures = usePlanetTextures(visual.textures.proceduralFallback);

  const earthNormalScale = useMemo(() => new THREE.Vector2(1.4, 1.4), []);

  const nebulaPoints = useMemo(() => {
    if (!isNebula) return null;
    const count = 220;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#38D9F5'),
      new THREE.Color('#E85EA8'),
      new THREE.Color('#FFD07A'),
      new THREE.Color('#A78BFA'),
    ];
    let s = 33117;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const rr = r * (0.45 + rng() * 0.95);
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      positions[i * 3] = rr * Math.sin(ph) * Math.cos(th);
      positions[i * 3 + 1] = rr * Math.cos(ph) * 0.78;
      positions[i * 3 + 2] = rr * Math.sin(ph) * Math.sin(th);
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const glowSprite = createGlowDotSprite();
    const mat = new THREE.PointsMaterial({
      size: r * 0.24,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat, glowSprite };
  }, [isNebula, r]);

  const galaxyPoints = useMemo(() => {
    if (!isGalaxy) return null;
    const count = 700;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCore = new THREE.Color('#FFF1B8');
    const cArm = new THREE.Color('#64B5FF');
    const cEdge = new THREE.Color('#B48CFF');
    const tmp = new THREE.Color();
    let s = 77123;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const frac = Math.pow(rng(), 0.75);
      const arm = i % 3;
      const dist = frac * r * 1.48;
      const spin = frac * 4.4 + (arm * Math.PI * 2) / 3 + (rng() - 0.5) * 0.55;
      positions[i * 3] = Math.cos(spin) * dist;
      positions[i * 3 + 1] = (rng() - 0.5) * r * 0.14 * (1 - frac * 0.65);
      positions[i * 3 + 2] = Math.sin(spin) * dist;
      if (frac < 0.25) tmp.copy(cCore);
      else if (frac < 0.75) tmp.copy(cCore).lerp(cArm, (frac - 0.25) / 0.5);
      else tmp.copy(cArm).lerp(cEdge, (frac - 0.75) / 0.25);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const glowSprite = createGlowDotSprite();
    const mat = new THREE.PointsMaterial({
      size: r * 0.14,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat, glowSprite };
  }, [isGalaxy, r]);

  const blackHoleAssets = useMemo(() => {
    if (!isBlackHole) return null;
    const diskTex = createAccretionDiskTexture();
    const diskGeo = new THREE.PlaneGeometry(r * 4.8, r * 4.8);
    const diskMat = new THREE.MeshBasicMaterial({
      map: diskTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const photonGeo = new THREE.TorusGeometry(r * 1.09, r * 0.045, 16, 72);
    const photonMat = new THREE.MeshBasicMaterial({
      color: '#FFD985',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloGeo = new THREE.TorusGeometry(r * 1.2, r * 0.085, 12, 72);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#FF7D24',
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { diskTex, diskGeo, diskMat, photonGeo, photonMat, haloGeo, haloMat };
  }, [isBlackHole, r]);

  const softRingBand = useMemo(() => {
    if (!visual.rings || isSaturn) return null;
    const tex = createSoftRingBandTexture(visual.rings.tintHex);
    return { tex };
  }, [visual.rings, isSaturn]);

  useEffect(() => {
    return () => {
      nebulaPoints?.geo.dispose();
      nebulaPoints?.mat.dispose();
      nebulaPoints?.glowSprite.dispose();
      galaxyPoints?.geo.dispose();
      galaxyPoints?.mat.dispose();
      galaxyPoints?.glowSprite.dispose();
      blackHoleAssets?.diskTex.dispose();
      blackHoleAssets?.diskGeo.dispose();
      blackHoleAssets?.diskMat.dispose();
      blackHoleAssets?.photonGeo.dispose();
      blackHoleAssets?.photonMat.dispose();
      blackHoleAssets?.haloGeo.dispose();
      blackHoleAssets?.haloMat.dispose();
      softRingBand?.tex.dispose();
    };
  }, [nebulaPoints, galaxyPoints, blackHoleAssets, softRingBand]);

  const geos = useMemo(() => {
    const sphere = new THREE.SphereGeometry(isGalaxy ? r * 0.28 : r, 44, 30);
    const night = isEarth ? new THREE.SphereGeometry(r * 1.006, 36, 26) : null;
    const clouds = isEarth || isVenus ? new THREE.SphereGeometry(r * (isVenus ? 1.028 : 1.019), 36, 26) : null;
    const ring = visual.rings
      ? buildRadialRingGeometry(r * visual.rings.innerRadiusRatio, r * visual.rings.outerRadiusRatio, 72)
      : isBlackHole
        ? buildRadialRingGeometry(r * 1.25, r * 2.15, 48)
        : null;
    const pulseRing = new THREE.RingGeometry(r * 1.05, r * 1.095, 64);
    return { sphere, night, clouds, ring, pulseRing };
  }, [r, isEarth, isVenus, isGalaxy, visual.rings, isBlackHole]);

  const solarMat = useMemo(() => {
    if (!isStar) return null;
    return createSolarSurfaceMaterial(textures.map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStar]);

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
      geos.pulseRing.dispose();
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

  // Trigger wonder pulse when wonderPulseNonce increments
  useEffect(() => {
    if (wonderPulseNonce !== prevNonceRef.current) {
      prevNonceRef.current = wonderPulseNonce;
      pulseAgeRef.current = 0;
    }
  }, [wonderPulseNonce]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    const speedMul = spinBoost ? 4.8 : 1.0;

    if (!cutawayOpen && spinRef.current) {
      spinRef.current.rotation.y += dt * visual.rotationSpeed * speedMul;
    }
    if (!cutawayOpen && cloudRef.current) {
      const cloudMul = isVenus ? 1.85 : 1.32;
      cloudRef.current.rotation.y += dt * (visual.rotationSpeed * cloudMul * speedMul);
    }
    if (solarMat) {
      solarMat.uniforms.uTime.value += dt * (spinBoost ? 2.6 : 1.0);
    }

    // Lively tactile boing + expanding glow ring on wonder tap
    if (pulseAgeRef.current < 1.15) {
      pulseAgeRef.current += dt;
      const p = Math.min(1, pulseAgeRef.current / 1.15);
      const boing = 1 + Math.sin(p * Math.PI * 3.0) * (1 - p) * 0.1;
      if (rootRef.current) {
        rootRef.current.scale.setScalar(boing);
      }
      if (pulseRingRef.current && pulseMatRef.current) {
        pulseRingRef.current.visible = true;
        pulseRingRef.current.scale.setScalar(1 + p * 1.35);
        pulseMatRef.current.opacity = Math.max(0, (1 - p) * 0.55);
      }
    } else {
      if (rootRef.current && rootRef.current.scale.x !== 1) {
        rootRef.current.scale.setScalar(1);
      }
      if (pulseRingRef.current && pulseRingRef.current.visible) {
        pulseRingRef.current.visible = false;
      }
    }
  });

  const axialTiltRad = THREE.MathUtils.degToRad(visual.axialTiltDeg);
  const effectiveVenusCloudOpacity =
    cloudOpacity !== undefined
      ? cloudOpacity
      : pulseAgeRef.current < 1.15
        ? 0.42
        : 0.9;
  const pulseColor = visual.atmosphereColorHex ?? visual.primaryColorHex;

  return (
    <group ref={rootRef} rotation={[0, 0, axialTiltRad]} name={`planet-${body.id}`}>
      {/* Intact sphere group */}
      <group visible={!cutawayOpen}>
        <mesh
          ref={spinRef}
          geometry={geos.sphere}
          onClick={
            onPlanetTap
              ? (e) => {
                  e.stopPropagation();
                  onPlanetTap(e.point);
                }
              : undefined
          }
        >
          {isStar && solarMat ? (
            <primitive object={solarMat} attach="material" />
          ) : isBlackHole ? (
            <meshBasicMaterial color="#04050C" />
          ) : isGalaxy ? (
            <meshBasicMaterial color="#FFF0B8" />
          ) : isNebula ? (
            <meshBasicMaterial
              map={textures.map}
              transparent
              opacity={0.0}
              depthWrite={false}
            />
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
          ) : isMoon || isMercury ? (
            <meshStandardMaterial
              key={textures.isReal ? `${body.id}-real` : `${body.id}-proc`}
              map={textures.map}
              bumpMap={textures.bump}
              bumpScale={isMercury ? 0.06 : 0.07}
              roughness={0.95}
              metalness={0.04}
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
              key={textures.isReal ? `${body.id}-real` : `${body.id}-proc`}
              map={textures.map}
              roughness={0.86}
              metalness={0.02}
            />
          )}

          {isEarth && geos.night && nightMat && (
            <mesh geometry={geos.night} material={nightMat} raycast={() => null} />
          )}
        </mesh>

        {/* Earth or Venus rotating cloud deck */}
        {(isEarth || isVenus) && geos.clouds && textures.clouds && (
          <mesh ref={cloudRef} geometry={geos.clouds} raycast={() => null}>
            {isEarth && textures.isReal ? (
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
                key={`${body.id}-clouds`}
                map={textures.clouds}
                transparent
                opacity={isVenus ? effectiveVenusCloudOpacity : 0.72}
                depthWrite={false}
                roughness={0.92}
                metalness={0}
              />
            )}
          </mesh>
        )}

        {/* Black hole soft radial glowing accretion disk + Interstellar photon lensing rings */}
        {isBlackHole && blackHoleAssets && (
          <>
            <mesh
              geometry={blackHoleAssets.diskGeo}
              material={blackHoleAssets.diskMat}
              rotation={[-Math.PI * 0.44, 0, 0]}
              raycast={() => null}
            />
            <mesh
              geometry={blackHoleAssets.photonGeo}
              material={blackHoleAssets.photonMat}
              rotation={[0.08, 0, 0]}
              raycast={() => null}
            />
            <mesh
              geometry={blackHoleAssets.haloGeo}
              material={blackHoleAssets.haloMat}
              rotation={[0.08, 0, 0]}
              raycast={() => null}
            />
          </>
        )}

        {/* Rings (Saturn radial-UV real texture / Uranus & Exoplanet soft radial gradient band) */}
        {geos.ring && visual.rings && !isBlackHole && (
          <mesh
            geometry={geos.ring}
            rotation={[-Math.PI * 0.5 + THREE.MathUtils.degToRad(visual.rings?.tiltDeg ?? 0), 0, 0]}
            raycast={() => null}
          >
            {isSaturn && textures.ring ? (
              <meshStandardMaterial
                key="saturn-ring-real"
                map={textures.ring}
                emissiveMap={textures.ring}
                emissive="#EAD6A4"
                emissiveIntensity={0.48}
                color="#F5E8C8"
                transparent
                opacity={visual.rings?.opacity ?? 0.94}
                side={THREE.DoubleSide}
                depthWrite={false}
                roughness={0.78}
                metalness={0.05}
              />
            ) : (
              <meshBasicMaterial
                map={softRingBand?.tex ?? undefined}
                color={visual.rings?.tintHex ?? '#9FE8F5'}
                transparent
                opacity={visual.rings?.opacity ?? 0.72}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            )}
          </mesh>
        )}

        {/* Sparkling star clouds for Nebula & rotating spiral arms for Galaxy */}
        {isNebula && nebulaPoints && (
          <points geometry={nebulaPoints.geo} material={nebulaPoints.mat} raycast={() => null} />
        )}
        {isGalaxy && galaxyPoints && (
          <points geometry={galaxyPoints.geo} material={galaxyPoints.mat} rotation={[0.18, 0, 0]} raycast={() => null} />
        )}

        {/* Soft BackSide atmosphere/corona halos */}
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

        {/* Interactive expanding wonder pulse ring */}
        <mesh
          ref={pulseRingRef}
          geometry={geos.pulseRing}
          visible={false}
          rotation={[Math.PI * 0.25, 0, 0]}
          raycast={() => null}
        >
          <meshBasicMaterial
            ref={pulseMatRef}
            color={pulseColor}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* Quarter cutaway view */}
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

      {/* Tiny Galilean moons orbiting Jupiter */}
      {isJupiter && !cutawayOpen && (
        <JupiterMoons radius={r} paused={paused} />
      )}
    </group>
  );
}
