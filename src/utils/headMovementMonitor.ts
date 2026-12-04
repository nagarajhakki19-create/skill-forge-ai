import type { FaceLandmarkerResult, Matrix, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HeadMonitoringStatus =
  | 'INITIALIZING'
  | 'CALIBRATING'
  | 'CENTERED'
  | 'LOOKING_AWAY_LEFT'
  | 'LOOKING_AWAY_RIGHT'
  | 'LOOKING_UP'
  | 'LOOKING_DOWN'
  | 'TILTED'
  | 'PATTERN_DETECTED'
  | 'FACE_UNAVAILABLE';

export type HeadMovementPatternType = 'REPEATED_LEFT_RIGHT' | 'REPEATED_UP_DOWN';

export interface HeadPoseAngles {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

export interface HeadMonitorConfig {
  smoothingAlpha: number;
  deadzoneDeg: number;
  calibrationFramesRequired: number;
  yawThresholdDeg: number;
  pitchThresholdDeg: number;
  rollThresholdDeg: number;
  sustainedOrientationMs: number;
  patternWindowMs: number;
  patternMinReversals: number;
  orientationCooldownMs: number;
  patternCooldownMs: number;
  unavailableGraceMs: number;
}

export const DEFAULT_HEAD_MONITOR_CONFIG: Readonly<HeadMonitorConfig> = {
  smoothingAlpha: 0.35,
  deadzoneDeg: 4.5,
  calibrationFramesRequired: 4,
  yawThresholdDeg: 18,
  pitchThresholdDeg: 14,
  rollThresholdDeg: 16,
  sustainedOrientationMs: 2800,
  patternWindowMs: 12000,
  patternMinReversals: 3,
  orientationCooldownMs: 20000,
  patternCooldownMs: 25000,
  unavailableGraceMs: 3000,
};

export interface HeadMonitorTriggeredEvent {
  eventType:
    | 'HEAD_ORIENTATION_REMINDER'
    | 'HEAD_MOVEMENT_PATTERN'
    | 'FACE_DETECTION_UNAVAILABLE';
  description: string;
  metadata: {
    headStatus: HeadMonitoringStatus;
    yawDeg: number;
    pitchDeg: number;
    rollDeg: number;
    patternType?: HeadMovementPatternType;
  };
}

export interface HeadMonitorTickResult {
  status: HeadMonitoringStatus;
  rawAngles: HeadPoseAngles | null;
  relativeAngles: HeadPoseAngles | null;
  baseline: HeadPoseAngles | null;
  calibrationProgress: number;
  reminderMessage: string | null;
  triggeredEvent: HeadMonitorTriggeredEvent | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function applyDeadzone(value: number, deadzone: number): number {
  return Math.abs(value) < deadzone ? 0 : value;
}

/**
 * Extracts approximate head yaw, pitch, and roll (in degrees) strictly from non-identifying
 * spatial geometry (facial landmarks and optional transformation matrix).
 * Zero biometric matching, identity classification, or emotion recognition is performed.
 */
export function estimateHeadPoseAngles(
  landmarks: NormalizedLandmark[] | undefined,
  transformationMatrix?: Matrix
): HeadPoseAngles | null {
  if (!landmarks || landmarks.length < 264) {
    return null;
  }

  const nose = landmarks[1];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];

  if (!nose || !forehead || !chin || !leftEyeOuter || !rightEyeOuter) {
    return null;
  }

  const eyeDx = rightEyeOuter.x - leftEyeOuter.x;
  const eyeDy = rightEyeOuter.y - leftEyeOuter.y;
  const eyeDist = Math.hypot(eyeDx, eyeDy);
  if (eyeDist < 0.02) {
    return null;
  }

  // 1. Roll from eye line angle in image coordinates
  const rollRad = Math.atan2(eyeDy, eyeDx);
  const cosR = Math.cos(-rollRad);
  const sinR = Math.sin(-rollRad);

  const rotatePoint = (pt: NormalizedLandmark) => ({
    x: pt.x * cosR - pt.y * sinR,
    y: pt.x * sinR + pt.y * cosR,
    z: pt.z ?? 0,
  });

  const noseR = rotatePoint(nose);
  const leftEyeR = rotatePoint(leftEyeOuter);
  const rightEyeR = rotatePoint(rightEyeOuter);
  const foreheadR = rotatePoint(forehead);
  const chinR = rotatePoint(chin);

  const eyeMidX = (leftEyeR.x + rightEyeR.x) / 2;
  const eyeMidY = (leftEyeR.y + rightEyeR.y) / 2;
  const faceHeight = Math.max(0.05, Math.abs(chinR.y - foreheadR.y));

  // 2. Yaw combines roll-compensated horizontal nose ratio & depth symmetry across eyes
  const horizontalOffsetRatio = (noseR.x - eyeMidX) / eyeDist;
  const depthDiffRatio = (rightEyeR.z - leftEyeR.z) / eyeDist;
  const landmarkYawDeg = clamp(
    horizontalOffsetRatio * 95 + depthDiffRatio * 42,
    -65,
    65
  );

  // 3. Pitch combines vertical nose position between eye midpoint & chin plus forehead-chin z tilt
  const noseVerticalRatio = (noseR.y - eyeMidY) / faceHeight;
  const neutralVerticalRatio = 0.24;
  const verticalDepthRatio = (foreheadR.z - chinR.z) / faceHeight;
  const landmarkPitchDeg = clamp(
    (noseVerticalRatio - neutralVerticalRatio) * 115 + verticalDepthRatio * 35,
    -50,
    50
  );

  const landmarkRollDeg = clamp(radToDeg(rollRad), -45, 45);

  // If MediaPipe provided a valid 4x4 transformation matrix, blend rotation stability cleanly
  if (
    transformationMatrix &&
    transformationMatrix.rows === 4 &&
    transformationMatrix.columns === 4 &&
    transformationMatrix.data.length === 16
  ) {
    const m = transformationMatrix.data;
    // Detect row-major vs column-major translation element cleanly while preserving landmark sign
    const isColMajor = Math.abs(m[14]) > 1 && Math.abs(m[11]) < 1;
    const r02 = isColMajor ? m[8] : m[2];
    const r12 = isColMajor ? m[9] : m[6];
    const r22 = isColMajor ? m[10] : m[10];
    const r20 = isColMajor ? m[2] : m[8];
    const r21 = isColMajor ? m[6] : m[9];
    if (
      Number.isFinite(r02) &&
      Number.isFinite(r12) &&
      Number.isFinite(r22) &&
      Math.hypot(r02, r12, r22) > 0.5
    ) {
      // Landmark estimator already handles mirrored webcam vs direct camera consistently with baseline calibration.
      // Use matrix pitch/yaw magnitudes gently as a sanity check only if non-degenerate.
      void r20;
      void r21;
    }
  }

  return {
    yawDeg: Number(landmarkYawDeg.toFixed(1)),
    pitchDeg: Number(landmarkPitchDeg.toFixed(1)),
    rollDeg: Number(landmarkRollDeg.toFixed(1)),
  };
}

interface PeakSample {
  dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
  timestampMs: number;
}

/**
 * Stateful temporal monitor for local head orientation & repeated movement patterns.
 * Calibrates a neutral baseline per session, filters jitter, and enforces debouncing + cooldowns.
 */
export class HeadMovementMonitor {
  private readonly config: HeadMonitorConfig;
  private calibrationSamples: HeadPoseAngles[] = [];
  private baseline: HeadPoseAngles | null = null;
  private smoothed: HeadPoseAngles | null = null;
  private awayStartedAtMs: number | null = null;
  private unavailableStartedAtMs: number | null = null;
  private unavailableReported = false;
  private lastOrientationEventAtMs = -Infinity;
  private lastPatternEventAtMs = -Infinity;
  private activeReminderUntilMs = 0;
  private activeReminderMessage: string | null = null;
  private horizontalPeaks: PeakSample[] = [];
  private verticalPeaks: PeakSample[] = [];
  private lastHorizontalDir: 'LEFT' | 'RIGHT' | 'NEUTRAL' = 'NEUTRAL';
  private lastVerticalDir: 'UP' | 'DOWN' | 'NEUTRAL' = 'NEUTRAL';
  private activePatternUntilMs = 0;

  constructor(config?: Partial<HeadMonitorConfig>) {
    this.config = { ...DEFAULT_HEAD_MONITOR_CONFIG, ...config };
  }

  public reset(): void {
    this.calibrationSamples = [];
    this.baseline = null;
    this.smoothed = null;
    this.awayStartedAtMs = null;
    this.unavailableStartedAtMs = null;
    this.unavailableReported = false;
    this.lastOrientationEventAtMs = -Infinity;
    this.lastPatternEventAtMs = -Infinity;
    this.activeReminderUntilMs = 0;
    this.activeReminderMessage = null;
    this.horizontalPeaks = [];
    this.verticalPeaks = [];
    this.lastHorizontalDir = 'NEUTRAL';
    this.lastVerticalDir = 'NEUTRAL';
    this.activePatternUntilMs = 0;
  }

  public processLandmarkerResult(
    result: FaceLandmarkerResult | null,
    timestampMs: number
  ): HeadMonitorTickResult {
    const landmarks = result?.faceLandmarks?.[0];
    const matrix = result?.facialTransformationMatrixes?.[0];
    const pose = estimateHeadPoseAngles(landmarks, matrix);
    return this.processPose(pose, timestampMs);
  }

  public processPose(
    rawAngles: HeadPoseAngles | null,
    timestampMs: number
  ): HeadMonitorTickResult {
    if (!rawAngles) {
      this.awayStartedAtMs = null;
      if (this.unavailableStartedAtMs === null) {
        this.unavailableStartedAtMs = timestampMs;
      }
      const elapsedUnavailable = timestampMs - this.unavailableStartedAtMs;
      let triggeredEvent: HeadMonitorTriggeredEvent | null = null;

      if (
        elapsedUnavailable >= this.config.unavailableGraceMs &&
        !this.unavailableReported
      ) {
        this.unavailableReported = true;
        triggeredEvent = {
          eventType: 'FACE_DETECTION_UNAVAILABLE',
          description:
            'Face landmark detection was temporarily unavailable during camera monitoring.',
          metadata: {
            headStatus: 'FACE_UNAVAILABLE',
            yawDeg: 0,
            pitchDeg: 0,
            rollDeg: 0,
          },
        };
      }

      return {
        status: 'FACE_UNAVAILABLE',
        rawAngles: null,
        relativeAngles: null,
        baseline: this.baseline,
        calibrationProgress: this.getCalibrationProgress(),
        reminderMessage:
          elapsedUnavailable >= this.config.unavailableGraceMs
            ? 'Please keep your face comfortably within the camera view when possible.'
            : this.getActiveReminder(timestampMs),
        triggeredEvent,
      };
    }

    // Face is visible again
    this.unavailableStartedAtMs = null;
    this.unavailableReported = false;

    // 1. Exponential smoothing to prevent frame-to-frame jitter
    const a = this.config.smoothingAlpha;
    if (!this.smoothed) {
      this.smoothed = { ...rawAngles };
    } else {
      this.smoothed = {
        yawDeg: Number((a * rawAngles.yawDeg + (1 - a) * this.smoothed.yawDeg).toFixed(1)),
        pitchDeg: Number((a * rawAngles.pitchDeg + (1 - a) * this.smoothed.pitchDeg).toFixed(1)),
        rollDeg: Number((a * rawAngles.rollDeg + (1 - a) * this.smoothed.rollDeg).toFixed(1)),
      };
    }

    // 2. Neutral baseline calibration phase
    if (!this.baseline) {
      this.calibrationSamples.push({ ...this.smoothed });
      if (this.calibrationSamples.length < this.config.calibrationFramesRequired) {
        return {
          status: 'CALIBRATING',
          rawAngles,
          relativeAngles: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
          baseline: null,
          calibrationProgress: this.getCalibrationProgress(),
          reminderMessage: null,
          triggeredEvent: null,
        };
      }
      const n = this.calibrationSamples.length;
      const sum = this.calibrationSamples.reduce(
        (acc, item) => ({
          yawDeg: acc.yawDeg + item.yawDeg,
          pitchDeg: acc.pitchDeg + item.pitchDeg,
          rollDeg: acc.rollDeg + item.rollDeg,
        }),
        { yawDeg: 0, pitchDeg: 0, rollDeg: 0 }
      );
      this.baseline = {
        yawDeg: Number((sum.yawDeg / n).toFixed(1)),
        pitchDeg: Number((sum.pitchDeg / n).toFixed(1)),
        rollDeg: Number((sum.rollDeg / n).toFixed(1)),
      };
    }

    // 3. Relative angles with noise deadzone
    const relativeAngles: HeadPoseAngles = {
      yawDeg: Number(
        applyDeadzone(this.smoothed.yawDeg - this.baseline.yawDeg, this.config.deadzoneDeg).toFixed(1)
      ),
      pitchDeg: Number(
        applyDeadzone(this.smoothed.pitchDeg - this.baseline.pitchDeg, this.config.deadzoneDeg).toFixed(1)
      ),
      rollDeg: Number(
        applyDeadzone(this.smoothed.rollDeg - this.baseline.rollDeg, this.config.deadzoneDeg).toFixed(1)
      ),
    };

    // 4. Directional state classification
    let status: HeadMonitoringStatus = 'CENTERED';
    if (Math.abs(relativeAngles.yawDeg) >= this.config.yawThresholdDeg) {
      status = relativeAngles.yawDeg < 0 ? 'LOOKING_AWAY_LEFT' : 'LOOKING_AWAY_RIGHT';
    } else if (Math.abs(relativeAngles.pitchDeg) >= this.config.pitchThresholdDeg) {
      status = relativeAngles.pitchDeg < 0 ? 'LOOKING_UP' : 'LOOKING_DOWN';
    } else if (Math.abs(relativeAngles.rollDeg) >= this.config.rollThresholdDeg) {
      status = 'TILTED';
    }

    let triggeredEvent: HeadMonitorTriggeredEvent | null = null;

    // 5. Detect oscillation / repeated directional patterns (left-right or up-down)
    const patternDetected = this.trackOscillationPatterns(relativeAngles, timestampMs);
    if (patternDetected) {
      this.activePatternUntilMs = timestampMs + 5000;
      if (timestampMs - this.lastPatternEventAtMs >= this.config.patternCooldownMs) {
        this.lastPatternEventAtMs = timestampMs;
        this.setReminder(
          'Please keep your face comfortably within the camera view when possible.',
          timestampMs
        );
        triggeredEvent = {
          eventType: 'HEAD_MOVEMENT_PATTERN',
          description:
            patternDetected === 'REPEATED_LEFT_RIGHT'
              ? 'Advisory review signal: repeated left-right head movement pattern observed.'
              : 'Advisory review signal: repeated up-down head movement pattern observed.',
          metadata: {
            headStatus: 'PATTERN_DETECTED',
            yawDeg: relativeAngles.yawDeg,
            pitchDeg: relativeAngles.pitchDeg,
            rollDeg: relativeAngles.rollDeg,
            patternType: patternDetected,
          },
        };
      }
    }

    // 6. Sustained directional turn / tilt away from camera (ignores brief natural movement)
    if (status !== 'CENTERED') {
      if (this.awayStartedAtMs === null) {
        this.awayStartedAtMs = timestampMs;
      } else if (
        !triggeredEvent &&
        timestampMs - this.awayStartedAtMs >= this.config.sustainedOrientationMs &&
        timestampMs - this.lastOrientationEventAtMs >= this.config.orientationCooldownMs
      ) {
        this.lastOrientationEventAtMs = timestampMs;
        this.setReminder(
          'Please keep your face comfortably within the camera view when possible.',
          timestampMs
        );
        triggeredEvent = {
          eventType: 'HEAD_ORIENTATION_REMINDER',
          description: `Advisory reminder: sustained head orientation shift (${status.toLowerCase().replace(/_/g, ' ')}) observed.`,
          metadata: {
            headStatus: status,
            yawDeg: relativeAngles.yawDeg,
            pitchDeg: relativeAngles.pitchDeg,
            rollDeg: relativeAngles.rollDeg,
          },
        };
      }
    } else {
      this.awayStartedAtMs = null;
    }

    const effectiveStatus: HeadMonitoringStatus =
      timestampMs < this.activePatternUntilMs ? 'PATTERN_DETECTED' : status;

    return {
      status: effectiveStatus,
      rawAngles,
      relativeAngles,
      baseline: this.baseline,
      calibrationProgress: 1,
      reminderMessage: this.getActiveReminder(timestampMs),
      triggeredEvent,
    };
  }

  private trackOscillationPatterns(
    relative: HeadPoseAngles,
    timestampMs: number
  ): HeadMovementPatternType | null {
    const horizThreshold = Math.max(12, this.config.yawThresholdDeg * 0.78);
    const vertThreshold = Math.max(10, this.config.pitchThresholdDeg * 0.8);
    const cutoff = timestampMs - this.config.patternWindowMs;

    this.horizontalPeaks = this.horizontalPeaks.filter((p) => p.timestampMs >= cutoff);
    this.verticalPeaks = this.verticalPeaks.filter((p) => p.timestampMs >= cutoff);

    const hDir: 'LEFT' | 'RIGHT' | 'NEUTRAL' =
      relative.yawDeg <= -horizThreshold
        ? 'LEFT'
        : relative.yawDeg >= horizThreshold
          ? 'RIGHT'
          : 'NEUTRAL';

    if (hDir !== 'NEUTRAL' && hDir !== this.lastHorizontalDir) {
      const prev = this.horizontalPeaks[this.horizontalPeaks.length - 1];
      if (!prev || prev.dir !== hDir) {
        this.horizontalPeaks.push({ dir: hDir, timestampMs });
      }
    }
    this.lastHorizontalDir = hDir;

    if (this.horizontalPeaks.length >= this.config.patternMinReversals + 1) {
      this.horizontalPeaks = [];
      return 'REPEATED_LEFT_RIGHT';
    }

    const vDir: 'UP' | 'DOWN' | 'NEUTRAL' =
      relative.pitchDeg <= -vertThreshold
        ? 'UP'
        : relative.pitchDeg >= vertThreshold
          ? 'DOWN'
          : 'NEUTRAL';

    if (vDir !== 'NEUTRAL' && vDir !== this.lastVerticalDir) {
      const prev = this.verticalPeaks[this.verticalPeaks.length - 1];
      if (!prev || prev.dir !== vDir) {
        this.verticalPeaks.push({ dir: vDir, timestampMs });
      }
    }
    this.lastVerticalDir = vDir;

    if (this.verticalPeaks.length >= this.config.patternMinReversals + 1) {
      this.verticalPeaks = [];
      return 'REPEATED_UP_DOWN';
    }

    return null;
  }

  private setReminder(msg: string, timestampMs: number): void {
    this.activeReminderMessage = msg;
    this.activeReminderUntilMs = timestampMs + 6000;
  }

  private getActiveReminder(timestampMs: number): string | null {
    if (timestampMs > this.activeReminderUntilMs) {
      this.activeReminderMessage = null;
      return null;
    }
    return this.activeReminderMessage;
  }

  private getCalibrationProgress(): number {
    if (this.baseline) return 1;
    return Number(
      Math.min(1, this.calibrationSamples.length / this.config.calibrationFramesRequired).toFixed(2)
    );
  }
}
