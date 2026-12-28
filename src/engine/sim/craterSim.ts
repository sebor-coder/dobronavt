export const EARTH_GRAVITY = 9.81; // m/s²
export const MOON_GRAVITY = 1.62; // m/s²
export const MARS_GRAVITY = 3.72; // m/s²

export type CraterSizeTier = 1 | 2 | 3;
export type CraterSpeedTier = 1 | 2 | 3;
export type CraterAngleDeg = 90 | 35;

export interface DropTestResult {
  distanceM: number;
  moonVacuumSec: number;
  earthHammerSec: number;
  earthFeatherSec: number;
}

export interface JumpComparisonResult {
  earthMeters: number;
  moonMeters: number;
  marsMeters: number;
  moonMultiplier: number;
  marsMultiplier: number;
}

export interface CraterImpactInput {
  size: CraterSizeTier;
  speed: CraterSpeedTier;
  angleDeg: CraterAngleDeg;
}

export interface CraterImpactResult {
  diameterM: number;
  depthM: number;
  ejectaRadiusM: number;
  hasCentralPeak: boolean;
  /** 0.88–0.96 even on oblique 35° cosmic impacts because shockwave expands symmetrically */
  roundness: number;
  isOblique: boolean;
  energyLabel: string;
}

/**
 * Feather & hammer drop comparison (Earth air vs Moon vacuum).
 */
export function computeDropTimes(distanceM = 1.8): DropTestResult {
  const d = Math.max(0.5, distanceM);
  const moonVacuumSec = Math.sqrt((2 * d) / MOON_GRAVITY);
  const earthHammerSec = Math.sqrt((2 * d) / EARTH_GRAVITY);
  // Air drag dramatically slows a light feather on Earth
  const earthFeatherSec = earthHammerSec * 3.15;

  return {
    distanceM: d,
    moonVacuumSec: Number(moonVacuumSec.toFixed(2)),
    earthHammerSec: Number(earthHammerSec.toFixed(2)),
    earthFeatherSec: Number(earthFeatherSec.toFixed(2)),
  };
}

/**
 * Simple educational jump height comparison across Earth, Moon, and Mars.
 */
export function computeJumpHeights(earthJumpCm = 40): JumpComparisonResult {
  const earthMeters = Math.max(0.1, earthJumpCm / 100);
  const moonMultiplier = Number((EARTH_GRAVITY / MOON_GRAVITY).toFixed(1));
  const marsMultiplier = Number((EARTH_GRAVITY / MARS_GRAVITY).toFixed(1));

  return {
    earthMeters: Number(earthMeters.toFixed(2)),
    moonMeters: Number((earthMeters * (EARTH_GRAVITY / MOON_GRAVITY)).toFixed(2)),
    marsMeters: Number((earthMeters * (EARTH_GRAVITY / MARS_GRAVITY)).toFixed(2)),
    moonMultiplier,
    marsMultiplier,
  };
}

/**
 * Scientific crater scaling model for the Moon mini-lab.
 * Emphasizes the key surprise for 7-year-olds: oblique impacts (35°)
 * still form nearly circular craters (roundness 0.88–0.96)!
 */
export function computeCraterImpact(input: CraterImpactInput): CraterImpactResult {
  const sizeMult = input.size === 1 ? 0.65 : input.size === 2 ? 1.0 : 1.55;
  const speedMult = input.speed === 1 ? 0.72 : input.speed === 2 ? 1.08 : 1.52;
  const isOblique = input.angleDeg === 35;
  const angleEfficiency = isOblique ? 0.91 : 1.0;

  const diameterM = Math.round(140 * Math.pow(sizeMult, 1.25) * Math.pow(speedMult, 1.15) * angleEfficiency);
  const depthM = Math.round(diameterM * (0.19 - (input.size === 3 ? 0.03 : 0)));
  const ejectaRadiusM = Math.round(diameterM * (isOblique ? 1.72 : 1.62));
  const hasCentralPeak = diameterM >= 200; // >= 20 km on displayed lunar scale (geologically accurate!)

  // Oblique cosmic impact behaves like a rapid explosion — stays almost circular!
  const roundness = isOblique
    ? Number((0.89 + (input.speed - 1) * 0.032).toFixed(2)) // 0.89..0.95
    : 0.99;

  const energyScore = input.size * input.speed;
  const energyLabel =
    energyScore <= 2 ? 'Мягкий удар' : energyScore <= 5 ? 'Сильный удар' : 'Мощный удар!';

  return {
    diameterM,
    depthM,
    ejectaRadiusM,
    hasCentralPeak,
    roundness,
    isOblique,
    energyLabel,
  };
}
