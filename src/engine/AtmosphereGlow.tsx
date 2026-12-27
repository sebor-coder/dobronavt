import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const FRESNEL_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRESNEL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPower;
  uniform float uIsBackSide;

  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndotv = dot(normalize(vNormal), normalize(vViewDir));
    float fresnel = uIsBackSide > 0.5
      ? pow(clamp(0.78 - ndotv, 0.0, 1.0), uPower)
      : pow(clamp(1.0 - abs(ndotv), 0.0, 1.0), uPower);
    float alpha = clamp(fresnel * uIntensity, 0.0, 1.0);
    gl_FragColor = vec4(uColor * (0.95 + 0.35 * fresnel), alpha);
  }
`;

export interface AtmosphereGlowProps {
  radius: number;
  color: string;
  intensity?: number;
  power?: number;
  side?: 'back' | 'front';
  pulseSpeed?: number;
  pulseAmount?: number;
  paused?: boolean;
}

/**
 * Lightweight Fresnel atmospheric/corona glow shell.
 * Additive blending, zero depth writes, clean disposal on unmount.
 */
export function AtmosphereGlow({
  radius,
  color,
  intensity = 0.85,
  power = 2.6,
  side = 'back',
  pulseSpeed = 0,
  pulseAmount = 0,
  paused = false,
}: AtmosphereGlowProps) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const clockRef = useRef(0);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.SphereGeometry(radius, 36, 24);
    const mat = new THREE.ShaderMaterial({
      vertexShader: FRESNEL_VERT,
      fragmentShader: FRESNEL_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uIntensity: { value: intensity },
        uPower: { value: power },
        uIsBackSide: { value: side === 'back' ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: side === 'back' ? THREE.BackSide : THREE.FrontSide,
    });
    return { geometry: geo, material: mat };
  }, [radius, color, intensity, power, side]);

  useEffect(() => {
    matRef.current = material;
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    if (paused || pulseSpeed <= 0 || pulseAmount <= 0) return;
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt * pulseSpeed;
    if (matRef.current) {
      matRef.current.uniforms.uIntensity.value =
        intensity * (1 + Math.sin(clockRef.current) * pulseAmount);
    }
  });

  return <mesh geometry={geometry} material={material} raycast={() => null} />;
}
