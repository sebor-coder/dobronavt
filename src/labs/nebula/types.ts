export type StarKind = 'red' | 'yellow' | 'blue';

export interface NebulaLabState {
  /** 0 = wide dust cloud, 1 = ignited star */
  squeeze: number;
  starKind: StarKind;
  starBorn: boolean;
  triedKinds: StarKind[];
}

export const NEBULA_LAB_INITIAL_STATE: NebulaLabState = {
  squeeze: 0.2,
  starKind: 'yellow',
  starBorn: false,
  triedKinds: ['yellow'],
};

export function readNebulaState(raw: Record<string, unknown>): NebulaLabState {
  const starKind: StarKind =
    raw.starKind === 'red' || raw.starKind === 'blue' ? raw.starKind : 'yellow';
  const triedKinds: StarKind[] = Array.isArray(raw.triedKinds)
    ? raw.triedKinds.filter((x): x is StarKind => x === 'red' || x === 'yellow' || x === 'blue')
    : ['yellow'];
  return {
    squeeze: typeof raw.squeeze === 'number' ? raw.squeeze : 0.2,
    starKind,
    starBorn: Boolean(raw.starBorn),
    triedKinds,
  };
}
