# SkillForge AI — Final Website Preview Guide (Phase 9)

**Date**: 2026-12-04  
**Status**: Verified for local demonstration (`53/53` backend tests passing, frontend & backend production builds passing, live health-check and Vite proxy verified).

---

## 1. Exact Setup & Startup Commands (Windows PowerShell)

> Note: On Windows PowerShell with script execution policies, invoke `npm.cmd` and `npx.cmd` instead of `npm` / `npx`.

### 1.1 Install Dependencies
From the project root (`skill-forge-ai-main/`):
```powershell
npm.cmd ci
Push-Location server
npm.cmd ci
Pop-Location
```

### 1.2 Environment & Database Migrations + Seed
Ensure `server/.env` exists (copied from `server/.env.example` if missing):
```powershell
if (!(Test-Path "server/.env")) { Copy-Item "server/.env.example" "server/.env" }
Push-Location server
npx.cmd prisma generate
npx.cmd prisma migrate deploy
npm.cmd run prisma:seed
Pop-Location
```
> Existing database records are preserved (`prisma migrate deploy` applies pending migrations non-destructively; `prisma:seed` upserts the 13 canonical skills without creating fake student/admin accounts).

### 1.3 Start the Backend Server
From `skill-forge-ai-main/server`:
```powershell
npm.cmd run dev
```
Or build and run the compiled server:
```powershell
npm.cmd run build
npm.cmd start
```
- **Actual Backend Health-Check URL**: `http://localhost:4000/api/health`
  - Verified response (`200 OK`): `{"success":true,"message":"SkillForge AI backend is running"}`

### 1.4 Start the Frontend Dev Server
In a second terminal from `skill-forge-ai-main/`:
```powershell
npm.cmd run dev
```
- **Actual Frontend Preview URL**: `http://localhost:5173`
- Vite proxies `/api/*` requests to `http://localhost:4000` (`vite.config.ts`).

### 1.5 Run Automated Tests & Production Builds
Frontend production build (from `skill-forge-ai-main/`):
```powershell
npm.cmd run build
```
Backend build & automated test suite (from `skill-forge-ai-main/server/`):
```powershell
npm.cmd run build
npm.cmd test
```

---

## 2. Observed Verification Results

- **Frontend Build (`npm.cmd run build`)**: `PASS` (`tsc -b && vite build`, 160 modules transformed, 0 errors).
- **Backend Build (`npm.cmd run build`)**: `PASS` (`tsc --noEmit && tsc`, 0 errors).
- **Backend Test Suite (`npm.cmd test`)**: **53 / 53 tests passed across 7 suites (`0` failed, `0` skipped)**:
  - `foundation.test.ts`: 8/8 passed
  - `auth.test.ts`: 11/11 passed
  - `profile.test.ts`: 11/11 passed
  - `matches.test.ts`: 11/11 passed
  - `social.test.ts`: 6/6 passed
  - `phase3_4_5.test.ts`: 3/3 passed
  - `step18_verification.test.ts`: 3/3 passed
- **Live Endpoint Smoke Check**:
  - `GET http://localhost:4000/api/health` -> `200 OK`
  - `GET http://localhost:5173/` -> `200 OK`
  - `GET http://localhost:5173/api/health` (Vite proxy) -> `200 OK`

---

## 3. Demonstration Flow & Credentials Policy

- **No Fake Demo Passwords Seeded**: Per project security rules, `server/prisma/seed.ts` seeds only the 13 canonical skills (`users: 0` initially).
- **Student Demonstration**: Open `http://localhost:5173/register` to register a student, select known skills and learning goals, complete the mandatory domain assessments at `/register/assessment`, and explore `/student/profile`, `/explore-students`, `/ai-matching`, `/connections`, `/skill-exchange`, `/mentorship`, `/messaging`, `/proof-of-work/privacy`, and `/portfolio`.
- **SafeConnect Dev Helper**: In non-production mode (`NODE_ENV=development`), `POST /api/messaging/demo-session` is available as an explicit dev helper (disabled with `403` when `NODE_ENV=production`).

---

## 4. Known Limitations

1. **Static Stitch Modules (`MOCK_DATA`)**: TeamForge (`/teamforge/*`), Leadership Assessment, Project Hub (`/projects/*`), Resource Library (`/resources/*`), Events (`/events/*`), Broadcasts (`/broadcasts/*`, `/notifications`), and non-moderation Admin Command Center pages render Stitch prototype UI without backend persistence yet.
2. **External Security Services (`PENDING_EXTERNAL_SERVICE`)**: URL reputation and attachment scanning in `safeConnect.service.ts` use deterministic local heuristics and signature checks rather than live VirusTotal, Google Safe Browsing, or ClamAV services.
3. **Unexported Screens**: `/forgot-password`, `/student/settings`, `/terms`, and `/privacy` render `MissingScreenPage.tsx` because they were not part of the Stitch export.
4. **Production Readiness**: Not yet ready for public production deployment without TLS/HTTPS reverse proxy, `NODE_ENV=production` secrets/`CORS_ORIGIN`, external malware/URL feeds, scheduled session/audit retention cleanup, and backend completion of remaining `MOCK_DATA` modules.
