# SkillForge AI — Project Audit Report

**Audit Date:** 2026-12-03  
**Workspace Root:** `skill-forge-ai-main/`  
**Original Stitch Exports:** `skill-forge-ai-main/stitch_skill_connect/` (93 screens + `skillforge_ai_design_system.md`, preserved untouched)

---

## 1. Frontend Framework & Tooling (`package.json`, `tsconfig.json`, `vite.config.ts`)

- **Framework:** React `^18.3.1` with `react-dom@^18.3.1`
- **Routing:** `react-router-dom@^6.28.0` (`BrowserRouter`)
- **Build Tool:** Vite `^5.4.11` with `@vitejs/plugin-react@^4.3.4` (`vite.config.ts` runs on port `5173`)
- **Language:** TypeScript `^5.6.3` (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `moduleResolution: "bundler"`)
- **Styling:** Tailwind CSS `^3.4.17` with `@tailwindcss/forms@^0.5.9`, `@tailwindcss/container-queries@^0.1.1`, `postcss@^8.4.49`, `autoprefixer@^10.4.20`.
  - Custom **Neural Horizon** theme tokens are configured in `tailwind.config.js`:
    - Colors: `background` (`#0A0E16`), `surface` (`#111622`), `surface-container` (`#1A202F`), `primary` (`#2563EB`), `electric-violet` (`#3B82F6`), `secondary`/`cyan` (`#45DFA4`), semantic `success`/`warning`/`error`.
    - Fonts: `Space Grotesk` (`display`, `headline`), `Inter` (`title`, `body`, `label`), `Space Mono` (`mono`), loaded via Google Fonts in `index.html` alongside `Material Symbols Outlined`.
- **NPM Scripts (`package.json`):**
  - `dev`: `vite`
  - `build`: `tsc -b && vite build`
  - `preview`: `vite preview`
  - `extract-stitch`: `node scripts/extract-stitch.mjs`
- **Current Environment Observation:** `node_modules/` is not installed in `skill-forge-ai-main/` yet (`tsc` is not runnable until dependencies are installed).

---

## 2. Existing Routes & Rendering Architecture

- **Entry & Router (`src/main.tsx`, `src/App.tsx`):**
  - `App.tsx` maps all **93** routes defined in `STITCH_ROUTES` (`src/routes/routes.ts`) to `<StitchPageWrapper screenId={route.id} />`.
  - Maps **5** explicitly missing screens (`MISSING_SCREENS`: `/forgot-password`, `/admin/login`, `/student/settings`, `/terms`, `/privacy`) and wildcard `*` to `<MissingScreenPage />`.
  - Renders `<RouteNavigatorModal />` as a floating quick-switcher across all 93 screens.
- **Screen Rendering (`src/pages/StitchPageWrapper.tsx`, `src/components/layout/StitchScreenRenderer.tsx`):**
  - `src/stitch-screens/index.ts` lazy-loads 93 TypeScript modules (`src/stitch-screens/<screen_id>.ts`), each containing `{ id, title, styles, bodyHtml, scripts }`, extracted from `stitch_skill_connect/*/code.html` by `scripts/extract-stitch.mjs`.
  - `StitchScreenRenderer` injects `bodyHtml` into a container ref, runs inline vanilla JS `scripts`, applies fallback styling to broken images, and intercepts relative `<a>` clicks to perform React Router SPA navigation via `resolveLegacyHref`.
- **Route Categories (93 Total):**
  - Public & Auth (3): `/`, `/login`, `/register`
  - Student Core, Networking & Messaging (6): `/student/dashboard`, `/student/profile`, `/explore-students`, `/connections`, `/mentorship`, `/messaging`
  - AI Matching & Skill Exchange (2): `/ai-matching`, `/skill-exchange`
  - TeamForge & Collaboration (13): `/teamforge`, `/teamforge/create`, `/teamforge/select-members`, `/teamforge/invitations`, `/teamforge/workspace`, `/teamforge/activity`, `/teamforge/chat`, `/teamforge/tasks`, `/teamforge/tasks/details`, `/teamforge/resources`, `/teamforge/settings`, `/teamforge/leadership-assessment`, `/teamforge/project-completion`
  - Project Hub (6): `/projects`, `/projects/search`, `/projects/details`, `/projects/contributors`, `/projects/publish`, `/projects/preview`
  - Proof-of-Work & Portfolio (8): `/proof-of-work`, `/proof-of-work/submit`, `/proof-of-work/evidence`, `/proof-of-work/review`, `/proof-of-work/timeline`, `/proof-of-work/profile`, `/proof-of-work/privacy`, `/portfolio`
  - Resource Library & AI Safety Scanner (9): `/resources`, `/resources/search`, `/resources/details`, `/resources/upload`, `/resources/my-uploads`, `/resources/saved`, `/safety-scanner`, `/safety-scanner/results`, `/safety-scanner/moderation`
  - Events & Registrations — Student (9): `/events`, `/events/search`, `/events/details`, `/events/register/individual`, `/events/register/team`, `/events/register/confirm`, `/events/register/success`, `/events/my-registrations`, `/events/team-status`
  - Broadcasts & Notifications (6): `/broadcasts`, `/broadcasts/details`, `/notifications`, `/admin/broadcasts`, `/admin/broadcasts/create`, `/admin/broadcasts/edit`
  - Admin Events & Exports (9): `/admin/events-dashboard`, `/admin/events/create`, `/admin/events/edit`, `/admin/registrations`, `/admin/participants/list`, `/admin/participants/details`, `/admin/participants/export`, `/admin/participants/export-preview`, `/admin/participants/export-success`
  - Admin Command Center, Moderation, Analytics & Exports (22): `/admin/dashboard`, `/admin/overview`, `/admin/students`, `/admin/students/profile`, `/admin/teams`, `/admin/projects`, `/admin/events`, `/admin/participants`, `/admin/resources`, `/admin/moderation`, `/admin/announcements`, `/admin/roles`, `/admin/permissions`, `/admin/analytics`, `/admin/reports/*`, `/admin/exports`, `/admin/exports/preview`, `/admin/settings`, `/admin/audit-logs`

---

## 3. Existing API Calls & Mock Data

- **`src/services/api.ts`:**
  - Contains only a stub `apiService` returning hardcoded `mockResponse(...)` promises (`source: 'stitch-prototype-mock'`) for `auth.loginStudent`, `auth.registerStudent`, `matching.getSkillMatches`, `events.listEvents`, and `admin.getOverviewStats`.
  - No `fetch` or HTTP client calls exist anywhere in `src/`.
- **Inline Screen Scripts (`src/stitch-screens/*.ts`):**
  - Forms and interactive buttons (e.g., `#login-form`, `#register-form`, `.connect-btn`, `.approve-btn`, `#run-match-btn`) run client-side inline DOM listeners that show static toast messages, toggle local CSS classes, or redirect via `window.location.href` without validation against a server or persistence.
  - All dashboard KPIs, student cards, teams, tasks, proof-of-work metrics, resources, events, and admin tables are static HTML hardcoded from the Stitch export.

---

## 4. Reusable Components & UI Primitives

- **`src/components/ui/`:**
  - `Badge.tsx`: Variants `primary`, `secondary`, `success`, `warning`, `error`, `neutral`, optional status `dot`.
  - `Button.tsx`: Variants `primary`, `secondary`, `tertiary`, optional Material Symbols `icon`.
  - `Card.tsx`: Variants `elevated`, `action`, `interactive`.
  - `InputField.tsx`: Optional `label`, leading Material Symbols `icon`, and inline `error` message.
  - `NeuralBackground.tsx`: Reduced-motion-aware animated `<canvas>` neural network backdrop.
- **`src/components/layout/`:**
  - `RouteNavigatorModal.tsx`: Searchable modal drawer listing all 93 screens and 5 missing screens.
  - `StitchScreenRenderer.tsx`: Preserves Stitch HTML, styles, inline scripts, and SPA link interception.
- **Reusable Layout Patterns in Stitch Screens:**
  - Student portal shell (`260px` / `w-64` persistent sidebar + sticky header with search, notification bell, user menu, and mobile drawer).
  - Admin console shell (distinct `w-64` admin sidebar with secondary/cyan highlights + top bar).
  - Form controls, modal dialogs, status badges, and data tables styled with `Neural Horizon` tokens.

---

## 5. Missing Functionality & Implementation Gaps

1. **No Backend Server or API Layer:** No Express/Node.js server, no Zod request validation, no error handling, no rate limiting, no file upload pipeline.
2. **No Database or ORM:** No SQLite database or Prisma schema; zero persistence across sessions.
3. **No Real Authentication or Authorization:**
   - No password hashing, session/JWT cookie handling, logout, `/api/auth/me`, or server-side RBAC.
   - `/login` and `/register` redirect unconditionally without credentials verification.
   - No route protection separating unauthenticated, student, mentor, and admin routes.
4. **No Domain Business Logic & Rule Enforcement:**
   - No explainable AI/rule-based skill matching engine or mentor recommendation engine.
   - No connection request acceptance gating before team invitations (`Only accepted connections can be invited into a team`).
   - No TeamForge membership/invitation/task/submission/chat workflows.
   - No Project Hub publishing authorization or Proof-of-Work verification tier separation (`SELF_REPORTED`, `EVIDENCE_ATTACHED`, `PEER_REVIEWED`, `MENTOR_REVIEWED`, `INSTITUTION_VERIFIED`).
   - No Resource Library upload, real file safety scanning (never falsely claiming "safe" without checks), or moderation/reporting workflow.
   - No SafeConnect messaging with user reporting and blocking.
   - No Events & Team Registration multi-member confirmation rule.
   - No Admin Broadcasts, Notifications, Leadership Assessments, Analytics, Audit Logs, or permission-restricted Excel/CSV participant exports.
5. **No Frontend-Backend Wiring:** Stitch screens render static HTML with inline mock scripts rather than live API-backed state, loading/empty/error states, or form validation.
6. **No Automated Tests:** Zero unit or integration tests exist.

---

## 6. Next Steps (Phased Execution Plan)

- **Phase 1:** Scaffold `server/` (Node.js + Express + TypeScript + Zod), design the complete relational Prisma SQLite schema (all 31+ models), run migrations & seed, and implement secure Authentication & RBAC (`/api/auth/register`, `/login`, `/logout`, `/me`) with automated tests.
- **Phase 2+:** Incrementally implement all backend domain modules, modular explainable matching engine, file upload & safety scanner, Excel/CSV exports, frontend API integration preserving Stitch UI/design, and comprehensive automated tests.
