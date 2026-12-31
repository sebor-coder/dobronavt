/** 4 единые ветки интересов во всём приложении, контенте и Радаре */
export type InterestBranch = 'rocketry' | 'physics' | 'planets' | 'deep_space';

/** Этап дорожной карты */
export type RoadmapStage = 1 | 2 | 3 | 4;

/** Карта, на которой отображается объект */
export type MapZone = 'solar_system' | 'deep_space';

/** Пресет 3D-рендера в PlanetRenderer */
export type BodyVisualPreset =
  | 'terrestrial'
  | 'rocky'
  | 'star'
  | 'gas_giant'
  | 'ringed_giant'
  | 'black_hole'
  | 'nebula'
  | 'exoplanet'
  | 'galaxy';

/** Пресет процедурного CanvasTexture-фоллбэка */
export type ProceduralTextureId =
  | 'earth'
  | 'moon'
  | 'sun'
  | 'mars'
  | 'mercury'
  | 'venus'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'black_hole'
  | 'nebula'
  | 'exoplanet'
  | 'galaxy'
  | 'generic_rock'
  | 'generic_gas';

export interface OrbitSpec {
  mapRadius: number;
  inclinationDeg: number;
  initialAngleDeg: number;
  angularSpeed: number;
  showOrbitLine: boolean;
}

export interface RingVisualSpec {
  innerRadiusRatio: number;
  outerRadiusRatio: number;
  tiltDeg: number;
  tintHex: string;
  opacity: number;
  textureUrl?: string;
}

export interface BodyVisualSpec {
  preset: BodyVisualPreset;
  mapScale: number;
  inspectRadius: number;
  axialTiltDeg: number;
  rotationSpeed: number;
  primaryColorHex: string;
  atmosphereColorHex?: string;
  atmosphereIntensity?: number;
  textures: {
    albedoKtx2?: string;
    albedoWebp?: string;
    cloudsWebp?: string;
    normalWebp?: string;
    proceduralFallback: ProceduralTextureId;
  };
  rings?: RingVisualSpec;
  orbitingPropId?: 'iss' | 'moon-marker';
}

export interface CutawayLayerSpec {
  id: string;
  name: string;
  outerRatio: number;
  innerRatio: number;
  colorHex: string;
  emissiveHex?: string;
  summary: string;
  metricLabel?: string;
  highlightEffect?: 'solid' | 'molten' | 'plasma_pulse' | 'ice';
}

export interface FactCardSpec {
  id: string;
  title: string;
  /** Строго <= 250 символов */
  text: string;
  termTag?: string;
  iconKey: string;
  voiceAudioUrl?: string;
}

export interface DeepCardSpec {
  id: string;
  title: string;
  /** Строго <= 380 символов */
  text: string;
  questionPrompt: string;
  voiceAudioUrl?: string;
}

export interface StampSpec {
  id: string;
  title: string;
  description: string;
  iconKey: string;
  kind: 'core' | 'bonus';
}

export interface BodyAudioSpec {
  ambientLoopUrl?: string;
  orbiIntroKey: string;
  orbiIntroUrl?: string;
  discoveryConclusionUrl?: string;
}

export interface CompareStatsSpec {
  diameterEarthRatio: number;
  jumpHeightEarthRatio: number | null;
  gravityEarthRatio: number;
  temperatureLabel: string;
  dayLengthLabel: string;
  climateIcon:
    | 'frozen'
    | 'comfort'
    | 'cold_dust'
    | 'plasma'
    | 'hot_clouds'
    | 'gas_storm'
    | 'ice_wind';
  noJumpNote?: string;
}

export interface CelestialBodySpec {
  id: string;
  name: string;
  subtitle: string;
  stage: RoadmapStage;
  mapZone: MapZone;
  primaryBranch: InterestBranch;
  secondaryBranch?: InterestBranch;
  labId: string;
  unlockedByDefault: boolean;
  isTeaser?: boolean;
  orbit: OrbitSpec;
  visual: BodyVisualSpec;
  cutawayLayers: CutawayLayerSpec[];
  orbiHook: string;
  discoveryConclusion: string;
  factCards: FactCardSpec[];
  deepCard: DeepCardSpec;
  stamps: StampSpec[];
  whatIfScenarioIds: string[];
  audio: BodyAudioSpec;
  compareStats: CompareStatsSpec;
}
