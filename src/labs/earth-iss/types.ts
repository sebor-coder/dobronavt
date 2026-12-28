import type {
  OrbitLaunchOutcome,
  RocketEngineId,
  RocketPayloadId,
  RocketTankId,
} from '@/engine/sim/orbitSim';

export type EarthIssPhase = 'build' | 'countdown' | 'flying' | 'finished';

export interface EarthIssLabState {
  payload: RocketPayloadId;
  tank: RocketTankId;
  engine: RocketEngineId;
  thrustPct: number;
  angleDeg: number;
  speedMultiplier: 1 | 2;
  phase: EarthIssPhase;
  countdownVal: 3 | 2 | 1 | 0;
  launchNonce: number;
  lastOutcome: OrbitLaunchOutcome | null;
  lastMaxAltKm: number;
  lastSpeedKms: number;
  lastWhatIfFlags: string[];
  launchedConfigKeys: string[];
}

export const DEFAULT_EARTH_ISS_STATE: EarthIssLabState = {
  payload: 'probe',
  tank: 'medium',
  engine: 'orbital',
  thrustPct: 65,
  angleDeg: 75,
  speedMultiplier: 1,
  phase: 'build',
  countdownVal: 3,
  launchNonce: 0,
  lastOutcome: null,
  lastMaxAltKm: 0,
  lastSpeedKms: 0,
  lastWhatIfFlags: [],
  launchedConfigKeys: [],
};

export interface SelectorOption<T extends string> {
  id: T;
  label: string;
}

/**
 * Strictly unmanned payloads on the test rocket (child-psychologist rule, docs/08).
 */
export const PAYLOAD_OPTIONS: readonly SelectorOption<RocketPayloadId>[] = [
  { id: 'probe', label: 'Дрон «Проба-1»' },
  { id: 'cargo', label: 'Грузовик' },
  { id: 'satellite', label: 'Спутник' },
];

export const TANK_OPTIONS: readonly SelectorOption<RocketTankId>[] = [
  { id: 'small', label: 'Малый' },
  { id: 'medium', label: 'Средний' },
  { id: 'large', label: 'Большой' },
];

export const ENGINE_OPTIONS: readonly SelectorOption<RocketEngineId>[] = [
  { id: 'light', label: 'Лёгкий' },
  { id: 'orbital', label: 'Орбитальный' },
  { id: 'booster', label: 'Бустер' },
];

export function buildRocketConfigKey(s: Pick<EarthIssLabState, 'payload' | 'tank' | 'engine' | 'thrustPct' | 'angleDeg'>): string {
  const thrustBucket = Math.round(s.thrustPct / 10) * 10;
  const angleBucket = Math.round(s.angleDeg / 5) * 5;
  return `${s.payload}_${s.tank}_${s.engine}_t${thrustBucket}_a${angleBucket}`;
}

export function readEarthIssState(raw: Record<string, unknown>): EarthIssLabState {
  const payload = raw.payload === 'cargo' || raw.payload === 'satellite' ? raw.payload : 'probe';
  const tank = raw.tank === 'small' || raw.tank === 'large' ? raw.tank : 'medium';
  const engine = raw.engine === 'light' || raw.engine === 'booster' ? raw.engine : 'orbital';
  const thrustPct =
    typeof raw.thrustPct === 'number' && Number.isFinite(raw.thrustPct)
      ? Math.max(40, Math.min(120, Math.round(raw.thrustPct)))
      : DEFAULT_EARTH_ISS_STATE.thrustPct;
  const angleDeg =
    typeof raw.angleDeg === 'number' && Number.isFinite(raw.angleDeg)
      ? Math.max(35, Math.min(90, Math.round(raw.angleDeg)))
      : DEFAULT_EARTH_ISS_STATE.angleDeg;
  const speedMultiplier: 1 | 2 = raw.speedMultiplier === 2 ? 2 : 1;
  const phase: EarthIssPhase =
    raw.phase === 'countdown' || raw.phase === 'flying' || raw.phase === 'finished'
      ? raw.phase
      : 'build';
  const countdownVal: 3 | 2 | 1 | 0 =
    raw.countdownVal === 2 || raw.countdownVal === 1 || raw.countdownVal === 0
      ? raw.countdownVal
      : 3;
  const launchNonce =
    typeof raw.launchNonce === 'number' && Number.isFinite(raw.launchNonce) ? raw.launchNonce : 0;
  const lastOutcome: OrbitLaunchOutcome | null =
    raw.lastOutcome === 'suborbital' ||
    raw.lastOutcome === 'orbit' ||
    raw.lastOutcome === 'escape' ||
    raw.lastOutcome === 'heavy_pad'
      ? raw.lastOutcome
      : null;
  const lastMaxAltKm =
    typeof raw.lastMaxAltKm === 'number' && Number.isFinite(raw.lastMaxAltKm) ? raw.lastMaxAltKm : 0;
  const lastSpeedKms =
    typeof raw.lastSpeedKms === 'number' && Number.isFinite(raw.lastSpeedKms) ? raw.lastSpeedKms : 0;
  const lastWhatIfFlags = Array.isArray(raw.lastWhatIfFlags)
    ? raw.lastWhatIfFlags.filter((x): x is string => typeof x === 'string')
    : [];
  const launchedConfigKeys = Array.isArray(raw.launchedConfigKeys)
    ? raw.launchedConfigKeys.filter((x): x is string => typeof x === 'string')
    : [];

  return {
    payload,
    tank,
    engine,
    thrustPct,
    angleDeg,
    speedMultiplier,
    phase,
    countdownVal,
    launchNonce,
    lastOutcome,
    lastMaxAltKm,
    lastSpeedKms,
    lastWhatIfFlags,
    launchedConfigKeys,
  };
}
