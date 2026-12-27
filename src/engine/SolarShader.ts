import { createElement, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const SOLAR_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SOLAR_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    float t = uTime;

    // Gentle living plasma flow along equirectangular UV without breaking vertical pole clamp
    vec2 flowA = vec2(
      vUv.x + t * 0.014,
      clamp(vUv.y + sin(t * 0.22 + vUv.x * 12.56637) * 0.008, 0.003, 0.997)
    );
    vec3 sampA = texture2D(uMap, flowA).rgb;

    // Secondary cross-flowing warp driven by sampA luminance for boiling granulation
    float energy = dot(sampA, vec3(0.333, 0.333, 0.334));
    vec2 warp = vec2(
      sin(t * 0.35 + vUv.y * 18.0 + energy * 4.2) * 0.014,
      cos(t * 0.29 + vUv.x * 12.56637 + energy * 3.8) * 0.010
    );
    vec2 flowB = vec2(
      vUv.x - t * 0.009 + warp.x,
      clamp(vUv.y + warp.y, 0.003, 0.997)
    );
    vec3 sampB = texture2D(uMap, flowB).rgb;

    vec3 texMix = mix(sampA, sampB, 0.46);
    float lum = clamp(dot(texMix, vec3(0.32, 0.50, 0.18)), 0.0, 1.0);

    // Rich warm solar ramp: deep sunspots -> fiery amber -> bright cream-gold granules
    vec3 cSpot = vec3(0.56, 0.14, 0.03);
    vec3 cAmber = vec3(0.95, 0.38, 0.06);
    vec3 cGold = vec3(1.00, 0.72, 0.22);
    vec3 cCream = vec3(1.00, 0.95, 0.74);

    vec3 ramp = mix(cSpot, cAmber, smoothstep(0.08, 0.38, lum));
    ramp = mix(ramp, cGold, smoothstep(0.34, 0.68, lum));
    ramp = mix(ramp, cCream, smoothstep(0.66, 0.94, lum));

    // Blend solar ramp with raw albedo texture so authentic granulation & sunspots stay crisp
    vec3 plasma = mix(texMix * 1.18, ramp, 0.45);

    // Natural solar limb darkening + bright glowing golden rim
    float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
    float limbDarken = mix(0.62, 1.10, pow(ndotv, 0.52));
    float rim = pow(1.0 - ndotv, 2.7);
    float pulse = 1.0 + 0.025 * sin(t * 1.35);

    vec3 finalCol = plasma * limbDarken * pulse + vec3(1.0, 0.76, 0.28) * rim * 0.95;
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

/**
 * Lightweight animated GLSL plasma granulation ShaderMaterial for the Sun.
 * Caller updates `material.uniforms.uTime.value` in `useFrame` with clamped `delta <= 0.05`
 * and calls `material.dispose()` on unmount.
 */
export function createSolarSurfaceMaterial(sunTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SOLAR_VERT,
    fragmentShader: SOLAR_FRAG,
    uniforms: {
      uMap: { value: sunTex },
      uTime: { value: 0 },
    },
    toneMapped: true,
  });
}

const PROMINENCE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PROMINENCE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    // Fade smoothly into the solar photosphere at both loop footprints
    float endFade = sin(vUv.x * 3.14159265);
    float core = pow(max(sin(vUv.y * 3.14159265), 0.0), 1.35);

    // Subtle plasma pulse racing along the magnetic arc
    float flow = 0.72 + 0.28 * sin(vUv.x * 16.0 - uTime * 2.1 + uPhase);
    float alpha = pow(max(endFade, 0.0), 0.75) * core * flow * uOpacity;

    vec3 cBase = vec3(1.0, 0.36, 0.08);
    vec3 cPeak = vec3(1.0, 0.78, 0.30);
    vec3 col = mix(cBase, cPeak, core * endFade * 0.72);

    gl_FragColor = vec4(col * 1.15, alpha);
  }
`;

interface ProminenceLoopDef {
  rotation: [number, number, number];
  arcSpanDeg: number;
  peakHeightRatio: number;
  tubeRadiusRatio: number;
  phase: number;
  baseOpacity: number;
}

const PROMINENCE_LOOPS: ProminenceLoopDef[] = [
  {
    rotation: [0.18, 0.35, 0.42],
    arcSpanDeg: 34,
    peakHeightRatio: 1.24,
    tubeRadiusRatio: 0.028,
    phase: 0.0,
    baseOpacity: 0.72,
  },
  {
    rotation: [-0.32, 2.35, -0.58],
    arcSpanDeg: 28,
    peakHeightRatio: 1.19,
    tubeRadiusRatio: 0.022,
    phase: 2.1,
    baseOpacity: 0.62,
  },
  {
    rotation: [0.46, 4.25, 0.24],
    arcSpanDeg: 38,
    peakHeightRatio: 1.27,
    tubeRadiusRatio: 0.030,
    phase: 4.3,
    baseOpacity: 0.66,
  },
];

export interface SolarProminencesProps {
  radius: number;
  paused?: boolean;
}

/**
 * Three curved glowing additive plasma loop arcs gently breathing around the Sun's limb.
 * Zero allocations and zero setState inside useFrame; disposes all geometries/materials.
 */
export function SolarProminences({ radius, paused = false }: SolarProminencesProps) {
  const matRefs = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const clockRef = useRef(0);

  const loops = useMemo(() => {
    return PROMINENCE_LOOPS.map((def) => {
      const halfSpan = THREE.MathUtils.degToRad(def.arcSpanDeg * 0.5);
      const rBase = radius * 0.965;
      const rMid = radius * ((0.98 + def.peakHeightRatio) * 0.52);
      const rPeak = radius * def.peakHeightRatio;

      const pts = [
        new THREE.Vector3(Math.cos(-halfSpan) * rBase, Math.sin(-halfSpan) * rBase, 0),
        new THREE.Vector3(Math.cos(-halfSpan * 0.52) * rMid, Math.sin(-halfSpan * 0.52) * rMid, radius * 0.03),
        new THREE.Vector3(rPeak, 0, -radius * 0.02),
        new THREE.Vector3(Math.cos(halfSpan * 0.52) * rMid, Math.sin(halfSpan * 0.52) * rMid, radius * 0.02),
        new THREE.Vector3(Math.cos(halfSpan) * rBase, Math.sin(halfSpan) * rBase, 0),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const geometry = new THREE.TubeGeometry(curve, 24, radius * def.tubeRadiusRatio, 8, false);
      const material = new THREE.ShaderMaterial({
        vertexShader: PROMINENCE_VERT,
        fragmentShader: PROMINENCE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: def.phase },
          uOpacity: { value: def.baseOpacity },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      return { def, geometry, material };
    });
  }, [radius]);

  useEffect(() => {
    matRefs.current = loops.map((loop) => loop.material);
    return () => {
      matRefs.current = [];
      for (const loop of loops) {
        loop.geometry.dispose();
        loop.material.dispose();
      }
    };
  }, [loops]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt;
    const t = clockRef.current;

    for (let i = 0; i < loops.length; i++) {
      const mat = matRefs.current[i];
      const def = loops[i].def;
      if (mat) {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uOpacity.value = def.baseOpacity * (0.82 + 0.18 * Math.sin(t * 0.9 + def.phase));
      }
      const mesh = meshRefs.current[i];
      if (mesh) {
        const s = 1.0 + 0.032 * Math.sin(t * 0.65 + def.phase);
        mesh.scale.set(s, s, 1);
      }
    }
  });

  return createElement(
    'group',
    { name: 'solar-prominences' },
    loops.map((loop, idx) =>
      createElement('mesh', {
        key: idx,
        ref: (el: THREE.Mesh | null) => {
          meshRefs.current[idx] = el;
        },
        geometry: loop.geometry,
        material: loop.material,
        rotation: loop.def.rotation,
        raycast: () => null,
      })
    )
  );
}
