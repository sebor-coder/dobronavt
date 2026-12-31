import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AtmosphereGlow } from '@/engine/AtmosphereGlow';
import type { MiniLabSceneProps } from '@/types/lab';
import { readNebulaState, type StarKind } from './types';

const DUST_COUNT = 420;

const STAR_COLORS: Record<StarKind, { core: string; mid: string; halo: string; scale: number }> = {
  red: { core: '#FFF0E4', mid: '#FF5E3A', halo: '#C92A1D', scale: 0.78 },
  yellow: { core: '#FFFBE0', mid: '#FFC93C', halo: '#FF8414', scale: 0.96 },
  blue: { core: '#EAF9FF', mid: '#3DB8FF', halo: '#1D62FF', scale: 1.08 },
};

const STAR_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = normalize(position);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uMid;
  uniform vec3 uHalo;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  float plasma(vec3 p, float t) {
    float n = sin(p.x * 5.2 + t * 0.9) * cos(p.y * 4.8 - t * 0.7);
    n += 0.55 * sin(p.z * 7.5 + p.x * 3.1 + t * 1.15);
    n += 0.35 * cos(p.y * 9.0 - p.z * 6.0 - t * 0.8);
    return n * 0.5 + 0.5;
  }

  void main() {
    float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float swirl = plasma(vLocalPos, uTime);
    vec3 surface = mix(uHalo, uMid, smoothstep(0.05, 0.58, ndv + (swirl - 0.5) * 0.24));
    vec3 hotCore = mix(surface, uCore, smoothstep(0.56, 0.98, ndv + (swirl - 0.5) * 0.16));
    float rim = pow(1.0 - ndv, 2.3);
    vec3 finalCol = hotCore + uHalo * rim * 0.65;
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function createSoftGlowSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export default function NebulaLabScene({ labState }: MiniLabSceneProps) {
  const { camera } = useThree();
  const state = readNebulaState(labState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const dustGroupRef = useRef<THREE.Group | null>(null);
  const starGroupRef = useRef<THREE.Group | null>(null);
  const timeRef = useRef(0);

  const cloudData = useMemo(() => {
    const sprite = createSoftGlowSprite();
    const positions = new Float32Array(DUST_COUNT * 3);
    const basePositions = new Float32Array(DUST_COUNT * 3);
    const colors = new Float32Array(DUST_COUNT * 3);
    const palette = [
      new THREE.Color('#38D9F5'),
      new THREE.Color('#E85EA8'),
      new THREE.Color('#A78BFA'),
      new THREE.Color('#FFD07A'),
    ];
    let s = 112233;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < DUST_COUNT; i++) {
      const r = 1.6 + rng() * 2.3;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi) * 0.76;
      const z = r * Math.sin(phi) * Math.sin(theta);
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.17,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    return { sprite, geo, mat, basePositions };
  }, []);

  const starGeo = useMemo(() => new THREE.SphereGeometry(0.95, 42, 30), []);
  const starMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uCore: { value: new THREE.Color(STAR_COLORS.yellow.core) },
          uMid: { value: new THREE.Color(STAR_COLORS.yellow.mid) },
          uHalo: { value: new THREE.Color(STAR_COLORS.yellow.halo) },
          uTime: { value: 0 },
        },
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    camera.position.set(0, 0.35, 7.2);
    camera.lookAt(-0.45, 0, 0);
    return () => {
      cloudData.sprite.dispose();
      cloudData.geo.dispose();
      cloudData.mat.dispose();
      starGeo.dispose();
      starMat.dispose();
    };
  }, [camera, cloudData, starGeo, starMat]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    timeRef.current += dt;
    const t = timeRef.current;
    const s = stateRef.current;
    const palette = STAR_COLORS[s.starKind];

    if (dustGroupRef.current) {
      dustGroupRef.current.rotation.y += dt * (0.12 + s.squeeze * 0.25);
      dustGroupRef.current.rotation.z += dt * 0.03;
      const spread = 1 - s.squeeze * 0.28;
      dustGroupRef.current.scale.setScalar(spread);
    }

    if (starGroupRef.current) {
      const ignition = Math.max(0, (s.squeeze - 0.28) / 0.72);
      const pulse = 1 + Math.sin(t * 2.8) * 0.03;
      starGroupRef.current.scale.setScalar((0.06 + ignition * palette.scale) * pulse);
      starMat.uniforms.uCore.value.set(palette.core);
      starMat.uniforms.uMid.value.set(palette.mid);
      starMat.uniforms.uHalo.value.set(palette.halo);
      starMat.uniforms.uTime.value = t;
    }
  });

  const palette = STAR_COLORS[state.starKind];

  return (
    <group name="nebula-lab-scene" position={[-0.5, 0, 0]}>
      {/* Soft glowing nebula dust cloud (radial sprites — ZERO blocky hexagons!) */}
      <group ref={dustGroupRef}>
        <points geometry={cloudData.geo} material={cloudData.mat} raycast={() => null} />
      </group>

      {/* Volumetric glowing newborn star shader with vibrant coronas */}
      <group ref={starGroupRef}>
        <mesh geometry={starGeo} material={starMat} />
        <AtmosphereGlow radius={1.24} color={palette.mid} intensity={1.1} power={2.6} side="back" />
        <AtmosphereGlow radius={1.9} color={palette.halo} intensity={0.78} power={4.0} side="back" />
      </group>
    </group>
  );
}
