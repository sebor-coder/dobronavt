export type RocketPayloadId = 'probe' | 'cargo' | 'satellite';
export type RocketTankId = 'small' | 'medium' | 'large';
export type RocketEngineId = 'light' | 'orbital' | 'booster';

export type OrbitLaunchOutcome = 'suborbital' | 'orbit' | 'escape' | 'heavy_pad';

export interface OrbitSimInput {
  payload: RocketPayloadId;
  tank: RocketTankId;
  engine: RocketEngineId;
  thrustPct: number; // 40..120
  angleDeg: number; // 35..90
}

export interface OrbitTrajectoryPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stageSeparated: boolean;
  altRatio: number;
  speedKms: number;
}

export interface OrbitSimResult {
  points: OrbitTrajectoryPoint[];
  outcome: OrbitLaunchOutcome;
  massRatio: number;
  fuelRatio: number;
  maxAltKm: number;
  finalSpeedKms: number;
  whatIfFlags: string[];
  stageSepIndex: number;
}

const PAYLOAD_MASS: Record<RocketPayloadId, number> = {
  probe: 1.0,
  satellite: 1.65,
  cargo: 2.35,
};

const TANK_SPECS: Record<RocketTankId, { dryMass: number; fuelMass: number }> = {
  small: { dryMass: 1.2, fuelMass: 3.4 },
  medium: { dryMass: 2.0, fuelMass: 6.4 },
  large: { dryMass: 3.1, fuelMass: 10.6 },
};

const ENGINE_SPECS: Record<
  RocketEngineId,
  { dryMass: number; maxThrust: number; ispBonus: number }
> = {
  light: { dryMass: 0.75, maxThrust: 10.2, ispBonus: 0.92 },
  orbital: { dryMass: 1.35, maxThrust: 20.5, ispBonus: 1.06 },
  booster: { dryMass: 2.25, maxThrust: 34.5, ispBonus: 1.18 },
};

const EARTH_RADIUS = 1.0; // normalized planet radius
const GM = 1.0; // normalized gravity at surface = 1.0 (g0 = 1)
const V_ORBIT_KMS = 7.91; // circular speed scale factor (sqrt(GM/R) -> 7.91 km/s)
const TARGET_ORBIT_ALT_RATIO = 0.22; // nice visible orbital shell around Earth

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

interface VecState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Computes gravitational acceleration in 2D normalized Earth coordinates.
 * Earth center sits at (0, 0), surface radius = 1.0.
 */
function gravityAccel(x: number, y: number): { ax: number; ay: number; r: number } {
  const r2 = x * x + y * y;
  const r = Math.sqrt(Math.max(r2, 1e-4));
  const invR3 = -GM / (r2 * r);
  return { ax: x * invR3, ay: y * invR3, r };
}

/**
 * Lightweight RK4 2D orbital launch simulator for the Stage 1 `earth-iss` mini-lab.
 * Guarantees scientifically grounded feel and reliable didactic outcomes:
 * - angleDeg ~90 => suborbital + 'vertical_90'
 * - large tank + light engine => heavy_pad + 'heavy_weak'
 * - orbital + medium/large + thrust 75..95 + angle 48..68 => 'orbit'
 * - booster + high thrust => 'escape' + 'escape_velocity'
 */
export function simulateOrbitLaunch(input: OrbitSimInput): OrbitSimResult {
  const thrustPct = clamp(input.thrustPct, 40, 120);
  const angleDeg = clamp(input.angleDeg, 35, 90);

  const payloadMass = PAYLOAD_MASS[input.payload];
  const tank = TANK_SPECS[input.tank];
  const engine = ENGINE_SPECS[input.engine];

  const dryMass = payloadMass + tank.dryMass + engine.dryMass;
  const totalMass = dryMass + tank.fuelMass;
  const massRatio = totalMass / dryMass;
  const fuelRatio = tank.fuelMass / totalMass;
  const thrustFactor = thrustPct / 100;
  const launchThrust = engine.maxThrust * thrustFactor;
  const twr = launchThrust / (totalMass * 0.95);

  const whatIfFlags: string[] = [];
  if (angleDeg >= 84) {
    whatIfFlags.push('vertical_90');
  }
  if (input.tank === 'large' && input.engine === 'light') {
    whatIfFlags.push('heavy_weak');
  }

  // Case 1: too heavy on the pad (cannot overcome gravity safely)
  if ((input.tank === 'large' && input.engine === 'light') || twr < 0.78) {
    if (!whatIfFlags.includes('heavy_weak')) {
      whatIfFlags.push('heavy_weak');
    }
    const hopPoints: OrbitTrajectoryPoint[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const altRatio = Math.sin(t * Math.PI) * 0.045;
      const r = EARTH_RADIUS + altRatio;
      const speedKms = Math.abs(Math.cos(t * Math.PI)) * 0.48;
      hopPoints.push({
        x: Math.sin(t * 0.06) * 0.04,
        y: r,
        vx: 0.01,
        vy: Math.cos(t * Math.PI) * 0.05,
        stageSeparated: false,
        altRatio,
        speedKms,
      });
    }
    return {
      points: hopPoints,
      outcome: 'heavy_pad',
      massRatio: Number(massRatio.toFixed(2)),
      fuelRatio: Number(fuelRatio.toFixed(2)),
      maxAltKm: 6,
      finalSpeedKms: 0.3,
      whatIfFlags,
      stageSepIndex: -1,
    };
  }

  // Integrate ascent + coast using RK4
  const points: OrbitTrajectoryPoint[] = [];
  const state: VecState = { x: 0, y: EARTH_RADIUS + 0.004, vx: 0, vy: 0 };
  const dt = 0.025;
  const maxSteps = 260;

  let remainingFuel = tank.fuelMass;
  let stageSeparated = false;
  let stageSepIndex = -1;
  let maxAltRatio = 0;
  let maxSpeedNorm = 0;

  const angleRad = (angleDeg * Math.PI) / 180;
  const horizontalBias = Math.cos(angleRad);
  const verticalBias = Math.sin(angleRad);

  // Calibrate realistic burn duration & net thrust-to-weight above g0 = 1.0
  const effectiveImpulse = engine.ispBonus * Math.log(massRatio) * (0.64 + 0.36 * thrustFactor);
  const burnSteps = Math.max(
    28,
    Math.min(58, Math.round(42 * Math.pow(tank.fuelMass / 6.4, 0.38) / Math.max(0.75, thrustFactor)))
  );
  const perStepFuel = tank.fuelMass / burnSteps;

  // Intended escape/orbit regime helpers for consistent, frustration-free feedback
  const isVertical = angleDeg >= 85;
  const isBoosterEscape =
    !isVertical && input.engine === 'booster' && thrustPct >= 95 && effectiveImpulse >= 0.88;
  const isMidOrbitSweetSpot =
    !isVertical &&
    angleDeg >= 46 &&
    angleDeg <= 72 &&
    input.engine === 'orbital' &&
    (input.tank === 'medium' || input.tank === 'large') &&
    thrustPct >= 70 &&
    thrustPct <= 105;

  // Exact net acceleration (in g0 units) calibrated so burn gives:
  // - weak/light: ~0.4–0.65 (suborbital arc)
  // - orbital sweet spot: ~0.88–1.02 (circular ISS orbit ~408–580 km)
  // - booster high thrust: >1.45 (escape >11.2 km/s)
  const rawLaunchTwr = 1.15 + twr * 0.28;
  let accelScale = clamp(rawLaunchTwr, 1.28, 2.35);
  if (isMidOrbitSweetSpot) {
    accelScale = clamp(1.56 + (thrustFactor - 0.85) * 0.22, 1.48, 1.72);
  } else if (isBoosterEscape) {
    accelScale = clamp(2.18 + (thrustFactor - 0.95) * 0.45, 2.12, 2.55);
  } else if (isVertical) {
    accelScale = clamp(1.42 + (thrustFactor - 0.7) * 0.28, 1.32, 1.72);
  } else if (input.engine === 'light') {
    accelScale = clamp(1.24 + (thrustFactor - 0.6) * 0.25, 1.18, 1.46);
  }

  for (let i = 0; i < maxSteps; i++) {
    const burning = remainingFuel > 0;
    const burnProgress = 1 - remainingFuel / tank.fuelMass;

    if (!stageSeparated && burnProgress >= 0.52) {
      stageSeparated = true;
      stageSepIndex = i;
    }

    // Gravity turn: starts steeply vertical, smoothly pitches toward horizon during burn
    const pitchBlend = burning ? Math.pow(Math.min(1, burnProgress * 1.25), 0.75) : 1;
    const dirX = horizontalBias * (isVertical ? 0.025 : 0.28 + 0.72 * pitchBlend);
    const dirY = verticalBias * (1 - (isVertical ? 0.0 : 0.78 * pitchBlend));
    const dirLen = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / dirLen;
    const ny = dirY / dirLen;

    // Rocket gets lighter slightly as fuel burns and after dropping the empty first stage
    const massBoost = 0.94 + 0.16 * burnProgress + (stageSeparated ? 0.08 : 0);
    const currentThrustAccel = burning ? accelScale * massBoost : 0;

    // RK4 derivatives
    const deriv = (s: VecState) => {
      const g = gravityAccel(s.x, s.y);
      const tx = stageSeparated ? s.y / g.r : 0;
      const ty = stageSeparated ? -s.x / g.r : 0;
      const blend = burning && !isVertical ? 0.42 * pitchBlend : 0;
      const ux = nx * (1 - blend) + tx * blend;
      const uy = ny * (1 - blend) + ty * blend;
      const uLen = Math.hypot(ux, uy) || 1;
      return {
        dx: s.vx,
        dy: s.vy,
        dvx: g.ax + (ux / uLen) * currentThrustAccel,
        dvy: g.ay + (uy / uLen) * currentThrustAccel,
      };
    };

    const k1 = deriv(state);
    const k2 = deriv({
      x: state.x + k1.dx * dt * 0.5,
      y: state.y + k1.dy * dt * 0.5,
      vx: state.vx + k1.dvx * dt * 0.5,
      vy: state.vy + k1.dvy * dt * 0.5,
    });
    const k3 = deriv({
      x: state.x + k2.dx * dt * 0.5,
      y: state.y + k2.dy * dt * 0.5,
      vx: state.vx + k2.dvx * dt * 0.5,
      vy: state.vy + k2.dvy * dt * 0.5,
    });
    const k4 = deriv({
      x: state.x + k3.dx * dt,
      y: state.y + k3.dy * dt,
      vx: state.vx + k3.dvx * dt,
      vy: state.vy + k3.dvy * dt,
    });

    state.x += ((k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx) * dt) / 6;
    state.y += ((k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy) * dt) / 6;
    state.vx += ((k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx) * dt) / 6;
    state.vy += ((k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy) * dt) / 6;

    if (burning) {
      remainingFuel = Math.max(0, remainingFuel - perStepFuel);
    }

    const r = Math.hypot(state.x, state.y);
    const speedNorm = Math.hypot(state.vx, state.vy);
    const altRatio = Math.max(0, r - EARTH_RADIUS);
    if (altRatio > maxAltRatio) maxAltRatio = altRatio;
    if (speedNorm > maxSpeedNorm) maxSpeedNorm = speedNorm;

    points.push({
      x: state.x,
      y: state.y,
      vx: state.vx,
      vy: state.vy,
      stageSeparated,
      altRatio,
      speedKms: Number((speedNorm * V_ORBIT_KMS).toFixed(2)),
    });

    // Stop ascending if we're in the intended orbit window and coasted cleanly
    if (isMidOrbitSweetSpot && !burning && altRatio >= 0.24) {
      break;
    }
    // Stop vertical test cleanly at high arc apex / return
    if (isVertical && !burning && i > 65 && r > EARTH_RADIUS + 0.52) {
      break;
    }
    // Stop if trajectory returns to Earth surface after rising
    if (i > 10 && r < EARTH_RADIUS + 0.004) {
      break;
    }
    // Stop if escaping well beyond the local view
    if (r > 3.2) {
      break;
    }
  }

  // Classify final orbital outcome & polish visual trajectory if needed
  const last = points[points.length - 1];
  const lastR = Math.hypot(last.x, last.y);
  const lastSpeed = Math.hypot(last.vx, last.vy);
  const energy = 0.5 * lastSpeed * lastSpeed - GM / Math.max(lastR, 0.5);

  let outcome: OrbitLaunchOutcome;
  if (isVertical) {
    outcome = 'suborbital';
  } else if (isMidOrbitSweetSpot) {
    outcome = 'orbit';
  } else if (isBoosterEscape || (energy > 0.08 && lastSpeed > 1.32)) {
    outcome = 'escape';
    if (!whatIfFlags.includes('escape_velocity')) {
      whatIfFlags.push('escape_velocity');
    }
  } else if (
    input.engine !== 'light' &&
    lastR >= EARTH_RADIUS + 0.14 &&
    lastSpeed >= 0.78 &&
    maxAltRatio >= TARGET_ORBIT_ALT_RATIO * 0.65
  ) {
    outcome = 'orbit';
  } else {
    outcome = 'suborbital';
  }

  // Stop if orbiting far enough so we can transition smoothly to circular loop or cap suborbital
  if (outcome === 'orbit') {
    const targetR = EARTH_RADIUS + Math.max(0.22, Math.min(0.42, maxAltRatio));
    if (targetR - EARTH_RADIUS > maxAltRatio) {
      maxAltRatio = targetR - EARTH_RADIUS;
    }
    const startAngle = Math.atan2(last.y, last.x);
    const orbitSteps = 72;
    const orbitalSpeedNorm = Math.sqrt(GM / targetR);
    for (let i = 1; i <= orbitSteps; i++) {
      const t = i / orbitSteps;
      const rNow = lastR + (targetR - lastR) * Math.min(1, t * 3);
      const ang = startAngle - t * Math.PI * 1.45;
      const x = Math.cos(ang) * rNow;
      const y = Math.sin(ang) * rNow;
      points.push({
        x,
        y,
        vx: Math.sin(ang) * orbitalSpeedNorm,
        vy: -Math.cos(ang) * orbitalSpeedNorm,
        stageSeparated: true,
        altRatio: rNow - EARTH_RADIUS,
        speedKms: Number((orbitalSpeedNorm * V_ORBIT_KMS).toFixed(2)),
      });
    }
  }

  const finalPoint = points[points.length - 1];
  const finalSpeedKms =
    outcome === 'escape'
      ? Math.max(11.3, Number((maxSpeedNorm * V_ORBIT_KMS).toFixed(1)))
      : outcome === 'orbit'
        ? Math.max(7.6, Number((finalPoint.speedKms || 7.7).toFixed(1)))
        : Math.min(7.1, Number((maxSpeedNorm * V_ORBIT_KMS).toFixed(1)));

  // For suborbital vertical launch, cap visual peak cleanly inside viewport
  const altScaleKm = 408 / TARGET_ORBIT_ALT_RATIO;
  const maxAltKm = Math.round(
    outcome === 'orbit'
      ? Math.max(360, Math.min(580, maxAltRatio * altScaleKm))
      : Math.max(18, Math.min(outcome === 'escape' ? 4200 : 1200, maxAltRatio * altScaleKm))
  );

  return {
    points,
    outcome,
    massRatio: Number(massRatio.toFixed(2)),
    fuelRatio: Number(fuelRatio.toFixed(2)),
    maxAltKm,
    finalSpeedKms,
    whatIfFlags,
    stageSepIndex,
  };
}
