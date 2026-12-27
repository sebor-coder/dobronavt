import type { CelestialBodySpec } from '@/types';

export interface ScaleComparisonResult {
  bodyAId: string;
  bodyBId: string;
  visualRadiusA: number;
  visualRadiusB: number;
  realRatio: number; // larger / smaller diameter ratio
  largerBodyId: string;
  /** Number of Earth diameters across the larger body (rounded >= 1) */
  earthDotsCount: number;
  /** Approximate number of Earths fitting inside the larger body by volume */
  earthVolumeCount: number;
  summaryText: string;
}

const MIN_VISUAL_RADIUS = 0.24;
const MAX_VISUAL_RADIUS = 1.65;

/**
 * Computes comfortable side-by-side visual radii alongside scientifically
 * accurate real ratios for the «Сравнение планет» tab in the Logbook.
 */
export function computeScaleComparison(
  bodyA: CelestialBodySpec,
  bodyB: CelestialBodySpec
): ScaleComparisonResult {
  const ratioA = Math.max(0.01, bodyA.compareStats.diameterEarthRatio);
  const ratioB = Math.max(0.01, bodyB.compareStats.diameterEarthRatio);

  const maxRatio = Math.max(ratioA, ratioB);
  const minRatio = Math.min(ratioA, ratioB);
  const realRatio = Number((maxRatio / minRatio).toFixed(maxRatio / minRatio >= 10 ? 0 : 2));

  // Use mild logarithmic compression only when comparing against the giant Sun
  // so the smaller world stays clearly visible and tappable on iPad.
  const isExtreme = realRatio > 20;
  const scaleRadius = (ratio: number): number => {
    const norm = ratio / maxRatio;
    const visualNorm = isExtreme ? Math.pow(norm, 0.36) : norm;
    return Number(
      Math.max(MIN_VISUAL_RADIUS, Math.min(MAX_VISUAL_RADIUS, MAX_VISUAL_RADIUS * visualNorm)).toFixed(3)
    );
  };

  const visualRadiusA = scaleRadius(ratioA);
  const visualRadiusB = scaleRadius(ratioB);
  const larger = ratioA >= ratioB ? bodyA : bodyB;
  const smaller = ratioA >= ratioB ? bodyB : bodyA;
  const earthDotsCount = Math.max(1, Math.round(larger.compareStats.diameterEarthRatio));
  const earthVolumeCount = Math.max(1, Math.round(Math.pow(larger.compareStats.diameterEarthRatio, 3)));

  const summaryText =
    bodyA.id === bodyB.id
      ? `${bodyA.name}: одинаковый масштаб 1 к 1.`
      : `${larger.name} шире, чем ${smaller.name}, примерно в ${realRatio}×.`;

  return {
    bodyAId: bodyA.id,
    bodyBId: bodyB.id,
    visualRadiusA,
    visualRadiusB,
    realRatio,
    largerBodyId: larger.id,
    earthDotsCount,
    earthVolumeCount,
    summaryText,
  };
}

/**
 * Returns the visual jump bar height (in cm) for a body compared against Earth.
 */
export function computeBodyJumpCm(body: CelestialBodySpec, earthJumpCm = 40): number | null {
  if (body.compareStats.jumpHeightEarthRatio === null) {
    return null;
  }
  return Math.round(earthJumpCm * body.compareStats.jumpHeightEarthRatio);
}
