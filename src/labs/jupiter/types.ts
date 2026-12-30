export type JupiterMode = 'storm' | 'shield';

export interface JupiterLabState {
  mode: JupiterMode;
  stormSpeed: number;
  compareEarth: boolean;
  lightningNonce: number;
  asteroidNonce: number;
  savedCount: number;
}

export const JUPITER_LAB_INITIAL_STATE: JupiterLabState = {
  mode: 'storm',
  stormSpeed: 1,
  compareEarth: false,
  lightningNonce: 0,
  asteroidNonce: 0,
  savedCount: 0,
};

export function readJupiterState(raw: Record<string, unknown>): JupiterLabState {
  return {
    mode: raw.mode === 'shield' ? 'shield' : 'storm',
    stormSpeed: typeof raw.stormSpeed === 'number' ? raw.stormSpeed : 1,
    compareEarth: Boolean(raw.compareEarth),
    lightningNonce: typeof raw.lightningNonce === 'number' ? raw.lightningNonce : 0,
    asteroidNonce: typeof raw.asteroidNonce === 'number' ? raw.asteroidNonce : 0,
    savedCount: typeof raw.savedCount === 'number' ? raw.savedCount : 0,
  };
}
