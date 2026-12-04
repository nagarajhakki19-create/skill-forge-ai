import {
  FaceLandmarker,
  type FaceLandmarkerResult,
  FilesetResolver,
} from '@mediapipe/tasks-vision';
import { MEDIAPIPE_WASM_PATH } from './objectDetectorService';

export const FACE_LANDMARKER_MODEL_NAME = 'MediaPipe Face Landmarker (Float16)';
export const FACE_LANDMARKER_MODEL_ASSET_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export interface FaceLandmarkerConfig {
  modelAssetPath: string;
  wasmBasePath: string;
  runningMode: 'VIDEO';
  numFaces: number;
  minFaceDetectionConfidence: number;
  minFacePresenceConfidence: number;
  minTrackingConfidence: number;
  outputFacialTransformationMatrixes: boolean;
  outputFaceBlendshapes: boolean;
}

export const FACE_LANDMARKER_CONFIG: Readonly<FaceLandmarkerConfig> = {
  modelAssetPath: FACE_LANDMARKER_MODEL_ASSET_PATH,
  wasmBasePath: MEDIAPIPE_WASM_PATH,
  runningMode: 'VIDEO',
  numFaces: 1,
  minFaceDetectionConfidence: 0.5,
  minFacePresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  // Only spatial orientation matrix is enabled; blendshapes/emotion inference stay disabled.
  outputFacialTransformationMatrixes: true,
  outputFaceBlendshapes: false,
};

export interface FaceLandmarkerState {
  isLoading: boolean;
  isReady: boolean;
  error: string | null;
  initDurationMs: number | null;
  modelName: string;
  delegate: 'GPU' | 'CPU' | null;
}

class FaceLandmarkerService {
  private landmarker: FaceLandmarker | null = null;
  private initPromise: Promise<FaceLandmarker> | null = null;
  private epoch = 0;
  private lastTimestampMs = 0;
  private state: FaceLandmarkerState = {
    isLoading: false,
    isReady: false,
    error: null,
    initDurationMs: null,
    modelName: FACE_LANDMARKER_MODEL_NAME,
    delegate: null,
  };
  private listeners = new Set<(state: FaceLandmarkerState) => void>();

  public getState(): FaceLandmarkerState {
    return { ...this.state };
  }

  public subscribe(listener: (state: FaceLandmarkerState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateState(partial: Partial<FaceLandmarkerState>): void {
    this.state = { ...this.state, ...partial };
    const snapshot = this.getState();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private async createWithDelegate(
    wasmFileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: 'GPU' | 'CPU'
  ): Promise<FaceLandmarker> {
    return FaceLandmarker.createFromOptions(wasmFileset, {
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_CONFIG.modelAssetPath,
        delegate,
      },
      runningMode: FACE_LANDMARKER_CONFIG.runningMode,
      numFaces: FACE_LANDMARKER_CONFIG.numFaces,
      minFaceDetectionConfidence: FACE_LANDMARKER_CONFIG.minFaceDetectionConfidence,
      minFacePresenceConfidence: FACE_LANDMARKER_CONFIG.minFacePresenceConfidence,
      minTrackingConfidence: FACE_LANDMARKER_CONFIG.minTrackingConfidence,
      outputFacialTransformationMatrixes: FACE_LANDMARKER_CONFIG.outputFacialTransformationMatrixes,
      outputFaceBlendshapes: FACE_LANDMARKER_CONFIG.outputFaceBlendshapes,
    });
  }

  public async initialize(): Promise<FaceLandmarker> {
    if (this.landmarker && this.state.isReady) {
      return this.landmarker;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    const activeEpoch = this.epoch;
    const startedAt = performance.now();
    this.updateState({ isLoading: true, error: null });

    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(FACE_LANDMARKER_CONFIG.wasmBasePath);
        if (activeEpoch !== this.epoch) {
          throw new Error('Face Landmarker initialization was cancelled during cleanup.');
        }

        let created: FaceLandmarker;
        let usedDelegate: 'GPU' | 'CPU' = 'GPU';
        try {
          created = await this.createWithDelegate(vision, 'GPU');
        } catch {
          usedDelegate = 'CPU';
          created = await this.createWithDelegate(vision, 'CPU');
        }

        if (activeEpoch !== this.epoch) {
          created.close();
          throw new Error('Face Landmarker initialization superseded by cleanup.');
        }

        this.landmarker = created;
        this.lastTimestampMs = 0;
        const duration = Math.round(performance.now() - startedAt);
        this.updateState({
          isLoading: false,
          isReady: true,
          error: null,
          initDurationMs: duration,
          delegate: usedDelegate,
        });
        return created;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to initialize MediaPipe Face Landmarker.';
        if (activeEpoch === this.epoch) {
          this.landmarker = null;
          this.updateState({
            isLoading: false,
            isReady: false,
            error: message,
            delegate: null,
          });
        }
        throw err instanceof Error ? err : new Error(message);
      } finally {
        if (activeEpoch === this.epoch) {
          this.initPromise = null;
        }
      }
    })();

    return this.initPromise;
  }

  /**
   * Executes local face landmark detection on a live HTMLVideoElement frame.
   * Does not retain frames, blendshapes, or identity data.
   */
  public detectVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): FaceLandmarkerResult | null {
    if (!this.landmarker || !this.state.isReady) {
      return null;
    }
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return null;
    }
    const safeTimestamp = Math.max(Math.round(timestampMs), this.lastTimestampMs + 1);
    this.lastTimestampMs = safeTimestamp;
    return this.landmarker.detectForVideo(video, safeTimestamp);
  }

  public cleanup(): void {
    this.epoch += 1;
    this.initPromise = null;
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore WASM teardown error if already closed.
      }
      this.landmarker = null;
    }
    this.lastTimestampMs = 0;
    this.updateState({
      isLoading: false,
      isReady: false,
      error: null,
      initDurationMs: null,
      delegate: null,
    });
  }
}

export const faceLandmarkerService = new FaceLandmarkerService();
