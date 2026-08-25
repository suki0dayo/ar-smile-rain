import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import type { BlendshapeScores, FaceInferenceResult } from '../types';

const EMPTY_BLENDSHAPES: BlendshapeScores = {
  mouthSmileLeft: 0,
  mouthSmileRight: 0,
  jawOpen: 0,
  eyeSquintLeft: 0,
  eyeSquintRight: 0,
};

export function normalizeFaceResult(result: FaceLandmarkerResult, timestampMs: number): FaceInferenceResult {
  const face = result.faceLandmarks[0];
  const categories = result.faceBlendshapes[0]?.categories ?? [];
  if (!face) {
    return { timestampMs, detected: false, blendshapes: { ...EMPTY_BLENDSHAPES }, landmarks: [] };
  }

  const byName = new Map<string, number>();
  for (const category of categories) byName.set(category.categoryName, category.score);
  return {
    timestampMs,
    detected: true,
    blendshapes: {
      mouthSmileLeft: byName.get('mouthSmileLeft') ?? 0,
      mouthSmileRight: byName.get('mouthSmileRight') ?? 0,
      jawOpen: byName.get('jawOpen') ?? 0,
      eyeSquintLeft: byName.get('eyeSquintLeft') ?? 0,
      eyeSquintRight: byName.get('eyeSquintRight') ?? 0,
    },
    landmarks: face.map((point) => ({ x: point.x, y: point.y, z: point.z })),
  };
}
