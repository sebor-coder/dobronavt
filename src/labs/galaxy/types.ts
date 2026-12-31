export type GalaxyShape = 'spiral' | 'sphere' | 'ring';

export interface GalaxyLabState {
  shape: GalaxyShape;
  spinSpeed: number;
  showHome: boolean;
  triedShapes: GalaxyShape[];
}

export const GALAXY_LAB_INITIAL_STATE: GalaxyLabState = {
  shape: 'spiral',
  spinSpeed: 1,
  showHome: false,
  triedShapes: ['spiral'],
};

export function readGalaxyState(raw: Record<string, unknown>): GalaxyLabState {
  const shape: GalaxyShape =
    raw.shape === 'sphere' || raw.shape === 'ring' ? raw.shape : 'spiral';
  const triedShapes: GalaxyShape[] = Array.isArray(raw.triedShapes)
    ? raw.triedShapes.filter((x): x is GalaxyShape => x === 'spiral' || x === 'sphere' || x === 'ring')
    : ['spiral'];
  return {
    shape,
    spinSpeed: typeof raw.spinSpeed === 'number' ? raw.spinSpeed : 1,
    showHome: Boolean(raw.showHome),
    triedShapes,
  };
}
