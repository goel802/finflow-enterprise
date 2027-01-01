# Analytics Final Security Review (Phase 11.9)

- **Authentication**: `authenticate` JWT middleware enforced on every `/api/v1/reports/*` endpoint (`401` verified).
- **Tenant Isolation**: Derived strictly from `resolveOrganizationContext`; client `organizationId` rejected (`400`) by Zod `.strict()` schemas; Org A/B cross-tenant isolation verified across Dashboard, Financial, Partner, Chart, and Export suites.
- **RBAC**: `requirePermission("reports.read")` + `requireAllPermissions(["reports.read", "<domain>.read"])`, plus `prismaPermissionResolver` section redaction on `/dashboard` and per-report permission enforcement inside `generateReportExport`.
- **Hardening**: Zero dynamic SQL identifiers; allowlisted `sortBy`/`groupBy`/`metric`/`preset`; CSV formula injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`); `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Disposition: attachment`, `X-Report-Checksum`.
