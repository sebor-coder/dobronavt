import { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { AtmosphereGlow } from '@/engine/AtmosphereGlow';
import { usePlanetTextures } from '@/engine/textures/textureLoader';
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

const SCALE_SUN_RADIUS = 2.12;
const LINE_EARTH_COUNT = 109;
const VOLUME_EARTH_COUNT = 360;
const MAX_INSTANCES = VOLUME_EARTH_COUNT;

const ZONE_SUN_X = -3.65;
const ZONE_TRACK_LEFT_X = -1.65;
const ZONE_TRACK_RIGHT_X = 3.85;
const ZONE_EARTH_RADIUS = 0.56;
const RAY_PARTICLE_COUNT = 54;
const STEAM_PARTICLE_COUNT = 56;

const COLOR_HOT_TINT = new THREE.Color('#FFBA8C');
const COLOR_LIFE_TINT = new THREE.Color('#6CEBFF');
const COLOR_COLD_TINT = new THREE.Color('#A8E2FF');
const COLOR_EARTH_HOT = new THREE.Color('#FFCEAA');
const COLOR_EARTH_LIFE = new THREE.Color('#FFFFFF');
const COLOR_EARTH_COLD = new THREE.Color('#CFEFFF');
const COLOR_EMISSIVE_HOT = new THREE.Color('#7A3516');
const COLOR_EMISSIVE_LIFE = new THREE.Color('#103566');
const COLOR_EMISSIVE_COLD = new THREE.Color('#1A426E');

function createZoneLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const x = 16;
    const y = 14;
    const w = canvas.width - 32;
    const h = canvas.height - 28;
    const r = 38;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = 'rgba(13, 44, 39, 0.9)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(46, 230, 166, 0.92)';
    ctx.stroke();

    ctx.font = '800 46px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#B8FFE6';
    ctx.fillText('Зона жизни', canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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

/**
 * Lean Sun Mini-Lab 3D Scene (v0.3.0):
 * - 'zone': Warm Sun + bright green target band + draggable model Earth
 * - 'scale': Translucent golden Sun + bright blue Earth spheres (1 draw call InstancedMesh)
 * (The interactive 3D cutaway now lives cleanly in ObjectInspectScene — zero duplication!)
 */
export function SunLabScene({ labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readSunLabState(labState);
  const { mode, scaleMode, scaleNonce, orbitAu } = state;

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const sunTex = usePlanetTextures('sun');
  const earthTex = usePlanetTextures('earth');
  const dotTex = useMemo(() => createSoftDotTexture(), []);
  const zoneLabelTex = useMemo(() => createZoneLabelTexture(), []);

  useEffect(() => {
    return () => {
      dotTex.dispose();
      zoneLabelTex.dispose();
    };
  }, [dotTex, zoneLabelTex]);

  useEffect(() => {
    if (mode === 'scale') {
      camera.position.set(0, 0.55, 7.1);
      camera.lookAt(0, 0.0, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0.0, 0);
        controlsRef.current.update();
      }
    } else {
      camera.position.set(0.25, 0.78, 8.95);
      camera.lookAt(0.1, 0.08, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0.1, 0.08, 0);
        controlsRef.current.update();
      }
    }
  }, [mode, camera]);

  // -------------------------------------------------------------------------
  // MODE: Scale Comparison (STRICTLY 1 Draw Call InstancedMesh!)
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
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.17,
      roughness: 0.35,
      metalness: 0,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    const equatorGeo = new THREE.RingGeometry(SCALE_SUN_RADIUS - 0.018, SCALE_SUN_RADIUS + 0.018, 64);
    const equatorMat = new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const earthGeo = new THREE.SphereGeometry(1, 12, 8);
    const earthMat = new THREE.MeshStandardMaterial({
      color: '#3BB8FF',
      emissive: '#1E78FF',
      emissiveIntensity: 0.78,
      roughness: 0.35,
      metalness: 0.08,
    });

    const rng = createRng(1300000);
    const volumeCoords: { x: number; y: number; z: number; scale: number; phase: number }[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < VOLUME_EARTH_COUNT; i++) {
      const t = (i + 0.5) / VOLUME_EARTH_COUNT;
      const yDir = 1 - 2 * t;
      const radXY = Math.sqrt(Math.max(0, 1 - yDir * yDir));
      const theta = goldenAngle * i;
      const rNorm = 0.22 + 0.72 * Math.cbrt(rng());
      const r = rNorm * (SCALE_SUN_RADIUS - 0.14);
      volumeCoords.push({
        x: Math.cos(theta) * radXY * r,
        y: yDir * r,
        z: Math.sin(theta) * radXY * r,
        scale: 0.075 + rng() * 0.024,
        phase: t * 0.85,
      });
    }

    const lineCoords: { x: number; y: number; z: number; scale: number; phase: number }[] = [];
    const span = SCALE_SUN_RADIUS * 1.94;
    const step = span / (LINE_EARTH_COUNT - 1);
    const beadR = Math.max(0.028, step * 0.56);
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
  // MODE: Habitable Zone model
  // -------------------------------------------------------------------------
  const zoneEarthGroupRef = useRef<THREE.Group | null>(null);
  const zoneEarthMeshRef = useRef<THREE.Mesh | null>(null);
  const zoneEarthMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const zoneHaloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const zoneBaseRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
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
      emissive: '#FF9E2B',
      emissiveIntensity: 1.05,
      roughness: 0.45,
      metalness: 0,
    });

    const earthGeo = new THREE.SphereGeometry(ZONE_EARTH_RADIUS, 36, 24);
    const earthMat = new THREE.MeshStandardMaterial({
      roughness: 0.62,
      metalness: 0.05,
      emissive: '#103566',
      emissiveIntensity: 0.28,
    });

    // Soft translucent halo ring replacing angular EdgesGeometry cage
    const haloRingGeo = new THREE.SphereGeometry(ZONE_EARTH_RADIUS * 1.12, 32, 24);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });

    const baseRingGeo = new THREE.RingGeometry(ZONE_EARTH_RADIUS * 0.94, ZONE_EARTH_RADIUS * 1.24, 48);
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.52,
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

    const trackLen = ZONE_TRACK_RIGHT_X - ZONE_TRACK_LEFT_X + 0.5;
    const trackGeo = new THREE.BoxGeometry(trackLen, 0.045, 0.1);
    const trackMat = new THREE.MeshBasicMaterial({
      color: '#93B4E6',
      transparent: true,
      opacity: 0.42,
    });

    // Bright unmistakable green target zone
    const bandLeft = auToWorldX(SUN_HABITABLE_MIN_AU);
    const bandRight = auToWorldX(SUN_HABITABLE_MAX_AU);
    const bandWidth = bandRight - bandLeft;
    const bandGeo = new THREE.PlaneGeometry(bandWidth, 2.55);
    const bandMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const bandEdgeGeo = new THREE.PlaneGeometry(0.045, 2.55);
    const bandEdgeMat = new THREE.MeshBasicMaterial({
      color: '#6CFFCB',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const labelPlaneGeo = new THREE.PlaneGeometry(1.92, 0.42);
    const labelPlaneMat = new THREE.MeshBasicMaterial({
      map: zoneLabelTex,
      transparent: true,
      depthWrite: false,
    });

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

    const steamRng = createRng(9901);
    const steamPositions = new Float32Array(STEAM_PARTICLE_COUNT * 3);
    const steamPhases = new Float32Array(STEAM_PARTICLE_COUNT);
    const steamAngles = new Float32Array(STEAM_PARTICLE_COUNT);
    const steamRadii = new Float32Array(STEAM_PARTICLE_COUNT);
    for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
      steamPhases[i] = steamRng();
      steamAngles[i] = steamRng() * Math.PI * 2;
      steamRadii[i] = 0.2 + steamRng() * 0.45;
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
      haloRingGeo,
      haloRingMat,
      baseRingGeo,
      baseRingMat,
      frostGeo,
      frostMat,
      trackGeo,
      trackMat,
      bandGeo,
      bandMat,
      bandEdgeGeo,
      bandEdgeMat,
      labelPlaneGeo,
      labelPlaneMat,
      bandLeft,
      bandRight,
      bandCenterX: (bandLeft + bandRight) * 0.5,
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
  }, [dotTex, zoneLabelTex]);

  // Sync async-loaded NASA WebP textures into materials without recreating geometries
  useEffect(() => {
    zoneResources.sunMat.map = sunTex.map;
    zoneResources.sunMat.emissiveMap = sunTex.map;
    zoneResources.sunMat.needsUpdate = true;
  }, [sunTex, zoneResources]);

  useEffect(() => {
    zoneResources.earthMat.map = earthTex.map;
    zoneResources.earthMat.needsUpdate = true;
  }, [earthTex, zoneResources]);

  useEffect(() => {
    zoneEarthMatRef.current = zoneResources.earthMat;
    zoneHaloMatRef.current = zoneResources.haloRingMat;
    zoneBaseRingMatRef.current = zoneResources.baseRingMat;
    zoneFrostMatRef.current = zoneResources.frostMat;
    zoneRaysMatRef.current = zoneResources.rayMat;
    zoneSteamMatRef.current = zoneResources.steamMat;
    zoneBandMatRef.current = zoneResources.bandMat;

    return () => {
      zoneResources.sunGeo.dispose();
      zoneResources.sunMat.dispose();
      zoneResources.earthGeo.dispose();
      zoneResources.earthMat.dispose();
      zoneResources.haloRingGeo.dispose();
      zoneResources.haloRingMat.dispose();
      zoneResources.baseRingGeo.dispose();
      zoneResources.baseRingMat.dispose();
      zoneResources.frostGeo.dispose();
      zoneResources.frostMat.dispose();
      zoneResources.trackGeo.dispose();
      zoneResources.trackMat.dispose();
      zoneResources.bandGeo.dispose();
      zoneResources.bandMat.dispose();
      zoneResources.bandEdgeGeo.dispose();
      zoneResources.bandEdgeMat.dispose();
      zoneResources.labelPlaneGeo.dispose();
      zoneResources.labelPlaneMat.dispose();
      zoneResources.rayGeo.dispose();
      zoneResources.rayMat.dispose();
      zoneResources.steamGeo.dispose();
      zoneResources.steamMat.dispose();
    };
  }, [zoneResources]);

  useFrame((rootState, delta) => {
    const dt = Math.min(delta, 0.05);
    const tClock = rootState.clock.elapsedTime;
    const cur = stateRef.current;

    // MODE: Scale Comparison (1 draw-call InstancedMesh)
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
      const duration = cur.scaleMode === 'line' ? 0.55 : 1.0;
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

    // MODE: Habitable Zone simulator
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

      const targetTint =
        zState === 'hot' ? COLOR_HOT_TINT : zState === 'cold' ? COLOR_COLD_TINT : COLOR_LIFE_TINT;
      const targetEarthCol =
        zState === 'hot' ? COLOR_EARTH_HOT : zState === 'cold' ? COLOR_EARTH_COLD : COLOR_EARTH_LIFE;
      const targetEmissive =
        zState === 'hot' ? COLOR_EMISSIVE_HOT : zState === 'cold' ? COLOR_EMISSIVE_COLD : COLOR_EMISSIVE_LIFE;

      if (zoneHaloMatRef.current) {
        zoneHaloMatRef.current.color.lerp(targetTint, lerpAlpha);
        zoneHaloMatRef.current.opacity = 0.2 + Math.sin(tClock * 2.2) * 0.05;
      }
      if (zoneBaseRingMatRef.current) {
        zoneBaseRingMatRef.current.color.lerp(targetTint, lerpAlpha);
        zoneBaseRingMatRef.current.opacity = 0.46 + Math.sin(tClock * 2.2) * 0.08;
      }
      if (zoneEarthMatRef.current) {
        zoneEarthMatRef.current.color.lerp(targetEarthCol, lerpAlpha);
        zoneEarthMatRef.current.emissive.lerp(targetEmissive, lerpAlpha);
      }
      if (zoneFrostMatRef.current) {
        const wantFrost = zState === 'cold' ? 0.52 : 0;
        zoneFrostMatRef.current.opacity += (wantFrost - zoneFrostMatRef.current.opacity) * lerpAlpha;
      }
      if (zoneFrostRef.current) {
        zoneFrostRef.current.visible = (zoneFrostMatRef.current?.opacity ?? 0) > 0.01;
      }
      if (zoneBandMatRef.current) {
        const wantBand = zState === 'life' ? 0.36 : 0.22;
        zoneBandMatRef.current.opacity += (wantBand - zoneBandMatRef.current.opacity) * lerpAlpha;
      }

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

      if (zoneSteamRef.current && zoneSteamMatRef.current) {
        const wantSteam = zState === 'hot' ? 0.64 : 0;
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

  return (
    <group name="sun-lab-scene">
      <ambientLight intensity={0.62} color="#B8CCF5" />
      <directionalLight position={[5.5, 4.2, 6.2]} intensity={1.35} color="#FFF3DC" />
      <directionalLight position={[-5, -2.5, -4]} intensity={0.42} color="#4A72D4" />

      {/* MODE: InstancedMesh Scale Comparison (strictly 1 draw call for Earths!) */}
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

      {/* MODE: Habitable Zone model */}
      <group visible={mode === 'zone'} position={[0, 0.45, 0]}>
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

        {/* Orbital track rail & unmistakably bright green target zone */}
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
        <mesh
          geometry={zoneResources.bandEdgeGeo}
          material={zoneResources.bandEdgeMat}
          position={[zoneResources.bandLeft, 0, -0.52]}
        />
        <mesh
          geometry={zoneResources.bandEdgeGeo}
          material={zoneResources.bandEdgeMat}
          position={[zoneResources.bandRight, 0, -0.52]}
        />
        <mesh
          geometry={zoneResources.labelPlaneGeo}
          material={zoneResources.labelPlaneMat}
          position={[zoneResources.bandCenterX, -1.04, -0.45]}
        />

        <points ref={zoneRaysRef} geometry={zoneResources.rayGeo} material={zoneResources.rayMat} />

        {/* Model Earth on the track */}
        <group ref={zoneEarthGroupRef} position={[auToWorldX(orbitAu), 0, 0]}>
          <mesh ref={zoneEarthMeshRef} geometry={zoneResources.earthGeo} material={zoneResources.earthMat} />
          <mesh geometry={zoneResources.haloRingGeo} material={zoneResources.haloRingMat} />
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
