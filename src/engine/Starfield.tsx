import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const STAR_COUNT = 850;

const NEBULA_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
        f.y
      ),
      f.z
    );
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float up = d.y * 0.5 + 0.5;

    // Indigo cosmos palette — strictly NO pure #000000
    vec3 cDeep = vec3(0.0353, 0.0549, 0.1333);    // #090E22
    vec3 cBase = vec3(0.0431, 0.0667, 0.1569);    // #0B1128
    vec3 cMid = vec3(0.0863, 0.1176, 0.2588);     // #161E42
    vec3 cBlue = vec3(0.1216, 0.1882, 0.3804);    // #1F3061
    vec3 cViolet = vec3(0.1686, 0.1451, 0.3216);  // #2B2552
    vec3 cNebula = vec3(0.2980, 0.1647, 0.3529);  // #4C2A5A

    vec3 col = mix(cDeep, cBase, smoothstep(0.0, 0.45, up));
    col = mix(col, cMid, smoothstep(0.35, 0.85, 1.0 - abs(d.y)));

    // Tilted milky-way nebula ribbon across the background
    float bandCoord = dot(d, normalize(vec3(0.32, 0.82, -0.47)));
    float band = exp(-bandCoord * bandCoord * 7.5);
    float n1 = noise(d * 3.8 + vec3(1.2, 0.4, -0.7));
    float n2 = noise(d * 7.5 - vec3(0.5, 1.1, 0.8));
    float cloud = smoothstep(0.28, 0.82, n1 * 0.65 + n2 * 0.35);

    col = mix(col, cBlue, band * cloud * 0.52);
    col = mix(col, cViolet, smoothstep(0.45, 0.9, n1) * band * 0.48);
    col = mix(col, cNebula, smoothstep(0.55, 0.95, n2) * band * 0.26);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.68 + 0.32 * sin(uTime * 1.45 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / max(-mvPos.z, 1.0)), 1.5, 9.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float alpha = pow(1.0 - dist * 2.0, 1.85) * vTwinkle;
    gl_FragColor = vec4(vColor, alpha);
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

export interface StarfieldProps {
  paused?: boolean;
}

/**
 * Indigo cosmic sky-sphere + ~850 twinkling Points starfield.
 * Zero allocations and zero setState inside useFrame.
 */
export function Starfield({ paused = false }: StarfieldProps) {
  const starMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);

  const { skyGeo, skyMat, starGeo, starMat } = useMemo(() => {
    const sGeo = new THREE.SphereGeometry(62, 32, 20);
    const sMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const phases = new Float32Array(STAR_COUNT);

    const rng = createRng(202607);
    const coolWhite = new THREE.Color('#EEF4FF');
    const warmGold = new THREE.Color('#FFE6B8');
    const softBlue = new THREE.Color('#BED9FF');
    const scratch = new THREE.Color();

    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const radius = 25 + rng() * 28;

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const pick = rng();
      if (pick < 0.62) {
        scratch.copy(coolWhite);
      } else if (pick < 0.88) {
        scratch.copy(warmGold);
      } else {
        scratch.copy(softBlue);
      }
      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;

      sizes[i] = pick > 0.96 ? 1.55 + rng() * 0.75 : 0.65 + rng() * 0.8;
      phases[i] = rng() * Math.PI * 2;
    }

    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const pMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { skyGeo: sGeo, skyMat: sMat, starGeo: pGeo, starMat: pMat };
  }, []);

  useEffect(() => {
    starMatRef.current = starMat;
    return () => {
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    };
  }, [skyGeo, skyMat, starGeo, starMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value += dt;
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y += dt * 0.0045;
    }
  });

  return (
    <group name="starfield-backdrop">
      <mesh geometry={skyGeo} material={skyMat} renderOrder={-10} />
      <points ref={pointsRef} geometry={starGeo} material={starMat} renderOrder={-9} />
    </group>
  );
}
