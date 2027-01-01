# RBAC Middleware Usage (Phase 12.7)

Use the existing helpers from `apps/api/src/middleware/authorize.ts` after `authenticate` and `resolveOrganizationContext`:
- `requirePermission("partners.read")`
- `requireAnyPermission(["invoices.read", "payments.read"])`
- `requireAllPermissions(["reports.read", "invoices.read"])`
