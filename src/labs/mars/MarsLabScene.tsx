import { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabSceneProps } from '@/types';
import {
  getMarsTerrainHeight,
  getRiverCenterX,
  MARS_CRATER_LIMIT,
  MARS_DISCOVERY_SPOTS,
  MARS_OBSTACLE_BOULDERS,
  readMarsLabState,
  type MarsDiscoverySpot,
  type MarsSpotId,
  type MarsToolKind,
} from './types';

/**
 * Shared non-reactive ref polled gently by MarsLabHud SVG Radar Locator.
 * Keeps <Canvas> 100% isolated from HUD re-renders (zero setState in useFrame!).
 */
export const marsLiveTelemetry = {
  x: -1.15,
  z: 2.35,
  heading: 0,
  nearbySpotId: null as MarsSpotId | null,
};

export function resetMarsLiveTelemetry(): void {
  marsLiveTelemetry.x = -1.15;
  marsLiveTelemetry.z = 2.35;
  marsLiveTelemetry.heading = 0;
  marsLiveTelemetry.nearbySpotId = null;
}

// Module-level scratch objects (ZERO allocations in useFrame)
const SCRATCH_FOG_COLOR = new THREE.Color();
const CLEAR_FOG_COLOR = new THREE.Color('#CC8E70');
const STORM_FOG_COLOR = new THREE.Color('#A85F34');
const CLEAR_SKY_TOP = new THREE.Color('#633D40');
const CLEAR_SKY_HORIZON = new THREE.Color('#D99D82');
const STORM_SKY_TOP = new THREE.Color('#7C4529');
const STORM_SKY_HORIZON = new THREE.Color('#BD6F3E');
const PANEL_SUNNY_COLOR = new THREE.Color('#2EE6A6');
const PANEL_SLEEP_COLOR = new THREE.Color('#FFD166');
const SCRATCH_BEAM_START = new THREE.Vector3();
const SCRATCH_BEAM_END = new THREE.Vector3();
const SCRATCH_BEAM_MID = new THREE.Vector3();
const SCRATCH_BEAM_DIR = new THREE.Vector3();
const UP_VEC = new THREE.Vector3(0, 1, 0);

const TERRAIN_SIZE = 18;
const TRACK_TEX_SIZE = 1024;
const DUST_COUNT = 420;

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  varying vec3 vDir;
  void main() {
    float h = clamp(vDir.y * 0.9 + 0.12, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uTopColor, smoothstep(0.0, 0.85, h));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintMarsBaseTexture(ctx: CanvasRenderingContext2D): void {
  const w = TRACK_TEX_SIZE;
  const h = TRACK_TEX_SIZE;
  ctx.fillStyle = '#C46846';
  ctx.fillRect(0, 0, w, h);

  // Subtle dune contour stripes
  const rng = createRng(4042026);
  for (let i = 0; i < 65; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = 48 + rng() * 136;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
    const lighter = rng() > 0.45;
    grad.addColorStop(0, lighter ? 'rgba(222, 138, 98, 0.22)' : 'rgba(138, 66, 42, 0.18)');
    grad.addColorStop(1, 'rgba(196, 104, 70, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pale clay ancient river channel curving across crater center (1px step — zero horizontal banding)
  for (let py = 0; py < h; py += 1) {
    const worldZ = (py / h - 0.5) * TERRAIN_SIZE;
    const riverX = getRiverCenterX(worldZ);
    const px = ((riverX / TERRAIN_SIZE) + 0.5) * w;
    const grad = ctx.createLinearGradient(px - 112, py, px + 112, py);
    grad.addColorStop(0, 'rgba(218, 184, 152, 0)');
    grad.addColorStop(0.28, 'rgba(218, 184, 152, 0.56)');
    grad.addColorStop(0.5, 'rgba(232, 204, 174, 0.72)');
    grad.addColorStop(0.72, 'rgba(218, 184, 152, 0.56)');
    grad.addColorStop(1, 'rgba(218, 184, 152, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(px - 112, py, 224, 2);
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 1300; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const s = 1.5 + rng() * 3.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(242, 198, 165, 0.25)' : 'rgba(110, 52, 36, 0.22)';
    ctx.fillRect(x, y, s, s);
  }
}

function createDustSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(244, 178, 118, 0.92)');
    grad.addColorStop(0.55, 'rgba(208, 126, 68, 0.5)');
    grad.addColorStop(1, 'rgba(180, 100, 50, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function RiverGlowHint({ active }: { active: boolean }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(2.1, 15.5), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#38D9F5',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );
  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);
  return (
    <mesh
      geometry={geo}
      material={mat}
      visible={active}
      position={[0, 0.08, 0]}
      rotation={[-Math.PI / 2, 0, -0.08]}
      raycast={() => null}
    />
  );
}

export function MarsLabScene({ api, labState, patchLabState }: MiniLabSceneProps) {
  const { camera, scene } = useThree();
  const state = readMarsLabState(labState);

  const stateRef = useRef(state);
  stateRef.current = state;
  const apiRef = useRef(api);
  apiRef.current = api;
  const lastBusyRef = useRef(false);

  useEffect(() => {
    return () => {
      apiRef.current.setActivityBusy(false);
    };
  }, []);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const roverGroupRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const wheelRefs = useRef<(THREE.Mesh | null)[]>([]);
  const panelStripMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const beaconRef = useRef<THREE.Group | null>(null);
  const beaconRingRef = useRef<THREE.Mesh | null>(null);
  const laserMeshRef = useRef<THREE.Mesh | null>(null);
  const radarRingRef = useRef<THREE.Mesh | null>(null);
  const radarRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const dustPointsRef = useRef<THREE.Points | null>(null);
  const dustMatRef = useRef<THREE.PointsMaterial | null>(null);
  const spotRingRefs = useRef<Record<string, THREE.Mesh | null>>({});

  // Non-reactive rover kinematic state inside useFrame
  const roverRef = useRef({
    x: state.roverX,
    z: state.roverZ,
    heading: Math.PI * 0.25,
    speed: 0,
    wheelAngle: 0,
    targetX: state.targetX,
    targetZ: state.targetZ,
    movingToTarget: false,
    lastTargetNonce: state.targetNonce,
    lastStepSfxAt: 0,
    lastTrackX: state.roverX,
    lastTrackZ: state.roverZ,
    pendingSpotId: null as MarsSpotId | null,
    pendingTool: null as MarsToolKind | null,
    lastActionNonce: state.pendingAction?.nonce ?? 0,
    laserTimer: 0,
    laserTargetX: 0,
    laserTargetY: 0.2,
    laserTargetZ: 0,
    radarTimer: 0,
  });

  // Fog attachment (warm peach -> dusty amber)
  const fog = useMemo(() => new THREE.FogExp2('#CC8E70', 0.022), []);
  useEffect(() => {
    const prevFog = scene.fog;
    scene.fog = fog;
    return () => {
      scene.fog = prevFog;
    };
  }, [scene, fog]);

  // Camera framing
  useEffect(() => {
    camera.position.set(0.2, 5.4, 8.3);
    camera.lookAt(0, -0.1, 0.2);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, -0.1, 0.2);
      controlsRef.current.update();
    }
  }, [camera]);

  // Sync external target/beacon changes from HUD
  useEffect(() => {
    const r = roverRef.current;
    if (state.targetNonce !== r.lastTargetNonce) {
      r.lastTargetNonce = state.targetNonce;
      r.targetX = THREE.MathUtils.clamp(state.targetX, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.targetZ = THREE.MathUtils.clamp(state.targetZ, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.movingToTarget = true;
    }
  }, [state.targetNonce, state.targetX, state.targetZ]);

  // Handle pending Laser or Drill/Radar command dispatched from MarsLabHud
  const triggerSpotAnalysis = (spot: MarsDiscoverySpot, tool: MarsToolKind) => {
    const r = roverRef.current;
    const cur = stateRef.current;

    if (tool === 'laser') {
      r.laserTimer = 1.05;
      r.laserTargetX = spot.x;
      r.laserTargetY = getMarsTerrainHeight(spot.x, spot.z) + 0.18;
      r.laserTargetZ = spot.z;
      api.playSfx('laser_scan');
    } else {
      r.radarTimer = 1.35;
      api.playSfx(spot.id === 'ancient_ice' ? 'radar_ping' : 'drill_tap');
    }

    const scanned = cur.scannedSpotIds.includes(spot.id)
      ? cur.scannedSpotIds
      : [...cur.scannedSpotIds, spot.id];

    patchLabState({
      scannedSpotIds: scanned,
      lastScannedSpotId: spot.id,
    });

    api.updateRecord('scannedRocksCount', scanned.length, 'max');
    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'rocketry',
      dedupeKey: `mars_spot_${spot.id}`,
    });

    if (spot.id === 'rust_rock') {
      api.unlockFactCard('mars_f1');
      useAppStore.getState().recordWhatIf('mars', 'rust_vs_clay');
      const line = getOrbiLine('mars_rock_rust');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (spot.id === 'clay_pebble') {
      api.awardStamp('mars_core', { delayMs: 1350 });
      api.unlockFactCard('mars_f2');
      api.addDailyDiscovery('Найдена речная глина в кратере Езеро', 'compass');
      useAppStore.getState().recordWhatIf('mars', 'rust_vs_clay');
      const line = getOrbiLine('mars_water_found');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (spot.id === 'basalt_boulder') {
      useAppStore.getState().recordWhatIf('mars', 'basalt_drill');
      const line = getOrbiLine('mars_drill_basalt');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (spot.id === 'ancient_ice') {
      api.awardStamp('mars_core', { delayMs: 1350 });
      api.unlockFactCard('mars_f3');
      api.updateRecord('iceFound', 1, 'set');
      api.addDailyDiscovery('Найден древний лёд в кратере Езеро', 'compass');
      const line = getOrbiLine('mars_water_found');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (spot.id === 'salt_crust') {
      const line = getOrbiLine('mars_water_found');
      api.sayOrbi(line.text, line.mood, line.id);
    }

    if (scanned.length >= 4) {
      api.awardStamp('mars_b1', { delayMs: 1350 });
    }
  };
  const triggerSpotAnalysisRef = useRef(triggerSpotAnalysis);
  triggerSpotAnalysisRef.current = triggerSpotAnalysis;

  useEffect(() => {
    const p = state.pendingAction;
    if (!p) return;
    const r = roverRef.current;
    if (p.nonce === r.lastActionNonce) return;
    r.lastActionNonce = p.nonce;

    const spot = MARS_DISCOVERY_SPOTS.find((s) => s.id === p.spotId);
    if (!spot) return;

    const dist = Math.hypot(spot.x - r.x, spot.z - r.z);
    if (dist <= 2.25) {
      triggerSpotAnalysisRef.current(spot, p.tool);
      r.pendingSpotId = null;
      r.pendingTool = null;
    } else {
      // Smoothly drive up near the spot and auto-perform the scan so a 7yo is never stuck
      const ang = Math.atan2(r.z - spot.z, r.x - spot.x);
      r.targetX = THREE.MathUtils.clamp(spot.x + Math.cos(ang) * 1.15, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.targetZ = THREE.MathUtils.clamp(spot.z + Math.sin(ang) * 1.15, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.movingToTarget = true;
      r.pendingSpotId = spot.id;
      r.pendingTool = p.tool;
    }
  }, [state.pendingAction]);

  // -------------------------------------------------------------------------
  // Procedural Sky, Terrain + Dynamic Wheel-Track CanvasTexture, Dust Points
  // -------------------------------------------------------------------------
  const sceneResources = useMemo(() => {
    const skyGeo = new THREE.SphereGeometry(48, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTopColor: { value: CLEAR_SKY_TOP.clone() },
        uHorizonColor: { value: CLEAR_SKY_HORIZON.clone() },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    // Dynamic track canvas + texture
    const trackCanvas = document.createElement('canvas');
    trackCanvas.width = TRACK_TEX_SIZE;
    trackCanvas.height = TRACK_TEX_SIZE;
    const trackCtx = trackCanvas.getContext('2d');
    if (trackCtx) {
      paintMarsBaseTexture(trackCtx);
    }
    const trackTex = new THREE.CanvasTexture(trackCanvas);
    trackTex.colorSpace = THREE.SRGBColorSpace;
    trackTex.anisotropy = 4;
    trackTex.needsUpdate = true;

    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 48, 48);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, getMarsTerrainHeight(vx, vz));
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: trackTex,
      roughness: 0.94,
      metalness: 0.02,
    });

    // Dust storm particles (Points)
    const dustRng = createRng(5150);
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustSpeeds = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPositions[i * 3] = (dustRng() - 0.5) * 18;
      dustPositions[i * 3 + 1] = 0.2 + dustRng() * 4.2;
      dustPositions[i * 3 + 2] = (dustRng() - 0.5) * 16;
      dustSpeeds[i] = 2.4 + dustRng() * 2.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustSprite = createDustSprite();
    const dustMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: '#F2B177',
      size: 0.28,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // Shared rock / beacon / effect geometries & materials
    const boulderGeo = new THREE.DodecahedronGeometry(1, 0);
    const spotRockGeo = new THREE.DodecahedronGeometry(1, 1);
    const spotRingGeo = new THREE.RingGeometry(0.46, 0.58, 28);
    spotRingGeo.rotateX(-Math.PI * 0.5);

    const beaconOuterGeo = new THREE.RingGeometry(0.28, 0.36, 28);
    beaconOuterGeo.rotateX(-Math.PI * 0.5);
    const beaconDotGeo = new THREE.CircleGeometry(0.09, 18);
    beaconDotGeo.rotateX(-Math.PI * 0.5);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const laserGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
    const laserMat = new THREE.MeshBasicMaterial({
      color: '#5BE8FF',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const radarGeo = new THREE.RingGeometry(0.92, 1.0, 44);
    radarGeo.rotateX(-Math.PI * 0.5);
    const radarMat = new THREE.MeshBasicMaterial({
      color: '#5BE8FF',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    return {
      skyGeo,
      skyMat,
      trackCanvas,
      trackCtx,
      trackTex,
      terrainGeo,
      terrainMat,
      dustGeo,
      dustMat,
      dustSprite,
      dustSpeeds,
      boulderGeo,
      spotRockGeo,
      spotRingGeo,
      beaconOuterGeo,
      beaconDotGeo,
      beaconMat,
      laserGeo,
      laserMat,
      radarGeo,
      radarMat,
    };
  }, []);

  // Rover materials & geometries (white-and-orange Dobronavt helper)
  const roverRes = useMemo(() => {
    const bodyGeo = new THREE.BoxGeometry(0.56, 0.24, 0.72);
    const neckGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.36, 10);
    const headGeo = new THREE.BoxGeometry(0.28, 0.14, 0.18);
    const lensGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.05, 12);
    lensGeo.rotateX(Math.PI * 0.5);
    const wingGeo = new THREE.BoxGeometry(0.84, 0.025, 0.36);
    const stripeGeo = new THREE.BoxGeometry(0.58, 0.055, 0.74);
    const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const stripGeo = new THREE.BoxGeometry(0.22, 0.04, 0.05);

    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#F2F5FA',
      roughness: 0.36,
      metalness: 0.18,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: '#F5853F',
      roughness: 0.42,
      metalness: 0.12,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#254D8F',
      emissive: '#112E5E',
      emissiveIntensity: 0.38,
      roughness: 0.24,
      metalness: 0.65,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#2B303A',
      roughness: 0.85,
      metalness: 0.25,
    });
    const lensMat = new THREE.MeshBasicMaterial({ color: '#5BE8FF' });
    const stripMat = new THREE.MeshBasicMaterial({ color: '#2EE6A6' });

    return {
      bodyGeo,
      neckGeo,
      headGeo,
      lensGeo,
      wingGeo,
      stripeGeo,
      wheelGeo,
      stripGeo,
      whiteMat,
      orangeMat,
      solarMat,
      darkMat,
      lensMat,
      stripMat,
    };
  }, []);

  useEffect(() => {
    panelStripMatRef.current = roverRes.stripMat;
    radarRingMatRef.current = sceneResources.radarMat;
    dustMatRef.current = sceneResources.dustMat;

    return () => {
      sceneResources.skyGeo.dispose();
      sceneResources.skyMat.dispose();
      sceneResources.trackTex.dispose();
      sceneResources.terrainGeo.dispose();
      sceneResources.terrainMat.dispose();
      sceneResources.dustGeo.dispose();
      sceneResources.dustMat.dispose();
      sceneResources.dustSprite.dispose();
      sceneResources.boulderGeo.dispose();
      sceneResources.spotRockGeo.dispose();
      sceneResources.spotRingGeo.dispose();
      sceneResources.beaconOuterGeo.dispose();
      sceneResources.beaconDotGeo.dispose();
      sceneResources.beaconMat.dispose();
      sceneResources.laserGeo.dispose();
      sceneResources.laserMat.dispose();
      sceneResources.radarGeo.dispose();
      sceneResources.radarMat.dispose();

      roverRes.bodyGeo.dispose();
      roverRes.neckGeo.dispose();
      roverRes.headGeo.dispose();
      roverRes.lensGeo.dispose();
      roverRes.wingGeo.dispose();
      roverRes.stripeGeo.dispose();
      roverRes.wheelGeo.dispose();
      roverRes.stripGeo.dispose();
      roverRes.whiteMat.dispose();
      roverRes.orangeMat.dispose();
      roverRes.solarMat.dispose();
      roverRes.darkMat.dispose();
      roverRes.lensMat.dispose();
      roverRes.stripMat.dispose();
    };
  }, [sceneResources, roverRes]);

  // Helper to stamp soft dual wheel tracks onto the dynamic Mars CanvasTexture
  const stampWheelTrack = (x: number, z: number, heading: number) => {
    const ctx = sceneResources.trackCtx;
    if (!ctx) return;
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const wheelOff = 0.28;

    ctx.fillStyle = 'rgba(92, 42, 26, 0.24)';
    for (const side of [-1, 1]) {
      const wx = x + rightX * wheelOff * side;
      const wz = z + rightZ * wheelOff * side;
      const px = (wx / TERRAIN_SIZE + 0.5) * TRACK_TEX_SIZE;
      const py = (wz / TERRAIN_SIZE + 0.5) * TRACK_TEX_SIZE;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    sceneResources.trackTex.needsUpdate = true;
  };

  // Ground tap sets pulsing green beacon and smoothly drives rover there
  const handleGroundTap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    const cur = stateRef.current;
    if (cur.isSleeping) {
      const line = getOrbiLine('mars_sleep_tap');
      api.sayOrbi(line.text, line.mood, line.id);
      return;
    }
    const tx = THREE.MathUtils.clamp(e.point.x, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
    const tz = THREE.MathUtils.clamp(e.point.z, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
    roverRef.current.targetX = tx;
    roverRef.current.targetZ = tz;
    roverRef.current.movingToTarget = true;
    roverRef.current.pendingSpotId = null;
    roverRef.current.pendingTool = null;
    api.playSfx('ui_tap');
  };

  const handleSpotTap = (spot: MarsDiscoverySpot) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    const cur = stateRef.current;
    if (cur.isSleeping) {
      const line = getOrbiLine('mars_sleep_tap');
      api.sayOrbi(line.text, line.mood, line.id);
      return;
    }
    const r = roverRef.current;
    const dist = Math.hypot(spot.x - r.x, spot.z - r.z);
    if (dist <= 2.15) {
      triggerSpotAnalysis(spot, spot.bestTool);
    } else {
      const ang = Math.atan2(r.z - spot.z, r.x - spot.x);
      r.targetX = THREE.MathUtils.clamp(spot.x + Math.cos(ang) * 1.15, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.targetZ = THREE.MathUtils.clamp(spot.z + Math.sin(ang) * 1.15, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.movingToTarget = true;
      r.pendingSpotId = spot.id;
      r.pendingTool = spot.bestTool;
      api.playSfx('ui_tap');
    }
  };

  // Master R3F loop — ZERO setState, ZERO new THREE.*, delta clamped <= 0.05
  useFrame((rootState, delta) => {
    const dt = Math.min(delta, 0.05);
    const tClock = rootState.clock.elapsedTime;
    const cur = stateRef.current;
    const isStorm = cur.weather === 'storm';
    const r = roverRef.current;

    // 1. Weather sky & fog blending (calm, zero flashing)
    const lerpA = 1 - Math.exp(-2.4 * dt);
    SCRATCH_FOG_COLOR.copy(isStorm ? STORM_FOG_COLOR : CLEAR_FOG_COLOR);
    fog.color.lerp(SCRATCH_FOG_COLOR, lerpA);
    const wantDensity = isStorm ? 0.088 : 0.022;
    fog.density += (wantDensity - fog.density) * lerpA;

    sceneResources.skyMat.uniforms.uTopColor.value.lerp(
      isStorm ? STORM_SKY_TOP : CLEAR_SKY_TOP,
      lerpA
    );
    sceneResources.skyMat.uniforms.uHorizonColor.value.lerp(
      isStorm ? STORM_SKY_HORIZON : CLEAR_SKY_HORIZON,
      lerpA
    );

    // 2. Dust storm Points drifting across crater (rover stands firmly!)
    if (dustMatRef.current && dustPointsRef.current) {
      const wantDust = isStorm ? 0.72 : 0;
      dustMatRef.current.opacity += (wantDust - dustMatRef.current.opacity) * (1 - Math.exp(-3 * dt));
      dustPointsRef.current.visible = dustMatRef.current.opacity > 0.015;
      if (dustPointsRef.current.visible) {
        const attr = sceneResources.dustGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < DUST_COUNT; i++) {
          arr[i * 3] += dt * sceneResources.dustSpeeds[i];
          arr[i * 3 + 1] += Math.sin(tClock * 1.8 + i) * dt * 0.2;
          if (arr[i * 3] > 9) arr[i * 3] = -9;
        }
        attr.needsUpdate = true;
      }
    }

    // 3. Smooth rover steering & obstacle avoidance (never crashes!)
    const dx = r.targetX - r.x;
    const dz = r.targetZ - r.z;
    const dist = Math.hypot(dx, dz);

    if (r.movingToTarget && !cur.isSleeping && dist > 0.14) {
      // Normalized desired direction
      let dirX = dx / dist;
      let dirZ = dz / dist;

      // Soft tangent steering around boulders
      for (const b of MARS_OBSTACLE_BOULDERS) {
        const ox = r.x - b.x;
        const oz = r.z - b.z;
        const od = Math.hypot(ox, oz);
        const safeDist = b.radius + 0.78;
        if (od > 0.01 && od < safeDist) {
          const push = (safeDist - od) / safeDist;
          dirX += (ox / od) * push * 1.65;
          dirZ += (oz / od) * push * 1.65;
        }
      }

      const norm = Math.hypot(dirX, dirZ) || 1;
      dirX /= norm;
      dirZ /= norm;

      const desiredHeading = Math.atan2(dirX, dirZ);
      let angleDiff = desiredHeading - r.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      r.heading += angleDiff * (1 - Math.exp(-6.5 * dt));

      const maxSpeed = Math.min(2.1, Math.max(0.55, dist * 1.9));
      r.speed += (maxSpeed - r.speed) * (1 - Math.exp(-5 * dt));
      r.x = THREE.MathUtils.clamp(r.x + Math.sin(r.heading) * r.speed * dt, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.z = THREE.MathUtils.clamp(r.z + Math.cos(r.heading) * r.speed * dt, -MARS_CRATER_LIMIT, MARS_CRATER_LIMIT);
      r.wheelAngle += r.speed * dt * 6.5;

      // Subtle step SFX
      if (tClock - r.lastStepSfxAt > 0.42) {
        r.lastStepSfxAt = tClock;
        api.playSfx('rover_step');
      }

      // Stamp dynamic wheel tracks onto CanvasTexture when moved > 0.085m
      if (Math.hypot(r.x - r.lastTrackX, r.z - r.lastTrackZ) > 0.085) {
        r.lastTrackX = r.x;
        r.lastTrackZ = r.z;
        stampWheelTrack(r.x, r.z, r.heading);
      }
    } else {
      r.speed *= 1 - Math.min(1, dt * 8);
      if (dist <= 0.14 && r.movingToTarget) {
        r.movingToTarget = false;
        if (r.pendingSpotId && r.pendingTool) {
          const spot = MARS_DISCOVERY_SPOTS.find((s) => s.id === r.pendingSpotId);
          r.pendingSpotId = null;
          const tool = r.pendingTool;
          r.pendingTool = null;
          if (spot) {
            triggerSpotAnalysis(spot, tool);
          }
        }
      }
    }

    // Update rover 3D transform grounded cleanly on the dunes
    const groundY = getMarsTerrainHeight(r.x, r.z);
    if (roverGroupRef.current) {
      roverGroupRef.current.position.set(r.x, groundY + 0.11, r.z);
      roverGroupRef.current.rotation.y = r.heading;
      // Gentle pitch tilt along local dune slope
      const frontY = getMarsTerrainHeight(r.x + Math.sin(r.heading) * 0.35, r.z + Math.cos(r.heading) * 0.35);
      const backY = getMarsTerrainHeight(r.x - Math.sin(r.heading) * 0.35, r.z - Math.cos(r.heading) * 0.35);
      roverGroupRef.current.rotation.x = Math.atan2(backY - frontY, 0.7) * 0.75;
    }

    for (let i = 0; i < wheelRefs.current.length; i++) {
      const w = wheelRefs.current[i];
      if (w) w.rotation.x = r.wheelAngle;
    }

    // Update camera head (calmly lowers during "сберегающий сон")
    if (headRef.current) {
      const targetPitch = cur.isSleeping ? 0.52 : -0.06;
      headRef.current.rotation.x += (targetPitch - headRef.current.rotation.x) * (1 - Math.exp(-4.5 * dt));
      const headScan = cur.isSleeping ? 0 : Math.sin(tClock * 1.1) * 0.24;
      headRef.current.rotation.y += (headScan - headRef.current.rotation.y) * (1 - Math.exp(-3 * dt));
    }

    // Panel status strip color (mint when charging, warm amber when sleeping)
    if (panelStripMatRef.current) {
      panelStripMatRef.current.color.lerp(cur.isSleeping ? PANEL_SLEEP_COLOR : PANEL_SUNNY_COLOR, 1 - Math.exp(-4 * dt));
    }

    // Pulsing ground target beacon
    if (beaconRef.current && beaconRingRef.current) {
      beaconRef.current.visible = r.movingToTarget && !cur.isSleeping;
      if (beaconRef.current.visible) {
        beaconRef.current.position.set(r.targetX, getMarsTerrainHeight(r.targetX, r.targetZ) + 0.03, r.targetZ);
        const pulse = 0.85 + Math.sin(tClock * 6) * 0.2;
        beaconRingRef.current.scale.setScalar(pulse);
      }
    }

    // Laser emitter beam
    if (laserMeshRef.current) {
      if (r.laserTimer > 0) {
        r.laserTimer = Math.max(0, r.laserTimer - dt);
        laserMeshRef.current.visible = true;
        SCRATCH_BEAM_START.set(r.x, groundY + 0.62, r.z);
        SCRATCH_BEAM_END.set(r.laserTargetX, r.laserTargetY, r.laserTargetZ);
        SCRATCH_BEAM_MID.addVectors(SCRATCH_BEAM_START, SCRATCH_BEAM_END).multiplyScalar(0.5);
        SCRATCH_BEAM_DIR.subVectors(SCRATCH_BEAM_END, SCRATCH_BEAM_START);
        const len = Math.max(0.05, SCRATCH_BEAM_DIR.length());
        laserMeshRef.current.position.copy(SCRATCH_BEAM_MID);
        laserMeshRef.current.scale.set(1, len, 1);
        laserMeshRef.current.quaternion.setFromUnitVectors(UP_VEC, SCRATCH_BEAM_DIR.normalize());
      } else {
        laserMeshRef.current.visible = false;
      }
    }

    // Expanding subtle radar ring wave
    if (radarRingRef.current && radarRingMatRef.current) {
      if (r.radarTimer > 0) {
        r.radarTimer = Math.max(0, r.radarTimer - dt);
        const p = 1 - r.radarTimer / 1.35;
        radarRingRef.current.visible = true;
        radarRingRef.current.position.set(r.x, groundY + 0.05, r.z);
        radarRingRef.current.scale.setScalar(0.5 + p * 3.1);
        radarRingMatRef.current.opacity = (1 - p) * 0.75;
      } else {
        radarRingRef.current.visible = false;
      }
    }

    // Gently breathe unscanned discovery rings & compute nearest spot for shared telemetry
    let nearestId: MarsSpotId | null = null;
    let nearestDist = 2.4;
    for (const spot of MARS_DISCOVERY_SPOTS) {
      const d = Math.hypot(spot.x - r.x, spot.z - r.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestId = spot.id;
      }
      const mesh = spotRingRefs.current[spot.id];
      if (mesh) {
        const scanned = cur.scannedSpotIds.includes(spot.id);
        const s = scanned ? 1.0 : 0.92 + Math.sin(tClock * 2.8 + spot.x) * 0.12;
        mesh.scale.setScalar(s);
      }
    }

    // Publish non-reactive telemetry for MarsLabHud SVG locator
    marsLiveTelemetry.x = r.x;
    marsLiveTelemetry.z = r.z;
    marsLiveTelemetry.heading = r.heading;
    marsLiveTelemetry.nearbySpotId = nearestId;

    // Keep Solar Recharge paused while rover is driving or scanning
    const isBusy = r.movingToTarget || r.laserTimer > 0 || r.radarTimer > 0;
    if (isBusy !== lastBusyRef.current) {
      lastBusyRef.current = isBusy;
      apiRef.current.setActivityBusy(isBusy);
    }
  });

  return (
    <group name="mars-lab-scene">
      {/* Warm Martian sunlit studio lighting */}
      <ambientLight intensity={0.62} color="#F2C8AF" />
      <directionalLight position={[6.5, 8.2, 5.2]} intensity={1.65} color="#FFF0DC" />
      <directionalLight position={[-5, 3, -6]} intensity={0.38} color="#9BAFD4" />

      {/* Warm peach Martian sky dome */}
      <mesh geometry={sceneResources.skyGeo} material={sceneResources.skyMat} renderOrder={-10} />

      {/* Sunlit Jezero Crater Terrain with dynamic wheel-track CanvasTexture */}
      <mesh
        geometry={sceneResources.terrainGeo}
        material={sceneResources.terrainMat}
        onClick={handleGroundTap}
      />

      {/* Obstacle boulders (rover steers smoothly around them) */}
      {MARS_OBSTACLE_BOULDERS.map((b) => (
        <mesh
          key={b.id}
          geometry={sceneResources.boulderGeo}
          position={[b.x, getMarsTerrainHeight(b.x, b.z) + b.height * 0.35, b.z]}
          scale={[b.radius, b.height * 0.72, b.radius * 0.9]}
          rotation={[0.2, b.x * 1.3, 0.1]}
        >
          <meshStandardMaterial color={b.colorHex} roughness={0.95} metalness={0.02} />
        </mesh>
      ))}

      {/* 5 Interactive Discovery Spots */}
      {MARS_DISCOVERY_SPOTS.map((spot) => {
        const y = getMarsTerrainHeight(spot.x, spot.z);
        const isScanned = state.scannedSpotIds.includes(spot.id);
        return (
          <group
            key={spot.id}
            position={[spot.x, y, spot.z]}
            onClick={handleSpotTap(spot)}
          >
            {/* Mineral specimen */}
            <mesh
              geometry={sceneResources.spotRockGeo}
              position={[0, spot.kind === 'ice' || spot.kind === 'salt' ? 0.04 : spot.radius * 0.36, 0]}
              scale={
                spot.kind === 'ice' || spot.kind === 'salt'
                  ? [spot.radius * 1.15, 0.12, spot.radius * 0.95]
                  : [spot.radius, spot.radius * 0.65, spot.radius * 0.88]
              }
            >
              <meshStandardMaterial
                color={spot.colorHex}
                emissive={spot.kind === 'ice' ? '#2B8EB0' : isScanned ? '#113A2F' : '#28140C'}
                emissiveIntensity={spot.kind === 'ice' ? 0.35 : 0.15}
                roughness={spot.kind === 'ice' ? 0.25 : 0.86}
                metalness={spot.kind === 'salt' ? 0.08 : 0.04}
              />
            </mesh>

            {/* Glowing discovery ring lifted cleanly above dune slope */}
            <mesh
              ref={(el) => {
                spotRingRefs.current[spot.id] = el;
              }}
              geometry={sceneResources.spotRingGeo}
              position={[0, 0.14, 0]}
              renderOrder={5}
            >
              <meshBasicMaterial
                color={isScanned ? '#2EE6A6' : spot.glowHex}
                transparent
                opacity={isScanned ? 0.72 : 0.92}
                side={THREE.DoubleSide}
                depthWrite={false}
                depthTest={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Pulsing green navigation beacon ring */}
      <group ref={beaconRef} visible={false}>
        <mesh
          ref={beaconRingRef}
          geometry={sceneResources.beaconOuterGeo}
          material={sceneResources.beaconMat}
        />
        <mesh geometry={sceneResources.beaconDotGeo} material={sceneResources.beaconMat} />
      </group>

      {/* Articulated 6-Wheeled White & Orange Rover Helper */}
      <group ref={roverGroupRef} position={[state.roverX, getMarsTerrainHeight(state.roverX, state.roverZ) + 0.11, state.roverZ]}>
        {/* Main white chassis */}
        <mesh geometry={roverRes.bodyGeo} material={roverRes.whiteMat} position={[0, 0.22, 0]} />
        {/* Warm orange bumper accent stripe */}
        <mesh geometry={roverRes.stripeGeo} material={roverRes.orangeMat} position={[0, 0.21, 0]} />
        {/* Status LED strip (mint = sunny/charging, amber = peaceful sleep) */}
        <mesh geometry={roverRes.stripGeo} material={roverRes.stripMat} position={[0, 0.35, -0.22]} />
        {/* Solar wing panels */}
        <mesh geometry={roverRes.wingGeo} material={roverRes.solarMat} position={[0, 0.36, -0.14]} />

        {/* Mast neck + articulating camera head */}
        <mesh geometry={roverRes.neckGeo} material={roverRes.whiteMat} position={[0, 0.5, 0.22]} />
        <group ref={headRef} position={[0, 0.68, 0.22]}>
          <mesh geometry={roverRes.headGeo} material={roverRes.whiteMat} />
          <mesh geometry={roverRes.lensGeo} material={roverRes.lensMat} position={[-0.07, 0.01, 0.095]} />
          <mesh geometry={roverRes.lensGeo} material={roverRes.lensMat} position={[0.07, 0.01, 0.095]} />
        </group>

        {/* 6 spinning wheels */}
        {[-0.31, 0.31].map((wx) =>
          [-0.26, 0, 0.26].map((wz, zi) => {
            const refIdx = (wx < 0 ? 0 : 3) + zi;
            return (
              <mesh
                key={`${wx}-${wz}`}
                ref={(el) => {
                  wheelRefs.current[refIdx] = el;
                }}
                geometry={roverRes.wheelGeo}
                material={roverRes.darkMat}
                position={[wx, 0.02, wz]}
              />
            );
          })
        )}
      </group>

      <RiverGlowHint active={state.pendingAction?.tool === 'drill'} />

      {/* Thin cyan laser beam */}
      <mesh
        ref={laserMeshRef}
        geometry={sceneResources.laserGeo}
        material={sceneResources.laserMat}
        visible={false}
      />

      {/* Expanding radar/drill wave ring */}
      <mesh
        ref={radarRingRef}
        geometry={sceneResources.radarGeo}
        material={sceneResources.radarMat}
        visible={false}
      />

      {/* Dust storm motes (~420 amber Points) */}
      <points
        ref={dustPointsRef}
        geometry={sceneResources.dustGeo}
        material={sceneResources.dustMat}
        visible={false}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.43}
        minDistance={5.2}
        maxDistance={12.5}
      />
    </group>
  );
}

export default MarsLabScene;
