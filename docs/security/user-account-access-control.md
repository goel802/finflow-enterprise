# User Account Access Control (Phase 12.4)

- Every `/api/v1/users/*` route requires `authenticate`, `resolveOrganizationContext`, and explicit RBAC permission (`users.invite`, `users.read`, `users.update`, `users.deactivate`).
- Last active `OWNER` cannot be suspended (`409 LAST_OWNER_PROTECTION`).
- Cross-tenant `userId` access returns `404` without leaking account existence.
- `passwordHash` and tokens are excluded via `safeUserSelect`.
- Suspension/reactivation emits structured audit events (`MEMBER_SUSPENDED`, `MEMBER_REACTIVATED`).
