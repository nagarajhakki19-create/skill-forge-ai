# MODULE B HEAD ORIENTATION REPORT

**Project:** SkillForge AI (Team: Fusion Beasts)  
**Status:** PASS (Implemented & Verified)

## 1. MediaPipe Face Landmarker Configuration
- **Installed Package:** `@mediapipe/tasks-vision` v`1.3.0` (`package.json`, `node_modules/@mediapipe/tasks-vision/package.json`)
- **Service File:** `src/services/faceLandmarkerService.ts`
- **Model Asset:** `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task` (verified HTTP `200`, `3,758,596` bytes)
- **WASM Directory:** Reuses `MEDIAPIPE_WASM_PATH` (`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm`) from `src/services/objectDetectorService.ts`
- **Task Options (`FACE_LANDMARKER_CONFIG`):**
  - `runningMode: 'VIDEO'`
  - `numFaces: 1`
  - `minFaceDetectionConfidence: 0.5`
  - `minFacePresenceConfidence: 0.5`
  - `minTrackingConfidence: 0.5`
  - `outputFacialTransformationMatrixes: true`
  - `outputFaceBlendshapes: false` (privacy & latency safeguard)
- **Lifecycle Guarantees:** Deduplicated async `initialize()` with GPU-to-CPU fallback, monotonic `timestampMs` guard on `detectVideoFrame()`, epoch cancellation, zero camera ownership, and complete `cleanup()` on unmount or completion.

## 2. Shared Stream Reuse & Pose Estimation
- **Hook:** `src/hooks/useLiveHeadMovement.ts`
- Reuses the single `videoRef` and `activeStream` managed by `src/pages/MandatoryAssessmentPage.tsx` alongside `useLivePersonDetection.ts` (`EfficientDet-Lite0`), without requesting a second `getUserMedia` stream. Runs at `450ms` intervals.
- `estimateHeadPoseAngles()` (`src/utils/headMovementMonitor.ts`) computes approximate `yawDeg`, `pitchDeg`, and `rollDeg` using normalized facial landmarks (nose tip `1`, forehead `10`, chin `152`, eye corners `33` & `263`) and optional transformation matrix sanity checks.

## 3. Baseline Calibration & Student Feedback
- Collects `calibrationFramesRequired: 4` valid samples per active session to establish a neutral baseline `(yawDeg, pitchDeg, rollDeg)`.
- Exposes statuses in `MandatoryAssessmentPage.tsx`: `INITIALIZING`, `CALIBRATING`, `CENTERED`, `LOOKING_AWAY_LEFT`, `LOOKING_AWAY_RIGHT`, `LOOKING_UP`, `LOOKING_DOWN`, `TILTED`, `PATTERN_DETECTED`, `FACE_UNAVAILABLE`.
- Temporary face loss under `3000ms` stays soft without spamming events; >= `3000ms` logs `FACE_DETECTION_UNAVAILABLE` once per episode and displays a neutral non-accusatory reminder.
