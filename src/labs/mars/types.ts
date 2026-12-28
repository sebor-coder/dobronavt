export type MarsWeather = 'clear' | 'storm';

export type MarsSpotId =
  | 'rust_rock'
  | 'clay_pebble'
  | 'basalt_boulder'
  | 'ancient_ice'
  | 'salt_crust';

export type MarsToolKind = 'laser' | 'drill';

export interface MarsDiscoverySpot {
  id: MarsSpotId;
  label: string;
  shortMineral: string;
  discoverySummary: string;
  bestTool: MarsToolKind;
  x: number;
  z: number;
  colorHex: string;
  glowHex: string;
  kind: 'rust' | 'clay' | 'basalt' | 'ice' | 'salt';
  radius: number;
}

export interface MarsObstacleBoulder {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  colorHex: string;
}

export const MARS_CRATER_LIMIT = 6.2;

export const MARS_BATTERY_SLEEP_THRESHOLD = 28;
export const MARS_BATTERY_FLOOR = 22;
export const MARS_BATTERY_WAKE_THRESHOLD = 36;

export const MARS_DISCOVERY_SPOTS: MarsDiscoverySpot[] = [
  {
    id: 'rust_rock',
    label: 'Рыжий камень',
    shortMineral: 'Оксид железа',
    discoverySummary: 'Ржавчина даёт рыжий цвет, а снаружи ≈ −60 °C.',
    bestTool: 'laser',
    x: -3.15,
    z: 2.15,
    colorHex: '#C95A36',
    glowHex: '#FF9E6B',
    kind: 'rust',
    radius: 0.42,
  },
  {
    id: 'clay_pebble',
    label: 'Галька русла',
    shortMineral: 'Речная глина',
    discoverySummary: 'Гладкий камень из русла — здесь когда-то текли реки!',
    bestTool: 'laser',
    x: 0.45,
    z: 0.25,
    colorHex: '#D8B99B',
    glowHex: '#63E8D0',
    kind: 'clay',
    radius: 0.38,
  },
  {
    id: 'basalt_boulder',
    label: 'Тёмный валун',
    shortMineral: 'Твёрдый базальт',
    discoverySummary: 'Очень крепкий вулканический камень — наш радар сразу отличил его от мягкой глины!',
    bestTool: 'drill',
    x: 3.35,
    z: 2.25,
    colorHex: '#5B4F4E',
    glowHex: '#FFB870',
    kind: 'basalt',
    radius: 0.52,
  },
  {
    id: 'ancient_ice',
    label: 'Светлая дельта',
    shortMineral: 'Древний лёд',
    discoverySummary: 'Под грунтом найдены следы древней воды и льда!',
    bestTool: 'drill',
    x: 2.25,
    z: -2.45,
    colorHex: '#DCEEF2',
    glowHex: '#4CE0FF',
    kind: 'ice',
    radius: 0.48,
  },
  {
    id: 'salt_crust',
    label: 'Соляная корка',
    shortMineral: 'Соль озера',
    discoverySummary: 'Белая соль осталась после высыхания древнего озера.',
    bestTool: 'laser',
    x: -2.55,
    z: -2.15,
    colorHex: '#EDE6DC',
    glowHex: '#FFD88A',
    kind: 'salt',
    radius: 0.42,
  },
];

export const MARS_OBSTACLE_BOULDERS: MarsObstacleBoulder[] = [
  { id: 'b1', x: -4.85, z: -0.3, radius: 0.62, height: 0.55, colorHex: '#8C4D39' },
  { id: 'b2', x: 4.9, z: -0.45, radius: 0.68, height: 0.62, colorHex: '#7B4232' },
  { id: 'b3', x: -0.65, z: -3.95, radius: 0.58, height: 0.5, colorHex: '#94513A' },
  { id: 'b4', x: 1.55, z: 3.85, radius: 0.55, height: 0.46, colorHex: '#854735' },
  { id: 'b5', x: -4.55, z: 4.1, radius: 0.72, height: 0.68, colorHex: '#6F3D31' },
];

export interface MarsActionEvent {
  tool: MarsToolKind;
  spotId: MarsSpotId;
  nonce: number;
}

export interface MarsLabState {
  weather: MarsWeather;
  batteryPct: number;
  isSleeping: boolean;
  scannedSpotIds: MarsSpotId[];
  lastScannedSpotId: MarsSpotId | null;
  roverX: number;
  roverZ: number;
  targetX: number;
  targetZ: number;
  targetNonce: number;
  pendingAction: MarsActionEvent | null;
  showCompositionPanel: boolean;
  stormActivatedOnce: boolean;
  sleepAnnouncedOnce: boolean;
  nearbySpotId: MarsSpotId | null;
  clearTracksNonce: number;
}

export const MARS_LAB_INITIAL_STATE: MarsLabState = {
  weather: 'clear',
  batteryPct: 96,
  isSleeping: false,
  scannedSpotIds: [],
  lastScannedSpotId: null,
  roverX: -1.15,
  roverZ: 2.35,
  targetX: -1.15,
  targetZ: 2.35,
  targetNonce: 0,
  pendingAction: null,
  showCompositionPanel: false,
  stormActivatedOnce: false,
  sleepAnnouncedOnce: false,
  nearbySpotId: null,
  clearTracksNonce: 0,
};

function isSpotId(v: unknown): v is MarsSpotId {
  return (
    v === 'rust_rock' ||
    v === 'clay_pebble' ||
    v === 'basalt_boulder' ||
    v === 'ancient_ice' ||
    v === 'salt_crust'
  );
}

export function readMarsLabState(raw: Record<string, unknown>): MarsLabState {
  const weather: MarsWeather = raw.weather === 'storm' ? 'storm' : 'clear';
  const batteryPct =
    typeof raw.batteryPct === 'number' && Number.isFinite(raw.batteryPct)
      ? Math.min(100, Math.max(MARS_BATTERY_FLOOR, raw.batteryPct))
      : MARS_LAB_INITIAL_STATE.batteryPct;

  const isSleeping = typeof raw.isSleeping === 'boolean' ? raw.isSleeping : false;
  const scannedSpotIds = Array.isArray(raw.scannedSpotIds)
    ? raw.scannedSpotIds.filter(isSpotId)
    : [];

  const lastScannedSpotId = isSpotId(raw.lastScannedSpotId) ? raw.lastScannedSpotId : null;
  const nearbySpotId = isSpotId(raw.nearbySpotId) ? raw.nearbySpotId : null;

  const roverX = typeof raw.roverX === 'number' ? raw.roverX : MARS_LAB_INITIAL_STATE.roverX;
  const roverZ = typeof raw.roverZ === 'number' ? raw.roverZ : MARS_LAB_INITIAL_STATE.roverZ;
  const targetX = typeof raw.targetX === 'number' ? raw.targetX : roverX;
  const targetZ = typeof raw.targetZ === 'number' ? raw.targetZ : roverZ;
  const targetNonce = typeof raw.targetNonce === 'number' ? raw.targetNonce : 0;

  let pendingAction: MarsActionEvent | null = null;
  if (raw.pendingAction && typeof raw.pendingAction === 'object') {
    const p = raw.pendingAction as Record<string, unknown>;
    if ((p.tool === 'laser' || p.tool === 'drill') && isSpotId(p.spotId) && typeof p.nonce === 'number') {
      pendingAction = { tool: p.tool, spotId: p.spotId, nonce: p.nonce };
    }
  }

  return {
    weather,
    batteryPct,
    isSleeping,
    scannedSpotIds,
    lastScannedSpotId,
    roverX,
    roverZ,
    targetX,
    targetZ,
    targetNonce,
    pendingAction,
    showCompositionPanel: Boolean(raw.showCompositionPanel),
    stormActivatedOnce: Boolean(raw.stormActivatedOnce),
    sleepAnnouncedOnce: Boolean(raw.sleepAnnouncedOnce),
    nearbySpotId,
    clearTracksNonce: typeof raw.clearTracksNonce === 'number' ? raw.clearTracksNonce : 0,
  };
}

/**
 * Shared deterministic heightfield for Jezero crater dunes + curving pale clay riverbed.
 * Used identically by vertex displacement, rover wheel grounding, and boulder placement.
 */
export function getMarsTerrainHeight(x: number, z: number): number {
  const riverCenterX = Math.sin(z * 0.42) * 1.45 + 0.3;
  const distToRiver = Math.abs(x - riverCenterX);
  const riverCarve = Math.exp(-(distToRiver * distToRiver) / 2.2) * 0.24;

  const gentleDunes =
    Math.sin(x * 0.55 + z * 0.28) * 0.14 +
    Math.cos(z * 0.62 - x * 0.3) * 0.11 +
    Math.sin((x + z) * 0.22) * 0.08;

  const r = Math.hypot(x, z);
  const craterRim = r > 5.8 ? (r - 5.8) * (r - 5.8) * 0.16 : 0;

  return gentleDunes - riverCarve + craterRim;
}

export function getRiverCenterX(z: number): number {
  return Math.sin(z * 0.42) * 1.45 + 0.3;
}
