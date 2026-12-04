# STEP 4 — Fairness & Privacy Validation Report

**Date:** 2026-12-04  
**Project:** SkillForge AI (Team: Fusion Beasts)  
**Target Workflow:** Mandatory Domain Assessment (`src/pages/MandatoryAssessmentPage.tsx`)

---

## 1. Privacy & Fairness Requirements Matrix

| Requirement | Implementation Validation | Status |
| --- | --- | --- |
| **No Face Recognition** | Uses COCO `ObjectDetector` (`efficientdet_lite0.tflite`) strictly with `categoryAllowlist: ['person']`; no face landmarks, embeddings, or biometric models are loaded. | Verified |
| **No Identity Matching** | Detection returns only generic class `'person'`, bounding box, and confidence score; no identity matching occurs anywhere in client or backend code. | Verified |
| **No Emotion Recognition** | No facial expression, gaze, or emotion classifiers exist in `@mediapipe/tasks-vision` configuration or React hooks. | Verified |
| **No Automatic Cheating Verdict** | `analyzePersonDetections` and `MandatoryAssessmentPage.tsx` emit only neutral advisory banners (`ZERO_PERSON`, `MULTIPLE_PEOPLE`, `DETECTION_UNCERTAIN`, `DETECTION_UNAVAILABLE`). | Verified |
| **No Secret Recording or Webcam Uploads** | Zero `MediaRecorder`, `canvas.toDataURL`, `toBlob`, WebRTC peer upload, or image POST endpoints exist. `sampleFrameLuminance` reads grayscale pixels into a reusable local `16x16` `<canvas>` solely on 0-detection frames and never stores or transmits pixel data. | Verified |
| **No Auto-Fail Based on Detection Result** | `handleSubmitAssessment()` validates only question completeness (`unansweredQuestions.length === 0`) and confirmation checkbox; detection status never blocks submission or modifies server scores (`registration.service.ts`). | Verified |
| **Proctor-Free Alternative Always Available** | Students encountering denied permission (`DENIED_ALTERNATIVE`), unavailable hardware (`UNAVAILABLE_ALTERNATIVE`), or mid-exam track disconnection can proceed seamlessly without losing answers. | Verified |
| **Multiple-Person Detection Treated as Advisory Only** | `getAdvisoryWarning('MULTIPLE_PEOPLE')` states: *"This is a review signal only and not an automatic finding."* Backend only persists `cameraStatus` (`GRANTED | DENIED_ALTERNATIVE | UNAVAILABLE_ALTERNATIVE`), never webcam frames or automated misconduct flags. | Verified |
| **No Secret Camera Activation** | `getUserMedia` is invoked strictly inside `handleRequestCamera()` after clicking **Enable Camera & Start Assessment** or **Retry Camera**, following explicit disclosure of usage. | Verified |

---

## 2. Architecture Privacy Summary

- All inference runs 100% locally in the student's browser via `@mediapipe/tasks-vision` WebAssembly + WebGL/XNNPACK delegates (`src/services/objectDetectorService.ts`).
- `server/` assessment endpoints (`server/src/routes/registration.routes.ts`) remain completely unchanged: the backend stores only the student's explicit `cameraStatus` enum choice and their quiz answers/scores.
- When assessments finish or the user leaves `/register/assessment`, `stopCamera()` stops every `MediaStreamTrack` and `objectDetectorService.cleanup()` disposes the MediaPipe runtime graph immediately.
