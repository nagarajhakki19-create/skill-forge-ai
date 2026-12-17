# SAFECONNECT INBOX UI REPORT

**Status:** PASS

## 1. Integrated UI (`src/pages/SafeConnectMessagingPage.tsx`, `src/services/safeConnectApi.ts`)
- Preserved the existing SafeConnect two-column conversation layout and design tokens without building a separate messaging app.
- Live AI availability status indicator in header: displays `SafeConnect mDeBERTa Active` when `GET /api/messaging/moderation-status` confirms `mdeberta-v3-base` is loaded, or `SafeConnect Fail-Closed (AI Offline)` when unreachable.
- Per-message status rendering for the sender (recipients never receive held/blocked/unavailable rows):
  - **Safe Delivered:** checkmark (`done_all`) + `Educational / Reporting Context Verified · Safe` sub-label when `moderationCategory === 'EDUCATIONAL_OR_REPORTING_CONTEXT'`.
  - **Held for Review (`PENDING_REVIEW`):** warning pill displaying category (`PROFANITY`, `UNCERTAIN`, `QUARANTINED_FILE`), model confidence %, reason, and `Appeal` button.
  - **Blocked (`BLOCKED`):** blocked status pill (`Blocked (<category>) — Not Delivered`), neutral explanation, confidence %, and `Appeal` workflow; urgent restriction alert explains temporary restriction + admin escalation without claiming a permanent ban.
  - **Moderation Service Unavailable (`MODERATION_UNAVAILABLE`):** clear `Moderation Unavailable — Safely Held` badge + **Retry Moderation** button calling `POST /api/messaging/messages/:id/retry-moderation` + **Request Support** appeal action.
