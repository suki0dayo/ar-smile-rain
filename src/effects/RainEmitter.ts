import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { PARTICLE_CONFIG } from '../config';
import { ParticlePool } from './ParticlePool';

interface RainParticle {
  view: Particle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
  activeIndex: number;
}

export class RainEmitter {
  readonly container: ParticleContainer<Particle>;
  private readonly pool: ParticlePool<RainParticle>;
  private readonly active: RainParticle[] = [];
  private emissionCarry = 0;

  constructor(texture: Texture) {
    this.container = new ParticleContainer<Particle>({
      texture,
      dynamicProperties: { position: true, rotation: true, vertex: true, color: true },
    });
    this.pool = new ParticlePool(PARTICLE_CONFIG.rainPoolLimit, () => {
      const view = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, alpha: 0, tint: 0xc9f7ff });
      this.container.addParticle(view);
      return { view, x: 0, y: 0, vx: 0, vy: 0, length: 1, alpha: 0, activeIndex: -1 };
    });
  }

  update(deltaSeconds: number, width: number, height: number, intensity: number, maxParticles: number, emitting: boolean): void {
    const delta = Math.min(deltaSeconds, 0.05);
    if (emitting && intensity > 0) {
      const scaledRate = PARTICLE_CONFIG.rainEmissionPerSecond * (maxParticles / 120) * intensity;
      this.emissionCarry += scaledRate * delta;
      let spawnCount = Math.floor(this.emissionCarry);
      this.emissionCarry -= spawnCount;
      while (spawnCount > 0 && this.active.length < maxParticles) {
        if (!this.spawn(width)) break;
        spawnCount -= 1;
      }
    }

    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const particle = this.active[index];
      if (!particle) continue;
      particle.vx += Math.sin((particle.y + particle.x) * 0.006) * 2.4 * delta;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.view.x = particle.x;
      particle.view.y = particle.y;
      if (particle.y > height + particle.length || particle.x < -80 || particle.x > width + 80) this.release(index);
    }
  }

  private spawn(width: number): boolean {
    const particle = this.pool.acquire();
    if (!particle) return false;
    particle.x = Math.random() * (width + 80) - 40;
    particle.y = -20 - Math.random() * 120;
    particle.vx = 12 + Math.random() * 25;
    particle.vy = 430 + Math.random() * 250;
    particle.length = 13 + Math.random() * 17;
    particle.alpha = 0.28 + Math.random() * 0.45;
    particle.activeIndex = this.active.length;
    particle.view.x = particle.x;
    particle.view.y = particle.y;
    particle.view.rotation = -0.04 + Math.atan2(particle.vy, particle.vx) - Math.PI / 2;
    particle.view.scaleX = 0.42 + Math.random() * 0.28;
    particle.view.scaleY = particle.length / 32;
    particle.view.alpha = particle.alpha;
    this.active.push(particle);
    return true;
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
