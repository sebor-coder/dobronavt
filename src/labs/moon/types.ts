import type {
  CraterAngleDeg,
  CraterImpactResult,
  CraterSizeTier,
  CraterSpeedTier,
} from '@/engine/sim/craterSim';

export type MoonLabMode = 'drop' | 'crater';
export type MoonDropGravity = 'earth' | 'moon';

export interface MoonCraterRecord {
  x: number;
  z: number;
  radius: number;
  depth: number;
  hasPeak: boolean;
  isOblique: boolean;
  angleRad: number;
}

export interface MoonLabState {
  mode: MoonLabMode;
  dropGravity: MoonDropGravity;
  dropNonce: number;
  dropRunning: boolean;
  dropDone: boolean;
  jumpNonce: number;
  jumpRunning: boolean;
  triedDropMode: boolean;
  triedEarthDrop: boolean;
  triedMoonDrop: boolean;
  craterSize: CraterSizeTier;
  craterSpeed: CraterSpeedTier;
  craterAngle: CraterAngleDeg;
  targetX: number;
  targetZ: number;
  probeNonce: number;
  probeRunning: boolean;
  resetNonce: number;
  craterCount: number;
  triedCraterMode: boolean;
  triedOblique: boolean;
  lastCrater: CraterImpactResult | null;
  lastDiameterKm: number | null;
  lastRoundnessPct: number | null;
  pendingOutcomeNonce: number;
  handledOutcomeNonce: number;
}

export const DEFAULT_MOON_STATE: MoonLabState = {
  mode: 'drop',
  dropGravity: 'earth',
  dropNonce: 0,
  dropRunning: false,
  dropDone: false,
  jumpNonce: 0,
  jumpRunning: false,
  triedDropMode: false,
  triedEarthDrop: false,
  triedMoonDrop: false,
  craterSize: 2,
  craterSpeed: 2,
  craterAngle: 90,
  targetX: 0,
  targetZ: 0,
  probeNonce: 0,
  probeRunning: false,
  resetNonce: 0,
  craterCount: 0,
  triedCraterMode: false,
  triedOblique: false,
  lastCrater: null,
  lastDiameterKm: null,
  lastRoundnessPct: null,
  pendingOutcomeNonce: 0,
  handledOutcomeNonce: 0,
};

export const CRATER_SIZE_LABELS: Record<CraterSizeTier, string> = {
  1: 'Малый',
  2: 'Средний',
  3: 'Большой',
};

export const CRATER_SPEED_LABELS: Record<CraterSpeedTier, string> = {
  1: 'Низкая',
  2: 'Средняя',
  3: 'Высокая',
};

export function craterMetersToDisplayKm(diameterM: number): number {
  // Scale educational crater probe to planetary meteorite crater (~5 - 40 km)
  // so central peak formation (>= 20 km) matches real lunar geology!
  return Number(Math.max(4, Math.min(44, diameterM / 10)).toFixed(1));
}

export function readMoonState(raw: Record<string, unknown>): MoonLabState {
  const mode: MoonLabMode = raw.mode === 'crater' ? 'crater' : 'drop';
  const dropGravity: MoonDropGravity = raw.dropGravity === 'moon' ? 'moon' : 'earth';
  const craterSize: CraterSizeTier =
    raw.craterSize === 1 || raw.craterSize === 3 ? raw.craterSize : 2;
  const craterSpeed: CraterSpeedTier =
    raw.craterSpeed === 1 || raw.craterSpeed === 3 ? raw.craterSpeed : 2;
  const craterAngle: CraterAngleDeg = raw.craterAngle === 35 ? 35 : 90;

  return {
    mode,
    dropGravity,
    dropNonce: typeof raw.dropNonce === 'number' ? raw.dropNonce : 0,
    dropRunning: Boolean(raw.dropRunning),
    dropDone: Boolean(raw.dropDone),
    jumpNonce: typeof raw.jumpNonce === 'number' ? raw.jumpNonce : 0,
    jumpRunning: Boolean(raw.jumpRunning),
    triedDropMode: Boolean(raw.triedDropMode),
    triedEarthDrop: Boolean(raw.triedEarthDrop),
    triedMoonDrop: Boolean(raw.triedMoonDrop),
    craterSize,
    craterSpeed,
    craterAngle,
    targetX: typeof raw.targetX === 'number' ? Math.max(-2.6, Math.min(2.6, raw.targetX)) : 0,
    targetZ: typeof raw.targetZ === 'number' ? Math.max(-2.6, Math.min(2.6, raw.targetZ)) : 0,
    probeNonce: typeof raw.probeNonce === 'number' ? raw.probeNonce : 0,
    probeRunning: Boolean(raw.probeRunning),
    resetNonce: typeof raw.resetNonce === 'number' ? raw.resetNonce : 0,
    craterCount: typeof raw.craterCount === 'number' ? raw.craterCount : 0,
    triedCraterMode: Boolean(raw.triedCraterMode),
    triedOblique: Boolean(raw.triedOblique),
    lastCrater: (raw.lastCrater as CraterImpactResult | null) ?? null,
    lastDiameterKm: typeof raw.lastDiameterKm === 'number' ? raw.lastDiameterKm : null,
    lastRoundnessPct: typeof raw.lastRoundnessPct === 'number' ? raw.lastRoundnessPct : null,
    pendingOutcomeNonce: typeof raw.pendingOutcomeNonce === 'number' ? raw.pendingOutcomeNonce : 0,
    handledOutcomeNonce: typeof raw.handledOutcomeNonce === 'number' ? raw.handledOutcomeNonce : 0,
  };
}
