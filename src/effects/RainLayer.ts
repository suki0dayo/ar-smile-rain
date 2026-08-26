import { TilingSprite, type Texture } from 'pixi.js';

const RAIN_SPEED_Y = 780;
const RAIN_WIND_X = 28;

export class RainLayer {
  readonly view: TilingSprite;

  constructor(texture: Texture) {
    this.view = new TilingSprite({ texture, width: 1, height: 1 });
    this.view.alpha = 0;
    this.view.visible = false;
  }

  resize(width: number, height: number): void {
    this.view.width = width;
    this.view.height = height;
  }

  update(deltaSeconds: number, transitionIntensity: number, rainIntensity: number, emitting: boolean): void {
    if (!emitting || transitionIntensity <= 0.001) {
      this.view.alpha = 0;
      this.view.visible = false;
      return;
    }

    const delta = Math.min(deltaSeconds, 0.05);
    const strength = clamp((rainIntensity - 20) / 80, 0, 1);
    const speedScale = 0.9 + strength * 0.18;
    this.view.tilePosition.x += RAIN_WIND_X * speedScale * delta;
    this.view.tilePosition.y += RAIN_SPEED_Y * speedScale * delta;
    this.view.alpha = transitionIntensity * (0.48 + strength * 0.28);
    this.view.visible = true;
  }

  get activeCount(): number {
    return this.view.visible ? 1 : 0;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
