import { EXPRESSION_CONFIG, SENSITIVITY_OFFSETS } from '../config';
import type { ExpressionEvent, ExpressionScores, ExpressionState, Sensitivity } from '../types';

interface Candidate {
  state: ExpressionState;
  since: number;
  holdMs: number;
}

export class ExpressionStateMachine {
  private state: ExpressionState = 'NO_FACE';
  private candidate: Candidate | null = null;
  private lostAt: number | null = null;
  private sensitivity: Sensitivity;

  constructor(sensitivity: Sensitivity = 'medium') {
    this.sensitivity = sensitivity;
  }

  get current(): ExpressionState {
    return this.state;
  }

  setSensitivity(value: Sensitivity): void {
    this.sensitivity = value;
    this.candidate = null;
  }

  update(scores: ExpressionScores, detected: boolean, now: number): ExpressionEvent | null {
    if (!detected) {
      this.candidate = null;
      this.lostAt ??= now;
      if (now - this.lostAt >= EXPRESSION_CONFIG.faceLostGraceMs && this.state !== 'NO_FACE') {
        return this.transition('NO_FACE', now);
      }
      return null;
    }

    this.lostAt = null;
    if (this.state === 'NO_FACE') {
      return this.transition('NEUTRAL', now);
    }

    const desired = this.getDesiredTransition(scores);
    if (!desired || desired.state === this.state) {
      this.candidate = null;
      return null;
    }

    if (!this.candidate || this.candidate.state !== desired.state) {
      this.candidate = { ...desired, since: now };
      return null;
    }

    if (now - this.candidate.since >= this.candidate.holdMs) {
      return this.transition(this.candidate.state, now);
    }
    return null;
  }

  private getDesiredTransition(scores: ExpressionScores): Omit<Candidate, 'since'> | null {
    const offset = SENSITIVITY_OFFSETS[this.sensitivity];
    const threshold = EXPRESSION_CONFIG.thresholds;
    const hold = EXPRESSION_CONFIG.holds;
    const isLaugh = scores.smile >= threshold.laughSmileEnter + offset
      && scores.jaw >= threshold.laughJawEnter + offset;
    const isSmile = scores.smile >= threshold.smileEnter + offset;
    const smileExited = scores.smile <= threshold.smileExit + offset;
    const keepsSmile = !smileExited;

    if (this.state !== 'LAUGH' && isLaugh) {
      return { state: 'LAUGH', holdMs: hold.laughEnter };
    }

    if (this.state === 'NEUTRAL') {
      return isSmile ? { state: 'SMILE', holdMs: hold.smileEnter } : null;
    }

    if (this.state === 'SMILE') {
      return smileExited ? { state: 'NEUTRAL', holdMs: hold.toNeutral } : null;
    }

    if (this.state === 'LAUGH') {
      if (scores.jaw <= threshold.laughJawExit + offset && keepsSmile) {
        return { state: 'SMILE', holdMs: hold.laughToSmile };
      }
      if (smileExited) {
        return { state: 'NEUTRAL', holdMs: hold.toNeutral };
      }
    }

    return null;
  }

  private transition(next: ExpressionState, now: number): ExpressionEvent {
    const previous = this.state;
    this.state = next;
    this.candidate = null;
    return { previous, current: next, timestampMs: now };
  }
}
