# Account Security Controls (Phase 12.10)

- Suspending a member via `PATCH /api/v1/users/:userId/status` atomically revokes active `AuthSession` rows (`revokedAt = NOW()`).
- Last active `OWNER` is protected against lockout (`409 LAST_OWNER_PROTECTION`).
- `POST /api/v1/auth/logout-all` revokes all active sessions for the current user immediately.
- Irreversible hard account deletion is intentionally not implemented to preserve financial and audit history.
