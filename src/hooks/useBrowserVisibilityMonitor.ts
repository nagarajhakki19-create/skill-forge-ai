import { useCallback, useEffect, useRef, useState } from 'react';
import type { IntegrityEventType } from '../services/registrationApi';

export interface VisibilityMonitorEvent {
  eventType: Extract<
    IntegrityEventType,
    | 'ASSESSMENT_TAB_HIDDEN'
    | 'ASSESSMENT_TAB_VISIBLE'
    | 'WINDOW_BLUR'
    | 'WINDOW_FOCUS'
    | 'FULLSCREEN_ENTER'
    | 'FULLSCREEN_EXIT'
  >;
  description: string;
  metadata?: Record<string, string | number | boolean>;
}

interface UseBrowserVisibilityMonitorOptions {
  enabled: boolean;
  onEvent?: (event: VisibilityMonitorEvent) => void;
}

export interface BrowserVisibilityState {
  tabVisible: boolean;
  windowFocused: boolean;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  fullscreenInterrupted: boolean;
  visibilityNotice: string | null;
  dismissNotice: () => void;
  requestEnterFullscreen: () => Promise<boolean>;
  requestExitFullscreen: () => Promise<void>;
}

const BLUR_DEBOUNCE_MS = 850;
const FOCUS_SPAM_COOLDOWN_MS = 8000;

export function useBrowserVisibilityMonitor({
  enabled,
  onEvent,
}: UseBrowserVisibilityMonitorOptions): BrowserVisibilityState {
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function' &&
    document.fullscreenEnabled !== false;

  const [tabVisible, setTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );
  const [windowFocused, setWindowFocused] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.hasFocus()
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document === 'undefined' ? false : Boolean(document.fullscreenElement)
  );
  const [fullscreenInterrupted, setFullscreenInterrupted] = useState(false);
  const [visibilityNotice, setVisibilityNotice] = useState<string | null>(null);

  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const wasTabHiddenRef = useRef(false);
  const blurReportedRef = useRef(false);
  const wasFullscreenRef = useRef(false);
  const blurTimerRef = useRef<number | null>(null);
  const lastEventAtRef = useRef<Record<string, number>>({});

  const emitWithCooldown = useCallback((evt: VisibilityMonitorEvent) => {
    const now = Date.now();
    const prev = lastEventAtRef.current[evt.eventType] ?? 0;
    if (now - prev < FOCUS_SPAM_COOLDOWN_MS) {
      return;
    }
    lastEventAtRef.current[evt.eventType] = now;
    onEventRef.current?.(evt);
  }, []);

  useEffect(() => {
    if (!enabled) {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      setVisibilityNotice(null);
      setFullscreenInterrupted(false);
      return;
    }

    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      setTabVisible(visible);

      if (!visible) {
        wasTabHiddenRef.current = true;
        emitWithCooldown({
          eventType: 'ASSESSMENT_TAB_HIDDEN',
          description: 'Assessment browser tab hidden or switched away during active session.',
          metadata: {
            visibilityState: document.visibilityState,
          },
        });
      } else if (wasTabHiddenRef.current) {
        wasTabHiddenRef.current = false;
        setVisibilityNotice(
          'You switched back to the assessment tab. All selected answers remain safely preserved.'
        );
        emitWithCooldown({
          eventType: 'ASSESSMENT_TAB_VISIBLE',
          description: 'Student returned to active assessment browser tab.',
          metadata: {
            visibilityState: document.visibilityState,
          },
        });
      }
    };

    const handleWindowBlur = () => {
      setWindowFocused(false);
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
      blurTimerRef.current = window.setTimeout(() => {
        blurTimerRef.current = null;
        if (!document.hasFocus()) {
          blurReportedRef.current = true;
          emitWithCooldown({
            eventType: 'WINDOW_BLUR',
            description: 'Assessment browser window lost active focus during active session.',
            metadata: {
              visibilityState: document.visibilityState,
            },
          });
        }
      }, BLUR_DEBOUNCE_MS);
    };

    const handleWindowFocus = () => {
      setWindowFocused(true);
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (blurReportedRef.current) {
        blurReportedRef.current = false;
        emitWithCooldown({
          eventType: 'WINDOW_FOCUS',
          description: 'Assessment browser window regained active focus.',
          metadata: {
            visibilityState: document.visibilityState,
          },
        });
      }
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);

      if (active) {
        wasFullscreenRef.current = true;
        setFullscreenInterrupted(false);
        emitWithCooldown({
          eventType: 'FULLSCREEN_ENTER',
          description: 'Student entered browser fullscreen mode for assessment.',
          metadata: {
            fullscreenActive: true,
          },
        });
      } else if (wasFullscreenRef.current) {
        wasFullscreenRef.current = false;
        setFullscreenInterrupted(true);
        setVisibilityNotice(
          'Fullscreen mode was exited. Your answers are preserved — you can re-enter fullscreen anytime.'
        );
        emitWithCooldown({
          eventType: 'FULLSCREEN_EXIT',
          description: 'Browser fullscreen mode exited during assessment.',
          metadata: {
            fullscreenActive: false,
          },
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [enabled, emitWithCooldown]);

  const requestEnterFullscreen = useCallback(async (): Promise<boolean> => {
    if (!fullscreenSupported) {
      setVisibilityNotice(
        'Fullscreen mode is not supported or blocked by this browser. Assessment continues normally.'
      );
      return false;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      setFullscreenInterrupted(false);
      return true;
    } catch {
      setVisibilityNotice(
        'Fullscreen permission was declined or unavailable in this browser. Assessment continues normally.'
      );
      return false;
    }
  }, [fullscreenSupported]);

  const requestExitFullscreen = useCallback(async (): Promise<void> => {
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const dismissNotice = useCallback(() => {
    setVisibilityNotice(null);
  }, []);

  return {
    tabVisible,
    windowFocused,
    fullscreenSupported,
    isFullscreen,
    fullscreenInterrupted,
    visibilityNotice,
    dismissNotice,
    requestEnterFullscreen,
    requestExitFullscreen,
  };
}
