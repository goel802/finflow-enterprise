# Reporting Security Audit (Phase 11.8)

## Verified Controls

- **Authentication**: All 20+ `/api/v1/reports/*` endpoints require `authenticate` JWT middleware (`401` verified on unauthenticated requests).
- **Server-side Tenant Isolation**: Every query derives `organizationId` exclusively from `resolveOrganizationContext`; client-supplied `organizationId` parameters are rejected with `400` by Zod `.strict()` schemas.
- **Defense-in-Depth RBAC**:
  - Dashboard (`GET /reports/dashboard`) uses `prismaPermissionResolver` to redact domain sections the caller lacks `*.read` permission for.
  - Financial, Partner, and Chart routes enforce `requireAllPermissions(["reports.read", "<domain>.read"])`.
  - Exports (`POST /reports/exports`) enforce `requireAllPermissions(["reports.read", "reports.export"])` plus per-report domain read permission checks inside `generateReportExport`.
- **Injection & Export Safety**: Zero dynamic SQL identifier interpolation; Zod allowlists `sortBy`, `groupBy`, `metric`, and `preset`; CSV cells neutralize CWE-1236 formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`); downloads set `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `X-Report-Checksum`.

## Open Security / Governance Items

- **P2**: No OpenAPI/Swagger specification exists in the repository.
- **P2**: Global `error-handler.ts` omits a structured error `code` field.
- **P3**: `eslint` is not installed in `apps/api/devDependencies`.
