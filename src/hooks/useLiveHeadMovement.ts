import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  faceLandmarkerService,
  type FaceLandmarkerState,
} from '../services/faceLandmarkerService';
import {
  HeadMovementMonitor,
  type HeadMonitorTriggeredEvent,
  type HeadMonitoringStatus,
  type HeadPoseAngles,
} from '../utils/headMovementMonitor';

export interface LiveHeadMovementSnapshot {
  modelState: FaceLandmarkerState;
  status: HeadMonitoringStatus;
  relativeAngles: HeadPoseAngles | null;
  calibrationProgress: number;
  reminderMessage: string | null;
}

interface UseLiveHeadMovementOptions {
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  onIntegritySignal?: (signal: HeadMonitorTriggeredEvent) => void;
}

const HEAD_CHECK_INTERVAL_MS = 450;

export function useLiveHeadMovement({
  enabled,
  videoRef,
  stream,
  onIntegritySignal,
}: UseLiveHeadMovementOptions): LiveHeadMovementSnapshot {
  const [modelState, setModelState] = useState<FaceLandmarkerState>(() =>
    faceLandmarkerService.getState()
  );
  const [status, setStatus] = useState<HeadMonitoringStatus>('INITIALIZING');
  const [relativeAngles, setRelativeAngles] = useState<HeadPoseAngles | null>(null);
  const [calibrationProgress, setCalibrationProgress] = useState(0);
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);

  const monitorRef = useRef<HeadMovementMonitor | null>(null);
  const onSignalRef = useRef(onIntegritySignal);
  onSignalRef.current = onIntegritySignal;

  useEffect(() => {
    const unsubscribe = faceLandmarkerService.subscribe(setModelState);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!enabled || !stream) {
      monitorRef.current?.reset();
      setStatus('INITIALIZING');
      setRelativeAngles(null);
      setCalibrationProgress(0);
      setReminderMessage(null);
      return;
    }

    let cancelled = false;
    let intervalId: number | null = null;
    const monitor = new HeadMovementMonitor();
    monitorRef.current = monitor;

    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth <= 0) {
        return;
      }
      if (!faceLandmarkerService.getState().isReady) {
        return;
      }

      try {
        const now = performance.now();
        const result = faceLandmarkerService.detectVideoFrame(video, now);
        const tickResult = monitor.processLandmarkerResult(result, Date.now());
        if (cancelled) return;

        setStatus(tickResult.status);
        setRelativeAngles(tickResult.relativeAngles);
        setCalibrationProgress(tickResult.calibrationProgress);
        setReminderMessage(tickResult.reminderMessage);

        if (tickResult.triggeredEvent) {
          onSignalRef.current?.(tickResult.triggeredEvent);
        }
      } catch {
        if (!cancelled) {
          setStatus('FACE_UNAVAILABLE');
        }
      }
    };

    void faceLandmarkerService
      .initialize()
      .then(() => {
        if (cancelled) return;
        setStatus('CALIBRATING');
        intervalId = window.setInterval(tick, HEAD_CHECK_INTERVAL_MS);
        window.setTimeout(tick, 180);
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('FACE_UNAVAILABLE');
        }
      });

    return () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      monitorRef.current?.reset();
      faceLandmarkerService.cleanup();
    };
  }, [enabled, stream, videoRef]);

  return {
    modelState,
    status,
    relativeAngles,
    calibrationProgress,
    reminderMessage,
  };
}
