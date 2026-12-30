export interface MercuryLabState {
  /** 0 = scorching day (+430°C), 1 = freezing night (−180°C) */
  dayNight: number;
  visitedDay: boolean;
  visitedNight: boolean;
  iceRevealed: boolean;
  jumpNonce: number;
}

export const MERCURY_LAB_INITIAL_STATE: MercuryLabState = {
  dayNight: 0.15,
  visitedDay: false,
  visitedNight: false,
  iceRevealed: false,
  jumpNonce: 0,
};

export function readMercuryState(raw: Record<string, unknown>): MercuryLabState {
  return {
    dayNight: typeof raw.dayNight === 'number' ? raw.dayNight : 0.15,
    visitedDay: Boolean(raw.visitedDay),
    visitedNight: Boolean(raw.visitedNight),
    iceRevealed: Boolean(raw.iceRevealed),
    jumpNonce: typeof raw.jumpNonce === 'number' ? raw.jumpNonce : 0,
  };
}
