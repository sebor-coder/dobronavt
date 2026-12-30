import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_ISS_SPEC } from '@/data/celestial/earth-iss';
import { PlanetRenderer } from '@/engine/PlanetRenderer';
import { simulateOrbitLaunch, type OrbitSimResult } from '@/engine/sim/orbitSim';
import type { CelestialBodySpec } from '@/types';
import type { MiniLabSceneProps } from '@/types/lab';
import { readEarthIssState } from './types';

// Layout tuned so the right glass dock never covers Earth/orbit and MissionBanner sits cleanly above
const EARTH_CX = -0.92;
const EARTH_CY = -0.56;
const EARTH_RADIUS = 1.26;
const ORBIT_RING_RADIUS = EARTH_RADIUS * 1.24;

const MAX_TRAIL_POINTS = 420;
const ESCAPE_BEACON_COUNT = 24;
const PREVIEW_POINTS = 28;
const COUNTDOWN_BEAT_SEC = 0.65;

// Module-level scratch objects & colors — ZERO allocations inside useFrame
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _toCenter = new THREE.Vector3();
const _arrowEnd = new THREE.Vector3();

const COLOR_BEACON_GOLD = new THREE.Color('#FFD166');
const COLOR_BEACON_MINT = new THREE.Color('#2EE6A6');
const COLOR_BEACON_CYAN = new THREE.Color('#4FD8F7');
const COLOR_BEACON_AMBER = new THREE.Color('#FFB534');

function createIssLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rounded dark pill background with bright cyan border
    const x = 16;
    const y = 14;
    const w = canvas.width - 32;
    const h = canvas.height - 28;
    const r = 34;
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

    ctx.fillStyle = 'rgba(11, 23, 46, 0.9)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(79, 216, 247, 0.92)';
    ctx.stroke();

    ctx.font = '800 44px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EAF7FF';
    ctx.fillText('МКС', canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Earth copy without PlanetRenderer's built-in ISS so we show our prominent interactive ISS
const EARTH_LAB_SPEC: CelestialBodySpec = {
  ...EARTH_ISS_SPEC,
  visual: {
    ...EARTH_ISS_SPEC.visual,
    orbitingPropId: undefined,
  },
};

function makeLineBuffer(maxPoints: number): {
  positions: Float32Array;
  geo: THREE.BufferGeometry;
} {
  const positions = new Float32Array(maxPoints * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setDrawRange(0, 0);
  return { positions, geo };
}

export default function EarthIssLabScene({ api, labState, patchLabState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readEarthIssState(labState);

  useEffect(() => {
    camera.position.set(0, 0.05, 8.4);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  const simResult = useMemo<OrbitSimResult>(
    () =>
      simulateOrbitLaunch({
        payload: state.payload,
        tank: state.tank,
        engine: state.engine,
        thrustPct: state.thrustPct,
        angleDeg: state.angleDeg,
      }),
    [state.payload, state.tank, state.engine, state.thrustPct, state.angleDeg]
  );

  // Refs to 3D groups / meshes manipulated imperatively inside useFrame
  const rocketRootRef = useRef<THREE.Group | null>(null);
  const rocketBodyRef = useRef<THREE.Group | null>(null);
  const flameRef = useRef<THREE.Mesh | null>(null);
  const lowerStageRef = useRef<THREE.Group | null>(null);
  const detachedStageRef = useRef<THREE.Group | null>(null);
  const parachuteGroupRef = useRef<THREE.Group | null>(null);
  const rescueRingRef = useRef<THREE.Group | null>(null);
  const dockRingRef = useRef<THREE.Mesh | null>(null);
  const issGroupRef = useRef<THREE.Group | null>(null);
  const issLabelRef = useRef<THREE.Sprite | null>(null);
  const issBeaconMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const gravityConeRef = useRef<THREE.Mesh | null>(null);
  const escapeBeaconsRef = useRef<THREE.Points | null>(null);

  // Keep latest simulation & state values readable in useFrame without re-subscribing
  const simRef = useRef<OrbitSimResult>(simResult);
  simRef.current = simResult;
  const stateRef = useRef(state);
  stateRef.current = state;
  const apiRef = useRef(api);
  apiRef.current = api;
  const patchRef = useRef(patchLabState);
  patchRef.current = patchLabState;

  // Imperative flight animation state (zero setState inside useFrame)
  const animRef = useRef({
    lastNonce: -1,
    countdownAccum: 0,
    countdownStep: 3 as 3 | 2 | 1 | 0,
    countdownBeeped: { 3: false, 2: false, 1: false, 0: false },
    phaseLocal: 'build' as 'build' | 'countdown' | 'flying' | 'finished',
    pointIdxFloat: 0,
    trailCount: 0,
    stageDetached: false,
    stageSepFired: false,
    stageDropTime: 0,
    stageStartX: 0,
    stageStartY: 0,
    stageVelX: 0,
    stageVelY: 0,
    finishFired: false,
    issAngle: 0.9,
    timeAccum: 0,
    lastLandX: EARTH_CX,
    lastLandY: EARTH_CY + EARTH_RADIUS,
    outcomeAngle: Math.PI * 0.5,
    outcomeRadius: ORBIT_RING_RADIUS,
  });

  // Pre-allocated lines, geometries & materials (disposed on unmount)
  const resources = useMemo(() => {
    const orbitRingGeo = new THREE.TorusGeometry(ORBIT_RING_RADIUS, 0.024, 14, 96);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.72,
    });

    // Live trajectory trail line
    const trailBuf = makeLineBuffer(MAX_TRAIL_POINTS);
    const trailMat = new THREE.LineBasicMaterial({
      color: '#38D9F5',
      transparent: true,
      opacity: 0.9,
    });
    const trailLine = new THREE.Line(trailBuf.geo, trailMat);
    trailLine.frustumCulled = false;

    // Dashed launch angle preview arc (PhET vector)
    const previewBuf = makeLineBuffer(PREVIEW_POINTS);
    const previewMat = new THREE.LineDashedMaterial({
      color: '#FFD166',
      dashSize: 0.1,
      gapSize: 0.07,
      transparent: true,
      opacity: 0.85,
    });
    const previewLine = new THREE.Line(previewBuf.geo, previewMat);
    previewLine.frustumCulled = false;

    // PhET gravity vector line pointing toward Earth's center
    const gravBuf = makeLineBuffer(2);
    const gravMat = new THREE.LineBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.92,
    });
    const gravLine = new THREE.Line(gravBuf.geo, gravMat);
    gravLine.frustumCulled = false;

    const gravConeGeo = new THREE.ConeGeometry(0.055, 0.16, 12);
    const gravConeMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
    });

    // ISS geometry & materials
    const issCoreGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.24, 12);
    const issNodeGeo = new THREE.SphereGeometry(0.056, 12, 12);
    const issTrussGeo = new THREE.BoxGeometry(0.46, 0.02, 0.024);
    const issPanelGeo = new THREE.BoxGeometry(0.11, 0.008, 0.3);
    const issBeaconGeo = new THREE.SphereGeometry(0.036, 10, 10);
    const issHaloGeo = new THREE.RingGeometry(0.07, 0.11, 24);

    const issHullMat = new THREE.MeshStandardMaterial({
      color: '#EAF0FA',
      roughness: 0.32,
      metalness: 0.52,
      emissive: '#3D5880',
      emissiveIntensity: 0.25,
    });
    const issSolarMat = new THREE.MeshStandardMaterial({
      color: '#2E6CD4',
      roughness: 0.22,
      metalness: 0.72,
      emissive: '#2259B8',
      emissiveIntensity: 0.55,
    });
    const issBeaconMat = new THREE.MeshBasicMaterial({ color: '#4FD8F7' });
    const issHaloMat = new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const issLabelTex = createIssLabelTexture();
    const issLabelMat = new THREE.SpriteMaterial({
      map: issLabelTex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });

    // Rocket primitives
    const noseConeGeo = new THREE.ConeGeometry(0.088, 0.16, 12);
    const probeBodyGeo = new THREE.CylinderGeometry(0.085, 0.092, 0.14, 8);
    const cargoBodyGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.2, 14);
    const satBodyGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.16, 6);
    const satWingGeo = new THREE.BoxGeometry(0.24, 0.01, 0.07);
    const antennaGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6);
    const domeGeo = new THREE.SphereGeometry(0.024, 10, 10);

    const tankGeo = new THREE.CylinderGeometry(0.092, 0.098, 0.28, 16);
    const tankBandGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.036, 16);

    const nozzleGeo = new THREE.ConeGeometry(0.056, 0.1, 12);
    const boosterGeo = new THREE.CylinderGeometry(0.038, 0.044, 0.22, 10);
    const finGeo = new THREE.BoxGeometry(0.09, 0.07, 0.014);
    const flameGeo = new THREE.ConeGeometry(0.068, 0.26, 12);

    const rocketWhiteMat = new THREE.MeshStandardMaterial({
      color: '#F4F7FC',
      roughness: 0.35,
      metalness: 0.22,
    });
    const probeGoldMat = new THREE.MeshStandardMaterial({
      color: '#F5B841',
      roughness: 0.28,
      metalness: 0.65,
      emissive: '#6E4500',
      emissiveIntensity: 0.25,
    });
    const cargoOrangeMat = new THREE.MeshStandardMaterial({
      color: '#FF8266',
      roughness: 0.42,
      metalness: 0.18,
    });
    const satSilverMat = new THREE.MeshStandardMaterial({
      color: '#B8C6E0',
      roughness: 0.25,
      metalness: 0.72,
    });
    const accentCyanMat = new THREE.MeshStandardMaterial({
      color: '#38D9F5',
      roughness: 0.3,
      metalness: 0.35,
      emissive: '#11697D',
      emissiveIntensity: 0.4,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#384663',
      roughness: 0.5,
      metalness: 0.65,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#FFB53B',
      transparent: true,
      opacity: 0.92,
    });

    // Parachute canopy & friendly rescue boat ring
    const chuteGeo = new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const chuteMat = new THREE.MeshStandardMaterial({
      color: '#FF8C42',
      roughness: 0.55,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const chuteCordGeo = new THREE.BufferGeometry();
    const cordCoords = new Float32Array([
      -0.18, 0.28, 0, 0, 0.06, 0,
      0.18, 0.28, 0, 0, 0.06, 0,
      0, 0.28, 0.15, 0, 0.06, 0,
    ]);
    chuteCordGeo.setAttribute('position', new THREE.BufferAttribute(cordCoords, 3));
    const chuteCordMat = new THREE.LineBasicMaterial({ color: '#EAF0FA', transparent: true, opacity: 0.85 });
    const chuteCords = new THREE.LineSegments(chuteCordGeo, chuteCordMat);

    const rescueRingGeo = new THREE.RingGeometry(0.11, 0.17, 24);
    const rescueRingMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const boatGeo = new THREE.BoxGeometry(0.12, 0.04, 0.05);
    const boatMat = new THREE.MeshStandardMaterial({ color: '#FFD166', roughness: 0.4 });

    // Orbit docking pulse ring
    const dockRingGeo = new THREE.RingGeometry(0.16, 0.22, 32);
    const dockRingMat = new THREE.MeshBasicMaterial({
      color: '#2EE6A6',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });

    // Escape beacon path Points pool
    const escapeGeo = new THREE.BufferGeometry();
    const escapePos = new Float32Array(ESCAPE_BEACON_COUNT * 3);
    escapeGeo.setAttribute('position', new THREE.BufferAttribute(escapePos, 3));
    const escapeMat = new THREE.PointsMaterial({
      color: '#38D9F5',
      size: 0.11,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      orbitRingGeo,
      orbitRingMat,
      trailBuf,
      trailMat,
      trailLine,
      previewBuf,
      previewMat,
      previewLine,
      gravBuf,
      gravMat,
      gravLine,
      gravConeGeo,
      gravConeMat,
      issCoreGeo,
      issNodeGeo,
      issTrussGeo,
      issPanelGeo,
      issBeaconGeo,
      issHaloGeo,
      issHullMat,
      issSolarMat,
      issBeaconMat,
      issHaloMat,
      issLabelTex,
      issLabelMat,
      noseConeGeo,
      probeBodyGeo,
      cargoBodyGeo,
      satBodyGeo,
      satWingGeo,
      antennaGeo,
      domeGeo,
      tankGeo,
      tankBandGeo,
      nozzleGeo,
      boosterGeo,
      finGeo,
      flameGeo,
      rocketWhiteMat,
      probeGoldMat,
      cargoOrangeMat,
      satSilverMat,
      accentCyanMat,
      darkMetalMat,
      flameMat,
      chuteGeo,
      chuteMat,
      chuteCordGeo,
      chuteCordMat,
      chuteCords,
      rescueRingGeo,
      rescueRingMat,
      boatGeo,
      boatMat,
      dockRingGeo,
      dockRingMat,
      escapeGeo,
      escapePos,
      escapeMat,
    };
  }, []);

  // Explicit disposal of all imperatively created Three.js resources
  useEffect(() => {
    issBeaconMatRef.current = resources.issBeaconMat;
    return () => {
      resources.orbitRingGeo.dispose();
      resources.orbitRingMat.dispose();
      resources.trailBuf.geo.dispose();
      resources.trailMat.dispose();
      resources.previewBuf.geo.dispose();
      resources.previewMat.dispose();
      resources.gravBuf.geo.dispose();
      resources.gravMat.dispose();
      resources.gravConeGeo.dispose();
      resources.gravConeMat.dispose();
      resources.issCoreGeo.dispose();
      resources.issNodeGeo.dispose();
      resources.issTrussGeo.dispose();
      resources.issPanelGeo.dispose();
      resources.issBeaconGeo.dispose();
      resources.issHaloGeo.dispose();
      resources.issHullMat.dispose();
      resources.issSolarMat.dispose();
      resources.issBeaconMat.dispose();
      resources.issHaloMat.dispose();
      resources.issLabelTex.dispose();
      resources.issLabelMat.dispose();
      resources.noseConeGeo.dispose();
      resources.probeBodyGeo.dispose();
      resources.cargoBodyGeo.dispose();
      resources.satBodyGeo.dispose();
      resources.satWingGeo.dispose();
      resources.antennaGeo.dispose();
      resources.domeGeo.dispose();
      resources.tankGeo.dispose();
      resources.tankBandGeo.dispose();
      resources.nozzleGeo.dispose();
      resources.boosterGeo.dispose();
      resources.finGeo.dispose();
      resources.flameGeo.dispose();
      resources.rocketWhiteMat.dispose();
      resources.probeGoldMat.dispose();
      resources.cargoOrangeMat.dispose();
      resources.satSilverMat.dispose();
      resources.accentCyanMat.dispose();
      resources.darkMetalMat.dispose();
      resources.flameMat.dispose();
      resources.chuteGeo.dispose();
      resources.chuteMat.dispose();
      resources.chuteCordGeo.dispose();
      resources.chuteCordMat.dispose();
      resources.rescueRingGeo.dispose();
      resources.rescueRingMat.dispose();
      resources.boatGeo.dispose();
      resources.boatMat.dispose();
      resources.dockRingGeo.dispose();
      resources.dockRingMat.dispose();
      resources.escapeGeo.dispose();
      resources.escapeMat.dispose();
    };
  }, [resources]);

  // Update dashed launch-angle preview arc whenever angle changes
  useEffect(() => {
    const arr = resources.previewBuf.positions;
    const rad = THREE.MathUtils.degToRad(state.angleDeg);
    const startX = EARTH_CX;
    const startY = EARTH_CY + EARTH_RADIUS + 0.08;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    for (let i = 0; i < PREVIEW_POINTS; i++) {
      const t = i / (PREVIEW_POINTS - 1);
      const dist = t * 1.12;
      // Curve gently rightward mimicking gravity turn
      const bend = t * t * (1 - sinA * 0.6) * 0.72;
      arr[i * 3] = startX + cosA * dist + bend;
      arr[i * 3 + 1] = startY + sinA * dist - t * t * 0.36;
      arr[i * 3 + 2] = 0.06;
    }

    const attr = resources.previewBuf.geo.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    resources.previewBuf.geo.setDrawRange(0, PREVIEW_POINTS);
    resources.previewLine.computeLineDistances();

    // Live color-coded preview so a 7-year-old immediately sees when the rocket will hit orbit!
    if (simResult.outcome === 'orbit') {
      resources.previewMat.color.set('#2EE6A6');
      resources.previewMat.opacity = 0.95;
    } else if (simResult.outcome === 'escape') {
      resources.previewMat.color.set('#38D9F5');
      resources.previewMat.opacity = 0.85;
    } else {
      resources.previewMat.color.set('#FFB534');
      resources.previewMat.opacity = 0.72;
    }
  }, [state.angleDeg, simResult.outcome, resources]);

  // Visual proportions reflecting tank & engine selections
  const tankScaleY = state.tank === 'small' ? 0.72 : state.tank === 'medium' ? 1.0 : 1.32;
  const tankScaleXZ = state.tank === 'small' ? 0.88 : state.tank === 'medium' ? 1.0 : 1.14;
  const showSideBoosters = state.engine === 'booster';
  const engineNozzleScale = state.engine === 'light' ? 0.78 : state.engine === 'orbital' ? 1.05 : 1.25;

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const s = stateRef.current;
    const sim = simRef.current;
    const anim = animRef.current;
    anim.timeAccum += dtRaw;

    // Reset flight animation cleanly on new launchNonce or returning to build
    if (s.phase === 'build') {
      anim.phaseLocal = 'build';
      anim.pointIdxFloat = 0;
      anim.trailCount = 0;
      anim.stageDetached = false;
      anim.stageSepFired = false;
      anim.stageDropTime = 0;
      anim.finishFired = false;
      resources.trailBuf.geo.setDrawRange(0, 0);
      resources.escapeMat.opacity = 0;
      resources.dockRingMat.opacity = 0;
      resources.issHaloMat.opacity = 0;
      if (detachedStageRef.current) detachedStageRef.current.visible = false;
      if (lowerStageRef.current) lowerStageRef.current.visible = true;
      if (parachuteGroupRef.current) parachuteGroupRef.current.visible = false;
      if (rescueRingRef.current) rescueRingRef.current.visible = false;
      if (flameRef.current) flameRef.current.visible = false;
      resources.previewLine.visible = true;
    } else if (s.launchNonce !== anim.lastNonce && s.phase === 'countdown') {
      anim.lastNonce = s.launchNonce;
      anim.phaseLocal = 'countdown';
      anim.countdownAccum = 0;
      anim.countdownStep = 3;
      anim.countdownBeeped = { 3: false, 2: false, 1: false, 0: false };
      anim.pointIdxFloat = 0;
      anim.trailCount = 0;
      anim.stageDetached = false;
      anim.stageSepFired = false;
      anim.stageDropTime = 0;
      anim.finishFired = false;
      resources.trailBuf.geo.setDrawRange(0, 0);
      resources.escapeMat.opacity = 0;
      resources.dockRingMat.opacity = 0;
      if (detachedStageRef.current) detachedStageRef.current.visible = false;
      if (lowerStageRef.current) lowerStageRef.current.visible = true;
      if (parachuteGroupRef.current) parachuteGroupRef.current.visible = false;
      if (rescueRingRef.current) rescueRingRef.current.visible = false;
      resources.previewLine.visible = true;
    }

    // 1. Orbit mini-ISS smoothly around Earth
    const issSpeed = anim.phaseLocal === 'finished' && s.lastOutcome === 'orbit' ? 0.22 : 0.34;
    anim.issAngle -= dtRaw * issSpeed;
    const issX = EARTH_CX + Math.cos(anim.issAngle) * ORBIT_RING_RADIUS;
    const issY = EARTH_CY + Math.sin(anim.issAngle) * ORBIT_RING_RADIUS;
    if (issGroupRef.current) {
      issGroupRef.current.position.set(issX, issY, 0.18);
      issGroupRef.current.rotation.z = anim.issAngle + Math.PI * 0.5;
    }
    if (issLabelRef.current) {
      issLabelRef.current.position.set(issX, issY + 0.32, 0.35);
    }

    // Welcome beacon pulse on ISS (bright warm gold pulse on successful orbit!)
    if (issBeaconMatRef.current) {
      const pulse = Math.sin(anim.timeAccum * (s.lastOutcome === 'orbit' && anim.phaseLocal === 'finished' ? 5.5 : 3.2));
      if (s.lastOutcome === 'orbit' && anim.phaseLocal === 'finished') {
        issBeaconMatRef.current.color.copy(pulse > 0 ? COLOR_BEACON_GOLD : COLOR_BEACON_MINT);
        resources.issHaloMat.opacity = 0.42 + pulse * 0.22;
      } else {
        issBeaconMatRef.current.color.copy(pulse > 0.2 ? COLOR_BEACON_CYAN : COLOR_BEACON_AMBER);
        resources.issHaloMat.opacity = 0;
      }
    }

    // Helper to position PhET gravity vector arrow from rocket toward Earth center
    const updateGravityArrow = (rx: number, ry: number) => {
      _toCenter.set(EARTH_CX - rx, EARTH_CY - ry, 0);
      const dist = _toCenter.length();
      if (dist < 0.01) return;
      _toCenter.normalize();
      const arrowLen = Math.max(0.32, Math.min(0.68, 1.35 / Math.max(1.1, dist)));
      _arrowEnd.set(rx + _toCenter.x * arrowLen, ry + _toCenter.y * arrowLen, 0.14);

      const gAttr = resources.gravBuf.geo.getAttribute('position') as THREE.BufferAttribute;
      const gArr = resources.gravBuf.positions;
      gArr[0] = rx;
      gArr[1] = ry;
      gArr[2] = 0.14;
      gArr[3] = _arrowEnd.x;
      gArr[4] = _arrowEnd.y;
      gArr[5] = 0.14;
      gAttr.needsUpdate = true;
      resources.gravBuf.geo.setDrawRange(0, 2);

      if (gravityConeRef.current) {
        gravityConeRef.current.position.copy(_arrowEnd);
        _quat.setFromUnitVectors(_up, _toCenter);
        gravityConeRef.current.quaternion.copy(_quat);
      }
    };

    // 2. Countdown phase (3..2..1..GO)
    if (anim.phaseLocal === 'countdown') {
      if (!anim.countdownBeeped[3]) {
        anim.countdownBeeped[3] = true;
        apiRef.current.playSfx('countdown_beep');
        patchRef.current({ countdownVal: 3 });
      }
      anim.countdownAccum += dtRaw;
      const nextStepNum = 3 - Math.floor(anim.countdownAccum / COUNTDOWN_BEAT_SEC);
      if (nextStepNum <= 2 && !anim.countdownBeeped[2]) {
        anim.countdownBeeped[2] = true;
        anim.countdownStep = 2;
        apiRef.current.playSfx('countdown_beep');
        patchRef.current({ countdownVal: 2 });
      }
      if (nextStepNum <= 1 && !anim.countdownBeeped[1]) {
        anim.countdownBeeped[1] = true;
        anim.countdownStep = 1;
        apiRef.current.playSfx('countdown_beep');
        patchRef.current({ countdownVal: 1 });
      }
      if (nextStepNum <= 0 && !anim.countdownBeeped[0]) {
        anim.countdownBeeped[0] = true;
        anim.countdownStep = 0;
        anim.phaseLocal = 'flying';
        resources.previewLine.visible = false;
        apiRef.current.playSfx('countdown_go');
        patchRef.current({ countdownVal: 0, phase: 'flying' });
      }

      // Gentle pre-launch idle vibration on pad (ONLY on rocket mesh, never full screen!)
      if (rocketRootRef.current) {
        const microShake = anim.countdownStep <= 1 ? Math.sin(anim.timeAccum * 46) * 0.012 : 0;
        const padX = EARTH_CX + microShake;
        const padY = EARTH_CY + EARTH_RADIUS + 0.06;
        rocketRootRef.current.position.set(padX, padY, 0.16);
        const launchTiltRad = THREE.MathUtils.degToRad(s.angleDeg - 90);
        rocketRootRef.current.rotation.set(0, 0, launchTiltRad);
        updateGravityArrow(padX, padY);
      }
      if (flameRef.current) {
        flameRef.current.visible = anim.countdownStep <= 1;
        const fScale = 0.45 + Math.sin(anim.timeAccum * 32) * 0.12;
        flameRef.current.scale.set(fScale, fScale * 0.8, fScale);
      }
      return;
    }

    // 3. Build phase: rocket perched on launchpad tilting to match angleDeg
    if (anim.phaseLocal === 'build') {
      const padX = EARTH_CX;
      const padY = EARTH_CY + EARTH_RADIUS + 0.06;
      if (rocketRootRef.current) {
        rocketRootRef.current.position.set(padX, padY, 0.16);
        rocketRootRef.current.rotation.set(0, 0, THREE.MathUtils.degToRad(s.angleDeg - 90));
      }
      if (rocketBodyRef.current) {
        rocketBodyRef.current.rotation.set(0, 0, 0);
      }
      updateGravityArrow(padX, padY);
      return;
    }

    // 4. Flying phase along RK4 trajectory points
    if (anim.phaseLocal === 'flying') {
      const pts = sim.points;
      const totalPts = pts.length;
      if (totalPts < 2) return;

      const stepRate = (s.speedMultiplier === 2 ? 56 : 30) * dtRaw;
      anim.pointIdxFloat = Math.min(totalPts - 1, anim.pointIdxFloat + stepRate);
      const idx = Math.floor(anim.pointIdxFloat);
      const frac = anim.pointIdxFloat - idx;
      const p0 = pts[idx];
      const p1 = pts[Math.min(totalPts - 1, idx + 1)];

      const nx = p0.x + (p1.x - p0.x) * frac;
      const ny = p0.y + (p1.y - p0.y) * frac;
      const rx = EARTH_CX + nx * EARTH_RADIUS;
      const ry = EARTH_CY + ny * EARTH_RADIUS;

      const vx = p0.vx + (p1.vx - p0.vx) * frac;
      const vy = p0.vy + (p1.vy - p0.vy) * frac;

      if (rocketRootRef.current) {
        rocketRootRef.current.position.set(rx, ry, 0.18);
        if (Math.hypot(vx, vy) > 0.01) {
          _dir.set(vx, vy, 0).normalize();
          rocketRootRef.current.rotation.set(0, 0, Math.atan2(_dir.y, _dir.x) - Math.PI * 0.5);
        }
      }

      updateGravityArrow(rx, ry);

      // Update exhaust flame cone softly during burn
      const burning = sim.stageSepIndex === -1 ? idx < totalPts * 0.45 : idx < sim.stageSepIndex + 30;
      if (flameRef.current) {
        flameRef.current.visible = burning;
        if (burning) {
          const pulse = 0.85 + Math.sin(anim.timeAccum * 28) * 0.18;
          flameRef.current.scale.set(
            pulse * engineNozzleScale * 0.9,
            pulse * engineNozzleScale * (0.9 + (s.thrustPct - 40) / 140),
            pulse * engineNozzleScale * 0.9
          );
        }
      }

      // Append to pre-allocated trajectory trail buffer
      const nextCount = Math.min(MAX_TRAIL_POINTS, idx + 1);
      if (nextCount > anim.trailCount) {
        const tArr = resources.trailBuf.positions;
        for (let k = anim.trailCount; k < nextCount; k++) {
          const tp = pts[Math.min(totalPts - 1, k)];
          tArr[k * 3] = EARTH_CX + tp.x * EARTH_RADIUS;
          tArr[k * 3 + 1] = EARTH_CY + tp.y * EARTH_RADIUS;
          tArr[k * 3 + 2] = 0.08;
        }
        anim.trailCount = nextCount;
        const tAttr = resources.trailBuf.geo.getAttribute('position') as THREE.BufferAttribute;
        tAttr.needsUpdate = true;
        resources.trailBuf.geo.setDrawRange(0, anim.trailCount);
      }

      // Stage separation animation
      if (!anim.stageDetached && sim.stageSepIndex > 0 && idx >= sim.stageSepIndex) {
        anim.stageDetached = true;
        anim.stageDropTime = 0;
        anim.stageStartX = rx;
        anim.stageStartY = ry;
        anim.stageVelX = -vx * 0.18 - 0.12;
        anim.stageVelY = -vy * 0.18 - 0.12;
        if (lowerStageRef.current) lowerStageRef.current.visible = false;
        if (detachedStageRef.current) {
          detachedStageRef.current.visible = true;
          detachedStageRef.current.position.set(rx, ry, 0.15);
        }
        if (!anim.stageSepFired) {
          anim.stageSepFired = true;
          apiRef.current.playSfx('stage_sep');
        }
      }

      // Animate detached booster tumbling gently back toward Earth
      if (anim.stageDetached && detachedStageRef.current) {
        anim.stageDropTime += dtRaw;
        const t = anim.stageDropTime;
        const sx = anim.stageStartX + anim.stageVelX * t;
        const sy = anim.stageStartY + anim.stageVelY * t - 0.25 * t * t;
        detachedStageRef.current.position.set(sx, sy, 0.14);
        detachedStageRef.current.rotation.z += dtRaw * 1.4;
        const dFromEarth = Math.hypot(sx - EARTH_CX, sy - EARTH_CY);
        if (dFromEarth < EARTH_RADIUS * 0.92 || t > 3.5) {
          detachedStageRef.current.visible = false;
        }
      }

      // Transition cleanly when trajectory completes
      if (idx >= totalPts - 1 && !anim.finishFired) {
        anim.finishFired = true;
        anim.phaseLocal = 'finished';
        anim.lastLandX = rx;
        anim.lastLandY = ry;
        anim.outcomeAngle = Math.atan2(ry - EARTH_CY, rx - EARTH_CX);
        anim.outcomeRadius = Math.hypot(rx - EARTH_CX, ry - EARTH_CY);

        if (flameRef.current) flameRef.current.visible = false;

        // Show safe outcome visuals
        if (sim.outcome === 'suborbital' || sim.outcome === 'heavy_pad') {
          if (parachuteGroupRef.current) {
            parachuteGroupRef.current.visible = true;
            parachuteGroupRef.current.position.set(rx, ry + 0.02, 0.2);
          }
          if (rescueRingRef.current) {
            const surfX = EARTH_CX + Math.cos(anim.outcomeAngle) * (EARTH_RADIUS + 0.02);
            const surfY = EARTH_CY + Math.sin(anim.outcomeAngle) * (EARTH_RADIUS + 0.02);
            rescueRingRef.current.visible = true;
            rescueRingRef.current.position.set(surfX, surfY, 0.22);
            rescueRingRef.current.rotation.z = anim.outcomeAngle - Math.PI * 0.5;
          }
        } else if (sim.outcome === 'escape') {
          // Fill glowing cyan deep-space beacon path
          const eArr = resources.escapePos;
          const tail = pts[totalPts - 1];
          const dirX = tail.vx || 0.8;
          const dirY = tail.vy || 0.6;
          const len = Math.hypot(dirX, dirY) || 1;
          for (let i = 0; i < ESCAPE_BEACON_COUNT; i++) {
            const dist = (i + 1) * 0.14;
            eArr[i * 3] = EARTH_CX + tail.x * EARTH_RADIUS + (dirX / len) * dist;
            eArr[i * 3 + 1] = EARTH_CY + tail.y * EARTH_RADIUS + (dirY / len) * dist;
            eArr[i * 3 + 2] = 0.05;
          }
          const eAttr = resources.escapeGeo.getAttribute('position') as THREE.BufferAttribute;
          eAttr.needsUpdate = true;
          resources.escapeMat.opacity = 0.85;
        }

        patchRef.current({
          phase: 'finished',
          lastOutcome: sim.outcome,
          lastMaxAltKm: sim.maxAltKm,
          lastSpeedKms: sim.finalSpeedKms,
          lastWhatIfFlags: sim.whatIfFlags,
        });
      }
      return;
    }

    // 5. Finished phase gentle living loops
    if (anim.phaseLocal === 'finished') {
      if (s.lastOutcome === 'orbit') {
        // Continue orbiting smoothly from anim.outcomeAngle — ZERO teleport snap!
        anim.outcomeAngle -= dtRaw * issSpeed;
        anim.outcomeRadius += (ORBIT_RING_RADIUS - anim.outcomeRadius) * Math.min(1, dtRaw * 2.5);
        const ox = EARTH_CX + Math.cos(anim.outcomeAngle) * anim.outcomeRadius;
        const oy = EARTH_CY + Math.sin(anim.outcomeAngle) * anim.outcomeRadius;
        if (rocketRootRef.current) {
          rocketRootRef.current.position.set(ox, oy, 0.2);
          rocketRootRef.current.rotation.z = anim.outcomeAngle - Math.PI;
        }
        updateGravityArrow(ox, oy);
        if (dockRingRef.current) {
          dockRingRef.current.position.set(ox, oy, 0.16);
          const sPulse = 0.9 + Math.sin(anim.timeAccum * 3.8) * 0.22;
          dockRingRef.current.scale.set(sPulse, sPulse, 1);
          resources.dockRingMat.opacity = 0.45 + Math.sin(anim.timeAccum * 3.8) * 0.22;
        }
      } else if (s.lastOutcome === 'suborbital' || s.lastOutcome === 'heavy_pad') {
        // Soft floating sway on the safe parachute recovery
        const sway = Math.sin(anim.timeAccum * 2.2) * 0.04;
        const px = EARTH_CX + Math.cos(anim.outcomeAngle) * (EARTH_RADIUS + 0.15) + sway;
        const py = EARTH_CY + Math.sin(anim.outcomeAngle) * (EARTH_RADIUS + 0.15);
        if (rocketRootRef.current) {
          rocketRootRef.current.position.set(px, py, 0.2);
          rocketRootRef.current.rotation.z = anim.outcomeAngle - Math.PI * 0.5 + sway * 1.4;
        }
        if (parachuteGroupRef.current) {
          parachuteGroupRef.current.position.set(px, py + 0.04, 0.22);
          parachuteGroupRef.current.rotation.z = sway * 1.5;
        }
        if (rescueRingRef.current) {
          const rScale = 0.95 + Math.sin(anim.timeAccum * 3.0) * 0.12;
          rescueRingRef.current.scale.set(rScale, rScale, 1);
        }
        updateGravityArrow(px, py);
      } else if (s.lastOutcome === 'escape') {
        // Twinkle deep-space beacon path
        resources.escapeMat.opacity = 0.55 + Math.sin(anim.timeAccum * 3.2) * 0.3;
        if (escapeBeaconsRef.current) {
          escapeBeaconsRef.current.visible = true;
        }
      }
    }
  });

  // Payload mesh helper inside declarative JSX (primitives cached in resources)
  const renderPayload = () => {
    if (state.payload === 'cargo') {
      return (
        <group position={[0, 0.24 * tankScaleY, 0]}>
          <mesh geometry={resources.cargoBodyGeo} material={resources.rocketWhiteMat} />
          <mesh
            geometry={resources.tankBandGeo}
            material={resources.cargoOrangeMat}
            position={[0, 0.02, 0]}
            scale={[1.01, 1.35, 1.01]}
          />
          <mesh
            geometry={resources.noseConeGeo}
            material={resources.cargoOrangeMat}
            position={[0, 0.17, 0]}
            scale={[1.04, 0.92, 1.04]}
          />
        </group>
      );
    }
    if (state.payload === 'satellite') {
      return (
        <group position={[0, 0.22 * tankScaleY, 0]}>
          <mesh geometry={resources.satBodyGeo} material={resources.satSilverMat} />
          <mesh
            geometry={resources.satWingGeo}
            material={resources.issSolarMat}
            position={[0, 0.0, 0]}
          />
          <mesh
            geometry={resources.noseConeGeo}
            material={resources.accentCyanMat}
            position={[0, 0.14, 0]}
            scale={[0.82, 0.72, 0.82]}
          />
        </group>
      );
    }
    // Default: unmanned drone «Проба-1»
    return (
      <group position={[0, 0.22 * tankScaleY, 0]}>
        <mesh geometry={resources.probeBodyGeo} material={resources.probeGoldMat} />
        <mesh
          geometry={resources.noseConeGeo}
          material={resources.rocketWhiteMat}
          position={[0, 0.14, 0]}
        />
        <mesh geometry={resources.antennaGeo} material={resources.accentCyanMat} position={[0, 0.23, 0]} />
        <mesh geometry={resources.domeGeo} material={resources.accentCyanMat} position={[0, 0.28, 0]} />
      </group>
    );
  };

  return (
    <group name="earth-iss-lab-scene">
      {/* Studio-balanced cosmic lighting for Earth, ISS, rocket & parachute */}
      <ambientLight intensity={0.46} color="#B8CCF5" />
      <directionalLight position={[5.2, 3.8, 6.2]} intensity={1.8} color="#FFF8EC" />
      <directionalLight position={[-5.5, -2.5, -4.5]} intensity={0.55} color="#4A72D4" />
      <hemisphereLight args={['#94B6F0', '#1E254D', 0.38]} />

      {/* 3D Earth positioned left-center */}
      <group position={[EARTH_CX, EARTH_CY, 0]}>
        <PlanetRenderer body={EARTH_LAB_SPEC} radius={EARTH_RADIUS} />
        {/* Subtle glowing orbital ring matching XY plane of RK4 sim */}
        <mesh geometry={resources.orbitRingGeo} material={resources.orbitRingMat} />
      </group>

      {/* Prominent animated mini-ISS on the orbital ring */}
      <group ref={issGroupRef} name="lab-mini-iss">
        <mesh
          geometry={resources.issCoreGeo}
          material={resources.issHullMat}
          rotation={[0, 0, Math.PI * 0.5]}
        />
        <mesh geometry={resources.issNodeGeo} material={resources.issHullMat} />
        <mesh geometry={resources.issTrussGeo} material={resources.issHullMat} />
        <mesh
          geometry={resources.issPanelGeo}
          material={resources.issSolarMat}
          position={[-0.17, 0, 0]}
        />
        <mesh
          geometry={resources.issPanelGeo}
          material={resources.issSolarMat}
          position={[0.17, 0, 0]}
        />
        <mesh
          geometry={resources.issBeaconGeo}
          material={resources.issBeaconMat}
          position={[0, 0.08, 0]}
        />
        <mesh
          geometry={resources.issHaloGeo}
          material={resources.issHaloMat}
          position={[0, 0, 0.02]}
        />
      </group>

      {/* Upright crisp 3D CanvasTexture label for ISS (no drei <Html>) */}
      <sprite
        ref={issLabelRef}
        material={resources.issLabelMat}
        scale={[0.88, 0.33, 1]}
        renderOrder={10}
      />

      {/* PhET vectors & trajectory trail */}
      <primitive object={resources.previewLine} />
      <primitive object={resources.trailLine} />
      <primitive object={resources.gravLine} />
      <mesh
        ref={gravityConeRef}
        geometry={resources.gravConeGeo}
        material={resources.gravConeMat}
      />

      {/* Deep space escape beacon points pool */}
      <points
        ref={escapeBeaconsRef}
        geometry={resources.escapeGeo}
        material={resources.escapeMat}
      />

      {/* Orbit docking glow ring */}
      <mesh
        ref={dockRingRef}
        geometry={resources.dockRingGeo}
        material={resources.dockRingMat}
      />

      {/* Detached booster stage animation group */}
      <group ref={detachedStageRef} visible={false}>
        <mesh
          geometry={resources.tankGeo}
          material={resources.darkMetalMat}
          scale={[tankScaleXZ * 0.92, tankScaleY * 0.85, tankScaleXZ * 0.92]}
        />
        {showSideBoosters && (
          <>
            <mesh
              geometry={resources.boosterGeo}
              material={resources.cargoOrangeMat}
              position={[-0.14 * tankScaleXZ, -0.02, 0]}
            />
            <mesh
              geometry={resources.boosterGeo}
              material={resources.cargoOrangeMat}
              position={[0.14 * tankScaleXZ, -0.02, 0]}
            />
          </>
        )}
      </group>

      {/* Main 3-stage rocket */}
      <group ref={rocketRootRef} name="earth-iss-rocket">
        <group ref={rocketBodyRef}>
          {/* Stage 3: Payload (unmanned probe / cargo / satellite) */}
          {renderPayload()}

          {/* Stage 2+1: Tank & Engines */}
          <group ref={lowerStageRef}>
            <mesh
              geometry={resources.tankGeo}
              material={resources.rocketWhiteMat}
              scale={[tankScaleXZ, tankScaleY, tankScaleXZ]}
            />
            <mesh
              geometry={resources.tankBandGeo}
              material={state.tank === 'large' ? resources.cargoOrangeMat : resources.accentCyanMat}
              position={[0, 0.06 * tankScaleY, 0]}
              scale={[tankScaleXZ, 1, tankScaleXZ]}
            />

            {/* Engine bells */}
            <mesh
              geometry={resources.nozzleGeo}
              material={resources.darkMetalMat}
              position={[0, -0.17 * tankScaleY, 0]}
              scale={[engineNozzleScale, engineNozzleScale, engineNozzleScale]}
            />
            {showSideBoosters && (
              <>
                <mesh
                  geometry={resources.boosterGeo}
                  material={resources.cargoOrangeMat}
                  position={[-0.135 * tankScaleXZ, -0.04 * tankScaleY, 0]}
                />
                <mesh
                  geometry={resources.boosterGeo}
                  material={resources.cargoOrangeMat}
                  position={[0.135 * tankScaleXZ, -0.04 * tankScaleY, 0]}
                />
              </>
            )}

            {/* Stabilizer fins */}
            <mesh
              geometry={resources.finGeo}
              material={resources.darkMetalMat}
              position={[-0.105 * tankScaleXZ, -0.1 * tankScaleY, 0]}
            />
            <mesh
              geometry={resources.finGeo}
              material={resources.darkMetalMat}
              position={[0.105 * tankScaleXZ, -0.1 * tankScaleY, 0]}
            />

            {/* Gentle warm exhaust flame */}
            <mesh
              ref={flameRef}
              geometry={resources.flameGeo}
              material={resources.flameMat}
              position={[0, -0.29 * tankScaleY, 0]}
              rotation={[Math.PI, 0, 0]}
              visible={false}
            />
          </group>
        </group>
      </group>

      {/* Safe parachute canopy for suborbital / heavy_pad */}
      <group ref={parachuteGroupRef} visible={false}>
        <mesh
          geometry={resources.chuteGeo}
          material={resources.chuteMat}
          position={[0, 0.25, 0]}
        />
        <primitive object={resources.chuteCords} />
      </group>

      {/* Friendly little rescue boat ring marker on the ocean glow */}
      <group ref={rescueRingRef} visible={false}>
        <mesh geometry={resources.rescueRingGeo} material={resources.rescueRingMat} />
        <mesh geometry={resources.boatGeo} material={resources.boatMat} position={[0, 0.02, 0.02]} />
      </group>
    </group>
  );
}
