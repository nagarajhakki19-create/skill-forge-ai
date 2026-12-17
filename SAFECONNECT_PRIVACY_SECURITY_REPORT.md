# SAFECONNECT PRIVACY & SECURITY REPORT

**Status:** PASS (with SQLite filesystem-level storage note)

## 1. Access Control & Privacy Safeguards
- Private inbox endpoints require authenticated user sessions + conversation participant membership + accepted relationship validation + block checks (`server/src/routes/safeConnect.routes.ts`, `server/src/services/messaging.service.ts`).
- Admin endpoints require `role === 'ADMIN'` (students receive `403`, unauthenticated requests receive `401`).
- Non-flagged private student messages are never exposed on administrator routes; only incident-scoped `evidencePreview` snippets (`max 180 chars`) appear inside `ModerationIncident`.
- Zero unauthorized private student chats were used to train or evaluate `mDeBERTa-v3-base` (`ml/build_dataset.py` uses curated synthetic benchmark samples labeled `consent_source: "synthetic_curated_multilingual_bench_v1"`).
- Fair punishment & appeals: single predictions never trigger permanent account bans; `UserRestriction` records store explicit `expiresAt` expiration timestamps, and students can submit appeals (`POST /api/messaging/messages/:messageId/appeal`).
- Message sanitization escapes `<` and `>` and strips control characters to mitigate stored XSS.

## 2. Storage & Fail-Closed Security Behavior
- **Fail-Closed Availability:** If `ml/serve.py` is unreachable, messages stay held in `PENDING_REVIEW` (`delivered: false`) rather than failing open to unmoderated delivery.
- **Honest Storage Note (`INCOMPLETE` for application-layer encryption):** SQLite (`server/prisma/skillforge.db`) stores records without application-level SQLCipher/column encryption in Node; database confidentiality relies on OS/volume filesystem permissions and strict route-level RBAC.
