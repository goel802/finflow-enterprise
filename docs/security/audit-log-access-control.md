# Audit Log Access Control (Phase 12.11)

- Requires `authenticate`, `resolveOrganizationContext`, and `requirePermission("audit_logs.read")` (granted by default to `OWNER`, `ADMIN`, `FINANCE_MANAGER`).
- Every query filters strictly by `ctx.organizationId`.
- Cross-tenant `auditLogId` lookups return `404`.
