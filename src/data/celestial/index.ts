import type { CelestialBodySpec } from '@/types';
import { EARTH_ISS_SPEC } from './earth-iss';
import { MOON_SPEC } from './moon';
import { SUN_SPEC } from './sun';
import { MARS_SPEC } from './mars';

export const CELESTIAL_BODIES: CelestialBodySpec[] = [
  SUN_SPEC,
  EARTH_ISS_SPEC,
  MOON_SPEC,
  MARS_SPEC,
];

export const CELESTIAL_BY_ID: Record<string, CelestialBodySpec> = Object.fromEntries(
  CELESTIAL_BODIES.map((body) => [body.id, body])
);

export const STAGE_1_BODY_IDS = ['earth-iss', 'moon', 'sun', 'mars'] as const;

export function getCelestialBody(id: string | null): CelestialBodySpec | undefined {
  if (!id) return undefined;
  return CELESTIAL_BY_ID[id];
}
