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

export class HeadColliderTracker {
  private collider: HeadCollider = { ...EMPTY_COLLIDER };
  private initialized = false;

  update(landmarks: Landmark[], mapper: DisplayCoordinateMapper, now: number): HeadCollider {
    if (landmarks.length === 0) return this.hide();

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < landmarks.length; index += 1) {
      const landmark = landmarks[index];
      if (!landmark) continue;
      const point = mapper.map(landmark);
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }

    const leftEye = landmarks[33];
    const rightEye = landmarks[263];
    const mappedLeft = leftEye ? mapper.map(leftEye) : { x: minX, y: minY };
    const mappedRight = rightEye ? mapper.map(rightEye) : { x: maxX, y: minY };
    const target: HeadCollider = {
      visible: true,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      radiusX: Math.max(28, (maxX - minX) * 0.55),
      radiusY: Math.max(36, (maxY - minY) * 0.62),
      rotation: Math.atan2(mappedRight.y - mappedLeft.y, mappedRight.x - mappedLeft.x),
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
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * alpha;
}
