import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { PARTICLE_CONFIG } from '../config';
import { EllipseCollisionSolver } from '../physics/EllipseCollisionSolver';
import type { HeadCollider } from '../types';
import { ParticlePool } from './ParticlePool';
import { computeBurstCenters } from './FireworkPlacement';

interface FireworkParticle {
  view: Particle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  headScale: number;
  trailScale: number;
  activeIndex: number;
}

export class FireworkEmitter {
  readonly container: ParticleContainer<Particle>;
  private readonly pool: ParticlePool<FireworkParticle>;
  private readonly active: FireworkParticle[] = [];
  private readonly collision = new EllipseCollisionSolver();

  constructor(texture: Texture) {
    this.container = new ParticleContainer<Particle>({
      texture,
      dynamicProperties: { position: true, rotation: true, vertex: true, color: true },
    });
    this.container.blendMode = 'add';
    this.pool = new ParticlePool(PARTICLE_CONFIG.fireworkPoolLimit, () => {
      const view = new Particle({ texture, anchorX: 0.5, anchorY: 1, alpha: 0 });
      this.container.addParticle(view);
      return { view, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, headScale: 1, trailScale: 1, activeIndex: -1 };
    });
  }

  burst(width: number, height: number, requestedCount: number, collider: HeadCollider): void {
    const available = this.pool.capacity - this.pool.activeCount;
    const count = Math.min(requestedCount, available);
    if (count <= 0) return;
    const centers = computeBurstCenters(width, height, collider);
    const counts = [Math.ceil(count / 2), Math.floor(count / 2)];
    let paletteIndex = 0;

    for (let centerIndex = 0; centerIndex < centers.length; centerIndex += 1) {
      const center = centers[centerIndex];
      const localCount = counts[centerIndex] ?? 0;
      if (!center || localCount <= 0) continue;
      for (let index = 0; index < localCount; index += 1) {
        const particle = this.pool.acquire();
        if (!particle) return;
        const angle = (index / localCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const direction = biasedDirection(angle, center.x, center.y, collider);
        const speed = 135 + Math.pow(Math.random(), 0.38) * 320;
        particle.x = center.x + (Math.random() - 0.5) * 6;
        particle.y = center.y + (Math.random() - 0.5) * 6;
        particle.vx = direction.x * speed;
        particle.vy = direction.y * speed - 38;
        particle.age = 0;
        particle.life = 1.15 + Math.random() * 1.25;
        particle.headScale = 0.42 + Math.random() * 0.33;
        particle.trailScale = 0.28 + Math.random() * 0.34;
        particle.activeIndex = this.active.length;
        particle.view.x = particle.x;
        particle.view.y = particle.y;
        particle.view.rotation = Math.atan2(particle.vy, particle.vx) - Math.PI / 2;
        particle.view.scaleX = particle.headScale;
        particle.view.scaleY = particle.trailScale;
        particle.view.tint = PARTICLE_CONFIG.fireworkPalette[paletteIndex % PARTICLE_CONFIG.fireworkPalette.length] ?? 0xffffff;
        particle.view.alpha = 1;
        this.active.push(particle);
        paletteIndex += 1;
      }
    }
  }

  update(deltaSeconds: number, width: number, height: number, collider: HeadCollider): void {
    const delta = Math.min(deltaSeconds, 0.05);
    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const particle = this.active[index];
      if (!particle) continue;
      particle.age += delta;
      particle.vy += PARTICLE_CONFIG.fireworkGravity * delta;
      particle.vx *= Math.pow(0.988, delta * 60);
      particle.vy *= Math.pow(0.992, delta * 60);
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      if (collider.visible) this.collision.resolve(particle, collider);

      const progress = particle.age / particle.life;
      particle.view.x = particle.x;
      particle.view.y = particle.y;
      particle.view.rotation = Math.atan2(particle.vy, particle.vx) - Math.PI / 2;
      particle.view.alpha = Math.max(0, 1 - progress * progress);
      const decay = 1 - Math.max(0, progress - 0.58) * 0.72;
      particle.view.scaleX = particle.headScale * decay;
      particle.view.scaleY = particle.trailScale * (1 - progress * 0.38) * decay;

      if (progress >= 1 || particle.y > height + 90 || particle.x < -90 || particle.x > width + 90) this.release(index);
    }
  }

  private release(index: number): void {
    const particle = this.active[index];
    const last = this.active.pop();
    if (!particle) return;
    if (last && last !== particle) {
      this.active[index] = last;
      last.activeIndex = index;
    }
    particle.view.alpha = 0;
    particle.activeIndex = -1;
    this.pool.release(particle);
  }

  get activeCount(): number { return this.active.length; }
}

function biasedDirection(angle: number, centerX: number, centerY: number, collider: HeadCollider): { x: number; y: number } {
  const radialX = Math.cos(angle);
  const radialY = Math.sin(angle);
  if (!collider.visible) return { x: radialX, y: radialY };

  const towardX = collider.centerX - centerX;
  const towardY = collider.centerY - centerY;
  const towardLength = Math.hypot(towardX, towardY) || 1;
  const mixedX = radialX * 0.75 + (towardX / towardLength) * 0.25;
  const mixedY = radialY * 0.75 + (towardY / towardLength) * 0.25;
  const mixedLength = Math.hypot(mixedX, mixedY) || 1;
  return { x: mixedX / mixedLength, y: mixedY / mixedLength };
}
