import { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CELESTIAL_BODIES } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { PlanetRenderer } from './PlanetRenderer';

interface MapAnchor {
  position: [number, number, number];
  mapRadius: number;
  bobPhase: number;
  orbitRx?: number;
  orbitRz?: number;
  orbitCenter?: [number, number, number];
}

const SUN_CENTER: [number, number, number] = [0, 0.08, -0.25];

/**
 * Fixed safe-zone anchors calibrated for landscape iPad (1024×768 – 1366×1024)
 * so all 4 Stage 1 objects and their HTML pill labels stay clear of top/bottom HUD.
 */
const MAP_ANCHORS: Record<string, MapAnchor> = {
  sun: {
    position: [0, 0.08, -0.25],
    mapRadius: 0.96,
    bobPhase: 0,
  },
  'earth-iss': {
    position: [1.56, 0.06, 0.78],
    mapRadius: 0.60,
    bobPhase: 1.4,
    orbitRx: 2.28,
    orbitRz: 1.24,
    orbitCenter: SUN_CENTER,
  },
  moon: {
    position: [3.42, 0.24, -0.18],
    mapRadius: 0.36,
    bobPhase: 2.8,
  },
  mars: {
    position: [-3.42, 0.10, -0.28],
    mapRadius: 0.56,
    bobPhase: 4.1,
    orbitRx: 3.45,
    orbitRz: 1.72,
    orbitCenter: SUN_CENTER,
  },
};

function buildEllipseRibbonGeometry(rx: number, rz: number, width: number, segments = 96): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    const innerX = (rx - width * 0.5) * cos;
    const innerZ = (rz - width * 0.5) * sin;
    const outerX = (rx + width * 0.5) * cos;
    const outerZ = (rz + width * 0.5) * sin;
    positions.push(innerX, 0, innerZ, outerX, 0, outerZ);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

interface OrbitRingProps {
  center: [number, number, number];
  rx: number;
  rz: number;
  active: boolean;
  dotSpeed: number;
  dotPhase: number;
  paused: boolean;
}

function OrbitRing({ center, rx, rz, active, dotSpeed, dotPhase, paused }: OrbitRingProps) {
  const dotRef = useRef<THREE.Mesh | null>(null);
  const angleRef = useRef(dotPhase);

  const ribbonGeo = useMemo(() => buildEllipseRibbonGeometry(rx, rz, active ? 0.044 : 0.028), [rx, rz, active]);
  const dotGeo = useMemo(() => new THREE.SphereGeometry(0.055, 10, 8), []);

  useEffect(() => {
    return () => {
      ribbonGeo.dispose();
      dotGeo.dispose();
    };
  }, [ribbonGeo, dotGeo]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    angleRef.current += dt * dotSpeed;
    if (dotRef.current) {
      dotRef.current.position.set(
        Math.cos(angleRef.current) * rx,
        0.015,
        Math.sin(angleRef.current) * rz
      );
    }
  });

  return (
    <group position={center}>
      <mesh geometry={ribbonGeo} raycast={() => null}>
        <meshBasicMaterial
          color={active ? '#4FD8F7' : '#4A6594'}
          transparent
          opacity={active ? 0.85 : 0.42}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={dotRef} geometry={dotGeo} raycast={() => null}>
        <meshBasicMaterial
          color={active ? '#8CF2FF' : '#7BA0D4'}
          transparent
          opacity={active ? 0.95 : 0.65}
        />
      </mesh>
    </group>
  );
}

interface MapPlanetNodeProps {
  body: CelestialBodySpec;
  anchor: MapAnchor;
  isStamped: boolean;
  isHovered: boolean;
  paused: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function MapPlanetNode({
  body,
  anchor,
  isStamped,
  isHovered,
  paused,
  onHover,
  onSelect,
}: MapPlanetNodeProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const clockRef = useRef(anchor.bobPhase);
  const scaleRef = useRef(1);

  const hitRadius = anchor.mapRadius * 1.55;
  const hitGeo = useMemo(() => new THREE.SphereGeometry(hitRadius, 16, 12), [hitRadius]);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ visible: false }), [/* static */]);

  useEffect(() => {
    return () => {
      hitGeo.dispose();
      hitMat.dispose();
    };
  }, [hitGeo, hitMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt;

    const targetScale = isHovered ? 1.08 : 1.0;
    const alpha = 1 - Math.exp(-10 * dt);
    scaleRef.current += (targetScale - scaleRef.current) * alpha;

    if (groupRef.current) {
      groupRef.current.position.set(
        anchor.position[0],
        anchor.position[1] + Math.sin(clockRef.current * 0.95) * 0.065,
        anchor.position[2]
      );
      groupRef.current.scale.setScalar(scaleRef.current);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(body.id);
  };

  return (
    <group ref={groupRef} position={anchor.position}>
      <PlanetRenderer body={body} radius={anchor.mapRadius} paused={paused} />

      {/* Enlarged invisible hit-sphere (1.55× radius) for effortless 7-year-old taps */}
      <mesh
        geometry={hitGeo}
        material={hitMat}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(body.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
      />

      {/* Crisp clickable pill label below the world */}
      <Html
        position={[0, -(anchor.mapRadius + 0.44), 0]}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          onClick={() => onSelect(body.id)}
          className={[
            'group flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-bold tracking-wide shadow-lg transition-all duration-150 active:scale-95',
            'border backdrop-blur-md select-none cursor-pointer',
            isHovered
              ? 'border-[#4FD8F7] bg-[#16234D]/95 text-white scale-105 shadow-[0_0_16px_rgba(79,216,247,0.45)]'
              : isStamped
                ? 'border-[#4FD8F7]/55 bg-[#121C3F]/88 text-[#EEF4FF]'
                : 'border-[#7BA0D4]/45 bg-[#121C3F]/85 text-[#EEF4FF]',
          ].join(' ')}
          style={{ minHeight: '36px' }}
          aria-label={`Открыть ${body.name}`}
        >
          <span>{body.name}</span>
          <span
            className={[
              'inline-flex h-5 w-5 items-center justify-center rounded-full text-xs leading-none',
              isStamped ? 'bg-[#3CD49A]/25 text-[#5CF0B4]' : 'bg-[#FFB534]/25 text-[#FFD57A]',
            ].join(' ')}
          >
            {isStamped ? '✓' : '✨'}
          </span>
        </button>
      </Html>
    </group>
  );
}

export interface SolarMapSceneProps {
  paused?: boolean;
}

/**
 * Landscape iPad 3D Solar System map with safe-zone elliptical layout,
 * glowing orbit ribbons, enlarged tap hit-spheres, and gentle drag parallax.
 */
export function SolarMapScene({ paused = false }: SolarMapSceneProps) {
  const { camera, gl } = useThree();
  const openObject = useAppStore((s) => s.openObject);
  const logbook = useAppStore((s) => s.logbook);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const rootRef = useRef<THREE.Group | null>(null);
  const tiltTargetRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });

  // Configure Solar Map camera cleanly on mount
  useEffect(() => {
    camera.position.set(0, 4.3, 10.6);
    camera.lookAt(0, -0.15, 0);
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [camera]);

  // Single-finger drag gentle camera tilt/parallax (clamped)
  useEffect(() => {
    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      dragRef.current.active = true;
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.baseX = tiltTargetRef.current.x;
      dragRef.current.baseY = tiltTargetRef.current.y;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = (e.clientX - dragRef.current.startX) / Math.max(window.innerWidth, 1);
      const dy = (e.clientY - dragRef.current.startY) / Math.max(window.innerHeight, 1);
      tiltTargetRef.current.y = Math.max(-0.22, Math.min(0.22, dragRef.current.baseY + dx * 0.45));
      tiltTargetRef.current.x = Math.max(-0.14, Math.min(0.14, dragRef.current.baseX + dy * 0.30));
    };
    const onPointerUp = () => {
      dragRef.current.active = false;
    };

    dom.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [gl]);

  useFrame((_, delta) => {
    if (paused || !rootRef.current) return;
    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-5.5 * dt);
    rootRef.current.rotation.y += (tiltTargetRef.current.y - rootRef.current.rotation.y) * alpha;
    rootRef.current.rotation.x += (tiltTargetRef.current.x - rootRef.current.rotation.x) * alpha;
    if (!dragRef.current.active) {
      // Gentle settle back toward center framing
      tiltTargetRef.current.x *= Math.exp(-0.9 * dt);
      tiltTargetRef.current.y *= Math.exp(-0.9 * dt);
    }
  });

  // Fallback anchor placement for future Stage 2–4 solar bodies added declaratively
  const bodiesWithAnchors = useMemo(() => {
    return CELESTIAL_BODIES.filter((b) => b.mapZone === 'solar_system').map((body, idx) => {
      const preset = MAP_ANCHORS[body.id];
      if (preset) return { body, anchor: preset };
      const rad = THREE.MathUtils.degToRad(body.orbit.initialAngleDeg);
      const r = Math.min(4.2, Math.max(2.0, body.orbit.mapRadius * 0.72));
      return {
        body,
        anchor: {
          position: [Math.cos(rad) * r, 0.08, Math.sin(rad) * r * 0.48] as [number, number, number],
          mapRadius: Math.min(0.65, body.visual.mapScale),
          bobPhase: idx * 1.1,
        },
      };
    });
  }, []);

  return (
    <group ref={rootRef} name="solar-map-scene">
      {/* Balanced warm solar key + soft indigo fill lighting */}
      <ambientLight intensity={0.46} color="#9BB6EE" />
      <directionalLight position={[2, 6, 8]} intensity={1.05} color="#EEF4FF" />
      <pointLight position={[SUN_CENTER[0], SUN_CENTER[1] + 0.1, SUN_CENTER[2]]} intensity={8.5} distance={14} decay={2} color="#FFD28A" />
      <directionalLight position={[-6, -2, -5]} intensity={0.42} color="#4A6FD1" />

      {/* Primary solar orbit ribbons */}
      <OrbitRing
        center={SUN_CENTER}
        rx={2.28}
        rz={1.24}
        active={hoveredId === 'earth-iss'}
        dotSpeed={0.22}
        dotPhase={0.9}
        paused={paused}
      />
      <OrbitRing
        center={SUN_CENTER}
        rx={3.45}
        rz={1.72}
        active={hoveredId === 'mars'}
        dotSpeed={0.14}
        dotPhase={2.6}
        paused={paused}
      />

      {/* Subtle Earth–Moon connector arc */}
      <OrbitRing
        center={[2.50, 0.14, 0.28]}
        rx={1.16}
        rz={0.62}
        active={hoveredId === 'moon'}
        dotSpeed={0.48}
        dotPhase={4.2}
        paused={paused}
      />

      {/* Interactive Celestial Bodies */}
      {bodiesWithAnchors.map(({ body, anchor }) => {
        const isStamped = Boolean(logbook[body.id]?.earnedStampIds.includes(`${body.id}_core`));
        return (
          <MapPlanetNode
            key={body.id}
            body={body}
            anchor={anchor}
            isStamped={isStamped}
            isHovered={hoveredId === body.id}
            paused={paused}
            onHover={setHoveredId}
            onSelect={openObject}
          />
        );
      })}
    </group>
  );
}
