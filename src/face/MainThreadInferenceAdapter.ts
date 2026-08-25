import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceInferenceResult } from '../types';
import { normalizeFaceResult } from './result';

export class MainThreadInferenceAdapter {
  private landmarker: FaceLandmarker | null = null;

  async initialize(wasmBaseUrl: string, modelUrl: string): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(wasmBaseUrl);
    try {
      this.landmarker = await createLandmarker(vision, modelUrl, 'GPU');
    } catch {
      this.landmarker = await createLandmarker(vision, modelUrl, 'CPU');
    }
  }

  infer(image: HTMLCanvasElement, timestampMs: number): FaceInferenceResult {
    if (!this.landmarker) throw new Error('Face Landmarker 尚未初始化');
    return normalizeFaceResult(this.landmarker.detectForVideo(image, timestampMs), timestampMs);
  }

  destroy(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}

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
