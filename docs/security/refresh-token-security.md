# Refresh Token Security (Phase 12.10)

- Raw refresh tokens are never persisted; only `refreshTokenHash` is stored.
- Rotation tracks `tokenFamilyId`; reuse triggers `REFRESH_TOKEN_REUSE_DETECTED` and revokes compromised sessions.
- Short-lived JWT access tokens remain valid until expiry; permission-guarded endpoints additionally verify live `OrganizationMembership.status === "ACTIVE"` via `prismaPermissionResolver`.
