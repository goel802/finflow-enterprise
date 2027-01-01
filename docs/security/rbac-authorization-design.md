# RBAC Authorization Design (Phase 12.1)

Grounded in `apps/api/src/modules/rbac/permissions.catalog.ts` and `apps/api/src/middleware/authorize.ts`:

## Model Hierarchy

`Organization` → `OrganizationMembership` → `MembershipRole` → `Role` → `RolePermission` → `Permission`

## Existing Default Roles

- `OWNER` (all 38 permissions)
- `ADMIN` (org administration, users, roles, settings, read-only finance, `reports.read`, `reports.export`, `audit_logs.read`)
- `FINANCE_MANAGER` (full commission/payout/invoice/payment approvals, `reports.read`, `reports.export`, `audit_logs.read`)
- `FINANCE_EXECUTIVE` (draft invoices, payouts, payment recording, `reports.read`)
- `SALES_MANAGER` (customers, partners, draft invoices, `reports.read`)
- `VIEWER` (read-only across modules, `reports.read`)

## Enforcement Rules

1. Authoritative PostgreSQL-backed `prismaPermissionResolver` evaluates effective permissions per request for the active membership & organization.
2. No client-supplied role IDs or organization IDs are trusted without org-scoped DB verification.
3. Sensitive role/permission mutations emit structured security audit events via `defaultSecurityAuditLogger`.
