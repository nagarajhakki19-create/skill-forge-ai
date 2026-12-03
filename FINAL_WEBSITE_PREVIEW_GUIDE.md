# SkillForge AI — Final Website Preview Guide

**Date:** 2026-12-03  
**Project Root:** `C:\Users\THINKPAD T14\Desktop\skill-forge ai\skill-forge-ai-main`

> **Note:** No default student or admin demo credentials are seeded in `server/prisma/skillforge.db` (`{ users: 0, skills: 13 }`). Create a student account interactively via `/register` and complete the mandatory domain assessment.

---

## 1. Exact Setup, Migration, Startup & Test Commands

### A. Install Dependencies
Run from the repository root (`skill-forge-ai-main/`):
```powershell
npm install
cd server
npm install
cd ..
```

### B. Environment Configuration & Database Setup
Ensure `server/.env` exists (copy from `server/.env.example` if needed):
```env
DATABASE_URL="file:./skillforge.db"
PORT=4000
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"
```

Run Prisma client generation, migrations (if initializing a fresh DB or applying schema changes), and canonical skill seed from `server/`:
```powershell
cd server
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
cd ..
```
*(Existing `server/prisma/skillforge.db` already contains the 13 seeded canonical skills and preserves existing records.)*

### C. Start the Backend Server (Terminal 1)
From `skill-forge-ai-main/server`:
```powershell
npm run dev
```
*(Or production build mode: `npm run build && npm start`)*

- **Actual Backend Health-Check URL:** `http://localhost:4000/api/health`
  - Verified response: `200 OK` -> `{"success":true,"message":"SkillForge AI backend is running"}`

### D. Start the Frontend Dev Server (Terminal 2)
From `skill-forge-ai-main/`:
```powershell
npm run dev
```
- **Actual Frontend Preview URL:** `http://localhost:5173/`
- **Vite API Proxy:** `/api/*` proxies to `http://localhost:4000` (`vite.config.ts`)
  - Verified proxy health check (`http://localhost:5173/api/health`): `200 OK` -> `{"success":true,"message":"SkillForge AI backend is running"}`

### E. Run Production Builds & Automated Tests
From `skill-forge-ai-main/`:
```powershell
# 1. Frontend TypeScript check + production build
npm run build

# 2. Backend TypeScript check + build
cd server
npm run build

# 3. Full backend & integration test suite (7 suites, 53 tests)
npm test
```

---

## 2. Verified Build & Test Results

- **Frontend Build (`tsc -b && vite build`):** `PASS` (160 modules transformed, exit code 0)
- **Backend Build (`tsc --noEmit && tsc`):** `PASS` (exit code 0)
- **Automated Tests (`tsx --test tests/*.test.ts`):** `PASS` (**53 / 53** passed across **7** suites, 0 failed, 0 skipped)
  - `tests/auth.test.ts`: 11/11 passed
  - `tests/foundation.test.ts`: 8/8 passed
  - `tests/matches.test.ts`: 11/11 passed (covers scenarios 1–14)
  - `tests/phase3_4_5.test.ts`: 3/3 passed
  - `tests/profile.test.ts`: 11/11 passed
  - `tests/social.test.ts`: 6/6 passed
  - `tests/step18_verification.test.ts`: 3/3 passed
- **Live Endpoint Smoke Check:**
  - `http://localhost:4000/api/health` -> `200 OK`
  - `http://localhost:5173/` -> `200 OK`
  - `http://localhost:5173/api/health` (Vite proxy) -> `200 OK`

---

## 3. Known Limitations & Non-Production Notice

1. **Stitch-Only Modules (`MOCK_DATA`):** TeamForge (`/teamforge/*`), Leadership Assessment, collaborative Project Hub screens, Proof-of-Work evidence/review/timeline screens, Resource Library (`/resources/*`), Events (`/events/*`), Broadcasts/Notifications (`/broadcasts/*`, `/notifications`), and non-moderation Admin Console screens (`/admin/students`, `/admin/teams`, `/admin/projects`, `/admin/analytics`, `/admin/exports`, etc.) currently render preserved Stitch UI templates without dedicated backend CRUD/export APIs (`REMAINING_BACKEND_TASKS.md`).
2. **External Security Services (`PENDING_EXTERNAL_SERVICE`):** SafeConnect URL and attachment scanning in `server/src/services/safeConnect.service.ts` uses deterministic local heuristics; Google Safe Browsing, VirusTotal, and ClamAV are not connected.
3. **Missing Auxiliary Screens:** `/forgot-password`, `/student/settings`, `/terms`, and `/privacy` render `MissingScreenPage` because those pages were not present in the Stitch export.
4. **No Fake Demo Credentials:** `server/prisma/seed.ts` seeds only the 13 canonical skills (`users: 0, skills: 13`); register via `/register` to create an account.
5. **Local Demonstration Only:** Production deployment requires TLS/HTTPS termination, production `CORS_ORIGIN` & `NODE_ENV=production` environment configuration, external threat-intel/AV integration, and scheduled session/incident retention jobs.
