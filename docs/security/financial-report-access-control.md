# Financial Report Access Control (Phase 11.3)

All `/api/v1/reports/financial/*` routes enforce:
- `authenticate` (JWT)
- `resolveOrganizationContext` (server-side tenant isolation)
- `requireAllPermissions(["reports.read", "<domain>.read"])`

Client-supplied `organizationId` parameters are rejected (`400`) by Zod `.strict()` schemas.
