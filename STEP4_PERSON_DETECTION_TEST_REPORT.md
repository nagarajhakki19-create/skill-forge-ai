# STEP 4 — Person Detection Test Report

**Date:** 2026-12-04  
**Project:** SkillForge AI (Team: Fusion Beasts)  
**Model:** MediaPipe `EfficientDet-Lite0` (`scoreThreshold: 0.5`, `maxResults: 10`, `categoryAllowlist: ['person']`)

---

## 1. Real Chrome Browser E2E Verification (`http://localhost:5173`)

Executed in headless Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) against live frontend (`:5173`) and backend (`:4000`) servers (synthetic test accounts were removed from SQLite after verification):

| Test Scenario | How Verified | Observed Actual Result |
| --- | --- | --- |
| **1. Camera Permission Granted** | Headless Chrome with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, clicked **Enable Camera & Start Assessment** on `/register/assessment` | Passed: Live `<video>` mounted (`videoWidth: 640`), `AI Model Readiness: READY`, `Timer:` started counting, MediaPipe logged `Graph successfully started running.` |
| **2. Camera Permission Denied** | Headless Chrome with CDP `Browser.setPermission` (`camera: denied`), clicked **Enable Camera & Start Assessment** | Passed: Displayed *"Camera permission was denied..."*, clicked **"Continue with Approved Proctor-Free Alternative"** -> Question 1 of 5 opened with `Approved Alternative Mode` badge and `DETECTION_UNAVAILABLE` |
| **5. No Person Visible (Real Stream)** | Real `MediaPipe EfficientDet-Lite0` inference against Chrome's synthetic fake video stream (moving geometric circle, no human figure) | Passed: Smoothed `Detection Status` settled cleanly on `ZERO_PERSON`, `Detected Persons: 0`, and displayed non-blocking advisory warning |
| **8. Camera Disconnected** | Stopped active `MediaStreamTrack` and dispatched `ended` event on `<video>.srcObject` track | Passed: Removed `<video>`, showed **Camera Stream Disconnected** recovery alert, transitioned `Detection Status` to `DETECTION_UNAVAILABLE` |
| **9. Model Initialization Failure** | Disabled Chrome cache (`Network.setCacheDisabled`) and aborted `*storage.googleapis.com*` via CDP `Fetch.failRequest` | Passed: `AI Model Readiness` displayed `ERROR`, `Detection Status` showed `DETECTION_UNAVAILABLE`, non-blocking advisory warning displayed, and assessment Question 1 remained fully answerable |
| **10–12. Registration, Submission & Cleanup** | Registered student via `/register`, answered all 5 Python questions on `/register/assessment`, submitted, verified cleanup, finalized into `/student/dashboard` | Passed: `Ready to Activate Your Student Account` shown (`hasVideoAfterSubmit: false`), MediaPipe logged `Graph finished closing successfully.`, finalized route transitioned to `/student/dashboard` |

---

## 2. Deterministic Unit Verification (`src/utils/personDetectionMonitor.ts`)

Executed with `npx.cmd tsx` across `analyzePersonDetections` and `TemporalPersonSmoother` (`ALL_PERSON_DETECTION_MONITOR_UNIT_TESTS_PASSED`):

| Test Case | Input / Condition | Verified Output |
| --- | --- | --- |
| **3. One Person Visible** | 1 `person` detection (`score: 0.88`) | `ONE_PERSON`, `personCount: 1`, `warningMessage: null` |
| **4. Multiple People Visible** | 2 `person` detections (`scores: 0.82, 0.74`) after 2 consecutive frames | `MULTIPLE_PEOPLE`, `personCount: 2`, advisory warning shown |
| **5. No Person Visible** | 0 detections with normal luma (`lowLightLuma: 120`) after 2 consecutive frames | `ZERO_PERSON`, `personCount: 0`, advisory warning shown |
| **6. Partial Visibility** | Borderline confidence `person` detection (`score: 0.54`, `< 0.62` upper bound) | `DETECTION_UNCERTAIN`, `personCount: 1`, non-punitive framing guidance |
| **7. Low-Light / Covered Lens** | 0 detections with dark frame luminance (`lowLightLuma: 10`, `< 22` cutoff) | `DETECTION_UNCERTAIN`, `personCount: 0`, lighting guidance |
| **Temporal Flicker Smoothing** | 1 outlier `ZERO_PERSON` frame after `ONE_PERSON` | Remains `ONE_PERSON` without spurious warning until 2 consecutive frames confirm |
| **Detection Unavailable** | `{ unavailable: true }` | Immediate transition to `DETECTION_UNAVAILABLE`, `personCount: 0` |

---

## 3. Existing Build & Backend Suite Regression Results

- **Frontend Build (`npm.cmd run build` -> `tsc -b && vite build`):** Exited `0` (`166 modules transformed`, `✓ built in 3.43s`).
- **Backend Test Suite (`npm.cmd test` -> `tsx --test tests/*.test.ts`):** **56 / 56 tests passed** across 7 suites (`0` failures), confirming existing registration, camera fallback, grading, anti-bypass, and SafeConnect flows remain intact.

---

## 4. Limitations & Physical Webcam Note

- Because automated execution ran in a headless environment without a physical webcam showing real human participants, **live camera stream inference (`detectVideoFrame`) in Chrome was directly observed under `ZERO_PERSON`**, while `ONE_PERSON`, `MULTIPLE_PEOPLE`, `DETECTION_UNCERTAIN` (partial visibility), and low-light thresholds were verified using deterministic unit tests against the exact frame evaluator and temporal smoother.
- Physical demonstration with a live webcam (`http://localhost:5173/register/assessment`) should be visually spot-checked with 1 person, 2 people, low room lighting, and partial edge framing during final review.
