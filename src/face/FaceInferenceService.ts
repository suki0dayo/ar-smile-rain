import type { FaceInferenceResult, PerformanceSettings } from '../types';
import { MainThreadInferenceAdapter } from './MainThreadInferenceAdapter';
import { WorkerInferenceAdapter } from './WorkerInferenceAdapter';

export class FaceInferenceService {
  private workerAdapter: WorkerInferenceAdapter | null = null;
  private mainAdapter: MainThreadInferenceAdapter | null = null;
  private mode: 'worker' | 'main' = 'worker';
  private busy = false;
  private lastSampleAt = 0;
  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d', { alpha: false });

  constructor(
    private readonly video: HTMLVideoElement,
    private settings: PerformanceSettings,
    private readonly onResult: (result: FaceInferenceResult) => void,
    private readonly onCompatibilityMode: () => void,
  ) {}

  async initialize(): Promise<void> {
    const base = import.meta.env.BASE_URL;
    const wasmBaseUrl = new URL(`${base}wasm`, window.location.href).href;
    const modelUrl = new URL(`${base}models/face_landmarker.task`, window.location.href).href;
    if ('Worker' in window && 'createImageBitmap' in window) {
      try {
        this.workerAdapter = new WorkerInferenceAdapter();
        await this.workerAdapter.initialize(wasmBaseUrl, modelUrl);
        this.mode = 'worker';
        return;
      } catch {
        this.workerAdapter?.destroy();
        this.workerAdapter = null;
      }
    }

    this.mainAdapter = new MainThreadInferenceAdapter();
    await this.mainAdapter.initialize(wasmBaseUrl, modelUrl);
    this.mode = 'main';
    this.onCompatibilityMode();
  }

  updateSettings(settings: PerformanceSettings): void {
    this.settings = settings;
  }

  sample(now: number): void {
    const inferenceFps = this.mode === 'main' ? Math.min(10, this.settings.inferenceFps) : this.settings.inferenceFps;
    if (this.busy || now - this.lastSampleAt < 1000 / inferenceFps || this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    this.busy = true;
    this.lastSampleAt = now;
    void this.capture(now).then(this.onResult).catch(() => undefined).finally(() => { this.busy = false; });
  }

  private async capture(timestampMs: number): Promise<FaceInferenceResult> {
    const size = this.settings.inferenceSize;
    const crop = getSquareCrop(this.video.videoWidth, this.video.videoHeight);
    if (this.mode === 'worker' && this.workerAdapter) {
      const bitmap = await createImageBitmap(
        this.video,
        crop.x,
        crop.y,
        crop.size,
        crop.size,
        { resizeWidth: size, resizeHeight: size, resizeQuality: 'low' },
      );
      return this.workerAdapter.infer(bitmap, timestampMs);
    }

    if (!this.mainAdapter || !this.context) throw new Error('主线程推理不可用');
    this.canvas.width = size;
    this.canvas.height = size;
    this.context.drawImage(this.video, crop.x, crop.y, crop.size, crop.size, 0, 0, size, size);
    return this.mainAdapter.infer(this.canvas, timestampMs);
  }

  destroy(): void {
    this.workerAdapter?.destroy();
    this.mainAdapter?.destroy();
    this.workerAdapter = null;
    this.mainAdapter = null;
  }
}

function getSquareCrop(width: number, height: number): { x: number; y: number; size: number } {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 2, size };
}
