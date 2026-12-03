# SkillForge AI — Privacy & Compliance Checklist

| Requirement | Status | Notes |
|---|---|---|
| Profile visibility (`PUBLIC`, `CONNECTIONS_ONLY`, `PRIVATE`) enforced server-side | `PASS` | `profile.test.ts` #10, `profile.service.ts` |
| Private account fields (`email`, `passwordHash`) omitted from public/peer profile views | `PASS` | `profile.service.ts` |
| Blocked & undiscoverable users excluded from matching, exchanges, mentorship & messaging | `PASS` | `matches.test.ts` #8–9, `social.test.ts` #6 |
| Ordinary admins cannot browse arbitrary private conversations; only incident-scoped evidence via `/api/admin/moderation/incidents/:id/context` | `PASS` | `adminModeration.routes.ts` |
| Admin moderation actions & evidence views recorded in `ModerationAuditLog` | `PASS` | `phase3_4_5.test.ts` #3 |
| No hidden camera recording or facial recognition during assessments | `PASS` | `MandatoryAssessmentPage.tsx` |
| Automated data retention / session cleanup cron job | `NOT_IMPLEMENTED` | Expired sessions rejected on read; scheduled purge job not yet added |
| Server-side participant CSV/XLSX data export authorization | `NOT_IMPLEMENTED` | Export screens are static Stitch UI (`REMAINING_BACKEND_TASKS.md`) |
