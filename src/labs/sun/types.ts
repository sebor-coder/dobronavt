export type SunLabMode = 'zone' | 'scale';

export type SunScaleSubMode = 'line' | 'volume';

export type SunZoneState = 'hot' | 'life' | 'cold';

export interface SunLabState {
  mode: SunLabMode;
  selectedLayerId: string | null;
  photonPulseNonce: number;
  scaleMode: SunScaleSubMode;
  scaleNonce: number;
  orbitAu: number;
  inspectedLayers: string[];
  visitedScaleModes: SunScaleSubMode[];
  visitedZones: SunZoneState[];
}

export const SUN_LAB_INITIAL_STATE: SunLabState = {
  mode: 'zone',
  selectedLayerId: 'solar_core',
  photonPulseNonce: 0,
  scaleMode: 'line',
  scaleNonce: 0,
  orbitAu: 1.48,
  inspectedLayers: [],
  visitedScaleModes: [],
  visitedZones: [],
};

export const SUN_ZONE_MIN_AU = 0.35;
export const SUN_ZONE_MAX_AU = 1.65;
export const SUN_HABITABLE_MIN_AU = 0.85;
export const SUN_HABITABLE_MAX_AU = 1.25;

export function getSunZoneState(orbitAu: number): SunZoneState {
  if (orbitAu < SUN_HABITABLE_MIN_AU) return 'hot';
  if (orbitAu > SUN_HABITABLE_MAX_AU) return 'cold';
  return 'life';
}

export function readSunLabState(raw: Record<string, unknown>): SunLabState {
  const modeRaw = raw.mode;
  const mode: SunLabMode = modeRaw === 'scale' ? 'scale' : 'zone';

  const scaleRaw = raw.scaleMode;
  const scaleMode: SunScaleSubMode = scaleRaw === 'volume' ? 'volume' : 'line';

  const orbitAu =
    typeof raw.orbitAu === 'number' && Number.isFinite(raw.orbitAu)
      ? Math.min(SUN_ZONE_MAX_AU, Math.max(SUN_ZONE_MIN_AU, raw.orbitAu))
      : SUN_LAB_INITIAL_STATE.orbitAu;

  const selectedLayerId =
    typeof raw.selectedLayerId === 'string' || raw.selectedLayerId === null
      ? raw.selectedLayerId
      : SUN_LAB_INITIAL_STATE.selectedLayerId;

  const photonPulseNonce =
    typeof raw.photonPulseNonce === 'number' ? raw.photonPulseNonce : 0;

  const scaleNonce = typeof raw.scaleNonce === 'number' ? raw.scaleNonce : 0;

  const inspectedLayers = Array.isArray(raw.inspectedLayers)
    ? raw.inspectedLayers.filter((x): x is string => typeof x === 'string')
    : [];

  const visitedScaleModes = Array.isArray(raw.visitedScaleModes)
    ? raw.visitedScaleModes.filter(
        (x): x is SunScaleSubMode => x === 'line' || x === 'volume'
      )
    : [];

  const visitedZones = Array.isArray(raw.visitedZones)
    ? raw.visitedZones.filter(
        (x): x is SunZoneState => x === 'hot' || x === 'life' || x === 'cold'
      )
    : [];

  return {
    mode,
    selectedLayerId,
    photonPulseNonce,
    scaleMode,
    scaleNonce,
    orbitAu,
    inspectedLayers,
    visitedScaleModes,
    visitedZones,
  };
}
