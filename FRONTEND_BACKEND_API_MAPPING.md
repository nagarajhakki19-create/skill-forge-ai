# SkillForge AI — Frontend / Backend API Mapping (Phase 2)

This document maps the modified GitHub frontend pages, existing Steps 11–14 React pages, and Stitch-exported screens to backend REST endpoints.

---

## 1. New GitHub Frontend Pages (`commit ddd9814`)

| Page / Component | Route | Endpoint | Method | Auth | DB Tables | States (Loading / Error / Success) |
|---|---|---|---|---|---|---|
| `StudentRegistrationPage` | `/register` | `/api/registration/sessions` | `POST` | Public | `RegistrationSession`, `RegistrationAssessment` | Spinner on submit / Inline validation & 409 banner / Stores `sf_reg_session_id` -> `/register/assessment` |
| `MandatoryAssessmentPage` | `/register/assessment` | `/api/registration/sessions/:sessionId` | `GET` | Session ID | `RegistrationSession`, `RegistrationAssessment` | Loading card / Missing session redirect / Renders domain tabs & questions |
| `MandatoryAssessmentPage` | `/register/assessment` | `/api/registration/sessions/:sessionId/camera` | `POST` | Session ID | `RegistrationSession` | Permission prompt / Fallback notice / Updates `cameraStatus` (`GRANTED`, `DENIED_ALTERNATIVE`, `UNAVAILABLE_ALTERNATIVE`) |
| `MandatoryAssessmentPage` | `/register/assessment` | `/api/registration/sessions/:sessionId/assessments/:assessmentId/progress` | `PUT` | Session ID | `RegistrationAssessment` | Debounced save indicator / Retry toast / `answers` persisted as JSON |
| `MandatoryAssessmentPage` | `/register/assessment` | `/api/registration/sessions/:sessionId/assessments/:assessmentId/submit` | `POST` | Session ID | `RegistrationAssessment`, `RegistrationSession` | Submitting lock / Unanswered question 400 error / Server score & percentage shown |
| `MandatoryAssessmentPage` | `/register/assessment` | `/api/registration/sessions/:sessionId/complete` | `POST` | Session ID | `User`, `Profile`, `UserSkill`, `LearningGoal`, `Session`, `RegistrationSession` | Finalizing spinner / Incomplete assessment 400 / Sets session cookie + `sf_auth_token` -> `/student/dashboard` |
| `StudentLoginPage` | `/login`, `/admin/login` | `/api/auth/login` | `POST` | Public (rate-limited) | `User`, `Session` | Signing in state / Generic 401/403 alert / Sets HTTP-only cookie + token -> dashboard or `/admin/moderation` |
| `RequireAuth` | Guard | `/api/auth/me` | `GET` | Cookie or Bearer | `User`, `Session`, `Profile` | "Verifying SkillForge AI session..." / Redirects to `/login` or `/admin/login` / Renders children |
| `ProtectedDashboardPage` | `/student/dashboard` | `/api/student/dashboard-access` | `GET` | Cookie/Bearer + `x-registration-session-id` | `User`, `Session`, `RegistrationSession` | Loading / 401 or 403 redirect to `/register/assessment` / Displays student overview |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/demo-session` | `POST` | Public (dev/demo helper) | `User`, `Session` | Auto-init / Error banner / Issues session token |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/conversations` | `GET` | Auth | `Conversation`, `ConversationParticipant`, `Connection`, `UserBlock` | Loading threads / Error banner / Conversation list with `connectionStatus` |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/conversations/:id/messages` | `GET` | Auth (Participant) | `Message`, `Connection`, `UserBlock` | Loading thread / 403 non-participant / Renders sanitized messages + `linkScans` + `attachment` |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/conversations/:id/messages` | `POST` | Auth (Participant) | `Message`, `ModerationIncident`, `UserBlock`, `UserRestriction` | Sending state / Blocked/rate-limit error / Handles `SAFE`, `WARNING` (confirm), `BLOCKED`, `PENDING_REVIEW` |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/conversations/:id/report` | `POST` | Auth (Participant) | `MessageReport`, `ModerationIncident`, `ModerationAuditLog` | Submitting / Error / Incident ID confirmation |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/conversations/:id/block` & `/unblock` | `POST` | Auth (Participant) | `UserBlock`, `ModerationAuditLog` | Updating / Error / Toggles `connectionStatus: 'BLOCKED'` |
| `SafeConnectMessagingPage` | `/messaging` | `/api/messaging/messages/:id/appeal` | `POST` | Auth (Sender) | `ModerationIncident`, `Message`, `ModerationAuditLog` | Submitting / Error / Marks incident appealed |
| `AdminModerationPage` | `/admin/moderation`, `/safety-scanner/moderation` | `/api/admin/moderation/incidents` | `GET` | `ADMIN` | `ModerationIncident`, `User`, `Message` | Loading queue / 403 non-admin / Incident list with evidence preview |
| `AdminModerationPage` | `/admin/moderation` | `/api/admin/moderation/incidents/:id/decision` | `POST` | `ADMIN` + CSRF | `ModerationIncident`, `Message`, `ModerationAuditLog` | Saving decision / Error / Updates status (`RELEASED` / `CONFIRMED_BLOCK`) |
| `AdminModerationPage` | `/admin/moderation` | `/api/admin/moderation/audit-logs` | `GET` | `ADMIN` | `ModerationAuditLog` | Loading / 403 / Audit trail table |

---

## 2. Existing Integrated Pages (Steps 11–14)

| Page | Route | Endpoints | Method | Auth | DB Tables |
|---|---|---|---|---|---|
| `LoginPage` / `RegisterPage` | `/login`, `/register` (legacy) | `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me` | `POST`, `GET` | Public / Auth | `User`, `Session`, `Profile`, `UserSkill`, `LearningGoal` |
| `StudentProfilePage` | `/student/profile` | `/api/profile/me`, `/api/profile/me/skills`, `/api/profile/me/learning-goals`, `/api/profile/me/projects`, `/api/profile/me/achievements`, `/api/skills` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | `STUDENT` / `ADMIN` | `Profile`, `UserSkill`, `LearningGoal`, `PortfolioProject`, `Achievement`, `Skill` |
| `PortfolioPrivacyPage` | `/proof-of-work/privacy` | `/api/profile/me`, `/api/matches/preferences` | `GET`, `PUT` | `STUDENT` / `ADMIN` | `Profile`, `MatchPreference` |
| `ShareablePortfolioPage` | `/portfolio`, `/users/:id/profile` | `/api/profile/me`, `/api/users/:id/profile` | `GET` | Optional / Auth | `User`, `Profile`, `UserSkill`, `PortfolioProject`, `Achievement`, `Connection`, `UserBlock` |
| `ExploreStudentsPage` & `AiMatchingPage` | `/explore-students`, `/ai-matching` | `/api/matches`, `/api/matches/preferences`, `/api/matches/feedback`, `/api/matches/interactions` | `GET`, `PUT`, `POST` | `STUDENT` / `ADMIN` | `User`, `Profile`, `UserSkill`, `LearningGoal`, `PortfolioProject`, `MatchPreference`, `MatchFeedback`, `MatchInteraction`, `UserBlock` |
| `SkillExchangePage` | `/skill-exchange` | `/api/exchanges`, `/api/exchanges/opportunities`, `/api/exchanges/:id/status`, `/api/exchanges/:id` | `GET`, `POST`, `PATCH`, `DELETE` | `STUDENT` / `ADMIN` | `SkillExchange`, `Skill`, `UserSkill`, `LearningGoal`, `UserBlock` |
| `ConnectionsPage` | `/connections` | `/api/connections`, `/api/connections/requests`, `/api/connections/request`, `/api/connections/:id/accept`, `/api/connections/:id/decline`, `/api/connections/:id`, `/api/users/:id/block` | `GET`, `POST`, `PATCH`, `DELETE` | `STUDENT` / `ADMIN` | `Connection`, `UserBlock`, `Profile` |
| `MentorshipPage` | `/mentorship` | `/api/mentorship/mentors`, `/api/mentorship`, `/api/mentorship/requests`, `/api/mentorship/:id/status`, `/api/mentorship/:id/goals` | `GET`, `POST`, `PATCH` | `STUDENT` / `ADMIN` | `Mentorship`, `MentorshipGoal`, `MatchPreference`, `UserBlock` |
| `MessagingPage` | `/messaging` (legacy) | `/api/conversations`, `/api/conversations/:id/messages`, `/api/conversations/:id/read`, `/api/reports`, `/api/users/:id/block` | `GET`, `POST`, `PATCH` | `STUDENT` / `ADMIN` | `Conversation`, `ConversationParticipant`, `Message`, `UserBlock`, `MessageReport` |

---

## 3. Additional Admin Safety & Moderation Endpoints (Phase 5)

| Feature | Endpoint | Method | Auth | DB Tables |
|---|---|---|---|---|
| Suspicious Links Queue | `/api/admin/moderation/links` | `GET` | `ADMIN` | `Message`, `ModerationIncident` |
| Quarantined Files Queue | `/api/admin/moderation/files` | `GET` | `ADMIN` | `Message`, `ModerationIncident` |
| User Reports Queue | `/api/admin/moderation/reports` | `GET` | `ADMIN` | `MessageReport`, `User` |
| Account Restrictions | `/api/admin/moderation/restrictions` & `POST /api/admin/moderation/users/:id/restrict` | `GET`, `POST` | `ADMIN` | `UserRestriction`, `ModerationAuditLog` |
| Appeals Queue | `/api/admin/moderation/appeals` | `GET` | `ADMIN` | `ModerationIncident`, `Message` |
| Incident-Scoped Conversation View | `/api/admin/moderation/incidents/:incidentId/context` | `GET` | `ADMIN` (incident-scoped only) | `ModerationIncident`, `Message`, `ModerationAuditLog` |

---

## 4. Remaining Stitch-Exported Screens (~75 Static/UI Screens)
All remaining Stitch screens in `src/stitch-screens/` (TeamForge, Leadership Assessment, Project Hub, Resource Library, Broadcast Announcements, Events Hub, Individual/Team Registration, Excel/CSV Exports, Admin Command Center) are rendered via `StitchPageWrapper` behind `ProtectedRoute` / `RequireAuth` and preserved without alteration.
