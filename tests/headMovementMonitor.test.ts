import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  HeadMovementMonitor,
  estimateHeadPoseAngles,
} from '../src/utils/headMovementMonitor.ts';

function makeSyntheticLandmarks(opts: {
  noseShiftX?: number;
  noseShiftY?: number;
  eyeRollY?: number;
  eyeDepthDiff?: number;
} = {}): NormalizedLandmark[] {
  const arr: NormalizedLandmark[] = Array.from({ length: 468 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const roll = opts.eyeRollY ?? 0;
  const depth = opts.eyeDepthDiff ?? 0;
  arr[33] = { x: 0.35, y: 0.42 - roll, z: 0.02 - depth / 2, visibility: 1 };
  arr[263] = { x: 0.65, y: 0.42 + roll, z: 0.02 + depth / 2, visibility: 1 };
  arr[10] = { x: 0.5, y: 0.25, z: 0.02, visibility: 1 };
  arr[152] = { x: 0.5, y: 0.78, z: 0.02, visibility: 1 };
  arr[1] = {
    x: 0.5 + (opts.noseShiftX ?? 0),
    y: 0.42 + 0.24 * 0.53 + (opts.noseShiftY ?? 0),
    z: -0.05,
    visibility: 1,
  };
  return arr;
}

describe('Module B Client Unit Tests — Head Orientation & Movement Pattern Monitor', () => {
  it('extracts approximate head pose from spatial landmarks without biometrics', () => {
    const centered = estimateHeadPoseAngles(makeSyntheticLandmarks());
    assert.ok(centered);
    assert.ok(Math.abs(centered.yawDeg) < 2);
    assert.ok(Math.abs(centered.pitchDeg) < 2);
    assert.ok(Math.abs(centered.rollDeg) < 2);

    const turnedRight = estimateHeadPoseAngles(
      makeSyntheticLandmarks({ noseShiftX: 0.08, eyeDepthDiff: 0.05 })
    );
    assert.ok(turnedRight);
    assert.ok(turnedRight.yawDeg > 20, `expected positive yaw > 20, got ${turnedRight.yawDeg}`);

    const tilted = estimateHeadPoseAngles(makeSyntheticLandmarks({ eyeRollY: 0.08 }));
    assert.ok(tilted);
    assert.ok(tilted.rollDeg > 20, `expected positive roll > 20, got ${tilted.rollDeg}`);
  });

  it('calibrates baseline, filters brief movement, and detects sustained turns, oscillation patterns & detection loss', () => {
    const monitor = new HeadMovementMonitor({
      calibrationFramesRequired: 3,
      smoothingAlpha: 1,
      sustainedOrientationMs: 2500,
      orientationCooldownMs: 20000,
      patternWindowMs: 12000,
      patternMinReversals: 3,
      patternCooldownMs: 25000,
      unavailableGraceMs: 3000,
    });

    assert.equal(monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 1000).status, 'CALIBRATING');
    assert.equal(monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 1500).status, 'CALIBRATING');
    const calibrated = monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 2000);
    assert.equal(calibrated.status, 'CENTERED');
    assert.deepEqual(calibrated.baseline, { yawDeg: 3, pitchDeg: 2, rollDeg: 0 });

    // Minor natural jitter within deadzone -> stays CENTERED
    const jitter = monitor.processPose({ yawDeg: 6.5, pitchDeg: 4, rollDeg: 2 }, 2500);
    assert.equal(jitter.status, 'CENTERED');
    assert.equal(jitter.triggeredEvent, null);

    // Brief turn (1s) back to center -> must NOT emit HEAD_ORIENTATION_REMINDER
    const briefTurn = monitor.processPose({ yawDeg: 28, pitchDeg: 2, rollDeg: 0 }, 3000);
    assert.equal(briefTurn.status, 'LOOKING_AWAY_RIGHT');
    assert.equal(briefTurn.triggeredEvent, null);
    assert.equal(monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 3900).status, 'CENTERED');

    // Sustained turn (>= 2.5s) -> emits HEAD_ORIENTATION_REMINDER
    monitor.processPose({ yawDeg: -26, pitchDeg: 2, rollDeg: 0 }, 5000);
    monitor.processPose({ yawDeg: -26, pitchDeg: 2, rollDeg: 0 }, 6500);
    const sustained = monitor.processPose({ yawDeg: -26, pitchDeg: 2, rollDeg: 0 }, 7600);
    assert.equal(sustained.status, 'LOOKING_AWAY_LEFT');
    assert.equal(sustained.triggeredEvent?.eventType, 'HEAD_ORIENTATION_REMINDER');

    // Wait past patternWindowMs (t = 25000) so only fresh oscillations count, then perform L -> R -> L -> R
    monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 25000);
    monitor.processPose({ yawDeg: -20, pitchDeg: 2, rollDeg: 0 }, 26000);
    monitor.processPose({ yawDeg: 22, pitchDeg: 2, rollDeg: 0 }, 27000);
    monitor.processPose({ yawDeg: -20, pitchDeg: 2, rollDeg: 0 }, 28000);
    const patternLR = monitor.processPose({ yawDeg: 22, pitchDeg: 2, rollDeg: 0 }, 29000);
    assert.equal(patternLR.triggeredEvent?.eventType, 'HEAD_MOVEMENT_PATTERN');
    assert.equal(patternLR.triggeredEvent?.metadata.patternType, 'REPEATED_LEFT_RIGHT');

    // Fast-forward past cooldown and test up-down oscillation pattern
    monitor.processPose({ yawDeg: 3, pitchDeg: 2, rollDeg: 0 }, 60000);
    monitor.processPose({ yawDeg: 3, pitchDeg: -16, rollDeg: 0 }, 61000);
    monitor.processPose({ yawDeg: 3, pitchDeg: 18, rollDeg: 0 }, 62000);
    monitor.processPose({ yawDeg: 3, pitchDeg: -16, rollDeg: 0 }, 63000);
    const patternUD = monitor.processPose({ yawDeg: 3, pitchDeg: 18, rollDeg: 0 }, 64000);
    assert.equal(patternUD.triggeredEvent?.eventType, 'HEAD_MOVEMENT_PATTERN');
    assert.equal(patternUD.triggeredEvent?.metadata.patternType, 'REPEATED_UP_DOWN');

    // Temporary face loss < graceMs stays soft; >= graceMs emits FACE_DETECTION_UNAVAILABLE once
    const briefLoss = monitor.processPose(null, 70000);
    assert.equal(briefLoss.status, 'FACE_UNAVAILABLE');
    assert.equal(briefLoss.triggeredEvent, null);
    const sustainedLoss = monitor.processPose(null, 73500);
    assert.equal(sustainedLoss.triggeredEvent?.eventType, 'FACE_DETECTION_UNAVAILABLE');
  });
});
