# SkillForge AI — Database Migration Report

**Database Engine**: SQLite (`server/prisma/skillforge.db`)  
**ORM**: Prisma ORM v6.19.3  
**Migration Name**: `20261203165824_add_phase3_4_5_assessment_safeconnect_moderation`

---

## 1. Existing Data Preservation
- Zero destructive commands (`migrate reset` or table drops) were executed.
- All existing `User` rows received non-destructive default values (`registrationStatus = 'COMPLETED'`).
- All existing `Message` rows received non-destructive defaults (`moderationStatus = 'SAFE'`, `delivered = true`, `linkScansJson = '[]'`).

---

## 2. Schema Additions & Extensions

| Model | Change Type | Purpose & Key Constraints / Indexes |
|---|---|---|
| `User` | Extended | Added `registrationStatus`, `academicYear`, and relations for assessments, incidents, restrictions, and audit logs. |
| `Message` | Extended | Added `moderationStatus`, `moderationReason`, `delivered`, `linkScansJson`, `attachmentJson`, `clientNonce`; indexed `[moderationStatus]`. |
| `Conversation` | Extended | Added `moderationIncidents` relation. |
| `RegistrationSession` | **New** | Stores staged registration state, `cameraStatus`, `knownSkills`, `learningGoals`, and `activatedUserId`; indexed `[email]`, `[status]`. |
| `RegistrationAssessment` | **New** | Stores domain-specific questions (`questionsJson`), progress (`answersJson`), server score, and status; `@@unique([sessionId, domain, assessmentType])`. |
| `ModerationIncident` | **New** | Tracks flagged messages, links, files, user reports, appeals, and admin decisions; indexed `[status, severity]`, `[conversationId]`, `[reportedUserId]`. |
| `ModerationAuditLog` | **New** | Immutable audit trail of automated and admin moderation actions; indexed `[createdAt]`, `[actorId]`. |
| `UserRestriction` | **New** | Tracks active messaging/account restrictions; indexed `[userId, active]`. |
