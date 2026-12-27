import { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { SUN_SPEC } from '@/data/celestial/sun';
import { AtmosphereGlow } from '@/engine/AtmosphereGlow';
import { CutawaySphere } from '@/engine/CutawaySphere';
import { getPlanetTextures } from '@/engine/textures/textureLoader';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabSceneProps } from '@/types';
import {
  getSunZoneState,
  readSunLabState,
  SUN_HABITABLE_MAX_AU,
  SUN_HABITABLE_MIN_AU,
  SUN_ZONE_MAX_AU,
  SUN_ZONE_MIN_AU,
} from './types';

// Module-level scratch objects (ZERO allocations inside useFrame)
const SCRATCH_MATRIX = new THREE.Matrix4();
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();
const SCRATCH_COLOR = new THREE.Color();
const WEDGE_OPEN_DIR = new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2);

const SCALE_SUN_RADIUS = 2.12;
const LINE_EARTH_COUNT = 109;
const VOLUME_EARTH_COUNT = 360;
const MAX_INSTANCES = VOLUME_EARTH_COUNT;

const ZONE_SUN_X = -3.65;
const ZONE_TRACK_LEFT_X = -1.65;
const ZONE_TRACK_RIGHT_X = 3.85;
const ZONE_EARTH_RADIUS = 0.54;
const RAY_PARTICLE_COUNT = 54;
const STEAM_PARTICLE_COUNT = 56;

const COLOR_HOT_TINT = new THREE.Color('#FFBA8C');
const COLOR_LIFE_TINT = new THREE.Color('#6CEBFF');
const COLOR_COLD_TINT = new THREE.Color('#A8E2FF');
const COLOR_EARTH_HOT = new THREE.Color('#FFCEAA');
const COLOR_EARTH_LIFE = new THREE.Color('#FFFFFF');
const COLOR_EARTH_COLD = new THREE.Color('#CFEFFF');

function auToWorldX(au: number): number {
  const t = (au - SUN_ZONE_MIN_AU) / (SUN_ZONE_MAX_AU - SUN_ZONE_MIN_AU);
  return ZONE_TRACK_LEFT_X + THREE.MathUtils.clamp(t, 0, 1) * (ZONE_TRACK_RIGHT_X - ZONE_TRACK_LEFT_X);
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Soft glowing radial particle sprite generated once as CanvasTexture.
 */
function createSoftDotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,246,210,0.85)');
    grad.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function SunLabScene({ api, labState, patchLabState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readSunLabState(labState);
  const { mode, selectedLayerId, photonPulseNonce, scaleMode, scaleNonce, orbitAu } = state;

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Textures (shared via LRU cache — do NOT dispose here)
  const sunTex = useMemo(() => getPlanetTextures('sun'), []);
  const earthTex = useMemo(() => getPlanetTextures('earth'), []);
  const dotTex = useMemo(() => createSoftDotTexture(), []);

  useEffect(() => {
    return () => {
      dotTex.dispose();
    };
  }, [dotTex]);

  // Camera framing smoothly reset when switching lab modes
  useEffect(() => {
    if (mode === 'cutaway') {
      camera.position.set(0.35, 1.35, 5.75);
      camera.lookAt(0.42, 0.05, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0.42, 0.05, 0);
        controlsRef.current.update();
      }
    } else if (mode === 'scale') {
      camera.position.set(0, 0.65, 6.4);
      camera.lookAt(0, 0, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      }
    } else {
      camera.position.set(0.25, 0.85, 8.6);
      camera.lookAt(0.1, -0.1, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0.1, -0.1, 0);
        controlsRef.current.update();
      }
    }
  }, [mode, camera]);

  // -------------------------------------------------------------------------
  // MODE 1: Cutaway + Launchable Photon Burst
  // -------------------------------------------------------------------------
  const photonBurstGroupRef = useRef<THREE.Group | null>(null);
  const photonBeadRefs = useRef<(THREE.Mesh | null)[]>([]);
  const photonHaloRef = useRef<THREE.Mesh | null>(null);
  const photonLaunchRef = useRef({ active: false, progress: 0, lastNonce: photonPulseNonce });

  if (photonPulseNonce !== photonLaunchRef.current.lastNonce) {
    photonLaunchRef.current.lastNonce = photonPulseNonce;
    photonLaunchRef.current.active = true;
    photonLaunchRef.current.progress = 0;
  }

  const photonGeos = useMemo(() => {
    const core = new THREE.SphereGeometry(0.11, 14, 10);
    const halo = new THREE.SphereGeometry(0.22, 12, 10);
    const trail = new THREE.SphereGeometry(0.055, 10, 8);
    return { core, halo, trail };
  }, []);

  const photonMats = useMemo(() => {
    const core = new THREE.MeshBasicMaterial({ color: '#FFFDF0' });
    const halo = new THREE.MeshBasicMaterial({
      color: '#FFD966',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trail = new THREE.MeshBasicMaterial({
      color: '#FFE082',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { core, halo, trail };
  }, []);

  useEffect(() => {
    return () => {
      photonGeos.core.dispose();
      photonGeos.halo.dispose();
      photonGeos.trail.dispose();
      photonMats.core.dispose();
      photonMats.halo.dispose();
      photonMats.trail.dispose();
    };
  }, [photonGeos, photonMats]);

  // -------------------------------------------------------------------------
  // MODE 2: Scale Comparison (STRICTLY 1 Draw Call InstancedMesh!)
  // -------------------------------------------------------------------------
  const instancedRef = useRef<THREE.InstancedMesh | null>(null);
  const scaleGroupRef = useRef<THREE.Group | null>(null);
  const scaleAnimRef = useRef({
    timer: 0,
    lastKey: `${scaleMode}:${scaleNonce}`,
    swirlAngle: 0,
    settled: false,
  });

  if (`${scaleMode}:${scaleNonce}` !== scaleAnimRef.current.lastKey) {
    scaleAnimRef.current.lastKey = `${scaleMode}:${scaleNonce}`;
    scaleAnimRef.current.timer = 0;
    scaleAnimRef.current.settled = false;
  }

  const scaleResources = useMemo(() => {
    const sunShellGeo = new THREE.SphereGeometry(SCALE_SUN_RADIUS, 40, 28);
    const sunShellMat = new THREE.MeshStandardMaterial({
      color: '#FFB534',
      emissive: '#FF8E2B',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.2,
      roughness: 0.35,
      metalness: 0,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    const equatorGeo = new THREE.RingGeometry(SCALE_SUN_RADIUS - 0.015, SCALE_SUN_RADIUS + 0.015, 64);
    const equatorMat = new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const earthGeo = new THREE.SphereGeometry(1, 12, 8);
    const earthMat = new THREE.MeshStandardMaterial({
      color: '#4AA8FF',
      emissive: '#1D5FD1',
      emissiveIntensity: 0.6,
      roughness: 0.42,
      metalness: 0.08,
    });

    // Precompute deterministic 3D volume fill coordinates inside the Sun sphere
    const rng = createRng(1300000);
    const volumeCoords: { x: number; y: number; z: number; scale: number; phase: number }[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < VOLUME_EARTH_COUNT; i++) {
      const t = (i + 0.5) / VOLUME_EARTH_COUNT;
      const yDir = 1 - 2 * t;
      const radXY = Math.sqrt(Math.max(0, 1 - yDir * yDir));
      const theta = goldenAngle * i;
      // Stratified radius distribution so interior looks richly filled
      const rNorm = 0.22 + 0.72 * Math.cbrt(rng());
      const r = rNorm * (SCALE_SUN_RADIUS - 0.14);
      volumeCoords.push({
        x: Math.cos(theta) * radXY * r,
        y: yDir * r,
        z: Math.sin(theta) * radXY * r,
        scale: 0.072 + rng() * 0.022,
        phase: t * 0.85,
      });
    }

    // Precompute line coordinates across the Sun's horizontal diameter
    const lineCoords: { x: number; y: number; z: number; scale: number; phase: number }[] = [];
    const span = SCALE_SUN_RADIUS * 1.94;
    const step = span / (LINE_EARTH_COUNT - 1);
    const beadR = Math.max(0.021, step * 0.48);
    for (let i = 0; i < LINE_EARTH_COUNT; i++) {
      lineCoords.push({
        x: -span * 0.5 + i * step,
        y: 0,
        z: 0,
        scale: beadR,
        phase: (i / LINE_EARTH_COUNT) * 0.9,
      });
    }

    return { sunShellGeo, sunShellMat, equatorGeo, equatorMat, earthGeo, earthMat, volumeCoords, lineCoords };
  }, []);

  useEffect(() => {
    return () => {
      scaleResources.sunShellGeo.dispose();
      scaleResources.sunShellMat.dispose();
      scaleResources.equatorGeo.dispose();
      scaleResources.equatorMat.dispose();
      scaleResources.earthGeo.dispose();
      scaleResources.earthMat.dispose();
    };
  }, [scaleResources]);

  // -------------------------------------------------------------------------
  // MODE 3: Habitable Zone Hologram Simulator (PhET rays + steam + frost)
  // -------------------------------------------------------------------------
  const zoneEarthGroupRef = useRef<THREE.Group | null>(null);
  const zoneEarthMeshRef = useRef<THREE.Mesh | null>(null);
  const zoneEarthMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const zoneHoloWireRef = useRef<THREE.LineSegments | null>(null);
  const zoneHoloWireMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const zoneFrostRef = useRef<THREE.Mesh | null>(null);
  const zoneFrostMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const zoneRaysRef = useRef<THREE.Points | null>(null);
  const zoneRaysMatRef = useRef<THREE.PointsMaterial | null>(null);
  const zoneSteamRef = useRef<THREE.Points | null>(null);
  const zoneSteamMatRef = useRef<THREE.PointsMaterial | null>(null);
  const zoneBandMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const zoneEarthXRef = useRef(auToWorldX(orbitAu));

  const zoneResources = useMemo(() => {
    const sunGeo = new THREE.SphereGeometry(1.42, 36, 26);
    const sunMat = new THREE.MeshStandardMaterial({
      map: sunTex.map,
      emissive: '#FF9E2B',
      emissiveMap: sunTex.map,
      emissiveIntensity: 1.05,
      roughness: 0.45,
      metalness: 0,
    });

    const earthGeo = new THREE.SphereGeometry(ZONE_EARTH_RADIUS, 36, 24);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex.map,
      roughness: 0.62,
      metalness: 0.05,
      emissive: '#103566',
      emissiveIntensity: 0.25,
    });

    const wireSphere = new THREE.SphereGeometry(ZONE_EARTH_RADIUS * 1.13, 14, 10);
    const wireGeo = new THREE.EdgesGeometry(wireSphere);
    wireSphere.dispose();
    const wireMat = new THREE.LineBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.42,
    });

    const baseRingGeo = new THREE.RingGeometry(ZONE_EARTH_RADIUS * 0.92, ZONE_EARTH_RADIUS * 1.24, 40);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const frostGeo = new THREE.SphereGeometry(ZONE_EARTH_RADIUS * 1.05, 28, 20);
    const frostMat = new THREE.MeshBasicMaterial({
      color: '#A6ECFF',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // Track rail
    const trackLen = ZONE_TRACK_RIGHT_X - ZONE_TRACK_LEFT_X + 0.5;
    const trackGeo = new THREE.BoxGeometry(trackLen, 0.04, 0.1);
    const trackMat = new THREE.MeshBasicMaterial({
      color: '#93B4E6',
      transparent: true,
      opacity: 0.32,
    });

    // Green Habitable Zone band
    const bandLeft = auToWorldX(SUN_HABITABLE_MIN_AU);
    const bandRight = auToWorldX(SUN_HABITABLE_MAX_AU);
    const bandWidth = bandRight - bandLeft;
    const bandGeo = new THREE.PlaneGeometry(bandWidth, 2.35);
    const bandMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const markerGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.32, 8);
    const markerMat = new THREE.MeshBasicMaterial({
      color: '#D8E6FF',
      transparent: true,
      opacity: 0.55,
    });

    // PhET golden energy rays (Points)
    const rayRng = createRng(7771);
    const rayPositions = new Float32Array(RAY_PARTICLE_COUNT * 3);
    const rayPhases = new Float32Array(RAY_PARTICLE_COUNT);
    const rayOffsetsY = new Float32Array(RAY_PARTICLE_COUNT);
    const rayOffsetsZ = new Float32Array(RAY_PARTICLE_COUNT);
    for (let i = 0; i < RAY_PARTICLE_COUNT; i++) {
      rayPhases[i] = rayRng();
      rayOffsetsY[i] = (rayRng() - 0.5) * 1.15;
      rayOffsetsZ[i] = (rayRng() - 0.5) * 0.45;
      rayPositions[i * 3] = ZONE_SUN_X + 1.5;
      rayPositions[i * 3 + 1] = rayOffsetsY[i];
      rayPositions[i * 3 + 2] = rayOffsetsZ[i];
    }
    const rayGeo = new THREE.BufferGeometry();
    rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPositions, 3));
    const rayMat = new THREE.PointsMaterial({
      color: '#FFD96B',
      map: dotTex,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Gentle peach-white steam puffs when too hot (Points)
    const steamRng = createRng(9901);
    const steamPositions = new Float32Array(STEAM_PARTICLE_COUNT * 3);
    const steamPhases = new Float32Array(STEAM_PARTICLE_COUNT);
    const steamAngles = new Float32Array(STEAM_PARTICLE_COUNT);
    const steamRadii = new Float32Array(STEAM_PARTICLE_COUNT);
    for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
      steamPhases[i] = steamRng();
      steamAngles[i] = steamRng() * Math.PI * 2;
      steamRadii[i] = 0.2 + steamRng() * 0.45;
      steamPositions[i * 3] = 0;
      steamPositions[i * 3 + 1] = 0;
      steamPositions[i * 3 + 2] = 0;
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
    const steamMat = new THREE.PointsMaterial({
      color: '#FFE6D4',
      map: dotTex,
      size: 0.26,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    return {
      sunGeo,
      sunMat,
      earthGeo,
      earthMat,
      wireGeo,
      wireMat,
      baseRingGeo,
      baseRingMat,
      frostGeo,
      frostMat,
      trackGeo,
      trackMat,
      bandGeo,
      bandMat,
      bandCenterX: (bandLeft + bandRight) * 0.5,
      markerGeo,
      markerMat,
      rayGeo,
      rayMat,
      rayPhases,
      rayOffsetsY,
      rayOffsetsZ,
      steamGeo,
      steamMat,
      steamPhases,
      steamAngles,
      steamRadii,
    };
  }, [sunTex, earthTex, dotTex]);

  useEffect(() => {
    zoneEarthMatRef.current = zoneResources.earthMat;
    zoneHoloWireMatRef.current = zoneResources.wireMat;
    zoneFrostMatRef.current = zoneResources.frostMat;
    zoneRaysMatRef.current = zoneResources.rayMat;
    zoneSteamMatRef.current = zoneResources.steamMat;
    zoneBandMatRef.current = zoneResources.bandMat;

    return () => {
      zoneResources.sunGeo.dispose();
      zoneResources.sunMat.dispose();
      zoneResources.earthGeo.dispose();
      zoneResources.earthMat.dispose();
      zoneResources.wireGeo.dispose();
      zoneResources.wireMat.dispose();
      zoneResources.baseRingGeo.dispose();
      zoneResources.baseRingMat.dispose();
      zoneResources.frostGeo.dispose();
      zoneResources.frostMat.dispose();
      zoneResources.trackGeo.dispose();
      zoneResources.trackMat.dispose();
      zoneResources.bandGeo.dispose();
      zoneResources.bandMat.dispose();
      zoneResources.markerGeo.dispose();
      zoneResources.markerMat.dispose();
      zoneResources.rayGeo.dispose();
      zoneResources.rayMat.dispose();
      zoneResources.steamGeo.dispose();
      zoneResources.steamMat.dispose();
    };
  }, [zoneResources]);

  const handleSelectCutawayLayer = (layerId: string) => {
    api.playSfx('layer_ping');
    const prev = stateRef.current.inspectedLayers;
    const inspectedLayers = prev.includes(layerId) ? prev : [...prev, layerId];

    patchLabState({ selectedLayerId: layerId, inspectedLayers });
    useAppStore.getState().selectLayer(layerId, 'sun');

    if (layerId === 'solar_core') {
      api.awardStamp('sun_b1');
      api.unlockFactCard('sun_f1');
      useAppStore.getState().recordWhatIf('sun', 'core_temp');
      api.trackRadar({ type: 'lab_experiment_run', secondaryBranch: 'physics', dedupeKey: 'sun_core_tap' });
      api.sayOrbi(
        'В ядре около 15 миллионов градусов! Нажми «ПУСК ФОТОНА», чтобы проводить частицу света наружу.',
        'amazed'
      );
    }
  };

  // Single master animation loop — ZERO setState, ZERO allocations, delta clamped <= 0.05
  useFrame((rootState, delta) => {
    const dt = Math.min(delta, 0.05);
    const tClock = rootState.clock.elapsedTime;
    const cur = stateRef.current;

    // MODE 1: Launched Photon + trailing beads moving from core through radiative zigzag to corona
    if (cur.mode === 'cutaway' && photonBurstGroupRef.current) {
      const pState = photonLaunchRef.current;
      if (pState.active) {
        pState.progress += dt * 0.42;
        if (pState.progress >= 1.15) {
          pState.active = false;
          pState.progress = 0;
        }
      }
      const baseP = pState.active ? Math.min(1, pState.progress) : (tClock * 0.16) % 1;
      const beadCount = photonBeadRefs.current.length;
      for (let i = 0; i < beadCount; i++) {
        const mesh = photonBeadRefs.current[i];
        if (!mesh) continue;
        const lag = i * 0.055;
        const u = Math.max(0, baseP - lag);
        const r = 1.85 * (0.1 + u * (pState.active ? 1.25 : 0.96));
        const zigAmp = (1 - Math.min(1, u * 1.15)) * (pState.active ? 0.11 : 0.075);
        const zig = Math.sin(u * Math.PI * 11) * zigAmp;
        const yOff = (u - 0.12) * 0.34 + Math.cos(u * Math.PI * 7) * zigAmp * 0.65;
        // Align with CutawaySphere open wedge rotated by +π/4 around Y
        SCRATCH_POS.copy(WEDGE_OPEN_DIR).multiplyScalar(r);
        const wx = SCRATCH_POS.x * Math.SQRT1_2 + SCRATCH_POS.z * Math.SQRT1_2;
        const wz = -SCRATCH_POS.x * Math.SQRT1_2 + SCRATCH_POS.z * Math.SQRT1_2;
        mesh.position.set(wx + zig, yOff, wz + zig * 0.55);
        const sc = pState.active ? 1.25 - i * 0.14 : 0.85 - i * 0.1;
        mesh.scale.setScalar(Math.max(0.25, sc));
        mesh.visible = u > 0.005;
      }
      if (photonHaloRef.current && photonBeadRefs.current[0]) {
        photonHaloRef.current.position.copy(photonBeadRefs.current[0].position);
        const pulse = (pState.active ? 1.45 : 0.9) + Math.sin(tClock * 9) * 0.18;
        photonHaloRef.current.scale.setScalar(pulse);
      }
    }

    // MODE 2: Single draw-call InstancedMesh Earth beads
    if (cur.mode === 'scale' && instancedRef.current) {
      const mesh = instancedRef.current;
      const anim = scaleAnimRef.current;
      anim.timer += dt;
      anim.swirlAngle += dt * 0.18;

      if (scaleGroupRef.current && cur.scaleMode === 'volume') {
        scaleGroupRef.current.rotation.y = anim.swirlAngle;
      } else if (scaleGroupRef.current) {
        scaleGroupRef.current.rotation.y *= 1 - Math.min(1, dt * 6);
      }

      const activeCount = cur.scaleMode === 'line' ? LINE_EARTH_COUNT : VOLUME_EARTH_COUNT;
      const coords = cur.scaleMode === 'line' ? scaleResources.lineCoords : scaleResources.volumeCoords;
      const duration = cur.scaleMode === 'line' ? 1.1 : 1.45;
      const progress = Math.min(1, anim.timer / duration);

      if (!anim.settled) {
        for (let i = 0; i < MAX_INSTANCES; i++) {
          if (i >= activeCount) {
            SCRATCH_SCALE.set(0, 0, 0);
            SCRATCH_POS.set(0, 0, 0);
            SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
            mesh.setMatrixAt(i, SCRATCH_MATRIX);
            continue;
          }
          const c = coords[i];
          const localT = THREE.MathUtils.clamp((progress - c.phase * 0.72) / 0.28, 0, 1);
          // Gentle elastic pop-in (calm, non-jittery)
          const pop =
            localT === 0
              ? 0
              : localT >= 1
                ? 1
                : 1 + Math.sin(localT * Math.PI) * 0.24 * (1 - localT) - Math.pow(1 - localT, 3);
          const s = Math.max(0, c.scale * pop);
          SCRATCH_POS.set(c.x, c.y, c.z);
          SCRATCH_SCALE.set(s, s, s);
          SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
          mesh.setMatrixAt(i, SCRATCH_MATRIX);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (progress >= 1) {
          anim.settled = true;
        }
      }
    }

    // MODE 3: Habitable Zone hologram simulator
    if (cur.mode === 'zone') {
      const targetX = auToWorldX(cur.orbitAu);
      const lerpAlpha = 1 - Math.exp(-8.5 * dt);
      zoneEarthXRef.current += (targetX - zoneEarthXRef.current) * lerpAlpha;
      const earthX = zoneEarthXRef.current;
      const zState = getSunZoneState(cur.orbitAu);

      if (zoneEarthGroupRef.current) {
        zoneEarthGroupRef.current.position.set(earthX, Math.sin(tClock * 1.4) * 0.055, 0);
      }
      if (zoneEarthMeshRef.current) {
        zoneEarthMeshRef.current.rotation.y += dt * 0.28;
      }
      if (zoneHoloWireRef.current) {
        zoneHoloWireRef.current.rotation.y -= dt * 0.14;
      }

      // Smooth hologram tint transitions (calm, non-blinding)
      const targetTint =
        zState === 'hot' ? COLOR_HOT_TINT : zState === 'cold' ? COLOR_COLD_TINT : COLOR_LIFE_TINT;
      const targetEarthCol =
        zState === 'hot' ? COLOR_EARTH_HOT : zState === 'cold' ? COLOR_EARTH_COLD : COLOR_EARTH_LIFE;

      if (zoneHoloWireMatRef.current) {
        zoneHoloWireMatRef.current.color.lerp(targetTint, lerpAlpha);
        zoneHoloWireMatRef.current.opacity = 0.36 + Math.sin(tClock * 2.2) * 0.06;
      }
      if (zoneEarthMatRef.current) {
        zoneEarthMatRef.current.color.lerp(targetEarthCol, lerpAlpha);
        SCRATCH_COLOR.set(zState === 'hot' ? '#7A3516' : zState === 'cold' ? '#1A426E' : '#103566');
        zoneEarthMatRef.current.emissive.lerp(SCRATCH_COLOR, lerpAlpha);
      }
      if (zoneFrostMatRef.current) {
        const wantFrost = zState === 'cold' ? 0.32 : 0;
        zoneFrostMatRef.current.opacity += (wantFrost - zoneFrostMatRef.current.opacity) * lerpAlpha;
      }
      if (zoneFrostRef.current) {
        zoneFrostRef.current.visible = (zoneFrostMatRef.current?.opacity ?? 0) > 0.01;
      }
      if (zoneBandMatRef.current) {
        const wantBand = zState === 'life' ? 0.26 : 0.11;
        zoneBandMatRef.current.opacity += (wantBand - zoneBandMatRef.current.opacity) * lerpAlpha;
      }

      // PhET golden rays streaming from Sun edge toward Earth hologram
      if (zoneRaysRef.current && zoneRaysMatRef.current) {
        const attr = zoneResources.rayGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const normDist = (cur.orbitAu - SUN_ZONE_MIN_AU) / (SUN_ZONE_MAX_AU - SUN_ZONE_MIN_AU);
        const raySpeed = 0.72 - normDist * 0.26;
        const startX = ZONE_SUN_X + 1.38;
        const endX = earthX - ZONE_EARTH_RADIUS * 0.55;
        const spanX = Math.max(0.4, endX - startX);

        for (let i = 0; i < RAY_PARTICLE_COUNT; i++) {
          zoneResources.rayPhases[i] = (zoneResources.rayPhases[i] + dt * raySpeed) % 1;
          const u = zoneResources.rayPhases[i];
          const spread = 0.5 + u * 0.75;
          arr[i * 3] = startX + u * spanX;
          arr[i * 3 + 1] = zoneResources.rayOffsetsY[i] * spread * (1 - u * 0.45);
          arr[i * 3 + 2] = zoneResources.rayOffsetsZ[i] * spread * 0.7;
        }
        attr.needsUpdate = true;
        const targetOpacity = zState === 'hot' ? 0.92 : zState === 'life' ? 0.68 : 0.34;
        zoneRaysMatRef.current.opacity += (targetOpacity - zoneRaysMatRef.current.opacity) * lerpAlpha;
        zoneRaysMatRef.current.size = 0.27 - normDist * 0.1;
      }

      // Soft rising peach-white steam puffs when too hot
      if (zoneSteamRef.current && zoneSteamMatRef.current) {
        const wantSteam = zState === 'hot' ? 0.62 : 0;
        zoneSteamMatRef.current.opacity += (wantSteam - zoneSteamMatRef.current.opacity) * lerpAlpha;
        zoneSteamRef.current.visible = zoneSteamMatRef.current.opacity > 0.015;
        if (zoneSteamRef.current.visible) {
          const attr = zoneResources.steamGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = attr.array as Float32Array;
          for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
            zoneResources.steamPhases[i] = (zoneResources.steamPhases[i] + dt * 0.36) % 1;
            const u = zoneResources.steamPhases[i];
            const ang = zoneResources.steamAngles[i] + u * 0.8;
            const rad = zoneResources.steamRadii[i] + u * 0.22;
            arr[i * 3] = earthX + Math.cos(ang) * rad;
            arr[i * 3 + 1] = -0.15 + u * 1.45;
            arr[i * 3 + 2] = Math.sin(ang) * rad * 0.6;
          }
          attr.needsUpdate = true;
        }
      }
    }
  });

  const planetMarkers = [
    { au: 0.39, color: '#C9B3A3' }, // Меркурий
    { au: 0.72, color: '#F5C487' }, // Венера
    { au: 1.0, color: '#2EE6A6' },  // Земля
    { au: 1.52, color: '#E07A57' }, // Марс
  ];

  return (
    <group name="sun-lab-scene">
      <ambientLight intensity={0.62} color="#B8CCF5" />
      <directionalLight position={[5.5, 4.2, 6.2]} intensity={1.35} color="#FFF3DC" />
      <directionalLight position={[-5, -2.5, -4]} intensity={0.42} color="#4A72D4" />

      {/* MODE 1: 3D Cutaway */}
      <group visible={mode === 'cutaway'} position={[-0.55, 0.02, 0]}>
        <CutawaySphere
          radius={1.85}
          layers={SUN_SPEC.cutawayLayers}
          outerMap={sunTex.map}
          isStar
          isOpen={mode === 'cutaway'}
          selectedLayerId={selectedLayerId}
          onSelectLayer={handleSelectCutawayLayer}
          showPhoton={false}
          paused={mode !== 'cutaway'}
        />

        <group ref={photonBurstGroupRef}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                photonBeadRefs.current[idx] = el;
              }}
              geometry={idx === 0 ? photonGeos.core : photonGeos.trail}
              material={idx === 0 ? photonMats.core : photonMats.trail}
            />
          ))}
          <mesh ref={photonHaloRef} geometry={photonGeos.halo} material={photonMats.halo} />
        </group>
      </group>

      {/* MODE 2: InstancedMesh Scale Comparison (strictly 1 draw call for Earths!) */}
      <group visible={mode === 'scale'} ref={scaleGroupRef} position={[0, -0.05, 0]}>
        <mesh geometry={scaleResources.sunShellGeo} material={scaleResources.sunShellMat} />
        <mesh geometry={scaleResources.equatorGeo} material={scaleResources.equatorMat} />
        <AtmosphereGlow
          radius={SCALE_SUN_RADIUS * 1.14}
          color="#FF9E30"
          intensity={0.68}
          power={2.5}
          side="back"
          pulseSpeed={1.2}
          pulseAmount={0.07}
          paused={mode !== 'scale'}
        />
        <instancedMesh
          ref={instancedRef}
          args={[scaleResources.earthGeo, scaleResources.earthMat, MAX_INSTANCES]}
          frustumCulled={false}
        />
      </group>

      {/* MODE 3: Habitable Zone Hologram Simulator */}
      <group visible={mode === 'zone'} position={[0, 0.25, 0]}>
        {/* Left warm glowing Sun (calm, non-blinding) */}
        <group position={[ZONE_SUN_X, 0, 0]}>
          <mesh geometry={zoneResources.sunGeo} material={zoneResources.sunMat} />
          <AtmosphereGlow
            radius={1.72}
            color="#FF9E30"
            intensity={0.78}
            power={2.3}
            side="back"
            pulseSpeed={1.35}
            pulseAmount={0.06}
            paused={mode !== 'zone'}
          />
          <AtmosphereGlow
            radius={2.15}
            color="#FF6B2B"
            intensity={0.34}
            power={3.0}
            side="back"
            pulseSpeed={0.9}
            pulseAmount={0.08}
            paused={mode !== 'zone'}
          />
        </group>

        {/* Orbital track rail & glowing green Habitable Zone band */}
        <mesh
          geometry={zoneResources.trackGeo}
          material={zoneResources.trackMat}
          position={[(ZONE_TRACK_LEFT_X + ZONE_TRACK_RIGHT_X) * 0.5, 0, -0.35]}
        />
        <mesh
          geometry={zoneResources.bandGeo}
          material={zoneResources.bandMat}
          position={[zoneResources.bandCenterX, 0, -0.55]}
        />

        {/* Static track reference ticks for Mercury, Venus, Earth, Mars */}
        {planetMarkers.map((pm) => (
          <mesh
            key={pm.au}
            geometry={zoneResources.markerGeo}
            material={zoneResources.markerMat}
            position={[auToWorldX(pm.au), -0.82, -0.2]}
          />
        ))}

        {/* PhET golden energy rays */}
        <points ref={zoneRaysRef} geometry={zoneResources.rayGeo} material={zoneResources.rayMat} />

        {/* Holographic Earth copy inside cyan wireframe cage */}
        <group ref={zoneEarthGroupRef} position={[auToWorldX(orbitAu), 0, 0]}>
          <mesh ref={zoneEarthMeshRef} geometry={zoneResources.earthGeo} material={zoneResources.earthMat} />
          <lineSegments ref={zoneHoloWireRef} geometry={zoneResources.wireGeo} material={zoneResources.wireMat} />
          <mesh
            geometry={zoneResources.baseRingGeo}
            material={zoneResources.baseRingMat}
            rotation={[Math.PI * 0.5, 0, 0]}
            position={[0, -ZONE_EARTH_RADIUS * 1.15, 0]}
          />
          <mesh
            ref={zoneFrostRef}
            geometry={zoneResources.frostGeo}
            material={zoneResources.frostMat}
            visible={false}
          />
        </group>

        {/* Gentle rising steam particles when hologram is too hot */}
        <points
          ref={zoneSteamRef}
          geometry={zoneResources.steamGeo}
          material={zoneResources.steamMat}
          visible={false}
        />
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={mode !== 'zone'}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.65}
        zoomSpeed={0.75}
        minDistance={3.8}
        maxDistance={9.2}
      />
    </group>
  );
}

export default SunLabScene;
