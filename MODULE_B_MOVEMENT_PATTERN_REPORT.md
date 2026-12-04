# MODULE B MOVEMENT PATTERN REPORT

**Project:** SkillForge AI (Team: Fusion Beasts)  
**Status:** PASS (Implemented & Verified)

## 1. Noise Filtering & Temporal Smoothing
- **Implementation:** `HeadMovementMonitor` in `src/utils/headMovementMonitor.ts`
- Applies Exponential Moving Average (`smoothingAlpha: 0.35`) to incoming raw `yawDeg`, `pitchDeg`, and `rollDeg` angles relative to the calibrated neutral baseline.
- Applies a `deadzoneDeg: 4.5` filter so small posture adjustments or tracking micro-jitter evaluate cleanly to `0`.

## 2. Sustained Directional Shift vs. Brief Movement
- Thresholds (`DEFAULT_HEAD_MONITOR_CONFIG`):
  - `yawThresholdDeg: 18`
  - `pitchThresholdDeg: 14`
  - `rollThresholdDeg: 16`
- Requires sustained deviation beyond threshold for at least `sustainedOrientationMs: 2800` ms before emitting `HEAD_ORIENTATION_REMINDER` with a `20000ms` cooldown.
- Brief natural glances under `2.8s` are verified in unit tests (`tests/headMovementMonitor.test.ts`) to transition back to `CENTERED` without emitting a reminder or backend event.

## 3. Repeated Oscillation Pattern Detection
- Tracks directional peaks inside a sliding `patternWindowMs: 12000` window (`trackOscillationPatterns`).
- Triggers `HEAD_MOVEMENT_PATTERN` when at least `patternMinReversals: 3` direction reversals (`4` alternating peaks) occur within the window (`REPEATED_LEFT_RIGHT` on yaw or `REPEATED_UP_DOWN` on pitch), enforced with a `25000ms` pattern cooldown.
- Emits non-accusatory reminder banner: `"Please keep your face comfortably within the camera view when possible."`
