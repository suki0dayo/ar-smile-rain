import type { HeadCollider } from '../types';

export interface BurstCenter {
  x: number;
  y: number;
}

export type RandomSource = () => number;

const RETRY_LIMIT = 8;

export function computeBurstCenters(
  width: number,
  height: number,
  collider: HeadCollider,
  random: RandomSource = Math.random,
): [BurstCenter, BurstCenter] {
  if (!collider.visible) {
    return [
      { x: width * 0.24, y: height * 0.64 },
      { x: width * 0.76, y: height * 0.61 },
    ];
  }

  return [
    findCenter('left', width, height, collider, random),
    findCenter('right', width, height, collider, random),
  ];
}

export function isOutsideSpawnExclusion(point: BurstCenter, collider: HeadCollider): boolean {
  if (!collider.visible) return true;
  const safeRadiusX = collider.radiusX * 1.45 + 24;
  const safeRadiusY = collider.radiusY * 1.35 + 24;
  const cos = Math.cos(-collider.rotation);
  const sin = Math.sin(-collider.rotation);
  const translatedX = point.x - collider.centerX;
  const translatedY = point.y - collider.centerY;
  const localX = translatedX * cos - translatedY * sin;
  const localY = translatedX * sin + translatedY * cos;
  const normalizedDistance = (localX * localX) / (safeRadiusX * safeRadiusX)
    + (localY * localY) / (safeRadiusY * safeRadiusY);
  return normalizedDistance >= 1;
}

function findCenter(
  side: 'left' | 'right',
  width: number,
  height: number,
  collider: HeadCollider,
  random: RandomSource,
): BurstCenter {
  const minX = width * (side === 'left' ? 0.1 : 0.6);
  const maxX = width * (side === 'left' ? 0.4 : 0.9);
  const minY = Math.min(height * 0.72, Math.max(height * 0.32, collider.centerY - height * 0.1));
  const maxY = Math.max(minY, Math.min(height * 0.72, collider.centerY + height * 0.1));

  for (let attempt = 0; attempt < RETRY_LIMIT; attempt += 1) {
    const candidate = {
      x: minX + clampUnit(random()) * (maxX - minX),
      y: minY + clampUnit(random()) * (maxY - minY),
    };
    if (isOutsideSpawnExclusion(candidate, collider)) return candidate;
  }

  const edgeX = width * (side === 'left' ? 0.06 : 0.94);
  const top = { x: edgeX, y: height * 0.32 };
  const bottom = { x: edgeX, y: height * 0.72 };
  return squaredDistance(top, collider) >= squaredDistance(bottom, collider) ? top : bottom;
}

function squaredDistance(point: BurstCenter, collider: HeadCollider): number {
  const deltaX = point.x - collider.centerX;
  const deltaY = point.y - collider.centerY;
  return deltaX * deltaX + deltaY * deltaY;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}
