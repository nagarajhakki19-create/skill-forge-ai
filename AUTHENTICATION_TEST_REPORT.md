# SkillForge AI — Authentication Test Report

| Control | Result | Evidence |
|---|---|---|
| `bcryptjs` password hashing (10 rounds dev/test, 12 prod) & `passwordHash` omission | `PASS` | `server/src/lib/security.ts`, `auth.test.ts` #1, #6 |
| Case-insensitive email normalization & duplicate `409` | `PASS` | `auth.test.ts` #2 |
| Rejection of client-supplied `role: "ADMIN"` on public registration (`400`) | `PASS` | `auth.test.ts` #3 |
| Generic `401` login errors (no account enumeration) | `PASS` | `auth.test.ts` #5 |
| DB-backed session revocation on logout + CSRF enforcement | `PASS` | `auth.test.ts` #7, `step18_verification.test.ts` #3 |
| Student vs Admin RBAC separation (`403` on admin routes & admin portal login) | `PASS` | `auth.test.ts` #9, `phase3_4_5.test.ts`, `step18_verification.test.ts` #3 |
| Unauthenticated access blocked (`401`) on protected endpoints | `PASS` | `auth.test.ts` #10, `social.test.ts` #1 |
| Production `Secure` cookie flag & `CORS_ORIGIN` allowlist | `NEEDS_CONFIGURATION` | Requires `NODE_ENV=production` & production origin env vars |
