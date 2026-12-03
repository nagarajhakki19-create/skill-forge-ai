# SkillForge AI — Remaining Backend Tasks

The following Stitch-exported modules currently render UI screens (`API_NOT_AVAILABLE`) and have not yet been backed by Prisma models and REST APIs:

1. **TeamForge & Task Management** (`/teamforge`, `/teams/*`, `/tasks/*`):
   - Needs `Team`, `TeamMember`, `TeamInvitation`, `TeamTask`, and `TeamMessage` Prisma models + CRUD & invitation workflows.
2. **Leadership Assessment** (`/leadership-assessment`):
   - Needs assessment submission & scoring endpoints linked to `TeamMember` / `Profile`.
3. **Project Hub & Proof-of-Work Evidence** (`/projects/*`, `/proof-of-work/*`):
   - Needs collaborative project submissions, evidence uploads, and peer/mentor review endpoints beyond personal `PortfolioProject`.
4. **Resource Library & Moderation** (`/resources/*`, `/admin/resources`):
   - Needs `Resource` upload/bookmark/search/moderation endpoints.
5. **SkillForge Broadcasts & Notifications** (`/broadcasts/*`, `/notifications`):
   - Needs `Announcement` and `Notification` Prisma models + read/unread APIs.
6. **Events, Individual/Team Registrations & Excel/CSV Exports** (`/events/*`, `/admin/events`, `/admin/exports`):
   - Needs `Event`, `EventRegistration`, and server-side CSV/XLSX export endpoints.
7. **External Security Integrations** (`PENDING_EXTERNAL_INTEGRATION`):
   - Connect `safeConnect.service.ts` URL scanning to Google Safe Browsing / VirusTotal and file scanning to ClamAV.
