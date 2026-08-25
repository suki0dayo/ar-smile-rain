import type { EffectivePerformanceSettings, PerformanceSettings } from '../types';

export class PerformanceGovernor {
  private source: PerformanceSettings;
  private effective: EffectivePerformanceSettings;
  private lowSince: number | null = null;
  private lastDegradeAt = Number.NEGATIVE_INFINITY;
  private stage = 0;

  constructor(settings: PerformanceSettings, private readonly onDegrade: (settings: EffectivePerformanceSettings) => void) {
    this.source = { ...settings };
    this.effective = { ...settings, budgetScale: 1 };
  }

  updateSource(settings: PerformanceSettings): EffectivePerformanceSettings {
    this.source = { ...settings };
    this.effective = { ...settings, budgetScale: 1 };
    this.lowSince = null;
    this.stage = 0;
    return { ...this.effective };
  }

  evaluate(now: number, averageFps: number): EffectivePerformanceSettings {
    if (!this.source.autoGovernor) return { ...this.effective };
    const belowTarget = averageFps < this.effective.renderFps * 0.75;
    if (!belowTarget) {
      this.lowSince = null;
      return { ...this.effective };
    }
    this.lowSince ??= now;
    if (now - this.lowSince < 2000 || now - this.lastDegradeAt < 5000) return { ...this.effective };

    if (averageFps < 20) {
      this.effective.renderFps = 30;
      this.effective.inferenceFps = 10;
      this.effective.budgetScale = Math.min(this.effective.budgetScale, 0.75);
      this.stage = Math.max(this.stage, 3);
    } else if (this.stage === 0) {
      this.effective.budgetScale = 0.75;
      this.stage = 1;
    } else if (this.stage === 1) {
      this.effective.maxDpr = lowerDpr(this.effective.maxDpr);
      this.stage = 2;
    } else {
      return { ...this.effective };
    }

    this.lastDegradeAt = now;
    this.lowSince = null;
    this.onDegrade({ ...this.effective });
    return { ...this.effective };
  }

  get settings(): EffectivePerformanceSettings { return { ...this.effective }; }
}

function lowerDpr(value: 1 | 1.5 | 2): 1 | 1.5 | 2 {
  if (value === 2) return 1.5;
  return 1;
}
