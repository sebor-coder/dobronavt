import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  computeCraterImpact,
  computeDropTimes,
} from '@/engine/sim/craterSim';
import type { MiniLabSceneProps } from '@/types/lab';
import { craterMetersToDisplayKm, readMoonState } from './types';

// Layout shifted left-center so right glass dock (278px) never covers controls/target
const EARTH_PAD_X = -2.25;
const MOON_PAD_X = -0.15;
const PAD_Y = -1.08;
const DROP_HEIGHT = 2.08;
const DROP_SLOWMO = 1.65; // slightly slower so 7-year-olds clearly see simultaneous landing

const CRATER_PATCH_X = -0.88;
const CRATER_PATCH_Y = -1.02;
const CRATER_PATCH_SIZE = 7.2;
const CRATER_SEGMENTS = 64;
const MAX_CRATERS = 6;
const EJECTA_COUNT = 150;
const CRATER_MAX_TARGET_R = 2.4;
const TRAJ_VERTICAL_HEIGHT = 2.05;
const TRAJ_OBLIQUE_HEIGHT = 1.65;
const TRAJ_OBLIQUE_OFFSET_X = -2.35;

// Module-level scratch objects — ZERO allocations inside useFrame
const _tmpVec = new THREE.Vector3();

interface PillLabelSpec {
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  scaleX: number;
  scaleY: number;
}

function createPillLabel(
  text: string,
  opts: {
    bg: string;
    border?: string;
    color: string;
    fontSize?: number;
    bold?: boolean;
    worldHeight?: number;
    borderWidth?: number;
  }
): PillLabelSpec {
  const fontSize = opts.fontSize ?? 32;
  const weight = opts.bold === false ? '600' : '800';
  const font = `${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const padX = Math.round(fontSize * 0.85);
  const padY = Math.round(fontSize * 0.42);
  const borderWidth = opts.border ? (opts.borderWidth ?? 4) : 0;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  const textWidth = mCtx
    ? (() => {
        mCtx.font = font;
        return mCtx.measureText(text).width;
      })()
    : text.length * fontSize * 0.58;

  const cw = Math.ceil(textWidth + padX * 2 + borderWidth * 2);
  const ch = Math.ceil(fontSize + padY * 2 + borderWidth * 2);

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = Math.min(ch / 2, ch * 0.5);
    const x = borderWidth / 2;
    const y = borderWidth / 2;
    const w = cw - borderWidth;
    const h = ch - borderWidth;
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

    ctx.fillStyle = opts.bg;
    ctx.fill();
    if (opts.border && borderWidth > 0) {
      ctx.lineWidth = borderWidth;
      ctx.strokeStyle = opts.border;
      ctx.stroke();
    }

    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color;
    ctx.fillText(text, cw / 2, ch / 2 + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const worldHeight = opts.worldHeight ?? 0.34;
  const scaleY = worldHeight;
  const scaleX = worldHeight * (cw / ch);

  return { texture, material, scaleX, scaleY };
}

function createCircularAlphaMap(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    const half = size / 2;
    const worldHalf = CRATER_PATCH_SIZE / 2; // 3.6
    // Smoothly round/fade edges beyond r = 3.15 so no square corners show in space
    const innerR = (3.0 / worldHalf) * half;
    const outerR = (3.55 / worldHalf) * half;
    const grad = ctx.createRadialGradient(half, half, innerR, half, half, outerR);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.55, '#D8D8D8');
    grad.addColorStop(1, '#000000');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, outerR, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBaselineSurface(
  posAttr: THREE.BufferAttribute,
  colorArr: Float32Array
): Float32Array {
  const count = posAttr.count;
  const baseline = new Float32Array(count);
  const rng = seededRng(19690720);

  // A few gentle background lunar dimples for natural visual depth
  const preCraters = [
    { x: -1.9, z: -1.6, r: 0.65, d: 0.08 },
    { x: 1.7, z: -1.2, r: 0.52, d: 0.065 },
    { x: -1.5, z: 1.75, r: 0.48, d: 0.06 },
    { x: 1.6, z: 1.5, r: 0.72, d: 0.09 },
  ];

  for (let i = 0; i < count; i++) {
    // PlaneGeometry is in XY before rotation [-PI/2, 0, 0]; local +Y maps to -Z
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = -py;

    let h =
      Math.sin(px * 0.95) * Math.cos(pz * 0.88) * 0.03 +
      Math.sin(px * 2.3 + pz * 1.9) * 0.012 +
      (rng() - 0.5) * 0.008;

    for (let c = 0; c < preCraters.length; c++) {
      const pc = preCraters[c];
      const dist = Math.hypot(px - pc.x, pz - pc.z);
      if (dist < pc.r * 1.35) {
        const u = dist / pc.r;
        if (u < 1) {
          h -= pc.d * (1 - u * u);
        } else {
          const rim = 1 - (u - 1) / 0.35;
          h += pc.d * 0.22 * rim * rim;
        }
      }
    }

    baseline[i] = h;
    posAttr.setZ(i, h);

    // Subtle cool silver-grey regolith base color
    const shade = 0.62 + h * 0.45 + (rng() - 0.5) * 0.04;
    colorArr[i * 3] = Math.min(0.95, Math.max(0.32, shade));
    colorArr[i * 3 + 1] = Math.min(0.95, Math.max(0.33, shade * 1.01));
    colorArr[i * 3 + 2] = Math.min(0.98, Math.max(0.36, shade * 1.04));
  }

  return baseline;
}

function deformCraterOnGeometry(
  geo: THREE.PlaneGeometry,
  colorArr: Float32Array,
  x: number,
  z: number,
  radius: number,
  depth: number,
  hasPeak: boolean
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute;
  const count = posAttr.count;

  for (let i = 0; i < count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = -py;
    const dx = px - x;
    const dz = pz - z;
    const dist = Math.hypot(dx, dz);
    const u = dist / Math.max(0.05, radius);

    if (u < 2.35) {
      let curZ = posAttr.getZ(i);
      if (u < 1.0) {
        // Parabolic bowl
        curZ -= depth * (1 - u * u);
        // Subtle central peak for large complex craters
        if (hasPeak && u < 0.28) {
          const p = 1 - u / 0.28;
          curZ += depth * 0.44 * p * p;
        }
        // Slightly darker crater floor
        const darken = 0.84 + u * 0.14;
        colorArr[i * 3] *= darken;
        colorArr[i * 3 + 1] *= darken;
        colorArr[i * 3 + 2] *= darken;
      } else if (u < 1.48) {
        // Raised crater rim
        const t = (u - 1.0) / 0.48;
        const rimProfile = Math.sin(t * Math.PI);
        curZ += depth * 0.34 * rimProfile;
        // Bright sunlit rim highlight
        const lift = 0.08 * rimProfile;
        colorArr[i * 3] = Math.min(0.95, colorArr[i * 3] + lift);
        colorArr[i * 3 + 1] = Math.min(0.96, colorArr[i * 3 + 1] + lift);
        colorArr[i * 3 + 2] = Math.min(0.99, colorArr[i * 3 + 2] + lift);
      } else {
        // Bright radial ejecta rays (soft, natural lunar rays)
        const angle = Math.atan2(dz, dx);
        const rayPattern = Math.max(0, Math.sin(angle * 7 + x * 2.1) * 0.5 + 0.5);
        const ray2 = Math.max(0, Math.sin(angle * 11 - z * 3.4) * 0.5 + 0.5);
        const fade = 1 - (u - 1.48) / 0.87;
        const brightness = (rayPattern * 0.6 + ray2 * 0.4) * fade * fade * 0.18;
        colorArr[i * 3] = Math.min(0.95, colorArr[i * 3] + brightness);
        colorArr[i * 3 + 1] = Math.min(0.96, colorArr[i * 3 + 1] + brightness);
        colorArr[i * 3 + 2] = Math.min(0.99, colorArr[i * 3 + 2] + brightness * 1.05);
      }
      posAttr.setZ(i, curZ);
    }
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

export default function MoonLabScene({ api, labState, patchLabState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readMoonState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (state.mode === 'drop') {
      camera.position.set(0, 0.42, 8.0);
      camera.lookAt(0, 0.25, 0);
    } else {
      camera.position.set(-0.3, 4.4, 5.8);
      camera.lookAt(-0.4, -0.75, 0);
    }
  }, [state.mode, camera]);
  const apiRef = useRef(api);
  apiRef.current = api;
  const patchRef = useRef(patchLabState);
  patchRef.current = patchLabState;

  const dropTimes = useMemo(() => computeDropTimes(1.8), []);

  // Refs for Mode A (Drop & Jump)
  const earthHammerRef = useRef<THREE.Group | null>(null);
  const earthFeatherRef = useRef<THREE.Group | null>(null);
  const moonHammerRef = useRef<THREE.Group | null>(null);
  const moonFeatherRef = useRef<THREE.Group | null>(null);
  const earthAstroRef = useRef<THREE.Group | null>(null);
  const moonAstroRef = useRef<THREE.Group | null>(null);
  const earthDragRef = useRef<THREE.Group | null>(null);

  // Refs for Mode B (Crater)
  const reticleRef = useRef<THREE.Group | null>(null);
  const probeRef = useRef<THREE.Mesh | null>(null);
  const seismicRingRef = useRef<THREE.Mesh | null>(null);
  const ejectaPointsRef = useRef<THREE.Points | null>(null);
  const syncBadgeRef = useRef<THREE.Sprite | null>(null);

  // Imperative animation tracking (zero setState inside useFrame!)
  // Initialize nonces with CURRENT state values to prevent phantom auto-runs on re-entry.
  const animRef = useRef({
    lastDropNonce: state.dropNonce,
    dropActive: false,
    dropElapsed: 0,
    dropHammerThudded: false,
    dropFinishFired: false,
    lastJumpNonce: state.jumpNonce,
    jumpActive: false,
    jumpElapsed: 0,
    jumpFinishFired: false,
    lastProbeNonce: state.probeNonce,
    probeActive: false,
    probeElapsed: 0,
    probeImpactFired: false,
    probeStartX: 0,
    probeStartY: TRAJ_VERTICAL_HEIGHT,
    probeStartZ: 0,
    probeTargetX: 0,
    probeTargetZ: 0,
    probeDuration: 0.72,
    lastResetNonce: state.resetNonce,
    ejectaActive: false,
    ejectaElapsed: 0,
    seismicActive: false,
    seismicElapsed: 0,
    craterCountLocal: state.craterCount,
    timeAccum: 0,
  });

  // Pre-allocated geometries, materials & particle arrays
  const res = useMemo(() => {
    // --- Mode A: Pedestals, Hammer, Feather, Astronaut, Vectors ---
    const padGeo = new THREE.CylinderGeometry(0.86, 0.94, 0.16, 32);
    const padRimGeo = new THREE.TorusGeometry(0.87, 0.025, 10, 48);
    const earthPadMat = new THREE.MeshStandardMaterial({
      color: '#2E6F5E',
      emissive: '#17665E',
      emissiveIntensity: 0.52,
      roughness: 0.72,
      metalness: 0.14,
    });
    const earthRimMat = new THREE.MeshBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.96,
    });
    const moonPadMat = new THREE.MeshStandardMaterial({
      color: '#7B818C',
      emissive: '#2A4E48',
      emissiveIntensity: 0.1,
      roughness: 0.88,
      metalness: 0.08,
    });
    const moonRimMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.32,
    });

    // Hammer
    const handleGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.36, 8);
    const hammerHeadGeo = new THREE.BoxGeometry(0.22, 0.11, 0.11);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#C98A4B', roughness: 0.75 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#C7D2E2',
      roughness: 0.28,
      metalness: 0.78,
    });

    // Feather — unmistakable fluffy white plume drawn on a crisp transparent canvas sprite
    const fCanvas = document.createElement('canvas');
    fCanvas.width = 160;
    fCanvas.height = 220;
    const fCtx = fCanvas.getContext('2d');
    if (fCtx) {
      fCtx.save();
      fCtx.translate(80, 110);
      fCtx.rotate(-0.18);
      // Soft cream-white feather body with gentle natural notches
      const grad = fCtx.createLinearGradient(-45, -80, 45, 70);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.65, '#FFF6E3');
      grad.addColorStop(1, '#EBD6B4');
      fCtx.fillStyle = grad;
      fCtx.beginPath();
      fCtx.moveTo(0, -88);
      fCtx.bezierCurveTo(36, -68, 52, -20, 40, 26);
      // Little airy notch on right side
      fCtx.lineTo(24, 30);
      fCtx.lineTo(35, 39);
      fCtx.bezierCurveTo(26, 56, 12, 66, 2, 70);
      fCtx.bezierCurveTo(-14, 66, -30, 50, -36, 24);
      // Little airy notch on left side
      fCtx.lineTo(-20, 16);
      fCtx.lineTo(-40, 12);
      fCtx.bezierCurveTo(-48, -32, -32, -72, 0, -88);
      fCtx.closePath();
      fCtx.fill();
      fCtx.strokeStyle = 'rgba(205, 180, 145, 0.7)';
      fCtx.lineWidth = 2;
      fCtx.stroke();
      // Delicate diagonal barb lines
      fCtx.strokeStyle = 'rgba(185, 160, 130, 0.45)';
      fCtx.lineWidth = 1.6;
      for (let y = -62; y <= 46; y += 16) {
        const w = 28 - Math.abs(y + 8) * 0.28;
        fCtx.beginPath();
        fCtx.moveTo(0, y + 6);
        fCtx.lineTo(w, y - 6);
        fCtx.moveTo(0, y + 6);
        fCtx.lineTo(-w, y - 6);
        fCtx.stroke();
      }
      // Central quill shaft
      fCtx.strokeStyle = '#D9B886';
      fCtx.lineWidth = 4;
      fCtx.lineCap = 'round';
      fCtx.beginPath();
      fCtx.moveTo(0, 96);
      fCtx.quadraticCurveTo(3, 10, 0, -76);
      fCtx.stroke();
      fCtx.restore();
    }
    const featherTex = new THREE.CanvasTexture(fCanvas);
    featherTex.colorSpace = THREE.SRGBColorSpace;
    const featherVaneGeo = new THREE.PlaneGeometry(0.46, 0.62);
    const featherStemGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.004, 4); // unused placeholder kept for minimal diff
    const featherMat = new THREE.MeshBasicMaterial({
      map: featherTex,
      transparent: true,
      alphaTest: 0.04,
      side: THREE.DoubleSide,
    });

    // Stylized friendly astronaut figure
    const astroBodyGeo = new THREE.CapsuleGeometry(0.11, 0.18, 8, 12);
    const astroHelmetGeo = new THREE.SphereGeometry(0.125, 16, 14);
    const astroVisorGeo = new THREE.SphereGeometry(0.09, 12, 10);
    const astroPackGeo = new THREE.BoxGeometry(0.16, 0.2, 0.1);
    const suitWhiteMat = new THREE.MeshStandardMaterial({ color: '#F0F4FA', roughness: 0.45 });
    const visorGoldMat = new THREE.MeshStandardMaterial({
      color: '#FFD166',
      roughness: 0.18,
      metalness: 0.85,
      emissive: '#8A5600',
      emissiveIntensity: 0.35,
    });
    const packCyanMat = new THREE.MeshStandardMaterial({ color: '#38D9F5', roughness: 0.35 });

    // Glowing vertical height ruler
    const rulerBarGeo = new THREE.BoxGeometry(0.032, 2.7, 0.032);
    const rulerTickGeo = new THREE.BoxGeometry(0.16, 0.024, 0.024);
    const rulerMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.75,
    });
    const rulerEarthTickMat = new THREE.MeshBasicMaterial({ color: '#38D9F5' });
    const rulerMoonTickMat = new THREE.MeshBasicMaterial({ color: '#FFD166' });

    // Gravity vector arrows (long for Earth, 6x shorter for Moon!)
    const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 8);
    const coneGeo = new THREE.ConeGeometry(0.06, 0.16, 10);
    const gravEarthMat = new THREE.MeshBasicMaterial({ color: '#FF8266' });
    const gravMoonMat = new THREE.MeshBasicMaterial({ color: '#2EE6A6' });
    const airDragMat = new THREE.MeshBasicMaterial({
      color: '#5BC8FF',
      transparent: true,
      opacity: 0.8,
    });

    // --- Mode B: Deformable lunar regolith plane ---
    const craterGeo = new THREE.PlaneGeometry(
      CRATER_PATCH_SIZE,
      CRATER_PATCH_SIZE,
      CRATER_SEGMENTS,
      CRATER_SEGMENTS
    );
    const posAttr = craterGeo.getAttribute('position') as THREE.BufferAttribute;
    const colorArr = new Float32Array(posAttr.count * 3);
    const baselineZ = buildBaselineSurface(posAttr, colorArr);
    craterGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
    craterGeo.computeVertexNormals();
    const baselineColors = new Float32Array(colorArr);

    const craterAlphaMap = createCircularAlphaMap();
    const craterMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      alphaMap: craterAlphaMap,
      transparent: true,
      alphaTest: 0.02,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: false,
    });

    // Crisp Sprite labels (ZERO drei <Html> portals in React 19!)
    const lblEarthPad = createPillLabel('Земля · воздух', {
      bg: 'rgba(15, 30, 58, 0.9)',
      border: 'rgba(56, 217, 245, 0.8)',
      color: '#A8F0FF',
      worldHeight: 0.34,
    });
    const lblMoonPad = createPillLabel('Луна · без воздуха', {
      bg: 'rgba(15, 30, 58, 0.9)',
      border: 'rgba(46, 230, 166, 0.8)',
      color: '#9CFFE0',
      worldHeight: 0.34,
    });
    const lblGravEarth = createPillLabel('Притяжение 1×', {
      bg: 'rgba(28, 18, 28, 0.88)',
      border: 'rgba(255, 130, 102, 0.75)',
      color: '#FFC4B5',
      fontSize: 26,
      worldHeight: 0.27,
      borderWidth: 3,
    });
    const lblGravMoon = createPillLabel('В 6 раз слабее', {
      bg: 'rgba(12, 34, 32, 0.88)',
      border: 'rgba(46, 230, 166, 0.75)',
      color: '#9CFFE0',
      fontSize: 26,
      worldHeight: 0.27,
      borderWidth: 3,
    });
    const lblRulerEarth = createPillLabel('1×', {
      bg: 'rgba(15, 30, 58, 0.92)',
      border: 'rgba(56, 217, 245, 0.7)',
      color: '#38D9F5',
      fontSize: 28,
      worldHeight: 0.27,
      borderWidth: 3,
    });
    const lblRulerMoon = createPillLabel('6× выше!', {
      bg: 'rgba(15, 30, 58, 0.92)',
      border: 'rgba(255, 209, 102, 0.75)',
      color: '#FFD166',
      fontSize: 28,
      worldHeight: 0.29,
      borderWidth: 3,
    });
    const lblSimultaneous = createPillLabel('ОДНОВРЕМЕННО!', {
      bg: 'rgba(12, 38, 33, 0.95)',
      border: '#2EE6A6',
      color: '#2EE6A6',
      fontSize: 36,
      worldHeight: 0.42,
      borderWidth: 6,
    });

    // Targeting reticle ring
    const reticleOuterGeo = new THREE.RingGeometry(0.24, 0.3, 32);
    const reticleInnerGeo = new THREE.CircleGeometry(0.06, 16);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Incoming trajectory line
    const trajPositions = new Float32Array(2 * 3);
    const trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPositions, 3));
    const trajMat = new THREE.LineDashedMaterial({
      color: '#FFD166',
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.78,
    });
    const trajLine = new THREE.Line(trajGeo, trajMat);

    // Stone probe projectile
    const probeGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const probeMat = new THREE.MeshStandardMaterial({
      color: '#C7CCD6',
      emissive: '#38D9F5',
      emissiveIntensity: 0.45,
      roughness: 0.6,
    });

    // Calm seismic pulse ring (NO screen shake!)
    const seismicGeo = new THREE.RingGeometry(0.15, 0.28, 36);
    const seismicMat = new THREE.MeshBasicMaterial({
      color: '#A8F0FF',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Ejecta dust particles pool (Points — zero mount/unmount!)
    const ejectaPositions = new Float32Array(EJECTA_COUNT * 3);
    const ejectaVelocities = new Float32Array(EJECTA_COUNT * 3);
    const ejectaGeo = new THREE.BufferGeometry();
    ejectaGeo.setAttribute('position', new THREE.BufferAttribute(ejectaPositions, 3));
    const ejectaMat = new THREE.PointsMaterial({
      color: '#E6ECF5',
      size: 0.085,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    return {
      padGeo,
      padRimGeo,
      earthPadMat,
      earthRimMat,
      moonPadMat,
      moonRimMat,
      handleGeo,
      hammerHeadGeo,
      woodMat,
      steelMat,
      featherTex,
      featherVaneGeo,
      featherStemGeo,
      featherMat,
      astroBodyGeo,
      astroHelmetGeo,
      astroVisorGeo,
      astroPackGeo,
      suitWhiteMat,
      visorGoldMat,
      packCyanMat,
      rulerBarGeo,
      rulerTickGeo,
      rulerMat,
      rulerEarthTickMat,
      rulerMoonTickMat,
      shaftGeo,
      coneGeo,
      gravEarthMat,
      gravMoonMat,
      airDragMat,
      craterGeo,
      craterAlphaMap,
      craterMat,
      lblEarthPad,
      lblMoonPad,
      lblGravEarth,
      lblGravMoon,
      lblRulerEarth,
      lblRulerMoon,
      lblSimultaneous,
      colorArr,
      baselineZ,
      baselineColors,
      reticleOuterGeo,
      reticleInnerGeo,
      reticleMat,
      trajPositions,
      trajGeo,
      trajMat,
      trajLine,
      probeGeo,
      probeMat,
      seismicGeo,
      seismicMat,
      ejectaPositions,
      ejectaVelocities,
      ejectaGeo,
      ejectaMat,
    };
  }, []);

  // Explicit disposal of all imperatively created Three.js resources
  useEffect(() => {
    return () => {
      res.padGeo.dispose();
      res.padRimGeo.dispose();
      res.earthPadMat.dispose();
      res.earthRimMat.dispose();
      res.moonPadMat.dispose();
      res.moonRimMat.dispose();
      res.handleGeo.dispose();
      res.hammerHeadGeo.dispose();
      res.woodMat.dispose();
      res.steelMat.dispose();
      res.featherTex.dispose();
      res.featherVaneGeo.dispose();
      res.featherStemGeo.dispose();
      res.featherMat.dispose();
      res.astroBodyGeo.dispose();
      res.astroHelmetGeo.dispose();
      res.astroVisorGeo.dispose();
      res.astroPackGeo.dispose();
      res.suitWhiteMat.dispose();
      res.visorGoldMat.dispose();
      res.packCyanMat.dispose();
      res.rulerBarGeo.dispose();
      res.rulerTickGeo.dispose();
      res.rulerMat.dispose();
      res.rulerEarthTickMat.dispose();
      res.rulerMoonTickMat.dispose();
      res.shaftGeo.dispose();
      res.coneGeo.dispose();
      res.gravEarthMat.dispose();
      res.gravMoonMat.dispose();
      res.airDragMat.dispose();
      res.craterGeo.dispose();
      res.craterAlphaMap.dispose();
      res.craterMat.dispose();
      for (const lbl of [
        res.lblEarthPad,
        res.lblMoonPad,
        res.lblGravEarth,
        res.lblGravMoon,
        res.lblRulerEarth,
        res.lblRulerMoon,
        res.lblSimultaneous,
      ]) {
        lbl.texture.dispose();
        lbl.material.dispose();
      }
      res.reticleOuterGeo.dispose();
      res.reticleInnerGeo.dispose();
      res.reticleMat.dispose();
      res.trajGeo.dispose();
      res.trajMat.dispose();
      res.probeGeo.dispose();
      res.probeMat.dispose();
      res.seismicGeo.dispose();
      res.seismicMat.dispose();
      res.ejectaGeo.dispose();
      res.ejectaMat.dispose();
    };
  }, [res]);

  // Highlight active stand (earth vs moon) clearly and dim the inactive one
  useEffect(() => {
    const earthActive = state.dropGravity === 'earth';
    res.earthPadMat.emissiveIntensity = earthActive ? 0.56 : 0.08;
    res.earthRimMat.opacity = earthActive ? 0.98 : 0.26;
    res.lblEarthPad.material.opacity = earthActive ? 1.0 : 0.55;
    res.lblGravEarth.material.opacity = earthActive ? 1.0 : 0.45;

    res.moonPadMat.emissiveIntensity = earthActive ? 0.08 : 0.62;
    res.moonRimMat.opacity = earthActive ? 0.28 : 0.98;
    res.lblMoonPad.material.opacity = earthActive ? 0.55 : 1.0;
    res.lblGravMoon.material.opacity = earthActive ? 0.45 : 1.0;
  }, [state.dropGravity, res]);

  // Update incoming probe dashed trajectory preview whenever target or angle changes
  useEffect(() => {
    const startOffset = state.craterAngle === 35 ? TRAJ_OBLIQUE_OFFSET_X : 0;
    const height = state.craterAngle === 35 ? TRAJ_OBLIQUE_HEIGHT : TRAJ_VERTICAL_HEIGHT;
    const tx = CRATER_PATCH_X + state.targetX;
    const ty = CRATER_PATCH_Y;
    const tz = state.targetZ;

    res.trajPositions[0] = tx + startOffset;
    res.trajPositions[1] = ty + height;
    res.trajPositions[2] = tz;
    res.trajPositions[3] = tx;
    res.trajPositions[4] = ty + 0.04;
    res.trajPositions[5] = tz;

    const attr = res.trajGeo.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    res.trajLine.computeLineDistances();
  }, [state.targetX, state.targetZ, state.craterAngle, res]);

  // Click/tap on lunar regolith disc moves targeting reticle cleanly inside rounded radius
  const handlePatchPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (stateRef.current.mode !== 'crater' || stateRef.current.probeRunning) return;
    e.stopPropagation();
    let localX = e.point.x - CRATER_PATCH_X;
    let localZ = e.point.z;
    const dist = Math.hypot(localX, localZ);
    if (dist > CRATER_MAX_TARGET_R) {
      const k = CRATER_MAX_TARGET_R / dist;
      localX *= k;
      localZ *= k;
    }
    apiRef.current.playSfx('ui_tap');
    patchRef.current({ targetX: Number(localX.toFixed(2)), targetZ: Number(localZ.toFixed(2)) });
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;
    const anim = animRef.current;
    anim.timeAccum += dt;

    // Gentle breathing pulse on the simultaneous landing sprite badge
    if (syncBadgeRef.current) {
      const p = 1 + Math.sin(anim.timeAccum * 4.2) * 0.06;
      syncBadgeRef.current.scale.set(
        res.lblSimultaneous.scaleX * p,
        res.lblSimultaneous.scaleY * p,
        1
      );
    }

    // Subtle idle breathing on targeting reticle
    if (reticleRef.current && s.mode === 'crater') {
      const pulse = 0.94 + Math.sin(anim.timeAccum * 3.4) * 0.08;
      reticleRef.current.scale.set(pulse, pulse, 1);
      reticleRef.current.position.set(CRATER_PATCH_X + s.targetX, CRATER_PATCH_Y + 0.08, s.targetZ);
    }

    // --- Handle Reset Regolith ("Разровнять") ---
    if (s.resetNonce !== anim.lastResetNonce) {
      anim.lastResetNonce = s.resetNonce;
      anim.craterCountLocal = 0;
      const posAttr = res.craterGeo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = res.craterGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setZ(i, res.baselineZ[i]);
      }
      res.colorArr.set(res.baselineColors);
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      res.craterGeo.computeVertexNormals();
      res.ejectaMat.opacity = 0;
      res.seismicMat.opacity = 0;
    }

    // --- Trigger Drop Experiment (Hammer & Feather) ---
    if (s.dropNonce !== anim.lastDropNonce) {
      anim.lastDropNonce = s.dropNonce;
      anim.dropActive = true;
      anim.dropElapsed = 0;
      anim.dropHammerThudded = false;
      anim.dropFinishFired = false;
    }

    if (anim.dropActive) {
      anim.dropElapsed += dt;
      const t = anim.dropElapsed;
      const topY = PAD_Y + DROP_HEIGHT;
      const groundY = PAD_Y + 0.25;

      const tEH = dropTimes.earthHammerSec * DROP_SLOWMO;
      const tEF = dropTimes.earthFeatherSec * DROP_SLOWMO;
      const tMoon = dropTimes.moonVacuumSec * DROP_SLOWMO;

      const pEH = Math.min(1, t / tEH);
      const pEF = Math.min(1, t / tEF);
      const pM = Math.min(1, t / tMoon);

      // Ease-in quadratic gravity fall (h = h0 - 0.5*g*t^2)
      const yEH = topY - (topY - groundY) * pEH * pEH;
      const yEF = topY - (topY - groundY) * (pEF < 1 ? pEF : 1);
      const yM = topY - (topY - groundY) * pM * pM;

      // Earth platform objects
      if (earthHammerRef.current) {
        earthHammerRef.current.position.y = s.dropGravity === 'earth' ? yEH : topY;
      }
      if (earthFeatherRef.current) {
        const sway = s.dropGravity === 'earth' && pEF < 1 ? Math.sin(t * 7.5) * 0.14 : 0;
        earthFeatherRef.current.position.set(0.28 + sway, s.dropGravity === 'earth' ? yEF : topY, 0);
        earthFeatherRef.current.rotation.z = s.dropGravity === 'earth' && pEF < 1 ? Math.cos(t * 7.5) * 0.35 : 0;
      }

      // Moon platform objects (drop in lockstep in vacuum!)
      if (moonHammerRef.current) {
        moonHammerRef.current.position.y = s.dropGravity === 'moon' ? yM : topY;
      }
      if (moonFeatherRef.current) {
        moonFeatherRef.current.position.set(0.28, s.dropGravity === 'moon' ? yM : topY, 0);
        moonFeatherRef.current.rotation.z = 0;
      }

      // Upward air drag shimmer only on Earth feather during fall
      if (earthDragRef.current) {
        earthDragRef.current.visible = s.dropGravity === 'earth' && pEF < 1;
        earthDragRef.current.position.set(
          earthFeatherRef.current ? earthFeatherRef.current.position.x : 0.28,
          (s.dropGravity === 'earth' ? yEF : topY) - 0.24,
          0
        );
      }

      if (s.dropGravity === 'earth' && pEH >= 1 && !anim.dropHammerThudded) {
        anim.dropHammerThudded = true;
        apiRef.current.playSfx('hammer_thud');
      }

      const activeFinished = s.dropGravity === 'earth' ? pEF >= 1 : pM >= 1;
      if (activeFinished && !anim.dropFinishFired) {
        anim.dropFinishFired = true;
        anim.dropActive = false;
        if (s.dropGravity === 'moon') {
          apiRef.current.playSfx('feather_sync');
        }
        patchRef.current({
          dropRunning: false,
          dropDone: true,
          triedDropMode: true,
          ...(s.dropGravity === 'earth' ? { triedEarthDrop: true } : { triedMoonDrop: true }),
        });
      }
    } else if (earthDragRef.current) {
      earthDragRef.current.visible = false;
    }

    // --- Trigger Side-by-Side Astronaut Jump Comparison ---
    if (s.jumpNonce !== anim.lastJumpNonce) {
      anim.lastJumpNonce = s.jumpNonce;
      anim.jumpActive = true;
      anim.jumpElapsed = 0;
      anim.jumpFinishFired = false;
      apiRef.current.playSfx('jump_spring');
    }

    if (anim.jumpActive) {
      anim.jumpElapsed += dt;
      const jt = anim.jumpElapsed;
      const earthDur = 0.72;
      const moonDur = 1.95;

      const eNorm = Math.min(1, jt / earthDur);
      const mNorm = Math.min(1, jt / moonDur);

      const earthApex = 0.42; // 1x jump height
      const moonApex = earthApex * 6.0; // ≈ 2.52 visual units (~6x!)

      const eY = PAD_Y + 0.36 + 4 * earthApex * eNorm * (1 - eNorm);
      const mY = PAD_Y + 0.36 + 4 * moonApex * mNorm * (1 - mNorm);

      if (earthAstroRef.current) earthAstroRef.current.position.y = eY;
      if (moonAstroRef.current) moonAstroRef.current.position.y = mY;

      if (mNorm >= 1 && !anim.jumpFinishFired) {
        anim.jumpFinishFired = true;
        anim.jumpActive = false;
        patchRef.current({ jumpRunning: false });
      }
    }

    // --- Trigger Crater Probe Launch ---
    if (s.probeNonce !== anim.lastProbeNonce) {
      anim.lastProbeNonce = s.probeNonce;
      anim.probeActive = true;
      anim.probeElapsed = 0;
      anim.probeImpactFired = false;
      anim.probeTargetX = s.targetX;
      anim.probeTargetZ = s.targetZ;
      anim.probeStartX = s.targetX + (s.craterAngle === 35 ? TRAJ_OBLIQUE_OFFSET_X : 0);
      anim.probeStartY = s.craterAngle === 35 ? TRAJ_OBLIQUE_HEIGHT : TRAJ_VERTICAL_HEIGHT;
      anim.probeStartZ = s.targetZ;
      anim.probeDuration = s.craterSpeed === 3 ? 0.46 : s.craterSpeed === 2 ? 0.68 : 0.94;
      if (probeRef.current) {
        probeRef.current.visible = true;
        probeRef.current.scale.setScalar(s.craterSize === 3 ? 1.38 : s.craterSize === 2 ? 1.0 : 0.7);
      }
    }

    if (anim.probeActive && probeRef.current) {
      anim.probeElapsed += dt;
      const p = Math.min(1, anim.probeElapsed / anim.probeDuration);
      const ease = p * p;

      const x = CRATER_PATCH_X + anim.probeStartX + (anim.probeTargetX - anim.probeStartX) * ease;
      const y = CRATER_PATCH_Y + anim.probeStartY * (1 - ease);
      const z = anim.probeStartZ + (anim.probeTargetZ - anim.probeStartZ) * ease;
      probeRef.current.position.set(x, y, z);
      probeRef.current.rotation.x += dt * 4;
      probeRef.current.rotation.y += dt * 3;

      if (p >= 1 && !anim.probeImpactFired) {
        anim.probeImpactFired = true;
        anim.probeActive = false;
        probeRef.current.visible = false;

        // Compute crater parameters via simulation engine
        const impact = computeCraterImpact({
          size: s.craterSize,
          speed: s.craterSpeed,
          angleDeg: s.craterAngle,
        });
        const visualRadius = Math.max(0.42, Math.min(1.18, impact.diameterM / 360));
        const visualDepth = Math.max(0.11, Math.min(0.32, impact.depthM / 220));

        // Deform regolith surface once (max 6 craters stacked smoothly)
        if (anim.craterCountLocal < MAX_CRATERS) {
          deformCraterOnGeometry(
            res.craterGeo,
            res.colorArr,
            anim.probeTargetX,
            anim.probeTargetZ,
            visualRadius,
            visualDepth,
            impact.hasCentralPeak
          );
          anim.craterCountLocal += 1;
        }

        // Launch localized dust ejecta Points pool
        const ePos = res.ejectaPositions;
        const eVel = res.ejectaVelocities;
        const impactWorldX = CRATER_PATCH_X + anim.probeTargetX;
        const impactWorldZ = anim.probeTargetZ;
        for (let i = 0; i < EJECTA_COUNT; i++) {
          const ang = (i / EJECTA_COUNT) * Math.PI * 2 + (Math.sin(i * 12.7) * 0.3);
          const spd = 0.65 + (Math.abs(Math.cos(i * 4.3)) * 1.45) * (s.craterSpeed * 0.35 + 0.45);
          ePos[i * 3] = impactWorldX;
          ePos[i * 3 + 1] = CRATER_PATCH_Y + 0.06;
          ePos[i * 3 + 2] = impactWorldZ;
          eVel[i * 3] = Math.cos(ang) * spd;
          eVel[i * 3 + 1] = 1.05 + Math.abs(Math.sin(i * 7.1)) * 1.65;
          eVel[i * 3 + 2] = Math.sin(ang) * spd;
        }
        const eAttr = res.ejectaGeo.getAttribute('position') as THREE.BufferAttribute;
        eAttr.needsUpdate = true;
        res.ejectaMat.opacity = 0.92;
        anim.ejectaActive = true;
        anim.ejectaElapsed = 0;

        // Trigger calm expanding seismic ring (zero screen shake!)
        if (seismicRingRef.current) {
          seismicRingRef.current.position.set(impactWorldX, CRATER_PATCH_Y + 0.06, impactWorldZ);
          seismicRingRef.current.scale.set(1, 1, 1);
        }
        res.seismicMat.opacity = 0.85;
        anim.seismicActive = true;
        anim.seismicElapsed = 0;

        apiRef.current.playSfx('crater_thump');

        const displayKm = craterMetersToDisplayKm(impact.diameterM);
        patchRef.current({
          probeRunning: false,
          craterCount: anim.craterCountLocal,
          triedCraterMode: true,
          triedOblique: s.triedOblique || s.craterAngle === 35,
          lastCrater: impact,
          lastDiameterKm: displayKm,
          lastRoundnessPct: Math.round(impact.roundness * 100),
          pendingOutcomeNonce: s.probeNonce,
        });
      }
    }

    // Update dust ejecta particles under low lunar gravity (1/6 g feel!)
    if (anim.ejectaActive) {
      anim.ejectaElapsed += dt;
      const t = anim.ejectaElapsed;
      const ePos = res.ejectaPositions;
      const eVel = res.ejectaVelocities;
      for (let i = 0; i < EJECTA_COUNT; i++) {
        eVel[i * 3 + 1] -= 2.15 * dt;
        ePos[i * 3] += eVel[i * 3] * dt;
        ePos[i * 3 + 1] = Math.max(CRATER_PATCH_Y + 0.02, ePos[i * 3 + 1] + eVel[i * 3 + 1] * dt);
        ePos[i * 3 + 2] += eVel[i * 3 + 2] * dt;
      }
      const eAttr = res.ejectaGeo.getAttribute('position') as THREE.BufferAttribute;
      eAttr.needsUpdate = true;
      res.ejectaMat.opacity = Math.max(0, 0.92 * (1 - t / 1.85));
      if (t >= 1.85) {
        anim.ejectaActive = false;
        res.ejectaMat.opacity = 0;
      }
    }

    // Update calm seismic pulse ring
    if (anim.seismicActive && seismicRingRef.current) {
      anim.seismicElapsed += dt;
      const st = Math.min(1, anim.seismicElapsed / 1.15);
      _tmpVec.set(1 + st * 7.5, 1 + st * 7.5, 1);
      seismicRingRef.current.scale.copy(_tmpVec);
      res.seismicMat.opacity = Math.max(0, 0.8 * (1 - st));
      if (st >= 1) {
        anim.seismicActive = false;
        res.seismicMat.opacity = 0;
      }
    }
  });

  const showSimultaneousBadge =
    state.mode === 'drop' && state.dropDone && state.dropGravity === 'moon';

  return (
    <group name="moon-lab-scene">
      {/* Gentle directional sunlight + soft fill matching sunlit lunar surface */}
      <ambientLight intensity={0.42} color="#B8CCF5" />
      <directionalLight position={[-4.5, 6.2, 3.8]} intensity={1.75} color="#FFF8EC" />
      <hemisphereLight args={['#A6C2F0', '#1D2448', 0.35]} />

      {/* ================================================================= */}
      {/* MODE A: Hammer, Feather & Astronaut Jump Comparison               */}
      {/* ================================================================= */}
      <group visible={state.mode === 'drop'} name="moon-drop-mode">
        {/* LEFT PLATFORM: Earth (Air + Strong Gravity 1×) */}
        <group position={[EARTH_PAD_X, 0, 0]}>
          <mesh position={[0, PAD_Y, 0]} geometry={res.padGeo} material={res.earthPadMat} />
          <mesh
            position={[0, PAD_Y + 0.08, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
            geometry={res.padRimGeo}
            material={res.earthRimMat}
          />

          {/* Platform label (Sprite — ZERO React 19 <Html> portals) */}
          <sprite
            position={[0, PAD_Y - 0.36, 0.25]}
            scale={[res.lblEarthPad.scaleX, res.lblEarthPad.scaleY, 1]}
            material={res.lblEarthPad.material}
            renderOrder={6}
          />

          {/* PhET long downward gravity arrow (Earth 1×) */}
          <group position={[-0.68, PAD_Y + 1.45, 0]}>
            <mesh geometry={res.shaftGeo} material={res.gravEarthMat} scale={[1, 1.45, 1]} />
            <mesh
              position={[0, -0.78, 0]}
              rotation={[Math.PI, 0, 0]}
              geometry={res.coneGeo}
              material={res.gravEarthMat}
            />
            <sprite
              position={[-0.12, 0.92, 0.1]}
              scale={[res.lblGravEarth.scaleX, res.lblGravEarth.scaleY, 1]}
              material={res.lblGravEarth.material}
              renderOrder={6}
            />
          </group>

          {/* Hammer */}
          <group ref={earthHammerRef} position={[-0.28, PAD_Y + DROP_HEIGHT, 0]}>
            <mesh geometry={res.handleGeo} material={res.woodMat} />
            <mesh
              position={[0, 0.16, 0]}
              geometry={res.hammerHeadGeo}
              material={res.steelMat}
            />
          </group>

          {/* Feather */}
          <group ref={earthFeatherRef} position={[0.28, PAD_Y + DROP_HEIGHT, 0]} rotation={[0, 0, 0]}>
            <mesh geometry={res.featherVaneGeo} material={res.featherMat} />
          </group>

          {/* Prominent upward blue air-resistance arrows beneath Earth feather */}
          <group ref={earthDragRef} visible={false}>
            <mesh position={[-0.12, -0.02, 0]} geometry={res.shaftGeo} material={res.airDragMat} scale={[1.05, 0.44, 1.05]} />
            <mesh position={[-0.12, 0.24, 0]} geometry={res.coneGeo} material={res.airDragMat} scale={[1.05, 1.05, 1.05]} />
            <mesh position={[0.12, -0.06, 0]} geometry={res.shaftGeo} material={res.airDragMat} scale={[1.05, 0.38, 1.05]} />
            <mesh position={[0.12, 0.18, 0]} geometry={res.coneGeo} material={res.airDragMat} scale={[1.05, 1.05, 1.05]} />
          </group>

          {/* Cute stylized astronaut jumping on Earth pad */}
          <group ref={earthAstroRef} position={[0, PAD_Y + 0.36, 0.44]} scale={[0.85, 0.85, 0.85]}>
            <mesh geometry={res.astroBodyGeo} material={res.suitWhiteMat} />
            <mesh position={[0, 0.24, 0]} geometry={res.astroHelmetGeo} material={res.suitWhiteMat} />
            <mesh position={[0, 0.24, 0.06]} geometry={res.astroVisorGeo} material={res.visorGoldMat} />
            <mesh position={[0, 0.04, -0.11]} geometry={res.astroPackGeo} material={res.packCyanMat} />
          </group>
        </group>

        {/* CENTER GLOWING HEIGHT RULER (Earth 1× vs Moon ≈ 6×) */}
        <group position={[(EARTH_PAD_X + MOON_PAD_X) * 0.5, PAD_Y + 1.4, -0.25]}>
          <mesh geometry={res.rulerBarGeo} material={res.rulerMat} />
          <mesh position={[-0.1, -0.92, 0]} geometry={res.rulerTickGeo} material={res.rulerEarthTickMat} />
          <mesh position={[0.1, 1.18, 0]} geometry={res.rulerTickGeo} material={res.rulerMoonTickMat} />
          <sprite
            position={[-0.42, -0.92, 0.1]}
            scale={[res.lblRulerEarth.scaleX, res.lblRulerEarth.scaleY, 1]}
            material={res.lblRulerEarth.material}
            renderOrder={6}
          />
          <sprite
            position={[0.62, 1.18, 0.1]}
            scale={[res.lblRulerMoon.scaleX, res.lblRulerMoon.scaleY, 1]}
            material={res.lblRulerMoon.material}
            renderOrder={6}
          />
        </group>

        {/* RIGHT PLATFORM: Moon (Vacuum + Weak Gravity 1/6×) */}
        <group position={[MOON_PAD_X, 0, 0]}>
          <mesh position={[0, PAD_Y, 0]} geometry={res.padGeo} material={res.moonPadMat} />
          <mesh
            position={[0, PAD_Y + 0.08, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
            geometry={res.padRimGeo}
            material={res.moonRimMat}
          />

          <sprite
            position={[0, PAD_Y - 0.36, 0.25]}
            scale={[res.lblMoonPad.scaleX, res.lblMoonPad.scaleY, 1]}
            material={res.lblMoonPad.material}
            renderOrder={6}
          />

          {/* Simultaneous landing celebration badge (Sprite) */}
          <sprite
            ref={syncBadgeRef}
            visible={showSimultaneousBadge}
            position={[0, PAD_Y + 1.02, 0.45]}
            scale={[res.lblSimultaneous.scaleX, res.lblSimultaneous.scaleY, 1]}
            material={res.lblSimultaneous.material}
            renderOrder={10}
          />

          {/* PhET short downward gravity arrow (Moon 1/6× — 6× shorter!) */}
          <group position={[0.68, PAD_Y + 1.0, 0]}>
            <mesh geometry={res.shaftGeo} material={res.gravMoonMat} scale={[1, 0.26, 1]} />
            <mesh
              position={[0, -0.18, 0]}
              rotation={[Math.PI, 0, 0]}
              geometry={res.coneGeo}
              material={res.gravMoonMat}
            />
            <sprite
              position={[0.18, 0.34, 0.1]}
              scale={[res.lblGravMoon.scaleX, res.lblGravMoon.scaleY, 1]}
              material={res.lblGravMoon.material}
              renderOrder={6}
            />
          </group>

          {/* Hammer */}
          <group ref={moonHammerRef} position={[-0.28, PAD_Y + DROP_HEIGHT, 0]}>
            <mesh geometry={res.handleGeo} material={res.woodMat} />
            <mesh
              position={[0, 0.16, 0]}
              geometry={res.hammerHeadGeo}
              material={res.steelMat}
            />
          </group>

          {/* Feather */}
          <group ref={moonFeatherRef} position={[0.28, PAD_Y + DROP_HEIGHT, 0]} rotation={[0, 0, 0]}>
            <mesh geometry={res.featherVaneGeo} material={res.featherMat} />
          </group>

          {/* Cute stylized astronaut jumping on Moon pad (6× higher!) */}
          <group ref={moonAstroRef} position={[0, PAD_Y + 0.36, 0.44]} scale={[0.85, 0.85, 0.85]}>
            <mesh geometry={res.astroBodyGeo} material={res.suitWhiteMat} />
            <mesh position={[0, 0.24, 0]} geometry={res.astroHelmetGeo} material={res.suitWhiteMat} />
            <mesh position={[0, 0.24, 0.06]} geometry={res.astroVisorGeo} material={res.visorGoldMat} />
            <mesh position={[0, 0.04, -0.11]} geometry={res.astroPackGeo} material={res.packCyanMat} />
          </group>
        </group>
      </group>

      {/* ================================================================= */}
      {/* MODE B: Calm Scientific Crater Simulator                          */}
      {/* ================================================================= */}
      <group visible={state.mode === 'crater'} name="moon-crater-mode">
        {/* Sunlit deformable lunar regolith plane */}
        <mesh
          position={[CRATER_PATCH_X, CRATER_PATCH_Y, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          geometry={res.craterGeo}
          material={res.craterMat}
          onPointerDown={handlePatchPointerDown}
        />

        {/* Calm cyan targeting reticle (◉) */}
        <group
          ref={reticleRef}
          position={[CRATER_PATCH_X + state.targetX, CRATER_PATCH_Y + 0.08, state.targetZ]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <mesh geometry={res.reticleOuterGeo} material={res.reticleMat} />
          <mesh geometry={res.reticleInnerGeo} material={res.reticleMat} />
        </group>

        {/* Incoming dashed trajectory preview */}
        <primitive object={res.trajLine} />

        {/* Glowing stone probe */}
        <mesh
          ref={probeRef}
          geometry={res.probeGeo}
          material={res.probeMat}
          visible={false}
        />

        {/* Calm expanding seismic pulse ring */}
        <mesh
          ref={seismicRingRef}
          rotation={[-Math.PI * 0.5, 0, 0]}
          geometry={res.seismicGeo}
          material={res.seismicMat}
        />

        {/* Pre-allocated lunar dust ejecta particle pool */}
        <points
          ref={ejectaPointsRef}
          geometry={res.ejectaGeo}
          material={res.ejectaMat}
        />
      </group>
    </group>
  );
}
