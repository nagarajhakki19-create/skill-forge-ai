# SkillForge AI — Stitch Export Inspection Report

> **Status:** Read-only inspection complete. No exported files were modified, renamed, or deleted, and no application code or backend functionality has been implemented.

---

## 1. Existing Framework & Build System

- **Frontend Framework:** **None** (no React, Vue, Next.js, or other framework is installed).
- **Build System / Package Manager:** **None** (`package.json`, `vite.config.*`, `tsconfig.json`, and `node_modules/` do not exist in the workspace root).
- **Current Format of Exports:** The `stitch_skill_connect/` directory contains **93 standalone static HTML5 files** (`code.html`) and **1 design system markdown file** (`skillforge_ai_design_system.md`).
- **Styling & Runtime Dependencies in Exported HTML:**
  - **Tailwind CSS Play CDN:** `https://cdn.tailwindcss.com?plugins=forms,container-queries` (present in all 93 HTML files) with an inline `<script id="tailwind-config">` defining the custom dark-first **Neural Horizon** theme tokens.
  - **Typography (Google Fonts CDN):** `Inter`, `Space Grotesk`, and `Space Mono`.
  - **Icons (Google Fonts CDN):** `Material Symbols Outlined`.
  - **Interactivity:** Inline vanilla `<script>` blocks in **91 of 93** HTML files handling local UI state (mobile menu drawers, tabs, filter pills, mock data rendering, and `<canvas id="neural-bg">` animations).
  - **Images:** 14 unique external `https://lh3.googleusercontent.com/aida/...` URLs plus inline `<svg>` graphics. No local image or font files exist in the workspace.

---

## 2. Workspace Folder Structure

```text
c:\Users\HP\Desktop\ersity\
└── stitch_skill_connect/
    ├── skillforge_ai_design_system.md          (9,077 bytes — Neural Horizon design tokens & guidelines)
    └── <93 screen directories>/
        └── code.html                           (Standalone HTML + Tailwind CDN + inline JS)
```

> **Note:** No `src/`, `public/`, `assets/`, `components/`, or `package.json` exists at the project root.

---

## 3. Available Screens (93 Exported)

All 93 exported screens are located under `stitch_skill_connect/<folder_name>/code.html`. None have been wired into a router or tested in a live app shell yet.

### A. Public & Authentication (3)
- `skillforge_ai_public_landing_page` — Public Landing Page
- `skillforge_ai_student_login` — Student Sign In
- `skillforge_ai_student_registration` — Student Registration

### B. Student Core, Networking & Messaging (6)
- `skillforge_ai_student_dashboard` — Student Dashboard
- `skillforge_ai_student_profile` — Student Profile
- `skillforge_ai_explore_students` — Explore Students
- `skillforge_ai_connections` — Connections
- `skillforge_ai_mentorship` — Mentorship
- `skillforge_ai_safeconnect_messaging` — SafeConnect Messaging

### C. AI Matching & Skill Exchange (2)
- `skillforge_ai_ai_skill_matching` — AI Skill Matching
- `skillforge_ai_skill_exchange` — Skill Exchange

### D. TeamForge & Team Collaboration (13)
- `skillforge_ai_teamforge_overview` — TeamForge Overview
- `skillforge_ai_create_new_team` — Create New Team
- `skillforge_ai_select_team_members` — Select Team Members
- `skillforge_ai_team_invitations` — Team Invitations
- `skillforge_ai_team_workspace_overview` — Team Workspace Overview
- `skillforge_ai_team_activity` — Team Activity
- `skillforge_ai_team_chat` — Team Chat
- `skillforge_ai_task_management` — Task Management
- `skillforge_ai_task_details_submission` — Task Details & Submission
- `skillforge_ai_shared_resources` — Shared Resources
- `skillforge_ai_team_settings` — Team Settings
- `skillforge_ai_leadership_assessment` — Leadership Assessment
- `skillforge_ai_project_completion_publishing` — Project Completion & Publishing

### E. Project Hub (6)
- `skillforge_ai_project_hub` — Project Hub Landing
- `skillforge_ai_project_search_filters` — Project Search & Filters
- `skillforge_ai_project_details` — Project Details
- `skillforge_ai_team_contributor_details` — Team Contributor Details
- `skillforge_ai_publish_project_form` — Publish Project Form
- `skillforge_ai_project_preview` — Project Preview

### F. Proof-of-Work & Shareable Portfolio (8)
- `skillforge_ai_proof_of_work_dashboard` — Proof-of-Work Dashboard
- `skillforge_ai_evidence_submission` — Evidence Submission
- `skillforge_ai_evidence_details_status` — Evidence Details & Status
- `skillforge_ai_peer_mentor_review` — Peer & Mentor Review
- `skillforge_ai_contribution_timeline` — Contribution Timeline
- `skillforge_ai_individual_contribution_profile` — Individual Contribution Profile
- `skillforge_ai_portfolio_privacy_settings` — Portfolio Privacy Settings
- `skillforge_ai_shareable_student_portfolio` — Shareable Student Portfolio

### G. Resource Library & AI Safety Scanner (9)
- `skillforge_ai_resource_library` — Resource Library Dashboard
- `skillforge_ai_resource_search_categories` — Resource Search & Categories
- `skillforge_ai_resource_details` — Resource Details
- `skillforge_ai_upload_resource` — Upload Resource
- `skillforge_ai_my_uploaded_resources` — My Uploaded Resources
- `skillforge_ai_saved_resources` — Saved Resources
- `skillforge_ai_ai_safety_scanner` — AI Safety Scanner Dashboard
- `skillforge_ai_scanning_results` — Scanning Results
- `skillforge_ai_resource_moderation_1` — Resource Moderation Dashboard

### H. Events & Registrations — Student (9)
- `skillforge_ai_student_events_hub` — Student Events Hub
- `skillforge_ai_event_search_filters` — Event Search & Filters
- `skillforge_ai_event_details` — Event Details
- `skillforge_ai_individual_registration` — Individual Registration
- `skillforge_ai_team_registration` — Team Registration
- `skillforge_ai_team_member_confirmation` — Team Member Confirmation
- `skillforge_ai_registration_success` — Registration Success
- `skillforge_ai_my_registrations` — My Registrations
- `skillforge_ai_team_registration_status` — Team Registration Status

### I. Broadcasts & Notifications (6)
- `skillforge_ai_broadcast_announcements` — Broadcast Announcements Feed
- `skillforge_ai_announcement_details` — Announcement Details
- `skillforge_ai_notification_center` — Notification Center
- `skillforge_ai_admin_broadcast_management` — Admin Broadcast Management
- `skillforge_ai_create_announcement` — Create Announcement
- `skillforge_ai_edit_schedule_announcement` — Edit & Schedule Announcement

### J. Admin Events & Participant Operations (9)
- `skillforge_ai_admin_events_dashboard` — Admin Events Dashboard
- `skillforge_ai_create_event` — Create Event
- `skillforge_ai_edit_event` — Edit Event
- `skillforge_ai_registration_management` — Registration Management
- `skillforge_ai_participant_list` — Participant List
- `skillforge_ai_participant_details` — Participant Details
- `skillforge_ai_export_participants` — Export Participants
- `skillforge_ai_export_preview` — Export Preview
- `skillforge_ai_export_success` — Export Success

### K. Admin Command Center, Moderation, Analytics & Exports (22)
- `skillforge_ai_admin_dashboard` — Admin Dashboard
- `skillforge_ai_admin_command_center_overview` — Admin Command Center Overview
- `skillforge_ai_student_management` — Student Management
- `skillforge_ai_student_profile_administration` — Student Profile Administration
- `skillforge_ai_team_management` — Team Management
- `skillforge_ai_project_management` — Project Management
- `skillforge_ai_events_management` — Events Management
- `skillforge_ai_participant_management` — Participant Management
- `skillforge_ai_resource_management` — Resource Management
- `skillforge_ai_resource_moderation_2` — Resource Moderation
- `skillforge_ai_announcement_management` — Announcement Management
- `skillforge_ai_role_permission_management` — Role & Permission Management
- `skillforge_ai_permission_matrix` — Permission Matrix
- `skillforge_ai_platform_analytics` — Platform Analytics
- `skillforge_ai_skill_reports` — Skill Reports
- `skillforge_ai_project_reports` — Project Reports
- `skillforge_ai_event_reports` — Event Reports
- `skillforge_ai_student_reports` — Student Reports
- `skillforge_ai_export_center` — Export Center
- `skillforge_ai_admin_export_preview` — Admin Export Preview
- `skillforge_ai_platform_settings` — Platform Settings
- `skillforge_ai_audit_logs` — Audit Logs

---

## 4. Available Reusable Components & Design System

1. **Design System Specification (`stitch_skill_connect/skillforge_ai_design_system.md`):**
   - Defines the **Neural Horizon** dark-first palette (`#0A0E16` background, `#111622` surface, `#2563EB` primary, `#45DFA4` secondary/cyan), typography scale (`Space Grotesk`, `Inter`, `Space Mono`), `4px`/`8px` spacing rhythm, border radii, and motion timings.
2. **Embedded Component Markers (`data-component-id`):**
   - `badge-numeric`
   - `button-primary`, `button-secondary`, `button-tertiary`, `button-with-icon`
   - `card-action`, `card-elevated`
   - `input-field-icon`
   - `typography-display`
3. **Recurring Layout Shells (duplicated across HTML files):**
   - Sticky translucent public header + mobile drawer (`skillforge_ai_public_landing_page`)
   - Student persistent `260px` sidebar + top bar
   - Admin persistent sidebar + command center navigation
   - `<canvas id="neural-bg">` ambient network background

---

## 5. Missing Screens, Assets & Route Gaps

1. **Missing Component Sticker Sheets:**
   - `skillforge_ai_design_system.md` references `components/badge.html`, `components/button.html`, `components/card.html`, `components/input-field.html`, and `components/typography.html`, **none of which exist** in `stitch_skill_connect/`.
2. **Broken Internal Route Links (105 unique relative `href` targets):**
   - Exported HTML files link to unmapped relative paths such as `../student-dashboard/StudentDashboard.html`, `../admin-control/AdminOverview.html`, and `ExportCenter.html`, which do not match the actual `stitch_skill_connect/skillforge_ai_*/code.html` directory structure.
3. **Missing Application Screens:**
   - **Forgot Password / Password Reset** flow
   - **Admin / Mentor Dedicated Login** (only `skillforge_ai_student_login` is exported)
   - **Error Pages** (`404 Not Found`, `403 Unauthorized`)
   - **Legal / Compliance Pages** (`Terms of Service`, `Privacy Policy`)
   - **Student Account Settings** (general profile/notification preferences outside `skillforge_ai_portfolio_privacy_settings`)
4. **Missing Local Assets:**
   - No local images or fonts are bundled; 14 avatar/project images rely on external `lh3.googleusercontent.com` URLs.

---

## 6. Required Dependencies (for Integration)

Currently, `package.json` does not exist. To convert the static Tailwind CDN exports into a maintainable single-page application without altering the visual design:

- **Core Framework & Routing:** `react`, `react-dom`, `react-router-dom` (or Next.js App Router if SSR is desired)
- **Build & Language:** `vite`, `@vitejs/plugin-react`, `typescript`
- **Styling (matching Stitch Tailwind config):** `tailwindcss`, `postcss`, `autoprefixer`, `@tailwindcss/forms`, `@tailwindcss/container-queries`
- **Fonts & Icons:** `@fontsource/inter`, `@fontsource/space-grotesk`, `@fontsource/space-mono` (or Google Fonts links), plus `material-symbols` (or Google Fonts Material Symbols Outlined)

---

## 7. Recommended Integration Strategy

1. **Preserve Exports:** Keep `stitch_skill_connect/` untouched as the canonical UI/UX source of truth.
2. **Initialize Project Scaffold:** Create a Vite + React + TypeScript app in the workspace root (or a dedicated `frontend/` directory) and port the exact `tailwind.config` from `skillforge_ai_design_system.md` / `code.html`.
3. **Extract Layout Shells & Primitives:**
   - Build shared `PublicLayout`, `StudentLayout`, and `AdminLayout` shells (sidebar, topbar, mobile drawer, neural background).
   - Extract reusable UI components (`Button`, `Badge`, `Card`, `InputField`, `DataTable`, `Modal`) directly from the `data-component-id` markup.
4. **Normalize Routing:** Map all 93 screens to clean URL routes (e.g., `/`, `/login`, `/student/dashboard`, `/teamforge`, `/admin/overview`) and replace all legacy `../<module>/<Screen>.html` links with `<Link to="...">`.
5. **Localize Assets:** Download external `lh3.googleusercontent.com` images into `public/assets/` with fallback avatars.
6. **Phased Screen Migration (Frontend-Only with Mock Data First):**
   - **Phase 1:** Public Landing, Auth, Student Dashboard, Profile & Navigation Shell
   - **Phase 2:** AI Skill Matching, Skill Exchange, Connections, Mentorship & SafeConnect Messaging
   - **Phase 3:** TeamForge Workspace, Project Hub & Proof-of-Work / Portfolio
   - **Phase 4:** Resource Library, AI Safety Scanner, Events & Broadcasts
   - **Phase 5:** Admin Command Center, Moderation, Analytics & Export Center + Missing Utility Screens (404, Forgot Password, Terms/Privacy)
