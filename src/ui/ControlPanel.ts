import {
  DEFAULT_SETTINGS,
  HARD_LIMITS,
  LEGACY_SETTINGS_STORAGE_KEY,
  migrateRainIntensity,
  PRESETS,
  SETTINGS_STORAGE_KEY,
} from '../config';
import type { PerformanceSettings, PresetName } from '../types';

export class ControlPanel {
  private settings = loadSettings();
  private readonly panel = getElement<HTMLElement>('settings-panel');
  private readonly scrim = getElement<HTMLButtonElement>('panel-scrim');
  private readonly toggle = getElement<HTMLButtonElement>('settings-toggle');

  constructor(private readonly onChange: (settings: PerformanceSettings) => void) {
    this.bindPanel();
    this.bindSettings();
    this.sync();
  }

  get current(): PerformanceSettings { return { ...this.settings }; }

  private bindPanel(): void {
    this.toggle.addEventListener('click', () => this.open());
    getElement<HTMLButtonElement>('settings-close').addEventListener('click', () => this.close());
    this.scrim.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.close();
    });
  }

  private bindSettings(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
      button.addEventListener('click', () => {
        const name = button.dataset.preset as Exclude<PresetName, 'custom'>;
        this.settings = { ...PRESETS[name] };
        this.commit();
      });
    }

    getElement<HTMLInputElement>('rain-intensity').addEventListener('input', (event) => {
      this.settings.rainIntensity = clamp(Number((event.target as HTMLInputElement).value), HARD_LIMITS.rain.min, HARD_LIMITS.rain.max);
      this.markCustomAndCommit();
    });
    getElement<HTMLInputElement>('firework-count').addEventListener('input', (event) => {
      this.settings.fireworkParticlesPerBurst = clamp(Number((event.target as HTMLInputElement).value), HARD_LIMITS.firework.min, HARD_LIMITS.firework.max);
      this.markCustomAndCommit();
    });
    getElement<HTMLSelectElement>('render-fps').addEventListener('change', (event) => {
      this.settings.renderFps = Number((event.target as HTMLSelectElement).value) as 30 | 45 | 60;
      this.markCustomAndCommit();
    });
    getElement<HTMLSelectElement>('inference-fps').addEventListener('change', (event) => {
      this.settings.inferenceFps = Number((event.target as HTMLSelectElement).value) as 10 | 12 | 15 | 20;
      this.markCustomAndCommit();
    });
    getElement<HTMLSelectElement>('clarity').addEventListener('change', (event) => {
      this.settings.maxDpr = Number((event.target as HTMLSelectElement).value) as 1 | 1.5 | 2;
      this.markCustomAndCommit();
    });
    getElement<HTMLSelectElement>('sensitivity').addEventListener('change', (event) => {
      this.settings.sensitivity = (event.target as HTMLSelectElement).value as PerformanceSettings['sensitivity'];
      this.markCustomAndCommit();
    });
    getElement<HTMLInputElement>('auto-governor').addEventListener('change', (event) => {
      this.settings.autoGovernor = (event.target as HTMLInputElement).checked;
      this.markCustomAndCommit();
    });
    getElement<HTMLInputElement>('debug-collider').addEventListener('change', (event) => {
      this.settings.debugCollider = (event.target as HTMLInputElement).checked;
      this.markCustomAndCommit();
    });
  }

  private open(): void {
    this.panel.classList.add('open');
    this.scrim.classList.add('open');
    this.panel.setAttribute('aria-hidden', 'false');
    this.toggle.setAttribute('aria-expanded', 'true');
  }

  private close(): void {
    this.panel.classList.remove('open');
    this.scrim.classList.remove('open');
    this.panel.setAttribute('aria-hidden', 'true');
    this.toggle.setAttribute('aria-expanded', 'false');
  }

  private markCustomAndCommit(): void {
    this.settings.preset = 'custom';
    this.commit();
  }

  private commit(): void {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    this.sync();
    this.onChange({ ...this.settings });
  }

  private sync(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
      button.classList.toggle('active', button.dataset.preset === this.settings.preset);
    }
    setInputValue('rain-intensity', this.settings.rainIntensity);
    setText('rain-intensity-value', `${this.settings.rainIntensity}%`);
    setInputValue('firework-count', this.settings.fireworkParticlesPerBurst);
    setText('firework-count-value', this.settings.fireworkParticlesPerBurst);
    setInputValue('render-fps', this.settings.renderFps);
    setInputValue('inference-fps', this.settings.inferenceFps);
    setInputValue('clarity', this.settings.maxDpr);
    setInputValue('sensitivity', this.settings.sensitivity);
    getElement<HTMLInputElement>('auto-governor').checked = this.settings.autoGovernor;
    getElement<HTMLInputElement>('debug-collider').checked = this.settings.debugCollider;
  }
}

function loadSettings(): PerformanceSettings {
  try {
    const currentRaw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const legacyRaw = currentRaw ? null : localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    const raw = currentRaw ?? legacyRaw;
    if (!raw) return { ...DEFAULT_SETTINGS };
    const stored = JSON.parse(raw) as Partial<PerformanceSettings> & { maxRainParticles?: number };
    const { maxRainParticles: legacyRainParticles, ...storedSettings } = stored;
    const renderFps = [30, 45, 60].includes(Number(stored.renderFps)) ? Number(stored.renderFps) as 30 | 45 | 60 : DEFAULT_SETTINGS.renderFps;
    const inferenceFps = [10, 12, 15, 20].includes(Number(stored.inferenceFps)) ? Number(stored.inferenceFps) as 10 | 12 | 15 | 20 : DEFAULT_SETTINGS.inferenceFps;
    const maxDpr = [1, 1.5, 2].includes(Number(stored.maxDpr)) ? Number(stored.maxDpr) as 1 | 1.5 | 2 : DEFAULT_SETTINGS.maxDpr;
    const loaded: PerformanceSettings = {
      ...DEFAULT_SETTINGS,
      ...storedSettings,
      renderFps,
      inferenceFps,
      maxDpr,
      inferenceSize: stored.inferenceSize === 320 ? 320 : 256,
      rainIntensity: currentRaw
        ? clampOrFallback(Number(stored.rainIntensity), HARD_LIMITS.rain.min, HARD_LIMITS.rain.max, DEFAULT_SETTINGS.rainIntensity)
        : migrateRainIntensity(legacyRainParticles),
      fireworkParticlesPerBurst: clamp(Number(stored.fireworkParticlesPerBurst), HARD_LIMITS.firework.min, HARD_LIMITS.firework.max),
      sensitivity: ['low', 'medium', 'high'].includes(String(stored.sensitivity)) ? stored.sensitivity as PerformanceSettings['sensitivity'] : 'medium',
      preset: ['eco', 'balanced', 'quality', 'custom'].includes(String(stored.preset)) ? stored.preset as PresetName : 'custom',
      autoGovernor: stored.autoGovernor !== false,
      debugCollider: stored.debugCollider === true,
    };
    if (!currentRaw && legacyRaw) localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(loaded));
    return loaded;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`缺少界面元素 #${id}`);
  return element as T;
}

function setInputValue(id: string, value: string | number): void {
  getElement<HTMLInputElement | HTMLSelectElement>(id).value = String(value);
}

function setText(id: string, value: string | number): void {
  getElement<HTMLElement>(id).textContent = String(value);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function clampOrFallback(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? clamp(value, min, max) : fallback;
}
