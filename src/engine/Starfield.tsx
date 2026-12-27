import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSingleTexture } from './textures/textureLoader';

const STAR_COUNT = 1100;

const NEBULA_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldDir;
  void main() {
    vUv = uv;
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform sampler2D uMilkyWay;
  uniform float uHasTexture;

  varying vec2 vUv;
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

    // Deep rich indigo cosmic backdrop — strictly NEVER flat #000000, strong Milky Way contrast
    vec3 cDeep = vec3(0.018, 0.028, 0.075);      // deep midnight indigo
    vec3 cMid = vec3(0.042, 0.062, 0.145);       // calm rich indigo
    vec3 cViolet = vec3(0.105, 0.078, 0.215);    // subtle violet nebula
    vec3 cBlue = vec3(0.068, 0.115, 0.245);      // subtle blue nebula
    vec3 cNebula = vec3(0.175, 0.095, 0.245);    // warm rose-violet dust

    vec3 col = mix(cDeep, cMid, smoothstep(0.05, 0.90, 1.0 - abs(d.y)));
    col = mix(col, cMid * 0.78, smoothstep(0.0, 0.55, up) * 0.22);

    // Diagonal galactic plane nebula ribbon so the Milky Way reads dramatically across the frame
    float diag = d.y * 0.86 + d.x * 0.50;
    float band = exp(-diag * diag * 11.0);
    float n1 = noise(d * 3.8 + vec3(1.1, 0.3, -0.8));
    float n2 = noise(d * 8.0 - vec3(0.4, 1.2, 0.6));
    float cloud = smoothstep(0.30, 0.88, n1 * 0.65 + n2 * 0.35);

    col = mix(col, cBlue, band * cloud * 0.36);
    col = mix(col, cViolet, smoothstep(0.45, 0.92, n1) * band * 0.34);
    col = mix(col, cNebula, smoothstep(0.58, 0.96, n2) * band * 0.22);

    // Blend real panoramic Milky Way atlas texture with crisp dark dust lanes
    if (uHasTexture > 0.5) {
      vec3 mwRaw = texture2D(uMilkyWay, vUv).rgb;
      float mwLum = dot(mwRaw, vec3(0.299, 0.587, 0.114));
      vec3 mwLifted = pow(max(mwRaw, vec3(0.0)), vec3(0.88)) * 2.4;
      vec3 mwTint = mix(vec3(0.68, 0.80, 1.0), vec3(0.95, 0.86, 1.0), smoothstep(0.04, 0.30, mwLum));
      col += mwLifted * mwTint * 0.52;
      col += vec3(0.032, 0.048, 0.11) * band * (0.20 + mwLum * 1.6);
    }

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
    vTwinkle = 0.70 + 0.30 * sin(uTime * 1.35 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (120.0 / max(-mvPos.z, 1.0)), 1.5, 8.5);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float core = pow(1.0 - dist * 2.0, 1.75);
    gl_FragColor = vec4(vColor, core * vTwinkle);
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
 * Panoramic Milky Way sky-sphere (NASA/Solar System Scope atlas blended with
 * indigo cosmic nebula) + ~1,100 crisp 3D Points stars for free 360° parallax.
 * Zero allocations and zero setState inside useFrame.
 */
export function Starfield({ paused = false }: StarfieldProps) {
  const starMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);

  const milkyWayTex = useSingleTexture('stars_milky_way.webp', true);

  const { skyGeo, skyMat, fallbackTex, starGeo, starMat } = useMemo(() => {
    const dummyData = new Uint8Array([0, 0, 0, 255]);
    const dummyTex = new THREE.DataTexture(dummyData, 1, 1, THREE.RGBAFormat);
    dummyTex.needsUpdate = true;

    const sGeo = new THREE.SphereGeometry(80, 48, 32);
    const sMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      uniforms: {
        uMilkyWay: { value: dummyTex },
        uHasTexture: { value: 0 },
      },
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
    const crispWhite = new THREE.Color('#F2F6FF');
    const iceBlue = new THREE.Color('#A8D4FF');
    const warmGold = new THREE.Color('#FFE3AE');
    const scratch = new THREE.Color();

    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const radius = 26 + rng() * 39; // 26..65 for deep 3D parallax

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const pick = rng();
      if (pick < 0.56) {
        scratch.copy(crispWhite);
      } else if (pick < 0.80) {
        scratch.copy(iceBlue);
      } else {
        scratch.copy(warmGold);
      }
      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;

      sizes[i] = pick > 0.96 ? 1.55 + rng() * 0.8 : 0.62 + rng() * 0.82;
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
        uPixelRatio: {
          value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2),
        },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { skyGeo: sGeo, skyMat: sMat, fallbackTex: dummyTex, starGeo: pGeo, starMat: pMat };
  }, []);

  useEffect(() => {
    if (milkyWayTex) {
      skyMat.uniforms.uMilkyWay.value = milkyWayTex;
      skyMat.uniforms.uHasTexture.value = 1;
    } else {
      skyMat.uniforms.uMilkyWay.value = fallbackTex;
      skyMat.uniforms.uHasTexture.value = 0;
    }
  }, [milkyWayTex, skyMat, fallbackTex]);

  useEffect(() => {
    starMatRef.current = starMat;
    return () => {
      skyGeo.dispose();
      skyMat.dispose();
      fallbackTex.dispose();
      starGeo.dispose();
      starMat.dispose();
    };
  }, [skyGeo, skyMat, fallbackTex, starGeo, starMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value += dt;
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y += dt * 0.0038;
    }
  });

  return (
    <group name="starfield-backdrop">
      <mesh
        geometry={skyGeo}
        material={skyMat}
        rotation={[0.26, 0.55, -0.34]}
        renderOrder={-10}
      />
      <points ref={pointsRef} geometry={starGeo} material={starMat} renderOrder={-9} />
    </group>
  );
}
