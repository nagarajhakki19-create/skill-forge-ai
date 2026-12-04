# MODULE B & C PRIVACY & SECURITY REPORT

**Project:** SkillForge AI (Team: Fusion Beasts)  
**Status:** PASS (Implemented & Verified)

## 1. Computer Vision Privacy Controls
- `FACE_LANDMARKER_CONFIG.outputFaceBlendshapes` is explicitly set to `false` in `src/services/faceLandmarkerService.ts`; no emotion scoring, gaze tracking, or identity embeddings are computed.
- Live video frames remain strictly in browser memory and are processed locally by `ObjectDetector` (`EfficientDet-Lite0`) and `FaceLandmarker`. Zero screenshots, video clips, canvas blobs, or landmark arrays are transmitted or stored.
- Camera and AI workers clean up immediately on unmount, camera disconnect, or assessment completion (`faceLandmarkerService.cleanup()`).

## 2. Metadata Whitelisting & Payload Validation
- Zod validation in `server/src/routes/registration.routes.ts` (`recordEventBodySchema`) rejects unknown event types and enforces `.strict()` payloads.
- `ALLOWED_META_KEYS` & `sanitizeMetadata()` in `server/src/services/integrity.service.ts` allow only non-identifying scalar keys (`headStatus`, `yawDeg`, `pitchDeg`, `rollDeg`, `patternType`, `fullscreenActive`, `visibilityState`, `cameraStatus`, `detectionStatus`, `personCount`, `domain`, `questionIndex`, `reason`) and reject `data:image` URLs, objects, or keys such as `faceEmbedding` (verified in `server/tests/module_b_c_integrity.test.ts`).

## 3. Fair Review & Non-Punitive Assessment Handling
- Monitoring warnings (`HEAD_MOVEMENT_PATTERN`, `HEAD_ORIENTATION_REMINDER`, `ASSESSMENT_TAB_HIDDEN`, `WINDOW_BLUR`, `FULLSCREEN_EXIT`) never auto-fail students or erase assessment answers.
- `AdminModerationPage.tsx` requires `ADMIN` authentication/RBAC (server-enforced in `adminIntegrity.routes.ts`), logs all reviewer decisions to `ModerationAuditLog`, and prominently displays:  
  > `"Monitoring events are technical signals and do not independently establish misconduct. Review the assessment context before making a decision."`
