import { describe, expect, it, vi } from 'vitest';
import { computeBurstCenters, isOutsideSpawnExclusion } from '../src/effects/FireworkPlacement';
import type { HeadCollider } from '../src/types';

const visibleCollider: HeadCollider = {
  visible: true,
  centerX: 500,
  centerY: 400,
  radiusX: 100,
  radiusY: 140,
  rotation: Math.PI / 10,
  updatedAt: 0,
};

describe('computeBurstCenters', () => {
  it('uses stable two-sided positions when no face is visible', () => {
    const hidden = { ...visibleCollider, visible: false };
    expect(computeBurstCenters(1000, 800, hidden, () => 0.1)).toEqual([
      { x: 240, y: 512 },
      { x: 760, y: 488 },
    ]);
  });

  it('places one burst in each side band and outside the expanded face area', () => {
    const centers = computeBurstCenters(1000, 800, visibleCollider, () => 0.5);
    expect(centers[0].x).toBeGreaterThanOrEqual(100);
    expect(centers[0].x).toBeLessThanOrEqual(400);
    expect(centers[1].x).toBeGreaterThanOrEqual(600);
    expect(centers[1].x).toBeLessThanOrEqual(900);
    expect(centers.every((center) => isOutsideSpawnExclusion(center, visibleCollider))).toBe(true);
  });

  it('stops after eight retries per side and uses deterministic screen edges', () => {
    const random = vi.fn(() => 0.5);
    const oversized = { ...visibleCollider, radiusX: 1200, radiusY: 1200 };
    const centers = computeBurstCenters(1000, 800, oversized, random);
    expect(random).toHaveBeenCalledTimes(32);
    expect(centers[0].x).toBe(60);
    expect(centers[1].x).toBe(940);
  });
});
