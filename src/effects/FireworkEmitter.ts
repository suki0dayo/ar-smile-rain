import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { PARTICLE_CONFIG } from '../config';
import { EllipseCollisionSolver } from '../physics/EllipseCollisionSolver';
import type { HeadCollider } from '../types';
import { ParticlePool } from './ParticlePool';

interface FireworkParticle {
  view: Particle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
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
      dynamicProperties: { position: true, rotation: false, vertex: true, color: true },
    });
    this.container.blendMode = 'add';
    this.pool = new ParticlePool(PARTICLE_CONFIG.fireworkPoolLimit, () => {
      const view = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, alpha: 0 });
      this.container.addParticle(view);
      return { view, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, activeIndex: -1 };
    });
  }

  burst(width: number, height: number, requestedCount: number): void {
    const available = this.pool.capacity - this.pool.activeCount;
    const count = Math.min(requestedCount, available);
    if (count <= 0) return;
    const centerCount = Math.random() > 0.46 ? 2 : 1;
    const centers = centerCount === 2
      ? [
          { x: width * (0.14 + Math.random() * 0.12), y: height * (0.58 + Math.random() * 0.19) },
          { x: width * (0.74 + Math.random() * 0.12), y: height * (0.58 + Math.random() * 0.19) },
        ]
      : [{ x: width * (0.25 + Math.random() * 0.5), y: height * (0.58 + Math.random() * 0.2) }];

    for (let index = 0; index < count; index += 1) {
      const particle = this.pool.acquire();
      const center = centers[index % centers.length];
      if (!particle || !center) break;
      const angle = (index / count) * Math.PI * 2 * centerCount + (Math.random() - 0.5) * 0.22;
      const speed = 135 + Math.pow(Math.random(), 0.38) * 320;
      particle.x = center.x + (Math.random() - 0.5) * 8;
      particle.y = center.y + (Math.random() - 0.5) * 8;
      particle.vx = Math.cos(angle) * speed;
      particle.vy = Math.sin(angle) * speed - 38;
      particle.age = 0;
      particle.life = 1.15 + Math.random() * 1.25;
      particle.size = 0.32 + Math.random() * 0.72;
      particle.activeIndex = this.active.length;
      particle.view.x = particle.x;
      particle.view.y = particle.y;
      particle.view.scaleX = particle.size;
      particle.view.scaleY = particle.size;
      particle.view.tint = PARTICLE_CONFIG.fireworkPalette[index % PARTICLE_CONFIG.fireworkPalette.length] ?? 0xffffff;
      particle.view.alpha = 1;
      this.active.push(particle);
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
      particle.view.alpha = Math.max(0, 1 - progress * progress);
      const scale = particle.size * (1 - Math.max(0, progress - 0.58) * 0.72);
      particle.view.scaleX = scale;
      particle.view.scaleY = scale;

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
