# SkillForge AI — Step 16: Full Frontend & Backend Integration Report

**Date**: 2026-12-03  
**Backend Stack**: Node.js + Express 5 + TypeScript + SQLite (`skillforge.db`) + Prisma ORM v6.19.3 + Zod  
**Frontend Stack**: React 18 + Vite 5 + TypeScript + Tailwind CSS (94 Stitch-exported screens + 16 integrated React pages)

---

## 1. Integration Summary
- **Centralized API & Proxy Layer**: Vite proxies `/api/*` to `http://localhost:4000` (`vite.config.ts`). Frontend uses `api.ts` (cookie + `X-CSRF-Token`), `registrationApi.ts`, and `safeConnectApi.ts` (Bearer token + cookie sync via `AuthContext.refreshUser()`).
- **Protected Routes & RBAC**: Both `ProtectedRoute` (`AuthContext`) and `RequireAuth` (`/api/auth/me`) enforce session authentication and `STUDENT` / `ADMIN` roles on the frontend, backed by `requireAuth`, `requireRole`, `requireCsrf`, and ownership/participant checks on the backend.
- **Database Preservation**: Zero destructive migrations were run. Existing user records and 13 seeded canonical skills remain intact in `server/prisma/skillforge.db`.

---

## 2. Startup Commands & Local Preview URLs
- **Backend Startup Command** (from `skill-forge-ai-main/server`):
  ```powershell
  npm run dev
  ```
  (Or production build: `npm run build && npm start`, listening on `http://localhost:4000`)
- **Frontend Startup Command** (from `skill-forge-ai-main`):
  ```powershell
  npm run dev
  ```
  - **Local Preview URL**: `http://localhost:5173`
- **Demo Accounts**: Per project security rules, no fake student/admin demo passwords are seeded into `skillforge.db` by default (`seed.ts` seeds only the 13 canonical skills). Use `/register` to create a student account and complete the mandatory domain assessment.
