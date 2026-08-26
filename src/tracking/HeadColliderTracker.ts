import { COLLISION_CONFIG } from '../config';
import type { HeadCollider, Landmark } from '../types';
import { DisplayCoordinateMapper } from './DisplayCoordinateMapper';

const EMPTY_COLLIDER: HeadCollider = {
  visible: false,
  centerX: 0,
  centerY: 0,
  radiusX: 0,
  radiusY: 0,
  rotation: 0,
  updatedAt: 0,
};

export const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
] as const;

export class HeadColliderTracker {
  private collider: HeadCollider = { ...EMPTY_COLLIDER };
  private initialized = false;

  update(landmarks: Landmark[], mapper: DisplayCoordinateMapper, now: number): HeadCollider {
    if (landmarks.length === 0) return this.hide();

    const leftEye = landmarks[33];
    const rightEye = landmarks[263];
    if (!leftEye || !rightEye) return this.hide();
    const ovalPoints = FACE_OVAL_INDICES
      .map((index) => landmarks[index])
      .filter((landmark): landmark is Landmark => landmark !== undefined)
      .map((landmark) => mapper.map(landmark));
    if (ovalPoints.length < FACE_OVAL_INDICES.length * 0.75) return this.hide();

    const mappedLeft = mapper.map(leftEye);
    const mappedRight = mapper.map(rightEye);
    const rotation = normalizeEllipseAngle(Math.atan2(mappedRight.y - mappedLeft.y, mappedRight.x - mappedLeft.x));
    const cos = Math.cos(-rotation);
    const sin = Math.sin(-rotation);
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const point of ovalPoints) {
      const localX = point.x * cos - point.y * sin;
      const localY = point.x * sin + point.y * cos;
      minX = Math.min(minX, localX);
      minY = Math.min(minY, localY);
      maxX = Math.max(maxX, localX);
      maxY = Math.max(maxY, localY);
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const localCenterX = (minX + maxX) / 2;
    const localCenterY = (minY + maxY) / 2 - height * 0.02;
    const worldCos = Math.cos(rotation);
    const worldSin = Math.sin(rotation);
    const target: HeadCollider = {
      visible: true,
      centerX: localCenterX * worldCos - localCenterY * worldSin,
      centerY: localCenterX * worldSin + localCenterY * worldCos,
      radiusX: Math.max(28, width * 0.52),
      radiusY: Math.max(36, height * 0.54),
      rotation,
      updatedAt: now,
    };

    if (!this.initialized) {
      this.collider = target;
      this.initialized = true;
      return { ...this.collider };
    }

    const alpha = COLLISION_CONFIG.smoothingAlpha;
    this.collider.visible = true;
    this.collider.centerX = lerp(this.collider.centerX, target.centerX, alpha);
    this.collider.centerY = lerp(this.collider.centerY, target.centerY, alpha);
    this.collider.radiusX = lerp(this.collider.radiusX, target.radiusX, alpha);
    this.collider.radiusY = lerp(this.collider.radiusY, target.radiusY, alpha);
    this.collider.rotation = lerpAngle(this.collider.rotation, target.rotation, alpha);
    this.collider.updatedAt = now;
    return { ...this.collider };
  }

  hide(): HeadCollider {
    this.collider.visible = false;
    return { ...this.collider };
  }

  get current(): HeadCollider {
    return { ...this.collider };
  }
}

const lerp = (from: number, to: number, alpha: number): number => from + (to - from) * alpha;

function lerpAngle(from: number, to: number, alpha: number): number {
  let delta = to - from;
  while (delta > Math.PI / 2) delta -= Math.PI;
  while (delta < -Math.PI / 2) delta += Math.PI;
  return normalizeEllipseAngle(from + delta * alpha);
}

function normalizeEllipseAngle(angle: number): number {
  let normalized = angle;
  while (normalized >= Math.PI / 2) normalized -= Math.PI;
  while (normalized < -Math.PI / 2) normalized += Math.PI;
  return normalized;
}
