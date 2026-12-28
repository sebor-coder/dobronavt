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

/**
 * Shared store-free reset request ref so external HUD "⌖ Центр" button
 * smoothly flies OrbitControls back to the hero Solar Map framing inside useFrame.
 */
export const solarMapCameraResetRef = { requested: false };

export function resetSolarMapCamera(): void {
  solarMapCameraResetRef.requested = true;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 4.8, 11.4);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);
const ORIGIN_SUN_POS: [number, number, number] = [0, 0, 0];

const EARTH_ORBIT_R = 3.8;
const EARTH_START_ANGLE = Math.atan2(2.0, 3.2);
const EARTH_ORBIT_SPEED = 0.042;
const EARTH_RADIUS = 0.64;

const MOON_ORBIT_R = 1.12;
const MOON_TILT_RAD = THREE.MathUtils.degToRad(6);
const MOON_START_ANGLE = 0.24;
const MOON_ORBIT_SPEED = 0.18;
const MOON_RADIUS = 0.30;

const MARS_ORBIT_R = 6.2;
const MARS_START_ANGLE = Math.atan2(-3.5, -5.1);
const MARS_ORBIT_SPEED = 0.024;
const MARS_RADIUS = 0.56;

const SUN_RADIUS = 1.25;
const DRAG_CLICK_THRESHOLD_PX = 8;

// Module-level scratch vectors to guarantee zero allocations inside useFrame
const _labelWorld = new THREE.Vector3();
const _labelProj = new THREE.Vector3();

function projectLabelToDom(
  id: string,
  worldPos: THREE.Vector3,
  offsetY: number,
  camera: THREE.Camera,
  width: number,
  height: number,
  visible: boolean
): void {
  const el = mapLabelDomRefs[id];
  if (!el) return;

  _labelProj.set(worldPos.x, worldPos.y + offsetY, worldPos.z).project(camera);
  const inFront = visible && _labelProj.z >= -1 && _labelProj.z <= 1;

  if (!inFront) {
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    return;
  }

  const rawX = (_labelProj.x * 0.5 + 0.5) * width;
  const rawY = (-_labelProj.y * 0.5 + 0.5) * height;
  const px = Math.min(Math.max(rawX, 82), Math.max(82, width - 82));
  const py = Math.min(Math.max(rawY, 132), Math.max(132, height - 136));

  el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
  el.style.opacity = '1';
  el.style.pointerEvents = 'auto';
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

interface OrbitRingProps {
  radius: number;
  width?: number;
  active: boolean;
  color?: string;
  activeColor?: string;
  opacity?: number;
}

function OrbitRing({
  radius,
  width = 0.032,
  active,
  color = '#4D6DA6',
  activeColor = '#5CE0FF',
  opacity = 0.44,
}: OrbitRingProps) {
  const ribbonGeo = useMemo(
    () => buildRingRibbonGeometry(radius, active ? width * 1.45 : width),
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
        opacity={active ? 0.88 : opacity}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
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

  const hitRadius = radius * 1.55;
  const hitGeo = useMemo(() => new THREE.SphereGeometry(hitRadius, 16, 12), [hitRadius]);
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
    const targetScale = active ? 1.07 : 1.0;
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
    if (Math.hypot(dx, dy) > DRAG_CLICK_THRESHOLD_PX) {
      return;
    }
    onSelect(body.id);
  };

  return (
    <group ref={scaleGroupRef}>
      <PlanetRenderer body={body} radius={radius} paused={paused} sunWorldPos={sunWorldPos} />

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
    </group>
  );
}

export interface SolarMapSceneProps {
  paused?: boolean;
  /** When false, hides the 3D group cleanly without recreating planet meshes/textures. */
  visible?: boolean;
}

/**
 * True free 360° 3D Solar System map with OrbitControls, real central Sun lighting,
 * Earth with ISS & orbiting tilted Moon, Mars on its outer ring, smooth HUD reset,
 * and zero-portal 2D label projection into MapHud.
 */
export function SolarMapScene({ paused = false, visible = true }: SolarMapSceneProps) {
  const { camera, gl, size } = useThree();
  const openObject = useAppStore((s) => s.openObject);
  const markMapRotated = useAppStore((s) => s.markMapRotated);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef({ x: 0, y: 0 });

  const earthGroupRef = useRef<THREE.Group | null>(null);
  const moonGroupRef = useRef<THREE.Group | null>(null);
  const marsGroupRef = useRef<THREE.Group | null>(null);
  const extraGroupRefs = useRef<Record<string, THREE.Group | null>>({});

  const earthAngleRef = useRef(EARTH_START_ANGLE);
  const moonAngleRef = useRef(MOON_START_ANGLE);
  const marsAngleRef = useRef(MARS_START_ANGLE);

  const sunBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'sun'), []);
  const earthBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'earth-iss'), []);
  const moonBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'moon'), []);
  const marsBody = useMemo(() => CELESTIAL_BODIES.find((b) => b.id === 'mars'), []);

  // Any future Stage 2+ solar bodies added declaratively to CELESTIAL_BODIES
  const extraBodies = useMemo(
    () =>
      CELESTIAL_BODIES.filter(
        (b) =>
          b.mapZone === 'solar_system' &&
          b.id !== 'sun' &&
          b.id !== 'earth-iss' &&
          b.id !== 'moon' &&
          b.id !== 'mars'
      ),
    []
  );

  // Reset camera & hover when returning to Solar Map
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

  // Track pointer start so dragging to orbit 360° never triggers accidental planet clicks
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

  // Peaceful orbital drift + smooth camera reset inside useFrame (zero setState, zero allocations)
  useFrame((_, delta) => {
    if (paused || !visible) return;
    const dt = Math.min(delta, 0.05);

    earthAngleRef.current += dt * EARTH_ORBIT_SPEED;
    moonAngleRef.current += dt * MOON_ORBIT_SPEED;
    marsAngleRef.current += dt * MARS_ORBIT_SPEED;

    if (earthGroupRef.current) {
      earthGroupRef.current.position.set(
        Math.cos(earthAngleRef.current) * EARTH_ORBIT_R,
        0,
        Math.sin(earthAngleRef.current) * EARTH_ORBIT_R
      );
    }

    if (moonGroupRef.current) {
      moonGroupRef.current.position.set(
        Math.cos(moonAngleRef.current) * MOON_ORBIT_R,
        0,
        Math.sin(moonAngleRef.current) * MOON_ORBIT_R
      );
    }

    if (marsGroupRef.current) {
      marsGroupRef.current.position.set(
        Math.cos(marsAngleRef.current) * MARS_ORBIT_R,
        0,
        Math.sin(marsAngleRef.current) * MARS_ORBIT_R
      );
    }

    if (solarMapCameraResetRef.requested && controlsRef.current) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(DEFAULT_CAM_POS, alpha);
      controlsRef.current.target.lerp(DEFAULT_CAM_TARGET, alpha);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(DEFAULT_CAM_POS) < 0.025 &&
        controlsRef.current.target.distanceTo(DEFAULT_CAM_TARGET) < 0.025
      ) {
        camera.position.copy(DEFAULT_CAM_POS);
        controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
        controlsRef.current.update();
        solarMapCameraResetRef.requested = false;
      }
    }

    // Update world matrices once so projected 2D labels never lag behind orbiting bodies
    if (sunBody) {
      _labelWorld.set(0, 0, 0);
      projectLabelToDom(sunBody.id, _labelWorld, SUN_RADIUS + 0.68, camera, size.width, size.height, visible);
    }

    if (earthGroupRef.current) {
      earthGroupRef.current.updateMatrixWorld();
      if (earthBody) {
        earthGroupRef.current.getWorldPosition(_labelWorld);
        projectLabelToDom(
          earthBody.id,
          _labelWorld,
          -(EARTH_RADIUS + 0.48),
          camera,
          size.width,
          size.height,
          visible
        );
      }
      if (moonBody && moonGroupRef.current) {
        moonGroupRef.current.getWorldPosition(_labelWorld);
        projectLabelToDom(moonBody.id, _labelWorld, 0.56, camera, size.width, size.height, visible);
      }
    }

    if (marsBody && marsGroupRef.current) {
      marsGroupRef.current.updateMatrixWorld();
      marsGroupRef.current.getWorldPosition(_labelWorld);
      projectLabelToDom(
        marsBody.id,
        _labelWorld,
        -(MARS_RADIUS + 0.48),
        camera,
        size.width,
        size.height,
        visible
      );
    }

    for (let i = 0; i < extraBodies.length; i++) {
      const body = extraBodies[i];
      const grp = extraGroupRefs.current[body.id];
      if (!grp) continue;
      grp.getWorldPosition(_labelWorld);
      const r = Math.min(0.8, body.visual.mapScale);
      projectLabelToDom(body.id, _labelWorld, -(r + 0.48), camera, size.width, size.height, visible);
    }
  });

  return (
    <group name="solar-map-scene" visible={visible}>
      {/* Physically grounded central Sun light + gentle front cool fill so Earth continents pop */}
      <pointLight position={[0, 0, 0]} intensity={visible ? 22 : 0} distance={28} decay={1.4} color="#FFF0CC" />
      <directionalLight position={[4, 5, 10]} intensity={visible ? 0.78 : 0} color="#D8E8FF" />
      <ambientLight intensity={visible ? 0.30 : 0} color="#8BA6E6" />
      <hemisphereLight args={['#6889D4', '#161E42', visible ? 0.25 : 0]} />

      {/* Free 360° OrbitControls — active only while map is visible */}
      {visible && (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableRotate
          minAzimuthAngle={-Infinity}
          maxAzimuthAngle={Infinity}
          minPolarAngle={0.18}
          maxPolarAngle={Math.PI - 0.18}
          enableZoom
          minDistance={4.2}
          maxDistance={22}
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

      {/* Primary solar orbital rings */}
      <OrbitRing
        radius={EARTH_ORBIT_R}
        width={0.032}
        active={hoveredId === 'earth-iss'}
        color="#4B72B0"
        activeColor="#5CE0FF"
        opacity={0.46}
      />
      <OrbitRing
        radius={MARS_ORBIT_R}
        width={0.034}
        active={hoveredId === 'mars'}
        color="#7A5A6C"
        activeColor="#FFAA78"
        opacity={0.40}
      />

      {/* Sun at the true center [0, 0, 0] */}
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

      {/* Earth + ISS + tilted orbiting Moon */}
      {earthBody && (
        <group
          ref={earthGroupRef}
          position={[
            Math.cos(EARTH_START_ANGLE) * EARTH_ORBIT_R,
            0,
            Math.sin(EARTH_START_ANGLE) * EARTH_ORBIT_R,
          ]}
        >
          <PlanetHitTarget
            body={earthBody}
            radius={EARTH_RADIUS}
            isHovered={hoveredId === earthBody.id}
            paused={paused}
            onHover={setHoveredId}
            onSelect={openObject}
            pointerDownRef={pointerDownRef}
            sunWorldPos={ORIGIN_SUN_POS}
          />

          {/* Moon's 6°-tilted orbital plane traveling live with Earth */}
          <group rotation={[MOON_TILT_RAD, 0, MOON_TILT_RAD * 0.4]}>
            <OrbitRing
              radius={MOON_ORBIT_R}
              width={0.020}
              active={hoveredId === 'moon'}
              color="#8CA4CC"
              activeColor="#D4E4FF"
              opacity={0.38}
            />
            {moonBody && (
              <group
                ref={moonGroupRef}
                position={[
                  Math.cos(MOON_START_ANGLE) * MOON_ORBIT_R,
                  0,
                  Math.sin(MOON_START_ANGLE) * MOON_ORBIT_R,
                ]}
              >
                <PlanetHitTarget
                  body={moonBody}
                  radius={MOON_RADIUS}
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
        </group>
      )}

      {/* Mars orbiting on its outer ring */}
      {marsBody && (
        <group
          ref={marsGroupRef}
          position={[
            Math.cos(MARS_START_ANGLE) * MARS_ORBIT_R,
            0,
            Math.sin(MARS_START_ANGLE) * MARS_ORBIT_R,
          ]}
        >
          <PlanetHitTarget
            body={marsBody}
            radius={MARS_RADIUS}
            isHovered={hoveredId === marsBody.id}
            paused={paused}
            onHover={setHoveredId}
            onSelect={openObject}
            pointerDownRef={pointerDownRef}
            sunWorldPos={ORIGIN_SUN_POS}
          />
        </group>
      )}

      {/* Declarative fallback for future Stage 2+ planets */}
      {extraBodies.map((body) => {
        const rad = THREE.MathUtils.degToRad(body.orbit.initialAngleDeg);
        const r = Math.max(7.6, body.orbit.mapRadius);
        return (
          <group
            key={body.id}
            ref={(el) => {
              extraGroupRefs.current[body.id] = el;
            }}
            position={[Math.cos(rad) * r, 0, Math.sin(rad) * r]}
          >
            <PlanetHitTarget
              body={body}
              radius={Math.min(0.8, body.visual.mapScale)}
              isHovered={hoveredId === body.id}
              paused={paused}
              onHover={setHoveredId}
              onSelect={openObject}
              pointerDownRef={pointerDownRef}
              sunWorldPos={ORIGIN_SUN_POS}
            />
          </group>
        );
      })}
    </group>
  );
}
