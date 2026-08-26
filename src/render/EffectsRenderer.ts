import { Application, Assets, Graphics, Rectangle, type Texture } from 'pixi.js';
import type { EffectivePerformanceSettings, HeadCollider } from '../types';
import { FireworkEmitter } from '../effects/FireworkEmitter';
import { RainLayer } from '../effects/RainLayer';

export class EffectsRenderer {
  private readonly app = new Application();
  private rain: RainLayer | null = null;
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
    const [rainTexture, cometTexture] = await Promise.all([
      Assets.load<Texture>(`${import.meta.env.BASE_URL}textures/rain-sheet.png`),
      Assets.load<Texture>(`${import.meta.env.BASE_URL}textures/firework-comet.png`),
    ]);
    this.rain = new RainLayer(rainTexture);
    this.fireworks = new FireworkEmitter(cometTexture);
    this.app.stage.addChild(this.rain.view, this.fireworks.container, this.debugGraphics);
    this.resize(settings.maxDpr);
  }

  resize(maxDpr: 1 | 1.5 | 2): void {
    if (!this.app.renderer) return;
    this.width = this.host.clientWidth || window.innerWidth;
    this.height = this.host.clientHeight || window.innerHeight;
    this.resolution = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.app.renderer.resize(this.width, this.height, this.resolution);
    const bounds = new Rectangle(-100, -160, this.width + 200, this.height + 320);
    this.rain?.resize(this.width, this.height);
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
    const fireworkBudget = Math.max(0, Math.floor(settings.fireworkParticlesPerBurst * settings.budgetScale));
    this.rain?.update(deltaSeconds, rainIntensity, settings.rainIntensity, emitting);
    if (triggerFirework && emitting) this.fireworks?.burst(this.width, this.height, fireworkBudget, collider);
    this.fireworks?.update(deltaSeconds, this.width, this.height, collider);
    this.drawCollider(collider, settings.debugCollider);
  }

  render(): void {
    this.app.render();
  }

  destroy(): void {
    this.app.destroy(true, { children: true, texture: false, textureSource: false });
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
