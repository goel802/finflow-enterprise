# Chart API Access Control (Phase 11.6)

All `/api/v1/reports/charts/*` endpoints enforce:
- `authenticate` (JWT)
- `resolveOrganizationContext` (server-side tenant scope)
- `requireAllPermissions(...)` combining `reports.read` with matching domain read permissions (`invoices.read`, `payments.read`, `commissions.read`, `payouts.read`, `partners.read`)
- Zod `.strict()` query validation rejecting unknown parameters (including `organizationId`) and unsupported metrics/groupings.
