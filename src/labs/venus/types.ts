export interface VenusLabState {
  /** 0 = thin clouds, 1 = thick greenhouse blanket */
  cloudThickness: number;
  radarOn: boolean;
  reverseSpin: boolean;
  visitedThin: boolean;
  visitedThick: boolean;
}

export const VENUS_LAB_INITIAL_STATE: VenusLabState = {
  cloudThickness: 0.72,
  radarOn: false,
  reverseSpin: false,
  visitedThin: false,
  visitedThick: false,
};

export function readVenusState(raw: Record<string, unknown>): VenusLabState {
  return {
    cloudThickness: typeof raw.cloudThickness === 'number' ? raw.cloudThickness : 0.72,
    radarOn: Boolean(raw.radarOn),
    reverseSpin: Boolean(raw.reverseSpin),
    visitedThin: Boolean(raw.visitedThin),
    visitedThick: Boolean(raw.visitedThick),
  };
}
