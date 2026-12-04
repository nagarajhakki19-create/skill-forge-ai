# STEP 5 — Database Event Log Report

**Date:** 2026-12-04  
**Project:** SkillForge AI (Team: Fusion Beasts)  
**Database Engine:** SQLite via Prisma ORM (`@prisma/client` + `server/prisma/skillforge.db`)

---

## 1. Schema Inspection & Model Extension

Inspected `server/prisma/schema.prisma` and reused `RegistrationSession` and `User` directly without duplicating assessment models.

Added `AssessmentIntegrityEvent` (`server/prisma/schema.prisma`) with:
- `id`: `String @id @default(cuid())`
- `assessmentSessionId`: `String` -> FK to `RegistrationSession.id` (`onDelete: Cascade`)
- `assessmentId`: `String?` -> optional link to specific `RegistrationAssessment.id`
- `eventType`: `String` (`ASSESSMENT_STARTED`, `CAMERA_PERMISSION`, `CAMERA_DISCONNECTED`, `ZERO_PERSON_WARNING`, `MULTIPLE_PEOPLE_WARNING`, `DETECTION_UNAVAILABLE`, `VISIBILITY_HIDDEN`, `FULLSCREEN_EXIT`, `ASSESSMENT_SUBMITTED`)
- `severity`: `String @default("INFO")` (`INFO | WARNING | REVIEW_REQUIRED`)
- `description`: `String`
- `metadataJson`: `String @default("{}")` (strict scalar metadata only; zero images/frames)
- `occurredAt`: `DateTime @default(now())`
- `reviewStatus`: `String @default("PENDING")` (`PENDING | REVIEWED | NEEDS_FOLLOW_UP | DISMISSED`)
- `reviewerNotes`: `String?`
- `studentExplanation`: `String?`
- `reviewedAt`: `DateTime?`
- `reviewerId`: `String?` -> FK to `User.id` (`onDelete: SetNull`, relation `"IntegrityEventReviewer"`)
- Indexes: `@@index([assessmentSessionId, occurredAt])`, `@@index([reviewStatus, severity])`, `@@index([eventType])`

---

## 2. Migration & Non-Destructive Verification

- **Migration Created & Applied:** `server/prisma/migrations/20261204022956_add_assessment_integrity_events/migration.sql`
- **Command:** `npx.cmd prisma migrate dev --name add_assessment_integrity_events`
- **Prisma Client:** Regenerated (`v6.19.3`)
- **Production DB Integrity:** Existing user/mentor/skill/connection records in `server/prisma/skillforge.db` preserved intact (`{ users: 9, integrityEvents: 0 }` — zero synthetic/fake events written to live DB).

---

## 3. Deduplication & Retention

- **Deduplication (`server/src/services/integrity.service.ts`):** Cooldown-based per `(assessmentSessionId, assessmentId, eventType)` (`5s` for permission/submission, `15s` for disconnect/focus/fullscreen, `25s` for repeated detection warnings/unavailability, `60m` for `ASSESSMENT_STARTED`).
- **Retention & Cleanup:** `onDelete: Cascade` removes child events automatically if a `RegistrationSession` is purged; `purgeResolvedEventsOlderThan(retentionDays = 90)` cleans up historical `DISMISSED`/`REVIEWED` entries older than the retention window.
