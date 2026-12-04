import {
  FilesetResolver,
  ObjectDetector,
  type ObjectDetectorResult,
} from '@mediapipe/tasks-vision';

export const EFFICIENTDET_MODEL_NAME = 'MediaPipe EfficientDet-Lite0';
export const EFFICIENTDET_MODEL_ASSET_PATH =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';
export const MEDIAPIPE_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';

export interface ObjectDetectorConfig {
  modelName: string;
  modelAssetPath: string;
  wasmPath: string;
  runningMode: 'VIDEO';
  scoreThreshold: number;
  maxResults: number;
  categoryAllowlist: string[];
}

export const EFFICIENTDET_CONFIG: Readonly<ObjectDetectorConfig> = {
  modelName: EFFICIENTDET_MODEL_NAME,
  modelAssetPath: EFFICIENTDET_MODEL_ASSET_PATH,
  wasmPath: MEDIAPIPE_WASM_PATH,
  runningMode: 'VIDEO',
  scoreThreshold: 0.5,
  maxResults: 10,
  categoryAllowlist: ['person'],
};

export interface ObjectDetectorState {
  modelName: string;
  loading: boolean;
  ready: boolean;
  error: string | null;
  initDurationMs: number | null;
}

type StateListener = (state: ObjectDetectorState) => void;

class ObjectDetectorService {
  private detector: ObjectDetector | null = null;
  private initPromise: Promise<ObjectDetector> | null = null;
  private epoch = 0;
  private listeners = new Set<StateListener>();

  private state: ObjectDetectorState = {
    modelName: EFFICIENTDET_MODEL_NAME,
    loading: false,
    ready: false,
    error: null,
    initDurationMs: null,
  };

  private emit(partial: Partial<ObjectDetectorState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public getState(): ObjectDetectorState {
    return this.state;
  }

  public getDetector(): ObjectDetector | null {
    return this.detector;
  }

  /**
   * Executes synchronous local inference on a decoded HTMLVideoElement frame.
   * Returns null if the detector is not ready or frame dimensions are unavailable.
   */
  public detectVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): ObjectDetectorResult | null {
    if (!this.detector || !this.state.ready) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    return this.detector.detectForVideo(video, timestampMs);
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Asynchronously loads MediaPipe WASM runtime and EfficientDet-Lite0 model.
   * Deduplicates concurrent calls and does not touch the camera or media devices.
   */
  public async initialize(): Promise<ObjectDetector> {
    if (this.detector && this.state.ready) {
      return this.detector;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    const activeEpoch = ++this.epoch;
    const startedAt = performance.now();
    this.emit({ loading: true, ready: false, error: null, initDurationMs: null });

    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_PATH);
        const instance = await ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: EFFICIENTDET_MODEL_ASSET_PATH,
          },
          runningMode: 'VIDEO',
          scoreThreshold: 0.5,
          maxResults: 10,
          categoryAllowlist: ['person'],
        });

        // If cleanup() was called while async loading was in flight, dispose immediately
        if (this.epoch !== activeEpoch) {
          instance.close();
          throw new Error('Model initialization cancelled by cleanup.');
        }

        this.detector = instance;
        const initDurationMs = Math.round(performance.now() - startedAt);
        this.emit({ loading: false, ready: true, error: null, initDurationMs });
        return instance;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to initialize MediaPipe EfficientDet-Lite0.';
        if (this.epoch === activeEpoch) {
          this.detector = null;
          this.emit({ loading: false, ready: false, error: message, initDurationMs: null });
        }
        throw err instanceof Error ? err : new Error(message);
      } finally {
        if (this.epoch === activeEpoch) {
          this.initPromise = null;
        }
      }
    })();

    return this.initPromise;
  }

  /**
   * Disposes the loaded ObjectDetector instance and resets service state.
   */
  public cleanup(): void {
    this.epoch += 1;
    this.initPromise = null;
    if (this.detector) {
      try {
        this.detector.close();
      } catch {
        // Ignore close errors during cleanup
      }
      this.detector = null;
    }
    this.emit({ loading: false, ready: false, error: null, initDurationMs: null });
  }
}

export const objectDetectorService = new ObjectDetectorService();
