import type { CelestialBodySpec } from '@/types';
import { EARTH_ISS_SPEC } from './earth-iss';
import { JUPITER_SPEC } from './jupiter';
import { MARS_SPEC } from './mars';
import { MERCURY_SPEC } from './mercury';
import { MOON_SPEC } from './moon';
import { NEPTUNE_SPEC } from './neptune';
import { SATURN_SPEC } from './saturn';
import { SUN_SPEC } from './sun';
import { URANUS_SPEC } from './uranus';
import { VENUS_SPEC } from './venus';

export const CELESTIAL_BODIES: CelestialBodySpec[] = [
  SUN_SPEC,
  MERCURY_SPEC,
  VENUS_SPEC,
  EARTH_ISS_SPEC,
  MOON_SPEC,
  MARS_SPEC,
  JUPITER_SPEC,
  SATURN_SPEC,
  URANUS_SPEC,
  NEPTUNE_SPEC,
];

export const CELESTIAL_BY_ID: Record<string, CelestialBodySpec> = Object.fromEntries(
  CELESTIAL_BODIES.map((body) => [body.id, body])
);

export const STAGE_1_BODY_IDS = ['earth-iss', 'moon', 'sun', 'mars'] as const;

export const SOLAR_SYSTEM_BODY_IDS = [
  'sun',
  'mercury',
  'venus',
  'earth-iss',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
] as const;

export const HYPERJUMP_REQUIRED_CORES = 4;

export function getCelestialBody(id: string | null): CelestialBodySpec | undefined {
  if (!id) return undefined;
  return CELESTIAL_BY_ID[id];
}
