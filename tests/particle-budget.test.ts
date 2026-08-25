import { describe, expect, it, vi } from 'vitest';
import { ParticlePool } from '../src/effects/ParticlePool';
import { PerformanceGovernor } from '../src/performance/PerformanceGovernor';
import { PRESETS } from '../src/config';

describe('ParticlePool', () => {
  it('never grows beyond its hard capacity and reuses released objects', () => {
    let serial = 0;
    const pool = new ParticlePool(3, () => ({ id: serial++ }));
    const first = pool.acquire();
    const second = pool.acquire();
    const third = pool.acquire();
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(third).not.toBeNull();
    expect(pool.acquire()).toBeNull();
    expect(pool.totalCount).toBe(3);

    pool.release(second!);
    expect(pool.acquire()).toBe(second);
    expect(pool.totalCount).toBe(3);
  });
});

describe('PerformanceGovernor', () => {
  it('reduces effective particle budget without mutating saved settings', () => {
    const source = { ...PRESETS.balanced };
    const onDegrade = vi.fn();
    const governor = new PerformanceGovernor(source, onDegrade);
    governor.evaluate(0, 25);
    const effective = governor.evaluate(2001, 25);
    expect(effective.budgetScale).toBe(0.75);
    expect(source.maxRainParticles).toBe(PRESETS.balanced.maxRainParticles);
    expect(onDegrade).toHaveBeenCalledOnce();
  });

  it('forces 30/10 fps when sustained rendering drops below 20 fps', () => {
    const governor = new PerformanceGovernor({ ...PRESETS.quality }, () => undefined);
    governor.evaluate(0, 18);
    const effective = governor.evaluate(2001, 18);
    expect(effective.renderFps).toBe(30);
    expect(effective.inferenceFps).toBe(10);
    expect(effective.budgetScale).toBe(0.75);
  });
});
