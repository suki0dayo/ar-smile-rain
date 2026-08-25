import { EXPRESSION_CONFIG, TRANSITION_CONFIG } from '../config';
import type { ExpressionEvent, ExpressionState } from '../types';

export interface TransitionFrame {
  rainIntensity: number;
  triggerFirework: boolean;
  triggerFlash: boolean;
}

export class TransitionController {
  private rainIntensity = 0;
  private rainFrom = 0;
  private rainTarget = 0;
  private rainTransitionStart = 0;
  private rainTransitionDuration = 1;
  private pendingFireworkAt: number | null = null;
  private lastFireworkAt = Number.NEGATIVE_INFINITY;
  private state: ExpressionState = 'NO_FACE';

  handle(event: ExpressionEvent): void {
    this.state = event.current;
    if (event.current === 'SMILE') this.setRainTarget(1, event.timestampMs, event.previous === 'NEUTRAL' ? TRANSITION_CONFIG.rainInMs : TRANSITION_CONFIG.rainOutMs);
    else this.setRainTarget(0, event.timestampMs, event.current === 'LAUGH' ? TRANSITION_CONFIG.rainOutMs : TRANSITION_CONFIG.rainInMs);

    if (event.current === 'LAUGH' && event.previous !== 'LAUGH' && this.shouldTriggerFirework(event.timestampMs)) {
      this.pendingFireworkAt = event.timestampMs + TRANSITION_CONFIG.flashDelayMs;
    }
  }

  update(now: number): TransitionFrame {
    const elapsed = now - this.rainTransitionStart;
    const progress = Math.min(1, Math.max(0, elapsed / this.rainTransitionDuration));
    const eased = progress * progress * (3 - 2 * progress);
    this.rainIntensity = this.rainFrom + (this.rainTarget - this.rainFrom) * eased;

    let triggerFirework = false;
    let triggerFlash = false;
    if (this.pendingFireworkAt !== null) {
      const flashAt = this.pendingFireworkAt - TRANSITION_CONFIG.flashDelayMs;
      triggerFlash = now >= flashAt && now - flashAt < 50;
      if (now >= this.pendingFireworkAt) {
        triggerFirework = true;
        this.lastFireworkAt = now;
        this.pendingFireworkAt = null;
      }
    }
    return { rainIntensity: this.rainIntensity, triggerFirework, triggerFlash };
  }

  shouldTriggerFirework(now: number): boolean {
    return now - this.lastFireworkAt >= EXPRESSION_CONFIG.fireworkCooldownMs && this.pendingFireworkAt === null;
  }

  get currentState(): ExpressionState { return this.state; }

  private setRainTarget(target: number, now: number, duration: number): void {
    this.update(now);
    this.rainFrom = this.rainIntensity;
    this.rainTarget = target;
    this.rainTransitionStart = now;
    this.rainTransitionDuration = Math.max(1, duration);
  }
}
