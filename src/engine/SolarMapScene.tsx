import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CELESTIAL_BODIES } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { mapLabelDomRefs, mapLabelHoveredId } from './mapLabelProjection';
import { PlanetRenderer } from './PlanetRenderer';

export const solarMapCameraResetRef = { requested: false };
export const solarMapOrbitSpeedRef = { multiplier: 1 };

export function resetSolarMapCamera(): void {
  solarMapCameraResetRef.requested = true;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 14.5, 29.0);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, -0.35, 0);
const ORIGIN_SUN_POS: [number, number, number] = [0, 0, 0];

const SUN_RADIUS = 1.32;
const EARTH_ORBIT_R = 4.55;
const MOON_ORBIT_R = 0.96;
const MOON_TILT_RAD = THREE.MathUtils.degToRad(6);
const DRAG_CLICK_THRESHOLD_PX = 8;

const ASTEROID_COUNT = 140;

const _labelWorld = new THREE.Vector3();
const _labelProj = new THREE.Vector3();
const _dummy = new THREE.Object3D();

interface LabelCandidate {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

const _candidates: LabelCandidate[] = [];

function resolveAndApplyLabels(width: number, height: number): void {
  // Simple single-pass declutter so 10 pills never pile on top of each other
  const placed: { x: number; y: number }[] = [];
  for (let i = 0; i < _candidates.length; i++) {
    const c = _candidates[i];
    const el = mapLabelDomRefs[c.id];
    if (!el) continue;

    if (!c.visible) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      continue;
    }

    const px = Math.min(Math.max(c.x, 66), Math.max(66, width - 66));
    let py = Math.min(Math.max(c.y, 92), Math.max(92, height - 156));

    for (let k = 0; k < placed.length; k++) {
      const p = placed[k];
      if (Math.abs(px - p.x) < 104 && Math.abs(py - p.y) < 38) {
        py = py >= p.y ? p.y + 40 : p.y - 40;
        py = Math.min(Math.max(py, 92), Math.max(92, height - 156));
      }
    }
    placed.push({ x: px, y: py });

    el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.opacity = '1';
    el.style.pointerEvents = 'auto';
  }
}

function buildRingRibbonGeometry(radius: number, width: number, segments = 112): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    const innerR = radius - width * 0.5;
    const outerR = radius + width * 0.5;
    positions.push(innerR * cos, 0, innerR * sin, outerR * cos, 0, outerR * sin);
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

function OrbitRing({
  radius,
  width = 0.032,
  active,
  color = '#4D6DA6',
  activeColor = '#5CE0FF',
  opacity = 0.36,
}: {
  radius: number;
  width?: number;
  active: boolean;
  color?: string;
  activeColor?: string;
  opacity?: number;
}) {
  const ribbonGeo = useMemo(
    () => buildRingRibbonGeometry(radius, active ? width * 1.5 : width),
    [radius, width, active]
  );

  useEffect(() => {
    return () => {
      ribbonGeo.dispose();
    };
  }, [ribbonGeo]);

  return (
    <mesh geometry={ribbonGeo} raycast={() => null}>
      <meshBasicMaterial
        color={active ? activeColor : color}
        transparent
        opacity={active ? 0.92 : opacity}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * Single draw-call InstancedMesh asteroid belt between Mars and Jupiter.
 */
function AsteroidBelt({ paused }: { paused: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);

  const geo = useMemo(() => new THREE.DodecahedronGeometry(0.068, 0), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#8E837B',
        roughness: 0.92,
        metalness: 0.08,
      }),
    []
  );

  useEffect(() => {
    const inst = meshRef.current;
    if (inst) {
      let s = 918273;
      const rng = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < ASTEROID_COUNT; i++) {
        const angle = (i / ASTEROID_COUNT) * Math.PI * 2 + (rng() - 0.5) * 0.14;
        const r = 6.72 + rng() * 0.72;
        const y = (rng() - 0.5) * 0.28;
        _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        _dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
        const sc = 0.55 + rng() * 1.15;
        _dummy.scale.set(sc, sc * (0.7 + rng() * 0.4), sc);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame((_, delta) => {
    if (paused || !groupRef.current) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.018 * solarMapOrbitSpeedRef.multiplier;
  });

  return (
    <group ref={groupRef} name="asteroid-belt">
      <instancedMesh ref={meshRef} args={[geo, mat, ASTEROID_COUNT]} raycast={() => null} />
    </group>
  );
}

interface PlanetHitTargetProps {
  body: CelestialBodySpec;
  radius: number;
  isHovered: boolean;
  paused: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  pointerDownRef: React.MutableRefObject<{ x: number; y: number }>;
  sunWorldPos?: [number, number, number];
}

function PlanetHitTarget({
  body,
  radius,
  isHovered,
  paused,
  onHover,
  onSelect,
  pointerDownRef,
  sunWorldPos = ORIGIN_SUN_POS,
}: PlanetHitTargetProps) {
  const scaleGroupRef = useRef<THREE.Group | null>(null);
  const scaleRef = useRef(1);

  const hitRadius = Math.max(0.55, radius * 1.6);
  const hitGeo = useMemo(() => new THREE.SphereGeometry(hitRadius, 14, 10), [hitRadius]);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ visible: false }), []);

  useEffect(() => {
    return () => {
      hitGeo.dispose();
      hitMat.dispose();
    };
  }, [hitGeo, hitMat]);

  useFrame((_, delta) => {
    if (paused) return;
    const dt = Math.min(delta, 0.05);
    const active = isHovered || mapLabelHoveredId.current === body.id;
    const targetScale = active ? 1.1 : 1.0;
    const alpha = 1 - Math.exp(-10 * dt);
    scaleRef.current += (targetScale - scaleRef.current) * alpha;
    if (scaleGroupRef.current) {
      scaleGroupRef.current.scale.setScalar(scaleRef.current);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const dx = e.clientX - pointerDownRef.current.x;
    const dy = e.clientY - pointerDownRef.current.y;
    if (Math.hypot(dx, dy) > DRAG_CLICK_THRESHOLD_PX) return;
    onSelect(body.id);
  };

  return (
    <group ref={scaleGroupRef}>
      <PlanetRenderer body={body} radius={radius} paused={paused} sunWorldPos={sunWorldPos} />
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
    </group>
  );
}

export interface SolarMapSceneProps {
  paused?: boolean;
  visible?: boolean;
}

export function SolarMapScene({ paused = false, visible = true }: SolarMapSceneProps) {
  const { camera, gl, size } = useThree();
  const openObject = useAppStore((s) => s.openObject);
  const markMapRotated = useAppStore((s) => s.markMapRotated);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef({ x: 0, y: 0 });

  const planetGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const moonGroupRef = useRef<THREE.Group | null>(null);
  const anglesRef = useRef<Record<string, number>>({});

  const sunBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'sun'), []);
  const earthBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'earth-iss'), []);
  const moonBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'moon'), []);

  const orbitingBodies = useMemo(
    () => CELESTIAL_BODIES.filter((b) => b.mapZone === 'solar_system' && b.id !== 'sun' && b.id !== 'moon'),
    []
  );

  // Initialize deterministic starting angles once
  useMemo(() => {
    for (const body of orbitingBodies) {
      if (anglesRef.current[body.id] === undefined) {
        anglesRef.current[body.id] = THREE.MathUtils.degToRad(body.orbit.initialAngleDeg);
      }
    }
    if (anglesRef.current.moon === undefined) {
      anglesRef.current.moon = 0.25;
    }
  }, [orbitingBodies]);

  useEffect(() => {
    if (!visible) {
      setHoveredId(null);
      mapLabelHoveredId.current = null;
      return;
    }
    solarMapCameraResetRef.requested = false;
    camera.position.copy(DEFAULT_CAM_POS);
    camera.lookAt(DEFAULT_CAM_TARGET);
    if (controlsRef.current) {
      controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
      controlsRef.current.update();
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [camera, visible]);

  useEffect(() => {
    if (!visible) return;
    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownRef.current.x = e.clientX;
      pointerDownRef.current.y = e.clientY;
    };
    dom.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
    };
  }, [gl, visible]);

  useFrame((_, delta) => {
    if (paused || !visible) return;
    const dt = Math.min(delta, 0.05);
    const orbitMul = solarMapOrbitSpeedRef.multiplier;

    for (let i = 0; i < orbitingBodies.length; i++) {
      const body = orbitingBodies[i];
      const nextAngle = (anglesRef.current[body.id] ?? 0) + dt * body.orbit.angularSpeed * orbitMul;
      anglesRef.current[body.id] = nextAngle;
      const grp = planetGroupRefs.current[body.id];
      if (grp) {
        const r = body.orbit.mapRadius;
        grp.position.set(Math.cos(nextAngle) * r, 0, Math.sin(nextAngle) * r);
      }
    }

    if (moonGroupRef.current) {
      const moonAngle = (anglesRef.current.moon ?? 0) + dt * 0.22 * orbitMul;
      anglesRef.current.moon = moonAngle;
      moonGroupRef.current.position.set(
        Math.cos(moonAngle) * MOON_ORBIT_R,
        0,
        Math.sin(moonAngle) * MOON_ORBIT_R
      );
    }

    if (solarMapCameraResetRef.requested && controlsRef.current) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(DEFAULT_CAM_POS, alpha);
      controlsRef.current.target.lerp(DEFAULT_CAM_TARGET, alpha);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(DEFAULT_CAM_POS) < 0.03 &&
        controlsRef.current.target.distanceTo(DEFAULT_CAM_TARGET) < 0.03
      ) {
        camera.position.copy(DEFAULT_CAM_POS);
        controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
        controlsRef.current.update();
        solarMapCameraResetRef.requested = false;
      }
    }

    // Project all 10 2D pill labels without portals
    _candidates.length = 0;
    const pushLabel = (id: string, wx: number, wy: number, wz: number, offsetY: number) => {
      _labelProj.set(wx, wy + offsetY, wz).project(camera);
      const vis = visible && _labelProj.z >= -1 && _labelProj.z <= 1;
      _candidates.push({
        id,
        x: (_labelProj.x * 0.5 + 0.5) * size.width,
        y: (-_labelProj.y * 0.5 + 0.5) * size.height,
        visible: vis,
      });
    };

    if (sunBody) pushLabel(sunBody.id, 0, 0, 0, SUN_RADIUS + 0.85);

    for (let i = 0; i < orbitingBodies.length; i++) {
      const body = orbitingBodies[i];
      const grp = planetGroupRefs.current[body.id];
      if (!grp) continue;
      grp.updateMatrixWorld();
      grp.getWorldPosition(_labelWorld);
      pushLabel(
        body.id,
        _labelWorld.x,
        _labelWorld.y,
        _labelWorld.z,
        -(body.visual.mapScale + 0.56)
      );
    }

    if (moonBody && moonGroupRef.current && earthBody) {
      moonGroupRef.current.getWorldPosition(_labelWorld);
      pushLabel(moonBody.id, _labelWorld.x, _labelWorld.y, _labelWorld.z, 0.52);
    }

    resolveAndApplyLabels(size.width, size.height);
  });

  return (
    <group name="solar-map-scene" visible={visible}>
      {/* Wide warm central Sunlight reaching out to Uranus & Neptune */}
      <pointLight position={[0, 0, 0]} intensity={visible ? 42 : 0} distance={70} decay={0.85} color="#FFF0CC" />
      <directionalLight position={[6, 8, 12]} intensity={visible ? 0.92 : 0} color="#D8E8FF" />
      <ambientLight intensity={visible ? 0.42 : 0} color="#90AAE8" />
      <hemisphereLight args={['#7596DB', '#161E42', visible ? 0.30 : 0]} />

      {visible && (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableRotate
          minAzimuthAngle={-Infinity}
          maxAzimuthAngle={Infinity}
          minPolarAngle={0.14}
          maxPolarAngle={Math.PI - 0.14}
          enableZoom
          minDistance={4.5}
          maxDistance={38}
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
          rotateSpeed={0.78}
          onStart={() => {
            solarMapCameraResetRef.requested = false;
            setHoveredId(null);
            mapLabelHoveredId.current = null;
            markMapRotated();
          }}
        />
      )}

      {/* Orbit rings for all 8 planets */}
      {orbitingBodies.map((body) => (
        <OrbitRing
          key={`ring-${body.id}`}
          radius={body.orbit.mapRadius}
          width={body.id === 'earth-iss' ? 0.042 : 0.032}
          active={hoveredId === body.id}
          color={body.visual.primaryColorHex}
          activeColor="#7CF2FF"
          opacity={body.id === 'earth-iss' ? 0.5 : 0.3}
        />
      ))}

      {/* Instanced asteroid belt between Mars and Jupiter */}
      <AsteroidBelt paused={paused} />

      {/* Sun at true center */}
      {sunBody && (
        <group position={ORIGIN_SUN_POS}>
          <PlanetHitTarget
            body={sunBody}
            radius={SUN_RADIUS}
            isHovered={hoveredId === sunBody.id}
            paused={paused}
            onHover={setHoveredId}
            onSelect={openObject}
            pointerDownRef={pointerDownRef}
          />
        </group>
      )}

      {/* All 8 orbiting planets (+ Moon on tilted plane around Earth) */}
      {orbitingBodies.map((body) => {
        const initRad = THREE.MathUtils.degToRad(body.orbit.initialAngleDeg);
        const r = body.id === 'earth-iss' ? EARTH_ORBIT_R : body.orbit.mapRadius;
        return (
          <group
            key={body.id}
            ref={(el) => {
              planetGroupRefs.current[body.id] = el;
            }}
            position={[Math.cos(initRad) * r, 0, Math.sin(initRad) * r]}
          >
            <PlanetHitTarget
              body={body}
              radius={body.visual.mapScale}
              isHovered={hoveredId === body.id}
              paused={paused}
              onHover={setHoveredId}
              onSelect={openObject}
              pointerDownRef={pointerDownRef}
              sunWorldPos={ORIGIN_SUN_POS}
            />

            {body.id === 'earth-iss' && (
              <group rotation={[MOON_TILT_RAD, 0, MOON_TILT_RAD * 0.4]}>
                <OrbitRing
                  radius={MOON_ORBIT_R}
                  width={0.022}
                  active={hoveredId === 'moon'}
                  color="#9EB5DA"
                  activeColor="#E0EEFF"
                  opacity={0.4}
                />
                {moonBody && (
                  <group
                    ref={moonGroupRef}
                    position={[Math.cos(0.25) * MOON_ORBIT_R, 0, Math.sin(0.25) * MOON_ORBIT_R]}
                  >
                    <PlanetHitTarget
                      body={moonBody}
                      radius={moonBody.visual.mapScale}
                      isHovered={hoveredId === moonBody.id}
                      paused={paused}
                      onHover={setHoveredId}
                      onSelect={openObject}
                      pointerDownRef={pointerDownRef}
                      sunWorldPos={ORIGIN_SUN_POS}
                    />
                  </group>
                )}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}
