export type SaturnMode = 'rings' | 'ocean';
export type OceanPlanetChoice = 'earth' | 'mars' | 'saturn';

export interface SaturnLabState {
  mode: SaturnMode;
  ringSpeed: number;
  shepherdOn: boolean;
  droppedBody: OceanPlanetChoice | null;
  dropNonce: number;
  triedFloat: boolean;
  triedSink: boolean;
}

export const SATURN_LAB_INITIAL_STATE: SaturnLabState = {
  mode: 'rings',
  ringSpeed: 1,
  shepherdOn: false,
  droppedBody: null,
  dropNonce: 0,
  triedFloat: false,
  triedSink: false,
};

export function readSaturnState(raw: Record<string, unknown>): SaturnLabState {
  return {
    mode: raw.mode === 'ocean' ? 'ocean' : 'rings',
    ringSpeed: typeof raw.ringSpeed === 'number' ? raw.ringSpeed : 1,
    shepherdOn: Boolean(raw.shepherdOn),
    droppedBody:
      raw.droppedBody === 'earth' || raw.droppedBody === 'mars' || raw.droppedBody === 'saturn'
        ? raw.droppedBody
        : null,
    dropNonce: typeof raw.dropNonce === 'number' ? raw.dropNonce : 0,
    triedFloat: Boolean(raw.triedFloat),
    triedSink: Boolean(raw.triedSink),
  };
}
