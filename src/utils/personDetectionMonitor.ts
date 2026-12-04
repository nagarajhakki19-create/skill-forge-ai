import type { Detection } from '@mediapipe/tasks-vision';

export type PersonDetectionStatus =
  | 'ZERO_PERSON'
  | 'ONE_PERSON'
  | 'MULTIPLE_PEOPLE'
  | 'DETECTION_UNCERTAIN'
  | 'DETECTION_UNAVAILABLE';

export interface FrameEvaluation {
  rawStatus: PersonDetectionStatus;
  personCount: number;
  maxConfidence: number | null;
}

export interface FrameAnalysisOptions {
  unavailable?: boolean;
  scoreThreshold?: number;
  uncertainUpperBound?: number;
  lowLightLuma?: number | null;
}

const DEFAULT_SCORE_THRESHOLD = 0.5;
const DEFAULT_UNCERTAIN_UPPER = 0.62;
const LOW_LIGHT_LUMA_CUTOFF = 22;

/**
 * Classifies a single frame's MediaPipe COCO `person` detections into one of the
 * canonical presence states without storing frames or running biometric inference.
 */
export function analyzePersonDetections(
  detections: Detection[],
  options: FrameAnalysisOptions = {}
): FrameEvaluation {
  if (options.unavailable) {
    return {
      rawStatus: 'DETECTION_UNAVAILABLE',
      personCount: 0,
      maxConfidence: null,
    };
  }

  const threshold = options.scoreThreshold ?? DEFAULT_SCORE_THRESHOLD;
  const uncertainUpper = options.uncertainUpperBound ?? DEFAULT_UNCERTAIN_UPPER;

  const validPersonScores: number[] = [];
  let borderlineConfidence = false;

  for (const det of detections) {
    const personCategory = det.categories.find(
      (c) => c.categoryName?.toLowerCase() === 'person' && c.score >= threshold
    );
    if (personCategory) {
      validPersonScores.push(personCategory.score);
      if (personCategory.score < uncertainUpper) {
        borderlineConfidence = true;
      }
    }
  }

  const personCount = validPersonScores.length;
  const maxConfidence =
    personCount > 0 ? Math.max(...validPersonScores) : null;

  if (personCount >= 2) {
    return {
      rawStatus: 'MULTIPLE_PEOPLE',
      personCount,
      maxConfidence,
    };
  }

  if (personCount === 1) {
    if (borderlineConfidence && maxConfidence !== null && maxConfidence < uncertainUpper) {
      return {
        rawStatus: 'DETECTION_UNCERTAIN',
        personCount,
        maxConfidence,
      };
    }
    return {
      rawStatus: 'ONE_PERSON',
      personCount,
      maxConfidence,
    };
  }

  // Zero valid detections: check if camera lighting is too dark/ambiguous
  if (
    typeof options.lowLightLuma === 'number' &&
    options.lowLightLuma < LOW_LIGHT_LUMA_CUTOFF
  ) {
    return {
      rawStatus: 'DETECTION_UNCERTAIN',
      personCount: 0,
      maxConfidence: null,
    };
  }

  return {
    rawStatus: 'ZERO_PERSON',
    personCount: 0,
    maxConfidence: null,
  };
}

/**
 * Samples average grayscale luminance (0-255) on an in-memory 16x16 region
 * without retaining or uploading image data.
 */
export function sampleFrameLuminance(
  video: HTMLVideoElement,
  scratchCanvas: HTMLCanvasElement
): number | null {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;
  scratchCanvas.width = 16;
  scratchCanvas.height = 16;
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  try {
    ctx.drawImage(video, 0, 0, 16, 16);
    const { data } = ctx.getImageData(0, 0, 16, 16);
    let total = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      total += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return pixels > 0 ? total / pixels : null;
  } catch {
    return null;
  }
}

/**
 * Sliding-window temporal smoother to avoid single-frame detection flicker.
 */
export class TemporalPersonSmoother {
  private history: FrameEvaluation[] = [];
  private stableStatus: PersonDetectionStatus = 'DETECTION_UNAVAILABLE';
  private stableCount = 0;
  private readonly windowSize: number;
  private readonly minConsecutiveForWarning: number;

  constructor(windowSize = 4, minConsecutiveForWarning = 2) {
    this.windowSize = windowSize;
    this.minConsecutiveForWarning = minConsecutiveForWarning;
  }

  public reset(initialStatus: PersonDetectionStatus = 'DETECTION_UNAVAILABLE'): void {
    this.history = [];
    this.stableStatus = initialStatus;
    this.stableCount = 0;
  }

  public push(evalResult: FrameEvaluation): {
    status: PersonDetectionStatus;
    personCount: number;
    warningMessage: string | null;
  } {
    if (evalResult.rawStatus === 'DETECTION_UNAVAILABLE') {
      this.stableStatus = 'DETECTION_UNAVAILABLE';
      this.stableCount = 0;
      this.history = [];
      return {
        status: 'DETECTION_UNAVAILABLE',
        personCount: 0,
        warningMessage: null,
      };
    }

    this.history.push(evalResult);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    // Immediate recovery to ONE_PERSON after initial baseline or 2 matching frames,
    // while warning states require minConsecutiveForWarning matching frames.
    const recent = this.history.slice(-this.minConsecutiveForWarning);
    const allMatch =
      recent.length >= this.minConsecutiveForWarning &&
      recent.every((item) => item.rawStatus === evalResult.rawStatus);

    if (this.stableStatus === 'DETECTION_UNAVAILABLE' && this.history.length === 1) {
      this.stableStatus = evalResult.rawStatus;
      this.stableCount = evalResult.personCount;
    } else if (allMatch) {
      this.stableStatus = evalResult.rawStatus;
      const avgCount = Math.round(
        recent.reduce((acc, r) => acc + r.personCount, 0) / recent.length
      );
      this.stableCount = avgCount;
    } else if (this.stableStatus === evalResult.rawStatus) {
      this.stableCount = evalResult.personCount;
    }

    return {
      status: this.stableStatus,
      personCount: this.stableCount,
      warningMessage: getAdvisoryWarning(this.stableStatus),
    };
  }
}

export function getAdvisoryWarning(status: PersonDetectionStatus): string | null {
  switch (status) {
    case 'ZERO_PERSON':
      return 'No person currently detected in view. Please remain visible during the assessment. This is an advisory check and does not fail your submission.';
    case 'MULTIPLE_PEOPLE':
      return 'Multiple people detected in camera frame. Please use a private workspace where possible. This is a review signal only and not an automatic finding.';
    case 'DETECTION_UNCERTAIN':
      return 'Visibility is uncertain (lighting or partial framing). Adjust framing/lighting if needed; you may continue your assessment uninterrupted.';
    case 'DETECTION_UNAVAILABLE':
      return 'Live AI detection is unavailable. Your assessment can continue normally.';
    case 'ONE_PERSON':
    default:
      return null;
  }
}
