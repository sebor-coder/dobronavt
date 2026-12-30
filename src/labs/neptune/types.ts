export interface NeptuneLabState {
  /** Wind speed km/h (50..2100) */
  windKmh: number;
  diamondRain: boolean;
  reachedSupersonic: boolean;
}

export const NEPTUNE_LAB_INITIAL_STATE: NeptuneLabState = {
  windKmh: 350,
  diamondRain: false,
  reachedSupersonic: false,
};

export function readNeptuneState(raw: Record<string, unknown>): NeptuneLabState {
  return {
    windKmh: typeof raw.windKmh === 'number' ? raw.windKmh : 350,
    diamondRain: Boolean(raw.diamondRain),
    reachedSupersonic: Boolean(raw.reachedSupersonic),
  };
}
