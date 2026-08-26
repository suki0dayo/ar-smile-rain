import { describe, expect, it } from 'vitest';
import { DisplayCoordinateMapper } from '../src/tracking/DisplayCoordinateMapper';
import { FACE_OVAL_INDICES, HeadColliderTracker } from '../src/tracking/HeadColliderTracker';
import type { Landmark } from '../src/types';

describe('HeadColliderTracker', () => {
  it('derives its bounds only from the MediaPipe face oval', () => {
    const tracker = new HeadColliderTracker();
    const mapper = createMapper();
    const landmarks = createFaceLandmarks(0);
    landmarks[1] = toLandmark(0, 0);
    const collider = tracker.update(landmarks, mapper, 100);

    expect(collider.visible).toBe(true);
    expect(collider.centerX).toBeCloseTo(500, 5);
    expect(collider.centerY).toBeCloseTo(490, 5);
    expect(collider.radiusX).toBeCloseTo(208, 5);
    expect(collider.radiusY).toBeCloseTo(270, 5);
    expect(collider.rotation).toBeCloseTo(0, 5);
  });

  it('keeps a rotated oval aligned with the eye axis', () => {
    const tracker = new HeadColliderTracker();
    const mapper = createMapper();
    const rotation = 0.3;
    const collider = tracker.update(createFaceLandmarks(rotation), mapper, 100);

    expect(collider.rotation).toBeCloseTo(rotation, 5);
    expect(collider.radiusX).toBeCloseTo(208, 4);
    expect(collider.radiusY).toBeCloseTo(270, 4);
  });

  it('smooths equivalent ellipse angles across the half-turn boundary without flipping', () => {
    const tracker = new HeadColliderTracker();
    const mapper = createMapper();
    const before = tracker.update(createFaceLandmarks(1.54), mapper, 100);
    const after = tracker.update(createFaceLandmarks(-1.54), mapper, 120);

    expect(Math.abs(after.rotation - before.rotation)).toBeLessThan(0.05);
  });

  it('hides the collider when required eye landmarks are missing', () => {
    const tracker = new HeadColliderTracker();
    const mapper = createMapper();
    expect(tracker.update(createFaceLandmarks(0).slice(0, 100), mapper, 100).visible).toBe(false);
  });
});

function createMapper(): DisplayCoordinateMapper {
  const mapper = new DisplayCoordinateMapper();
  mapper.update(1000, 1000, 1000, 1000);
  return mapper;
}

function createFaceLandmarks(rotation: number): Landmark[] {
  const landmarks = Array.from({ length: 478 }, () => toLandmark(500, 500));
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  FACE_OVAL_INDICES.forEach((landmarkIndex, index) => {
    const angle = (index / FACE_OVAL_INDICES.length) * Math.PI * 2;
    const localX = Math.cos(angle) * 200;
    const localY = Math.sin(angle) * 250;
    landmarks[landmarkIndex] = toLandmark(500 + localX * cos - localY * sin, 500 + localX * sin + localY * cos);
  });
  landmarks[33] = toLandmark(500 - 80 * cos, 500 - 80 * sin);
  landmarks[263] = toLandmark(500 + 80 * cos, 500 + 80 * sin);
  return landmarks;
}

function toLandmark(displayX: number, displayY: number): Landmark {
  return { x: 1 - displayX / 1000, y: displayY / 1000, z: 0 };
}
