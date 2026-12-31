export type ExoSurface = 'ocean' | 'ice' | 'lava' | 'green';

export interface ExoplanetLabState {
  surface: ExoSurface;
  ringsOn: boolean;
  moonsCount: 0 | 1 | 3;
  scanNonce: number;
  scanned: boolean;
}

export const EXOPLANET_LAB_INITIAL_STATE: ExoplanetLabState = {
  surface: 'ocean',
  ringsOn: true,
  moonsCount: 1,
  scanNonce: 0,
  scanned: false,
};

export function readExoplanetState(raw: Record<string, unknown>): ExoplanetLabState {
  const surface: ExoSurface =
    raw.surface === 'ice' || raw.surface === 'lava' || raw.surface === 'green'
      ? raw.surface
      : 'ocean';
  const moonsCount: 0 | 1 | 3 =
    raw.moonsCount === 0 || raw.moonsCount === 3 ? raw.moonsCount : 1;
  return {
    surface,
    ringsOn: raw.ringsOn !== undefined ? Boolean(raw.ringsOn) : true,
    moonsCount,
    scanNonce: typeof raw.scanNonce === 'number' ? raw.scanNonce : 0,
    scanned: Boolean(raw.scanned),
  };
}
