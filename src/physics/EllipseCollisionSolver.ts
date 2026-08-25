import { COLLISION_CONFIG } from '../config';
import type { HeadCollider, VelocityParticle } from '../types';

export class EllipseCollisionSolver {
  isPointInside(x: number, y: number, collider: HeadCollider): boolean {
    if (!collider.visible || collider.radiusX <= 0 || collider.radiusY <= 0) return false;
    const local = toLocal(x, y, collider);
    return (local.x * local.x) / (collider.radiusX * collider.radiusX)
      + (local.y * local.y) / (collider.radiusY * collider.radiusY) < 1;
  }

  resolve(particle: VelocityParticle, collider: HeadCollider, randomJitter = true): boolean {
    if (!this.isPointInside(particle.x, particle.y, collider)) return false;

    const cos = Math.cos(-collider.rotation);
    const sin = Math.sin(-collider.rotation);
    const localX = (particle.x - collider.centerX) * cos - (particle.y - collider.centerY) * sin;
    const localY = (particle.x - collider.centerX) * sin + (particle.y - collider.centerY) * cos;
    const localVx = particle.vx * cos - particle.vy * sin;
    const localVy = particle.vx * sin + particle.vy * cos;

    let normalX = localX / (collider.radiusX * collider.radiusX);
    let normalY = localY / (collider.radiusY * collider.radiusY);
    const normalLength = Math.hypot(normalX, normalY) || 1;
    normalX /= normalLength;
    normalY /= normalLength;

    if (randomJitter) {
      const jitter = (Math.random() - 0.5) * 0.08;
      const jitterCos = Math.cos(jitter);
      const jitterSin = Math.sin(jitter);
      const rotatedX = normalX * jitterCos - normalY * jitterSin;
      normalY = normalX * jitterSin + normalY * jitterCos;
      normalX = rotatedX;
    }

    const approach = localVx * normalX + localVy * normalY;
    if (approach >= 0) return false;

    const impulse = (1 + COLLISION_CONFIG.restitution) * approach;
    const reflectedX = (localVx - impulse * normalX) * COLLISION_CONFIG.energyRetention;
    const reflectedY = (localVy - impulse * normalY) * COLLISION_CONFIG.energyRetention;

    const worldCos = Math.cos(collider.rotation);
    const worldSin = Math.sin(collider.rotation);
    particle.vx = reflectedX * worldCos - reflectedY * worldSin;
    particle.vy = reflectedX * worldSin + reflectedY * worldCos;

    const boundaryScale = 1 / Math.sqrt(
      (localX * localX) / (collider.radiusX * collider.radiusX)
      + (localY * localY) / (collider.radiusY * collider.radiusY),
    );
    const safeScale = Number.isFinite(boundaryScale) ? boundaryScale : 1;
    const separatedX = localX * safeScale + normalX * COLLISION_CONFIG.separationPx;
    const separatedY = localY * safeScale + normalY * COLLISION_CONFIG.separationPx;
    particle.x = collider.centerX + separatedX * worldCos - separatedY * worldSin;
    particle.y = collider.centerY + separatedX * worldSin + separatedY * worldCos;
    return true;
  }
}

function toLocal(x: number, y: number, collider: HeadCollider): { x: number; y: number } {
  const cos = Math.cos(-collider.rotation);
  const sin = Math.sin(-collider.rotation);
  const translatedX = x - collider.centerX;
  const translatedY = y - collider.centerY;
  return {
    x: translatedX * cos - translatedY * sin,
    y: translatedX * sin + translatedY * cos,
  };
}
