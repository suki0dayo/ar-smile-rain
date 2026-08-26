import type { PerformanceSettings, PresetName, Sensitivity } from './types';

export const HARD_LIMITS = {
  rain: { min: 20, max: 100 },
  firework: { min: 80, max: 800 },
} as const;

export const EXPRESSION_CONFIG = {
  smoothingAlpha: 0.35,
  faceLostGraceMs: 300,
  fireworkCooldownMs: 1200,
  thresholds: {
    laughSmileEnter: 0.48,
    laughJawEnter: 0.32,
    laughJawExit: 0.22,
    smileEnter: 0.42,
    smileExit: 0.28,
  },
  holds: {
    laughEnter: 150,
    smileEnter: 180,
    laughToSmile: 250,
    toNeutral: 350,
  },
} as const;

export const SENSITIVITY_OFFSETS: Record<Sensitivity, number> = {
  low: 0.04,
  medium: 0,
  high: -0.04,
};

export const PRESETS: Record<Exclude<PresetName, 'custom'>, PerformanceSettings> = {
  eco: {
    preset: 'eco',
    inferenceFps: 12,
    renderFps: 30,
    inferenceSize: 256,
    maxDpr: 1,
    rainIntensity: 55,
    fireworkParticlesPerBurst: 180,
    sensitivity: 'medium',
    autoGovernor: true,
    debugCollider: false,
  },
  balanced: {
    preset: 'balanced',
    inferenceFps: 15,
    renderFps: 45,
    inferenceSize: 256,
    maxDpr: 1.5,
    rainIntensity: 70,
    fireworkParticlesPerBurst: 320,
    sensitivity: 'medium',
    autoGovernor: true,
    debugCollider: false,
  },
  quality: {
    preset: 'quality',
    inferenceFps: 20,
    renderFps: 60,
    inferenceSize: 320,
    maxDpr: 2,
    rainIntensity: 85,
    fireworkParticlesPerBurst: 600,
    sensitivity: 'medium',
    autoGovernor: true,
    debugCollider: false,
  },
};

export const DEFAULT_SETTINGS: PerformanceSettings = { ...PRESETS.eco };
export const SETTINGS_STORAGE_KEY = 'smile-rain-performance-v2';
export const LEGACY_SETTINGS_STORAGE_KEY = 'smile-rain-performance-v1';

export function migrateRainIntensity(maxRainParticles: unknown): number {
  const particleCount = Number(maxRainParticles);
  if (!Number.isFinite(particleCount)) return DEFAULT_SETTINGS.rainIntensity;
  const migrated = Math.round(20 + ((particleCount - 50) / 450) * 80);
  return Math.min(HARD_LIMITS.rain.max, Math.max(HARD_LIMITS.rain.min, migrated));
}

export const COLLISION_CONFIG = {
  restitution: 0.65,
  energyRetention: 0.96,
  separationPx: 1.5,
  smoothingAlpha: 0.25,
} as const;

export const TRANSITION_CONFIG = {
  rainInMs: 400,
  rainOutMs: 500,
  flashDelayMs: 100,
} as const;

export const PARTICLE_CONFIG = {
  fireworkPoolLimit: HARD_LIMITS.firework.max,
  fireworkGravity: 110,
  fireworkPalette: [0xffd36a, 0xff70ad, 0x62e9ff],
} as const;
