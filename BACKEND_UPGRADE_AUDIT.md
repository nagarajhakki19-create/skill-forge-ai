# SkillForge AI — Backend Upgrade Audit (Phase 1)

**Target Workspace**: `skill-forge-ai-main/`  
**Reference GitHub Update**: `https://github.com/nagarajhakki19-create/skill-forge-ai.git` (commit `ddd9814`)  
**Audit Date**: 2026-12-03

---

## 1. Existing Backend Architecture Summary

| Dimension | Current Implementation | Status |
|---|---|---|
| **Framework & Runtime** | Node.js + Express 5 + TypeScript (`server/src/app.ts`, `server/src/index.ts`) | **Reuse** |
| **Database** | SQLite (`server/prisma/skillforge.db`) | **Reuse & Extend (non-destructive)** |
| **ORM & Migrations** | Prisma ORM v6.19.3 (`server/prisma/schema.prisma`, `prisma/migrations/`) | **Reuse & Extend** |
| **Authentication & AuthZ** | DB-backed `Session` table, Argon2id password hashing, HTTP-only session cookies (`sf_session`) + CSRF (`sf_csrf` / `X-CSRF-Token`), `requireAuth`, `optionalAuth`, `requireRole('STUDENT' \| 'ADMIN')` | **Extend** (add Bearer token compatibility for GitHub frontend `registrationApi`/`safeConnectApi` while preserving cookie+CSRF) |
| **Roles** | `Role` enum: `STUDENT`, `ADMIN` | **Reuse** (add restricted moderator capability check for private conversation access) |
| **Validation & Security** | Zod `.strict()` schemas (`validateRequest`), `helmet`, `cors` (credentials), `express-rate-limit` | **Reuse & Extend** |

---

## 2. Module-by-Module Audit (Reuse vs. Upgrade vs. Add)

### 2.1 Existing Modules (Steps 10B–14) — **REUSE & PRESERVE**
1. **Health & Skills** (`skills.routes.ts`): `GET /api/health`, `GET /api/skills`, `GET /api/skills/categories`, `POST /api/skills` (Admin). **Reuse as-is.**
2. **Authentication** (`auth.routes.ts`, `auth.service.ts`): `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`. **Extend** `POST /api/auth/login` and `GET /api/auth/me` to accept/return `token` + `student`/`user` fields expected by `registrationApi` alongside existing `{ success, data }` + HTTP-only cookies, without breaking existing tests or UI.
3. **Student Profiles & Proof-of-Work** (`profile.routes.ts`, `profile.service.ts`): `GET/PUT /api/profile/me`, `GET /api/users/:id/profile`, skills, learning goals, portfolio projects, achievements. **Reuse as-is.**
4. **AI-Assisted Skill Matching** (`matches.routes.ts`, `matching.service.ts`): Rule-based 5-category matching, preferences, feedback, interactions. **Reuse as-is.**
5. **Skill Exchange** (`exchanges.routes.ts`, `exchanges.service.ts`): Reciprocal discovery, requests, accept/decline/cancel/complete. **Reuse as-is.**
6. **Connections** (`connections.routes.ts`, `connections.service.ts`): Requests, accept/decline/cancel/remove. **Reuse as-is.**
7. **Mentorship** (`mentorship.routes.ts`, `mentorship.service.ts`): Opt-in mentors, requests, status transitions, mentorship goals. **Reuse as-is.**
8. **Messaging (`conversations.routes.ts`, `messaging.service.ts`)**: `GET/POST /api/conversations`, `GET/POST /api/conversations/:id/messages`, `PATCH /api/conversations/:id/read`. **Reuse & Integrate** with SafeConnect moderation engine.
9. **Safety & Blocks** (`safety.routes.ts`, `safety.service.ts`): `POST/DELETE /api/users/:id/block`, `GET /api/users/me/blocks`, `POST /api/reports`, `GET /api/reports/me`. **Reuse & Extend** with SafeConnect incident escalation and auto-block rules.
10. **Admin** (`admin.routes.ts`): `GET /api/admin/overview`, `PATCH /api/users/:id/role`. **Reuse & Extend** with Admin Safety Moderation Dashboard APIs.

---

## 3. Gaps Identified from GitHub Repo (`ddd9814`) & Upgrade Requirements

### 3.1 Mandatory Domain Assessment & Staged Registration (Phase 3)
- **Current State**: `POST /api/auth/register` creates the `User` immediately without domain assessments or camera permission state.
- **GitHub Frontend (`StudentRegistrationPage.tsx`, `MandatoryAssessmentPage.tsx`, `ProtectedDashboardPage.tsx`, `registrationApi.ts`)** expects:
  - `POST /api/registration/sessions` (states: `DRAFT`, `ASSESSMENT_PENDING`, `ASSESSMENT_IN_PROGRESS`, `ASSESSMENT_COMPLETED`, `COMPLETED`)
  - `GET /api/registration/sessions/:sessionId`
  - `POST /api/registration/sessions/:sessionId/camera` (`GRANTED`, `DENIED_ALTERNATIVE`, `UNAVAILABLE_ALTERNATIVE`)
  - `PUT /api/registration/sessions/:sessionId/assessments/:assessmentId/progress`
  - `POST /api/registration/sessions/:sessionId/assessments/:assessmentId/submit` (server-side scoring, >= 5 questions, recommended 10, prevents unanswered required questions, low score does not fail registration)
  - `POST /api/registration/sessions/:sessionId/complete` (activates `User`, `Profile`, `UserSkill` KNOWN, `LearningGoal`, and `Session` only after all assessments are `SUBMITTED`)
  - `GET /api/student/dashboard-access` (blocks incomplete registrations and returns `redirectTo: '/register/assessment'`).
- **Action**: Add Prisma models `RegistrationSession` and `RegistrationAssessment` + TypeScript `questionBank.ts` + `registration.routes.ts` & `registration.service.ts` without breaking `POST /api/auth/register`.

### 3.2 SafeConnect Moderation Engine & Messaging Routes (Phase 4)
- **Current State**: `messaging.service.ts` gates on accepted connections/mentorship/exchange and escapes HTML (`<`, `>`), and `safety.service.ts` handles `UserBlock` and `MessageReport`. It does not yet perform pre-delivery harassment/threat/spam/PII moderation, URL reputation checks, file quarantine, appeals, or expose `/api/messaging/*`.
- **GitHub Frontend (`SafeConnectMessagingPage.tsx`, `safeConnectApi.ts`)** expects:
  - `POST /api/messaging/demo-session`
  - `GET /api/messaging/conversations`
  - `GET /api/messaging/conversations/:conversationId/messages`
  - `POST /api/messaging/conversations/:conversationId/messages` (returns `{ outcome: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW', linkScans, attachment, profileBlocked, reportedToAdmin, message }`)
  - `POST /api/messaging/conversations/:conversationId/report`
  - `POST /api/messaging/conversations/:conversationId/block` & `/unblock`
  - `POST /api/messaging/messages/:messageId/appeal`
- **Action**: Add SafeConnect fields/models (`Message` moderation status/reason/linkScans/attachment, `ModerationIncident`, `ModerationAuditLog`, `UserRestriction`) in Prisma, implement `safeConnect.service.ts` (heuristics + URL reputation + file extension/signature quarantine + spam rate check + violence/abuse auto-block + escalation), and mount `/api/messaging` alongside `/api/conversations`.

### 3.3 Admin Safety & Moderation Dashboard (Phase 5)
- **Current State**: `admin.routes.ts` only has `/overview` and `/users/:id/role`.
- **GitHub Frontend (`AdminModerationPage.tsx`)** expects:
  - `GET /api/admin/moderation/incidents`
  - `POST /api/admin/moderation/incidents/:incidentId/decision` (`APPROVE_RELEASE` | `KEEP_BLOCKED`)
  - `GET /api/admin/moderation/audit-logs`
  - Additional Phase 5 endpoints: suspicious links, quarantined files, user reports, account restrictions, appeals, and restricted moderator access (ordinary admins cannot browse arbitrary private conversations without a linked incident/report).

### 3.4 Existing Modules Beyond Step 14 (Phase 6)
- **TeamForge, Leadership Assessment, Project Hub, Resource Library, Broadcast, Events & Exports**: Currently represented as Stitch UI screens (`src/stitch-screens/*`). Backend has no Prisma models for these yet; we will audit their routes in `FRONTEND_BACKEND_API_MAPPING.md` and keep existing Stitch screens intact while adding foundational APIs where needed or documenting any non-implemented endpoints transparently.
