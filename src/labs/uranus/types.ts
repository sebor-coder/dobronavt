export interface UranusLabState {
  /** Axial tilt in degrees (0..98) */
  tiltDeg: number;
  /** 0 = pole A faces sun, 1 = 42 years later pole B faces sun */
  halfOrbit: boolean;
  windOn: boolean;
  triedTilt: boolean;
  triedSeason: boolean;
}

export const URANUS_LAB_INITIAL_STATE: UranusLabState = {
  tiltDeg: 24,
  halfOrbit: false,
  windOn: false,
  triedTilt: false,
  triedSeason: false,
};

export function readUranusState(raw: Record<string, unknown>): UranusLabState {
  return {
    tiltDeg: typeof raw.tiltDeg === 'number' ? raw.tiltDeg : 24,
    halfOrbit: Boolean(raw.halfOrbit),
    windOn: Boolean(raw.windOn),
    triedTilt: Boolean(raw.triedTilt),
    triedSeason: Boolean(raw.triedSeason),
  };
}
