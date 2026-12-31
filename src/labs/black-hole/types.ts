export interface BlackHoleLabState {
  /** Impact height of incoming light beam (0.15 = swallowed, 1.0 = gently bent) */
  beamHeight: number;
  massive: boolean;
  fireNonce: number;
  triedBend: boolean;
  triedCapture: boolean;
}

export const BLACK_HOLE_LAB_INITIAL_STATE: BlackHoleLabState = {
  beamHeight: 0.72,
  massive: false,
  fireNonce: 0,
  triedBend: false,
  triedCapture: false,
};

export function readBlackHoleState(raw: Record<string, unknown>): BlackHoleLabState {
  return {
    beamHeight: typeof raw.beamHeight === 'number' ? raw.beamHeight : 0.72,
    massive: Boolean(raw.massive),
    fireNonce: typeof raw.fireNonce === 'number' ? raw.fireNonce : 0,
    triedBend: Boolean(raw.triedBend),
    triedCapture: Boolean(raw.triedCapture),
  };
}
