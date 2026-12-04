# STEP 4 — Camera Integration Report

**Date:** 2026-12-04  
**Project:** SkillForge AI (Team: Fusion Beasts)  
**Model:** MediaPipe `EfficientDet-Lite0` (`@mediapipe/tasks-vision` `1.3.0`)

---

## 1. Pre-Implementation Step 3 Verification

- Inspected `STEP3_MODEL_CONFIGURATION_REPORT.md` and `STEP3_MODEL_LOADING_TEST_REPORT.md`.
- Confirmed `MediaPipe EfficientDet-Lite0` loads cleanly in Google Chrome (`READY (4904 ms)` cold / `READY (423 ms)` cached), cleans up cleanly (`Graph finished closing successfully.`), and builds under strict TypeScript (`npm.cmd run build` exit `0`).

---

## 2. Actual Files Created & Modified

### Created
- `src/utils/personDetectionMonitor.ts` — Pure frame classification (`analyzePersonDetections`), in-memory grayscale luma sampler (`sampleFrameLuminance`), sliding-window smoother (`TemporalPersonSmoother`), and non-punitive advisory wording helper (`getAdvisoryWarning`).
- `src/hooks/useLivePersonDetection.ts` — React hook connecting the singleton `objectDetectorService` to the `<video>` element and live `MediaStream` tracks with `850ms` (~1.18 FPS) background-aware sampling, track-disconnection detection (`ended` listener), and lifecycle cleanup.

### Modified
- `src/services/objectDetectorService.ts` — Added `detectVideoFrame(video: HTMLVideoElement, timestampMs: number): ObjectDetectorResult | null` wrapping MediaPipe's `detectForVideo(...)`.
- `src/pages/MandatoryAssessmentPage.tsx` — Integrated live person detection monitoring (`useLivePersonDetection`), live `Elapsed Time` assessment timer (`MM:SS`), **Presence Monitor** sidebar card (Camera Permission, AI Model Readiness, Detected Persons, Detection Status, Timer), camera disconnection recovery alert (**Retry Camera** / **Use Approved Alternative**), non-blocking advisory warnings, and automatic track + model cleanup upon assessment completion or unmount.

---

## 3. Camera Permission & Disconnection Lifecycle (`MandatoryAssessmentPage.tsx`)

1. **Pre-Permission Explanation:** Before calling `getUserMedia`, students review exact disclosures: local on-device person count via MediaPipe EfficientDet-Lite0, zero recording/storage/uploads, no biometrics, and automatic shutdown upon assessment completion.
2. **Explicit Student Action Required:** Camera permission is requested **only** when the student clicks **"Enable Camera & Start Assessment"** (`handleRequestCamera`). No background or secret camera initialization occurs.
3. **Preview & Status Synchronization:** Upon `getUserMedia({ video: true, audio: false })` success, the live stream attaches to `<video ref={videoRef} autoPlay muted playsInline />` and persists `cameraStatus: 'GRANTED'` via `POST /api/registration/sessions/:sessionId/camera`.
4. **Denied & Unavailable Fallbacks:** Permission rejection (`NotAllowedError` / `PermissionDeniedError`) or missing camera hardware surfaces **"Continue with Approved Proctor-Free Alternative"** (`DENIED_ALTERNATIVE` / `UNAVAILABLE_ALTERNATIVE`), allowing assessment completion without penalty.
5. **Mid-Assessment Disconnection:** If a live video track emits `ended` (unplugged/revoked), `stopCamera()` stops active tracks, clears `video.srcObject`, resets detection status to `DETECTION_UNAVAILABLE`, displays **Camera Stream Disconnected**, and lets the student retry or switch to `UNAVAILABLE_ALTERNATIVE` while keeping all saved answers intact.

---

## 4. Resource Management & Performance

- **Sampling Throttle:** Detection runs every `850ms` (~1.18 FPS) and pauses automatically whenever `document.visibilityState === 'hidden'`.
- **Single Model Instance:** Reuses `objectDetectorService` singleton across frames without creating duplicate MediaPipe graphs.
- **Deterministic Cleanup:** When all domain assessments reach `SUBMITTED` (`allSubmitted`), when registration finalizes (`handleCompleteRegistration`), or when `MandatoryAssessmentPage` unmounts, `stopCamera()` stops all `MediaStreamTrack`s, `useLivePersonDetection` clears its interval and scratch `<canvas>`, and `objectDetectorService.cleanup()` closes the WebGL/WASM `ObjectDetector` instance (`Graph finished closing successfully.`).
- **Build Verification:** After final code edit, `npm.cmd run build` (`tsc -b && vite build`) exited `0` (`166 modules transformed`, `✓ built in 3.43s`). Backend `npm.cmd test` passed `56 / 56` tests across 7 suites (`0` failures).
