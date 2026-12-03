# SkillForge AI — API Connection Status

Classification Legend:
- `CONNECTED_AND_TESTED`
- `CONNECTED_BUT_FAILED_TEST`
- `MOCK_DATA`
- `API_NOT_AVAILABLE`
- `PENDING_EXTERNAL_INTEGRATION`

---

## 1. Student & Core Modules

| Module | Route(s) | Backend Endpoint(s) | Status |
|---|---|---|---|
| Student Registration + Mandatory Assessment | `/register`, `/register/assessment` | `POST /api/registration/sessions`, `GET /api/registration/sessions/:id`, `POST .../camera`, `PUT .../progress`, `POST .../submit`, `POST .../complete` | `CONNECTED_AND_TESTED` |
| Student & Admin Login / Logout / Me | `/login`, `/admin/login` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | `CONNECTED_AND_TESTED` |
| Protected Student Dashboard Gate | `/student/dashboard` | `GET /api/student/dashboard-access` | `CONNECTED_AND_TESTED` |
| Student Profile, Skills, Goals, Portfolio, Achievements | `/student/profile`, `/portfolio`, `/users/:id/profile`, `/proof-of-work/privacy` | `/api/profile/me/*`, `/api/users/:id/profile`, `/api/skills/*` | `CONNECTED_AND_TESTED` |
| AI-Assisted Skill Matching & Student Search | `/ai-matching`, `/explore-students` | `/api/matches`, `/api/matches/preferences`, `/api/matches/feedback`, `/api/matches/interactions` | `CONNECTED_AND_TESTED` |
| Skill Exchange | `/skill-exchange` | `/api/exchanges`, `/api/exchanges/opportunities`, `/api/exchanges/:id/status` | `CONNECTED_AND_TESTED` |
| Connections | `/connections` | `/api/connections`, `/api/connections/requests`, `/api/connections/request`, `/api/connections/:id/accept`, `/decline`, `DELETE` | `CONNECTED_AND_TESTED` |
| Mentorship & Goals | `/mentorship` | `/api/mentorship/mentors`, `/api/mentorship`, `/api/mentorship/requests`, `/api/mentorship/:id/status`, `/api/mentorship/:id/goals` | `CONNECTED_AND_TESTED` |
| SafeConnect Messaging (Inbox, Moderation, Appeal, Block, Report) | `/messaging` | `/api/messaging/conversations/*`, `/api/messaging/messages/:id/appeal`, `/api/conversations/*`, `/api/users/:id/block`, `/api/reports` | `CONNECTED_AND_TESTED` |
| External URL Reputation & Antivirus Daemon | SafeConnect URL/File Scanner | Heuristic rules in `safeConnect.service.ts` | `PENDING_EXTERNAL_INTEGRATION` |
| TeamForge, Task Management, Leadership Assessment | `/teamforge`, `/tasks`, `/leadership-assessment`, etc. | Stitch UI screens (`StitchPageWrapper`) | `API_NOT_AVAILABLE` |
| Project Hub, Resource Library, Broadcasts, Events & Registration | `/projects`, `/resources`, `/broadcasts`, `/events` | Stitch UI screens (`StitchPageWrapper`) | `API_NOT_AVAILABLE` |
| Notifications | `/notifications` | Stitch UI screen (`StitchPageWrapper`) | `API_NOT_AVAILABLE` |

---

## 2. Admin Modules

| Module | Route(s) | Backend Endpoint(s) | Status |
|---|---|---|---|
| Admin SafeConnect Incident Reports, Appeals, Links, Files, Restrictions & Audit Logs | `/admin/moderation`, `/safety-scanner/moderation` | `/api/admin/moderation/incidents`, `/incidents/:id/context`, `/incidents/:id/decision`, `/links`, `/files`, `/reports`, `/appeals`, `/restrictions`, `/audit-logs` | `CONNECTED_AND_TESTED` |
| Admin Overview & Role Management | `/admin/overview` (API ready) | `GET /api/admin/overview`, `PATCH /api/admin/users/:id/role` | `CONNECTED_AND_TESTED` |
| Admin Student/Team/Project/Resource/Event/Export/Analytics Stitch Screens | `/admin/*` (remaining Stitch routes) | Stitch UI screens (`StitchPageWrapper`) | `API_NOT_AVAILABLE` |
