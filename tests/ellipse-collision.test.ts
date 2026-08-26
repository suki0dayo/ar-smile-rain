import { describe, expect, it } from 'vitest';
import { EllipseCollisionSolver } from '../src/physics/EllipseCollisionSolver';
import type { HeadCollider, VelocityParticle } from '../src/types';

const collider: HeadCollider = {
  visible: true,
  centerX: 100,
  centerY: 100,
  radiusX: 60,
  radiusY: 80,
  rotation: Math.PI / 7,
  updatedAt: 0,
};

describe('EllipseCollisionSolver', () => {
  it('distinguishes points inside and outside a rotated ellipse', () => {
    const solver = new EllipseCollisionSolver();
    expect(solver.isPointInside(100, 100, collider)).toBe(true);
    expect(solver.isPointInside(220, 100, collider)).toBe(false);
    expect(solver.isPointInside(100, 100, { ...collider, visible: false })).toBe(false);
  });

  it('reflects an inward-moving particle toward the outside', () => {
    const solver = new EllipseCollisionSolver();
    const axisCollider = { ...collider, centerX: 0, centerY: 0, radiusX: 100, radiusY: 60, rotation: 0 };
    const particle: VelocityParticle = { x: -70, y: 0, vx: 120, vy: 0 };
    expect(solver.resolve(particle, axisCollider, false)).toBe(true);
    expect(particle.vx).toBeLessThan(0);
    expect(solver.isPointInside(particle.x, particle.y, axisCollider)).toBe(false);
  });

  it('does not reflect particles already moving out of the collider', () => {
    const solver = new EllipseCollisionSolver();
    const particle: VelocityParticle = { x: -70, y: 0, vx: -120, vy: 0 };
    expect(solver.resolve(particle, { ...collider, centerX: 0, centerY: 0, radiusX: 100, radiusY: 60, rotation: 0 }, false)).toBe(false);
    expect(particle.vx).toBe(-120);
  });

  it('treats a point on the ellipse boundary as outside', () => {
    const solver = new EllipseCollisionSolver();
    const axisCollider = { ...collider, centerX: 0, centerY: 0, radiusX: 100, radiusY: 60, rotation: 0 };
    expect(solver.isPointInside(100, 0, axisCollider)).toBe(false);
  });

  it('reflects particles correctly against a rotated face ellipse', () => {
    const solver = new EllipseCollisionSolver();
    const rotation = Math.PI / 4;
    const rotatedCollider = { ...collider, centerX: 0, centerY: 0, radiusX: 100, radiusY: 60, rotation };
    const axisX = Math.cos(rotation);
    const axisY = Math.sin(rotation);
    const particle: VelocityParticle = { x: -70 * axisX, y: -70 * axisY, vx: 120 * axisX, vy: 120 * axisY };
    expect(solver.resolve(particle, rotatedCollider, false)).toBe(true);
    expect(particle.vx * axisX + particle.vy * axisY).toBeLessThan(0);
    expect(solver.isPointInside(particle.x, particle.y, rotatedCollider)).toBe(false);
  });
});
