import { EXPRESSION_CONFIG } from '../config';
import type { BlendshapeScores, ExpressionScores } from '../types';

export class ExpressionSmoother {
  private current: ExpressionScores = { smile: 0, jaw: 0, squint: 0, laugh: 0 };
  private initialized = false;

  update(raw: BlendshapeScores): ExpressionScores {
    const sample = {
      smile: (raw.mouthSmileLeft + raw.mouthSmileRight) / 2,
      jaw: raw.jawOpen,
      squint: (raw.eyeSquintLeft + raw.eyeSquintRight) / 2,
      laugh: 0,
    };
    sample.laugh = 0.6 * sample.smile + 0.3 * sample.jaw + 0.1 * sample.squint;

    if (!this.initialized) {
      this.current = sample;
      this.initialized = true;
      return { ...this.current };
    }

    const alpha = EXPRESSION_CONFIG.smoothingAlpha;
    this.current.smile = alpha * sample.smile + (1 - alpha) * this.current.smile;
    this.current.jaw = alpha * sample.jaw + (1 - alpha) * this.current.jaw;
    this.current.squint = alpha * sample.squint + (1 - alpha) * this.current.squint;
    this.current.laugh = alpha * sample.laugh + (1 - alpha) * this.current.laugh;
    return { ...this.current };
  }

  reset(): void {
    this.current = { smile: 0, jaw: 0, squint: 0, laugh: 0 };
    this.initialized = false;
  }
}
