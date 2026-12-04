import { useEffect, useRef, useState } from 'react';
import {
  objectDetectorService,
  type ObjectDetectorState,
} from '../services/objectDetectorService';
import {
  analyzePersonDetections,
  sampleFrameLuminance,
  TemporalPersonSmoother,
  type PersonDetectionStatus,
} from '../utils/personDetectionMonitor';

export interface LivePersonDetectionResult {
  modelState: ObjectDetectorState;
  detectionStatus: PersonDetectionStatus;
  personCount: number;
  warningMessage: string | null;
  framesProcessed: number;
}

interface UseLivePersonDetectionOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  monitoringActive: boolean;
  monitoringCompleted: boolean;
  onCameraDisconnected?: () => void;
  sampleIntervalMs?: number;
}

/**
 * Integrates the singleton EfficientDet-Lite0 service with the live camera stream.
 * Processes sampled frames locally at low FPS, applies temporal smoothing,
 * detects camera track disconnection, and disposes resources when monitoring ends.
 */
export function useLivePersonDetection({
  videoRef,
  stream,
  monitoringActive,
  monitoringCompleted,
  onCameraDisconnected,
  sampleIntervalMs = 850,
}: UseLivePersonDetectionOptions): LivePersonDetectionResult {
  const [modelState, setModelState] = useState<ObjectDetectorState>(() =>
    objectDetectorService.getState()
  );
  const [detectionStatus, setDetectionStatus] =
    useState<PersonDetectionStatus>('DETECTION_UNAVAILABLE');
  const [personCount, setPersonCount] = useState(0);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [framesProcessed, setFramesProcessed] = useState(0);

  const smootherRef = useRef(new TemporalPersonSmoother(4, 2));
  const lastTimestampRef = useRef(0);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const disconnectCbRef = useRef(onCameraDisconnected);
  disconnectCbRef.current = onCameraDisconnected;

  useEffect(() => {
    const unsubscribe = objectDetectorService.subscribe(setModelState);
    return () => {
      unsubscribe();
    };
  }, []);

  // Listen for live track disconnection (hardware unplugged / OS revoked)
  useEffect(() => {
    if (!monitoringActive || !stream) return;
    const tracks = stream.getVideoTracks();
    const handleEnded = () => {
      smootherRef.current.reset('DETECTION_UNAVAILABLE');
      setDetectionStatus('DETECTION_UNAVAILABLE');
      setPersonCount(0);
      setWarningMessage(
        'Camera disconnected or stream ended. Retry your camera or continue with the approved alternative.'
      );
      disconnectCbRef.current?.();
    };

    tracks.forEach((track) => track.addEventListener('ended', handleEnded));
    return () => {
      tracks.forEach((track) => track.removeEventListener('ended', handleEnded));
    };
  }, [monitoringActive, stream]);

  // Initialize EfficientDet-Lite0 when camera monitoring starts, and loop frames locally
  useEffect(() => {
    if (!monitoringActive || monitoringCompleted) {
      smootherRef.current.reset('DETECTION_UNAVAILABLE');
      setDetectionStatus('DETECTION_UNAVAILABLE');
      setPersonCount(0);
      setWarningMessage(null);
      return;
    }

    let cancelled = false;
    let intervalId: number | null = null;
    smootherRef.current.reset('DETECTION_UNAVAILABLE');

    if (!scratchCanvasRef.current && typeof document !== 'undefined') {
      scratchCanvasRef.current = document.createElement('canvas');
    }

    const startLoop = () => {
      if (cancelled || intervalId !== null) return;
      intervalId = window.setInterval(() => {
        if (cancelled) return;
        if (document.visibilityState === 'hidden') return;

        const video = videoRef.current;
        if (!video || !stream || !stream.active) return;

        const tracks = stream.getVideoTracks();
        if (tracks.length === 0 || tracks.every((t) => t.readyState !== 'live')) {
          return;
        }
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return;
        }

        const nowMs = Math.max(Math.round(performance.now()), lastTimestampRef.current + 1);
        lastTimestampRef.current = nowMs;

        try {
          const result = objectDetectorService.detectVideoFrame(video, nowMs);
          if (!result) return;

          const luma =
            result.detections.length === 0 && scratchCanvasRef.current
              ? sampleFrameLuminance(video, scratchCanvasRef.current)
              : null;

          const frameEval = analyzePersonDetections(result.detections, {
            lowLightLuma: luma,
          });
          const smoothed = smootherRef.current.push(frameEval);

          setDetectionStatus(smoothed.status);
          setPersonCount(smoothed.personCount);
          setWarningMessage(smoothed.warningMessage);
          setFramesProcessed((c) => c + 1);
        } catch {
          setDetectionStatus('DETECTION_UNAVAILABLE');
          setWarningMessage('Live AI detection encountered a runtime error. You may continue your assessment.');
        }
      }, sampleIntervalMs);
    };

    objectDetectorService
      .initialize()
      .then(() => {
        if (!cancelled) {
          startLoop();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetectionStatus('DETECTION_UNAVAILABLE');
          setPersonCount(0);
          setWarningMessage(
            'AI person detection could not initialize. Your camera preview and assessment remain unaffected.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };
  }, [monitoringActive, monitoringCompleted, sampleIntervalMs, stream, videoRef]);

  // Release EfficientDet-Lite0 model resources when assessment ends or page unmounts
  useEffect(() => {
    if (monitoringCompleted) {
      objectDetectorService.cleanup();
    }
  }, [monitoringCompleted]);

  useEffect(() => {
    return () => {
      scratchCanvasRef.current = null;
      objectDetectorService.cleanup();
    };
  }, []);

  return {
    modelState,
    detectionStatus,
    personCount,
    warningMessage,
    framesProcessed,
  };
}
