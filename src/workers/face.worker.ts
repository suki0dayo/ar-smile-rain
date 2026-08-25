/// <reference lib="webworker" />
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { normalizeFaceResult } from '../face/result';

declare const self: DedicatedWorkerGlobalScope;
let landmarker: FaceLandmarker | null = null;

self.onmessage = async (event: MessageEvent) => {
  const message = event.data as
    | { type: 'init'; wasmBaseUrl: string; modelUrl: string }
    | { type: 'infer'; id: number; bitmap: ImageBitmap; timestampMs: number }
    | { type: 'destroy' };

  if (message.type === 'init') {
    try {
      const vision = await FilesetResolver.forVisionTasks(message.wasmBaseUrl);
      try {
        landmarker = await createLandmarker(vision, message.modelUrl, 'GPU');
      } catch {
        landmarker = await createLandmarker(vision, message.modelUrl, 'CPU');
      }
      self.postMessage({ type: 'ready' });
    } catch (error) {
      self.postMessage({ type: 'init-error', message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (message.type === 'infer') {
    try {
      if (!landmarker) throw new Error('Face Landmarker 尚未初始化');
      const result = landmarker.detectForVideo(message.bitmap, message.timestampMs);
      self.postMessage({ type: 'result', id: message.id, result: normalizeFaceResult(result, message.timestampMs) });
    } catch (error) {
      self.postMessage({ type: 'infer-error', id: message.id, message: error instanceof Error ? error.message : String(error) });
    } finally {
      message.bitmap.close();
    }
    return;
  }

  landmarker?.close();
  landmarker = null;
  self.close();
};

function createLandmarker(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  modelUrl: string,
  delegate: 'GPU' | 'CPU',
): Promise<FaceLandmarker> {
  return FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}
