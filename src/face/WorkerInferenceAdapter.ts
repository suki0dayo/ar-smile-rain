import type { FaceInferenceResult } from '../types';

interface PendingRequest {
  resolve: (result: FaceInferenceResult) => void;
  reject: (error: Error) => void;
}

export class WorkerInferenceAdapter {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private pending = new Map<number, PendingRequest>();

  initialize(wasmBaseUrl: string, modelUrl: string): Promise<void> {
    this.worker = new Worker(new URL('../workers/face.worker.ts', import.meta.url), { type: 'module' });
    return new Promise((resolve, reject) => {
      if (!this.worker) return reject(new Error('无法创建推理 Worker'));
      const timeout = window.setTimeout(() => reject(new Error('Worker 模型加载超时')), 15_000);
      this.worker.onmessage = (event: MessageEvent) => {
        const message = event.data as {
          type: string;
          id?: number;
          result?: FaceInferenceResult;
          message?: string;
        };
        if (message.type === 'ready') {
          window.clearTimeout(timeout);
          resolve();
          return;
        }
        if (message.type === 'init-error') {
          window.clearTimeout(timeout);
          reject(new Error(message.message ?? 'Worker 初始化失败'));
          return;
        }
        if (message.id === undefined) return;
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.type === 'result' && message.result) pending.resolve(message.result);
        else pending.reject(new Error(message.message ?? 'Worker 推理失败'));
      };
      this.worker.onerror = (event) => reject(new Error(event.message || 'Worker 运行失败'));
      this.worker.postMessage({ type: 'init', wasmBaseUrl, modelUrl });
    });
  }

  infer(bitmap: ImageBitmap, timestampMs: number): Promise<FaceInferenceResult> {
    if (!this.worker) {
      bitmap.close();
      return Promise.reject(new Error('推理 Worker 尚未初始化'));
    }
    const id = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker?.postMessage({ type: 'infer', id, bitmap, timestampMs }, [bitmap]);
    });
  }

  destroy(): void {
    this.worker?.postMessage({ type: 'destroy' });
    this.worker?.terminate();
    this.worker = null;
    for (const request of this.pending.values()) request.reject(new Error('Worker 已销毁'));
    this.pending.clear();
  }
}
