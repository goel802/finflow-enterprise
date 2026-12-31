# Partner Analytics Access Control (Phase 11.4)

All `/api/v1/reports/partners/*` endpoints enforce:
- `authenticate` (JWT)
- `resolveOrganizationContext` (server-side tenant scope)
- `requireAllPermissions(...)` combining `reports.read` with required domain read permissions (`partners.read`, `commissions.read`, `payouts.read`)
- Cross-tenant `partnerId` lookups return `404` without leaking record existence.
