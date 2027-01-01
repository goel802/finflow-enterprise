# Session Management Implementation (Phase 12.10)

- Backed by PostgreSQL `AuthSession` (`auth_sessions`: `refreshTokenHash`, `tokenFamilyId`, `userAgent`, `ipAddress`, `expiresAt`, `revokedAt`, `lastUsedAt`).
- Added `POST /api/v1/auth/logout-all` in `apps/api/src/modules/auth/auth.controller.ts` and `auth.routes.ts`.
- All other session endpoints reuse existing `apps/api/src/modules/auth/` implementation without duplication.
