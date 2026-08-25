export type ExpressionState = 'NO_FACE' | 'NEUTRAL' | 'SMILE' | 'LAUGH';
export type Sensitivity = 'low' | 'medium' | 'high';
export type PresetName = 'eco' | 'balanced' | 'quality' | 'custom';

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export interface BlendshapeScores {
  mouthSmileLeft: number;
  mouthSmileRight: number;
  jawOpen: number;
  eyeSquintLeft: number;
  eyeSquintRight: number;
}

export interface ExpressionScores {
  smile: number;
  jaw: number;
  squint: number;
  laugh: number;
}

export interface FaceInferenceResult {
  timestampMs: number;
  detected: boolean;
  blendshapes: BlendshapeScores;
  landmarks: Landmark[];
}

export interface HeadCollider {
  visible: boolean;
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
  updatedAt: number;
}

export interface PerformanceSettings {
  preset: PresetName;
  inferenceFps: 10 | 12 | 15 | 20;
  renderFps: 30 | 45 | 60;
  inferenceSize: 256 | 320;
  maxDpr: 1 | 1.5 | 2;
  maxRainParticles: number;
  fireworkParticlesPerBurst: number;
  sensitivity: Sensitivity;
  autoGovernor: boolean;
  debugCollider: boolean;
}

export interface ExpressionEvent {
  previous: ExpressionState;
  current: ExpressionState;
  timestampMs: number;
}

export interface VelocityParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type CameraState = 'idle' | 'requesting' | 'active' | 'denied' | 'missing' | 'busy' | 'error';

export interface EffectivePerformanceSettings extends PerformanceSettings {
  budgetScale: number;
}
