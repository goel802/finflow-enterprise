# User Lifecycle Implementation (Phase 12.4)

- Implemented in `apps/api/src/modules/users/users.service.ts`.
- Membership-level `SUSPENDED` / `ACTIVE` transitions preserve multi-org users and financial history.
- Suspending a member atomically revokes all active `AuthSession` rows (`revokedAt = NOW()`) so refresh tokens cannot be exchanged.
- **Stateless access-token limitation**: Existing short-lived JWT access tokens remain valid until expiry unless checked by middleware or revoked via `prismaPermissionResolver` (which already rejects `membership.status !== "ACTIVE"` on every permission-guarded route!).
