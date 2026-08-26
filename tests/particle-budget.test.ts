import { describe, expect, it, vi } from 'vitest';
import { ParticlePool } from '../src/effects/ParticlePool';
import { PerformanceGovernor } from '../src/performance/PerformanceGovernor';
import { migrateRainIntensity, PRESETS } from '../src/config';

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
  it('reduces the effective firework budget without mutating saved settings or rain strength', () => {
    const source = { ...PRESETS.balanced };
    const onDegrade = vi.fn();
    const governor = new PerformanceGovernor(source, onDegrade);
    governor.evaluate(0, 25);
    const effective = governor.evaluate(2001, 25);
    expect(effective.budgetScale).toBe(0.75);
    expect(source.rainIntensity).toBe(PRESETS.balanced.rainIntensity);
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

describe('rain setting migration', () => {
  it('maps the legacy particle range into the v2 percentage range', () => {
    expect(migrateRainIntensity(50)).toBe(20);
    expect(migrateRainIntensity(220)).toBe(50);
    expect(migrateRainIntensity(500)).toBe(100);
  });

  it('clamps legacy outliers and falls back for invalid values', () => {
    expect(migrateRainIntensity(-500)).toBe(20);
    expect(migrateRainIntensity(5000)).toBe(100);
    expect(migrateRainIntensity('invalid')).toBe(PRESETS.eco.rainIntensity);
  });
});
