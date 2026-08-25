import { Application, Graphics, Rectangle, Texture } from 'pixi.js';
import type { EffectivePerformanceSettings, HeadCollider } from '../types';
import { FireworkEmitter } from '../effects/FireworkEmitter';
import { RainEmitter } from '../effects/RainEmitter';

export class EffectsRenderer {
  private readonly app = new Application();
  private rain: RainEmitter | null = null;
  private fireworks: FireworkEmitter | null = null;
  private readonly debugGraphics = new Graphics();
  private width = 1;
  private height = 1;
  private resolution = 1;

  constructor(private readonly host: HTMLElement) {}

  async initialize(settings: EffectivePerformanceSettings): Promise<void> {
    this.width = this.host.clientWidth || window.innerWidth;
    this.height = this.host.clientHeight || window.innerHeight;
    this.resolution = Math.min(window.devicePixelRatio || 1, settings.maxDpr);
    await this.app.init({
      width: this.width,
      height: this.height,
      resolution: this.resolution,
      autoDensity: true,
      autoStart: false,
      backgroundAlpha: 0,
      antialias: false,
      preference: 'webgl',
      powerPreference: 'high-performance',
    });
    this.host.appendChild(this.app.canvas);
    this.rain = new RainEmitter(createRainTexture());
    this.fireworks = new FireworkEmitter(createSparkTexture());
    this.app.stage.addChild(this.rain.container, this.fireworks.container, this.debugGraphics);
    this.resize(settings.maxDpr);
  }

  resize(maxDpr: 1 | 1.5 | 2): void {
    if (!this.app.renderer) return;
    this.width = this.host.clientWidth || window.innerWidth;
    this.height = this.host.clientHeight || window.innerHeight;
    this.resolution = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.app.renderer.resize(this.width, this.height, this.resolution);
    const bounds = new Rectangle(-100, -160, this.width + 200, this.height + 320);
    if (this.rain) this.rain.container.boundsArea = bounds;
    if (this.fireworks) this.fireworks.container.boundsArea = bounds;
  }

  update(
    deltaSeconds: number,
    rainIntensity: number,
    triggerFirework: boolean,
    settings: EffectivePerformanceSettings,
    collider: HeadCollider,
    emitting: boolean,
  ): void {
    const rainBudget = Math.max(0, Math.floor(settings.maxRainParticles * settings.budgetScale));
    const fireworkBudget = Math.max(0, Math.floor(settings.fireworkParticlesPerBurst * settings.budgetScale));
    this.rain?.update(deltaSeconds, this.width, this.height, rainIntensity, rainBudget, emitting);
    if (triggerFirework && emitting) this.fireworks?.burst(this.width, this.height, fireworkBudget);
    this.fireworks?.update(deltaSeconds, this.width, this.height, collider);
    this.drawCollider(collider, settings.debugCollider);
  }

  render(): void {
    this.app.render();
  }

  destroy(): void {
    this.app.destroy(true, { children: true, texture: true, textureSource: true });
  }

  private drawCollider(collider: HeadCollider, enabled: boolean): void {
    this.debugGraphics.clear();
    if (!enabled || !collider.visible) return;
    this.debugGraphics.position.set(collider.centerX, collider.centerY);
    this.debugGraphics.rotation = collider.rotation;
    this.debugGraphics.ellipse(0, 0, collider.radiusX, collider.radiusY);
    this.debugGraphics.stroke({ color: 0x8bf8ef, width: 2, alpha: 0.88 });
    this.debugGraphics.circle(0, 0, 3).fill({ color: 0xffdf91, alpha: 0.95 });
  }

  get particleCounts(): { rain: number; fireworks: number } {
    return { rain: this.rain?.activeCount ?? 0, fireworks: this.fireworks?.activeCount ?? 0 };
  }
}

function createRainTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createLinearGradient(4, 0, 4, 32);
    gradient.addColorStop(0, 'rgba(196,247,255,0)');
    gradient.addColorStop(0.35, 'rgba(196,247,255,0.52)');
    gradient.addColorStop(1, 'rgba(236,253,255,0.98)');
    context.strokeStyle = gradient;
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(4, 1);
    context.lineTo(4, 30);
    context.stroke();
  }
  return Texture.from(canvas);
}

function createSparkTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.98)');
    gradient.addColorStop(0.46, 'rgba(255,255,255,0.52)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
  }
  return Texture.from(canvas);
}
