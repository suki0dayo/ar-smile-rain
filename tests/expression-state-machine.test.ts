import { describe, expect, it } from 'vitest';
import { ExpressionStateMachine } from '../src/expression/ExpressionStateMachine';
import { TransitionController } from '../src/effects/TransitionController';
import type { ExpressionScores } from '../src/types';

const neutral: ExpressionScores = { smile: 0.1, jaw: 0.05, squint: 0.1, laugh: 0.085 };
const smile: ExpressionScores = { smile: 0.5, jaw: 0.12, squint: 0.2, laugh: 0.356 };
const laugh: ExpressionScores = { smile: 0.62, jaw: 0.48, squint: 0.32, laugh: 0.548 };

describe('ExpressionStateMachine', () => {
  it('uses hold times and hysteresis for neutral, smile, and laugh', () => {
    const machine = new ExpressionStateMachine();
    expect(machine.update(neutral, true, 0)?.current).toBe('NEUTRAL');

    expect(machine.update(smile, true, 10)).toBeNull();
    expect(machine.update(smile, true, 189)).toBeNull();
    expect(machine.update(smile, true, 190)?.current).toBe('SMILE');

    expect(machine.update(laugh, true, 200)).toBeNull();
    expect(machine.update(laugh, true, 349)).toBeNull();
    expect(machine.update(laugh, true, 350)?.current).toBe('LAUGH');

    const relaxedJaw = { ...smile, smile: 0.36, jaw: 0.18 };
    expect(machine.update(relaxedJaw, true, 400)).toBeNull();
    expect(machine.update(relaxedJaw, true, 649)).toBeNull();
    expect(machine.update(relaxedJaw, true, 650)?.current).toBe('SMILE');

    const almostNeutral = { ...neutral, smile: 0.3 };
    expect(machine.update(almostNeutral, true, 700)).toBeNull();
    expect(machine.current).toBe('SMILE');
    expect(machine.update(neutral, true, 710)).toBeNull();
    expect(machine.update(neutral, true, 1060)?.current).toBe('NEUTRAL');
  });

  it('emits the LAUGH rising edge once while laugh is held', () => {
    const machine = new ExpressionStateMachine();
    machine.update(neutral, true, 0);
    machine.update(laugh, true, 10);
    const entered = machine.update(laugh, true, 160);
    expect(entered).toMatchObject({ previous: 'NEUTRAL', current: 'LAUGH' });
    expect(machine.update(laugh, true, 320)).toBeNull();
    expect(machine.update(laugh, true, 800)).toBeNull();
  });

  it('keeps the last state for a short face loss, then reports no face', () => {
    const machine = new ExpressionStateMachine();
    machine.update(neutral, true, 0);
    machine.update(smile, true, 10);
    machine.update(smile, true, 190);
    expect(machine.current).toBe('SMILE');
    expect(machine.update(neutral, false, 250)).toBeNull();
    expect(machine.current).toBe('SMILE');
    expect(machine.update(neutral, false, 549)).toBeNull();
    expect(machine.update(neutral, false, 550)?.current).toBe('NO_FACE');
  });
});

describe('TransitionController', () => {
  it('enforces the 1200ms cooldown between firework triggers', () => {
    const controller = new TransitionController();
    controller.handle({ previous: 'NEUTRAL', current: 'LAUGH', timestampMs: 0 });
    expect(controller.update(100).triggerFirework).toBe(true);

    controller.handle({ previous: 'LAUGH', current: 'SMILE', timestampMs: 200 });
    controller.handle({ previous: 'SMILE', current: 'LAUGH', timestampMs: 300 });
    expect(controller.update(500).triggerFirework).toBe(false);

    controller.handle({ previous: 'LAUGH', current: 'SMILE', timestampMs: 1200 });
    controller.handle({ previous: 'SMILE', current: 'LAUGH', timestampMs: 1300 });
    expect(controller.update(1400).triggerFirework).toBe(true);
  });
});
