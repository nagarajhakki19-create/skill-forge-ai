# STEP 1 — SkillForge AI Model Integration Audit (MediaPipe EfficientDet-Lite0)

**Repository:** `https://github.com/nagarajhakki19-create/skill-forge-ai`  
**Audit Date:** 2026-12-04  
**Target Model:** MediaPipe `EfficientDet-Lite0` (`@mediapipe/tasks-vision` `ObjectDetector`)  
**Status:** Audit complete — awaiting user approval before package installation or code changes.

---

## 1. Existing Architecture Overview

SkillForge AI runs a decoupled React + Vite TypeScript SPA frontend communicating over `/api/*` (Vite dev proxy in development) with an Express + Prisma + SQLite backend:

- **Frontend (`src/`):** React 18 (`^18.3.1`), React Router DOM (`^6.28.0`), Vite 5 (`^5.4.11`), Tailwind CSS (`^3.4.17`), TypeScript (`^5.6.3`, `strict: true`). Preserves 93 Stitch UI screens alongside custom interactive workflows (`StudentRegistrationPage`, `MandatoryAssessmentPage`, `SafeConnectMessagingPage`, `ExploreStudentsPage`, `AiMatchingPage`, `ConnectionsPage`, `MentorshipPage`, `AdminModerationPage`).
- **Backend (`server/`):** Express 4 (`^4.21.2`), Prisma ORM + SQLite (`@prisma/client` `^6.6.0`, `server/prisma/skillforge.db`), Zod request validation, `helmet` security headers, cookie + Bearer token + CSRF authentication.

---

## 2. Relevant File Paths

### Frontend
| Area | File Path | Notes |
| --- | --- | --- |
| App Routing | `src/App.tsx` | Maps `/register` to `StudentRegistrationPage` and `/register/assessment` to `MandatoryAssessmentPage`; protects `/student/dashboard` via `RequireAuth` + `ProtectedDashboardPage`. |
| Student Registration | `src/pages/StudentRegistrationPage.tsx` | Active Step 1 registration screen (`/register`). Collects profile fields, `knownSkills`, `learningGoals`, `questionCount` (`5` or `10`), and `termsAccepted`. *(Legacy/alternate component `src/pages/RegisterPage.tsx` also exists in `src/pages/` but is not mounted at `/register`.)* |
| Mandatory Assessment & Camera Gate | `src/pages/MandatoryAssessmentPage.tsx` | Handles camera presence gate (`PENDING` -> `GRANTED` / `DENIED_ALTERNATIVE` / `UNAVAILABLE_ALTERNATIVE`), live `<video>` preview, multi-domain question flow, review mode, final submission, and account activation. |
| Registration & Assessment API Client | `src/services/registrationApi.ts` | Client for `/api/registration/*` and `/api/student/*` (`createSession`, `getSession`, `setCameraStatus`, `saveProgress`, `submitAssessment`, `completeRegistration`, `checkDashboardAccess`, `getAssessmentHistory`). |
| Dashboard Access Guard | `src/pages/ProtectedDashboardPage.tsx`, `src/components/auth/RequireAuth.tsx` | Calls `/api/student/dashboard-access` and `/api/auth/me` to prevent bypassing unfinished domain assessments. |
| Vite Configuration & HTML Entry | `vite.config.ts`, `index.html`, `tsconfig.json` | Dev server on `http://localhost:5173`, `/api` proxy -> `http://localhost:4000`, `tsconfig.json` has `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`. |

### Backend
| Area | File Path | Notes |
| --- | --- | --- |
| Express App & Security | `server/src/app.ts`, `server/src/config/env.ts` | Mounts `helmet()`, `cors()` (`CORS_ORIGIN` default `http://localhost:5173`), JSON parser (`1mb`), `cookieParser()`, and `/api/registration`, `/api/student`. |
| Registration & Assessment Routes | `server/src/routes/registration.routes.ts` | Zod-validated endpoints under `/api/registration`. |
| Registration & Assessment Service | `server/src/services/registration.service.ts` | Enforces staged registration, minimum 5 questions/domain, server-side grading, duplicate-submission prevention, and `User` + `UserSkill` + `LearningGoal` activation transaction. |
| Student Guard & Assessment History | `server/src/routes/student.routes.ts` | `GET /api/student/dashboard-access` and `GET /api/student/assessments`. |
| Prisma Schema | `server/prisma/schema.prisma` | Defines `RegistrationSession`, `RegistrationAssessment`, and `User.registrationStatus`. |

---

## 3. Existing Assessment & Registration Workflow

1. **Staged Registration Session (`POST /api/registration/sessions`):**
   - `StudentRegistrationPage.tsx` submits student details, `knownSkills`, `learningGoals`, and `questionCount` (`5`–`10`).
   - Backend hashes password, guarantees no duplicate user exists, generates one `RegistrationAssessment` per `knownSkills` item (`KNOWN_SKILL`) and `learningGoals` item (`LEARNING_GOAL_BASELINE`), sets `status: 'ASSESSMENT_PENDING'`, `cameraRequired: true`, `cameraStatus: 'PENDING'`, and returns the session bundle (questions stripped of `correctIndex`).
   - Session ID is persisted client-side in `localStorage` under `sf_reg_session_id`.
2. **Camera Presence Gate (`POST /api/registration/sessions/:sessionId/camera`):**
   - `MandatoryAssessmentPage.tsx` blocks the question UI while `needsCameraCheck` (`session.cameraRequired && session.cameraStatus === 'PENDING' && !allSubmitted`) is true.
   - Records `GRANTED`, `DENIED_ALTERNATIVE`, or `UNAVAILABLE_ALTERNATIVE`.
3. **Question Answering & Autosave (`PUT /api/registration/sessions/:sessionId/assessments/:assessmentId/progress`):**
   - Student steps through questions per domain, optionally enters review mode, and checks confirmation.
   - Progress updates `RegistrationAssessment.answersJson` (`status: 'IN_PROGRESS'`).
4. **Domain Assessment Submission (`POST /api/registration/sessions/:sessionId/assessments/:assessmentId/submit`):**
   - Server enforces every required question has a valid integer option index (`>= 5` questions minimum).
   - Server grades answers, computes `score`, `maxScore`, and `percentage`, rejects duplicate resubmission on `SUBMITTED` rows, and transitions `RegistrationSession.status` to `ASSESSMENT_COMPLETED` once all assessments are `SUBMITTED`.
5. **Account Activation (`POST /api/registration/sessions/:sessionId/complete`):**
   - Verifies all domain assessments are `SUBMITTED` (blocks direct API bypass with `400`).
   - Creates `User` (`registrationStatus: 'COMPLETED'`), `Profile`, `UserSkill` (`KNOWN`), `LearningGoal`, and `Session` (sets HttpOnly `sf_session` and readable `sf_csrf` cookies + returns bearer `token`).
   - Redirects to `/student/dashboard`, verified via `GET /api/student/dashboard-access`.

---

## 4. Existing Camera Implementation

Located in `src/pages/MandatoryAssessmentPage.tsx`:
- **Refs & State:** `videoRef` (`HTMLVideoElement | null`), `streamRef` (`MediaStream | null`), `cameraActive` (`boolean`), `cameraError` (`string | null`).
- **Stream Acquisition:** `handleRequestCamera()` calls `navigator.mediaDevices.getUserMedia({ video: true, audio: false })`, binds the stream to `videoRef.current.srcObject`, sets `cameraActive = true`, and posts `'GRANTED'` to `/api/registration/sessions/:sessionId/camera`.
- **Fallback Handling:** `NotAllowedError` / `PermissionDeniedError` or missing camera hardware surfaces clear non-blocking fallback buttons calling `handleAlternativeCamera('DENIED_ALTERNATIVE' | 'UNAVAILABLE_ALTERNATIVE')`.
- **Stream Cleanup:** `stopCamera()` stops all media tracks on unmount, on completing all assessments, and before final registration activation.
- **Privacy Guarantees Currently Disclosed in UI:**
  - *Zero recording or storage* (frames never recorded or uploaded).
  - *No biometrics* (no facial recognition or eye tracking).
  - Automatically stops when assessments end.

### HTTPS vs. Localhost Camera Status
- **Development (`vite.config.ts`):** Served at `http://localhost:5173`. Modern browsers treat `localhost` / `127.0.0.1` as a secure context, so `navigator.mediaDevices.getUserMedia` works cleanly over HTTP on localhost.
- **Non-Localhost / Production Deployments:** Accessing the site via a LAN IP or remote HTTP domain causes browsers to reject `navigator.mediaDevices` (`undefined` or `NotAllowedError`). Production deployment **must** serve the frontend over **HTTPS** (`https://...`), with `CORS_ORIGIN` in `server/.env` updated accordingly.

---

## 5. Existing Assessment APIs & Prisma Models

### Assessment APIs (`server/src/routes/registration.routes.ts` & `student.routes.ts`)
- `POST /api/registration/sessions` — Create staged registration session + domain assessments.
- `GET /api/registration/sessions/:sessionId` — Load session bundle + sanitized questions.
- `POST /api/registration/sessions/:sessionId/camera` — Save `GRANTED | DENIED_ALTERNATIVE | UNAVAILABLE_ALTERNATIVE`.
- `PUT /api/registration/sessions/:sessionId/assessments/:assessmentId/progress` — Save in-progress answers.
- `POST /api/registration/sessions/:sessionId/assessments/:assessmentId/submit` — Validate completeness, grade on server, mark `SUBMITTED`.
- `POST /api/registration/sessions/:sessionId/complete` — Finalize `User` account + issue cookies/token.
- `GET /api/student/dashboard-access` — Verify activated student access.
- `GET /api/student/assessments` — Retrieve authenticated student's submitted assessment history & `cameraStatus`.

### Prisma Models (`server/prisma/schema.prisma`)
- `RegistrationSession`: stores registration metadata, `status`, `cameraRequired`, `cameraStatus`, `activatedUserId`, and `assessments` relation.
- `RegistrationAssessment`: stores `sessionId`, `domain`, `assessmentType`, `questionCount`, `status`, `questionsJson`, `answersJson`, `score`, `maxScore`, `percentage`, `submittedAt` (`@@unique([sessionId, domain, assessmentType])`).
- `User`: stores `registrationStatus` (`COMPLETED` required for dashboard access).

---

## 6. Existing Dependencies

### Frontend (`package.json`)
- **Runtime:** `react` `^18.3.1`, `react-dom` `^18.3.1`, `react-router-dom` `^6.28.0`
- **Build/Tooling:** `@vitejs/plugin-react` `^4.3.4`, `vite` `^5.4.11`, `typescript` `^5.6.3`, `tailwindcss` `^3.4.17`, `@tailwindcss/forms` `^0.5.9`, `@tailwindcss/container-queries` `^0.1.1`
- **Vision/ML Packages Currently Installed:** None.

### Backend (`server/package.json`)
- **Runtime:** `@prisma/client` `^6.6.0`, `express` `^4.21.2`, `zod` `^3.24.2`, `helmet` `^8.1.0`, `cors` `^2.8.5`, `bcryptjs` `^3.0.2`, `cookie-parser` `^1.4.7`, `express-rate-limit` `^7.5.0`, `jsonwebtoken` `^9.0.2`, `multer` `^1.4.5-lts.2`, `xlsx` `^0.18.5`, `dotenv` `^16.4.7`
- **Dev/Test:** `prisma` `^6.6.0`, `tsx` `^4.19.3`, `typescript` `^5.7.3`, `supertest` `^7.0.0`, `vitest` `^3.0.8`

---

## 7. Proposed Integration Architecture (MediaPipe EfficientDet-Lite0)

Because `EfficientDet-Lite0` is a lightweight **general object detector** (COCO classes such as `person`, `cell phone`, `laptop`, `book` — **not** facial recognition or biometric identity verification), it aligns with the existing `MandatoryAssessmentPage.tsx` privacy contract (*zero biometric identification, zero video recording/upload*):

1. **Client-Side Inference Only (`src/`):**
   - Run `@mediapipe/tasks-vision` (`FilesetResolver` + `ObjectDetector`) completely in the browser inside `MandatoryAssessmentPage.tsx` when `cameraActive === true` and `videoRef.current` has `readyState >= 2` (`HAVE_CURRENT_DATA`).
   - Extract frame handling into a dedicated hook/service (e.g., `src/hooks/useAssessmentObjectDetector.ts`) with:
     - Throttled sampling (e.g., every `1000ms`–`1500ms` when `document.visibilityState === 'visible'`) via `detectForVideo(videoElement, performance.now())` so UI/CPU stays responsive.
     - Explicit lifecycle cleanup (`detector.close()`) when `stopCamera()` runs, on assessment completion, or on unmount.
2. **Non-Blocking Advisory Signals & Preserved UX:**
   - Display a compact status badge next to the existing `<video>` preview in `MandatoryAssessmentPage.tsx` (e.g., `"AI Presence Check Active"` / `"Person detected"` / advisory notice if `personCount === 0`, `personCount > 1`, or `cell phone` detected above threshold such as `scoreThreshold: 0.5`).
   - Do **not** redesign the Stitch assessment layout or block students who select `DENIED_ALTERNATIVE` / `UNAVAILABLE_ALTERNATIVE`, or whose browser fails WebGL/WASM initialization (graceful fallback to existing camera-preview-only mode).
3. **Optional Privacy-Safe Telemetry (Zero Raw Images/Video):**
   - Never transmit video frames, snapshots, or bounding boxes off-device unless an optional aggregate counter/flag is explicitly approved in a later step (existing assessment APIs require zero schema breaking changes).

---

## 8. Required Dependencies & Model Assets

- **Frontend NPM Package (to be installed in root workspace only after approval):**
  - `@mediapipe/tasks-vision` (browser WASM runtime + TypeScript declarations for `FilesetResolver` and `ObjectDetector`).
- **Model & WASM Assets (Self-Hosted Recommended under `public/`):**
  - `efficientdet_lite0.tflite` (FP16/INT8 TFLite object detection model from MediaPipe Object Detector models).
  - `@mediapipe/tasks-vision/wasm/` (`vision_wasm_internal.js`, `vision_wasm_internal.wasm`, `vision_wasm_nosimd_internal.js`, `vision_wasm_nosimd_internal.wasm`) copied into `public/mediapipe/wasm/` and `public/mediapipe/models/efficientdet_lite0.tflite`.
  - Self-hosting avoids offline/firewall failures and cross-origin CDN issues.

---

## 9. Potential Compatibility Issues & Mitigations

1. **WASM / Asset Serving & Vite MIME/Bundling:**
   - Vite can corrupt or fail to locate `.wasm` and `.tflite` files if imported directly through Rollup without `?url` or `public/` placement.
   - *Mitigation:* Place WASM runtime and `.tflite` model under `public/mediapipe/` and pass `/mediapipe/wasm` + `/mediapipe/models/efficientdet_lite0.tflite` paths cleanly to `FilesetResolver.forVisionTasks(...)` and `ObjectDetector.createFromOptions(...)`.
2. **Helmet CSP & Single-Origin Production Hosting:**
   - Backend uses `helmet()` (`server/src/app.ts`). If Express ever serves frontend static assets directly in production, default Helmet CSP disables WebAssembly compilation (`'wasm-unsafe-eval'`) and external model CDNs.
   - *Mitigation:* Self-host assets under `public/mediapipe/` and configure `wasm-unsafe-eval` in CSP only if serving static assets via Express.
3. **Strict TypeScript Compiler Settings (`tsconfig.json`):**
   - `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` are active; `tsc -b && vite build` must pass with zero warnings/errors.
4. **React 18 StrictMode Double-Mount & MediaStream Locks:**
   - In development (`React.StrictMode`), effects mount, unmount, and remount quickly.
   - *Mitigation:* Guard async `ObjectDetector.createFromOptions()` initialization with a cancellation boolean (`let cancelled = false`) and guard `detectForVideo` against `video.videoWidth === 0` or monotonically non-increasing timestamps (`performance.now()`), ensuring `detector.close()` runs cleanly on unmount.
5. **CPU / WebGL Delegate Fallback on Low-End Laptops:**
   - Using `delegate: 'GPU'` can throw on headless browsers or machines without WebGL2.
   - *Mitigation:* Try `'GPU'` delegate and fall back cleanly to `'CPU'` delegate (or graceful disabled state without crashing `MandatoryAssessmentPage`).
6. **Camera Context Requirement (HTTPS vs. Localhost):**
   - Works natively on `http://localhost:5173`, but any non-localhost test/production URL must use HTTPS for `navigator.mediaDevices.getUserMedia`.

---

## 10. Existing Tests That Must Continue Passing

All **7 test suites (56 tests total)** in `server/tests/` must continue passing alongside `npm.cmd run build` (`tsc -b && vite build`) and `server` build (`tsc --noEmit && tsc`):

1. `server/tests/auth.test.ts` — Authentication, CSRF, RBAC, session lifecycle.
2. `server/tests/foundation.test.ts` — SQLite schema, skills catalog, health check.
3. `server/tests/matches.test.ts` — AI matching, preferences, feedback, domain exclusions.
4. `server/tests/phase3_4_5.test.ts` — Mandatory domain assessment flow, camera fallback statuses (`GRANTED`, `DENIED_ALTERNATIVE`, `UNAVAILABLE_ALTERNATIVE`), SafeConnect moderation & appeals.
5. `server/tests/profile.test.ts` — Student profiles, skills, learning goals, projects.
6. `server/tests/social.test.ts` — Skill exchange, connections, mentorship, SafeConnect messaging.
7. `server/tests/step18_verification.test.ts` — Question bank minimums (>= 5 questions/domain), server scoring, anti-bypass completion gate, SafeConnect blocking & reporting, domain recommendations.
