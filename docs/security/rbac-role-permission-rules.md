# RBAC Role & Permission Rules (Phase 12.5)

- **Database-enforced**: Unique permission `key`, unique `(organizationId, name)` role name, unique `(roleId, permissionId)` mapping, unique `(membershipId, roleId)` assignment, and cross-tenant assignment impossibility via composite FKs on `MembershipRole` and `InvitationRole`.
- **Service-enforced**: System-managed role protection (`isSystemManaged = true`), last active `OWNER` protection (`409 LAST_OWNER_PROTECTION` verified in `users.service.ts`), and privileged role assignment gating (`roles.assign`).
- **Seed Strategy**: Idempotent catalog & default-role seeding via `apps/api/src/modules/rbac/rbac.seed.ts` (38 permission keys, 6 default org roles: `OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `SALES_MANAGER`, `VIEWER`).
