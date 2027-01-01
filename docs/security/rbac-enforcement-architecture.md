# RBAC Enforcement Architecture (Phase 12.7)

- **Central Resolver**: `prismaPermissionResolver` in `apps/api/src/middleware/authorize.ts` evaluates live PostgreSQL permissions for `(userId, organizationId, membershipId)` and returns `null` if either the membership or organization is not `ACTIVE`.
- **Deny by Default**: Missing, unknown, or inactive permissions always return `403` and emit `security_audit:PERMISSION_DENIED`.
- **No Duplicate Middleware**: All modules reuse `requirePermission`, `requireAnyPermission`, and `requireAllPermissions`.
