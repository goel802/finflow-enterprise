# Invoice Security Audit

## Verified Controls

- **Authentication**: All 17 endpoints require valid Bearer JWT (`authenticate` middleware -> 401 on missing/invalid token).
- **RBAC**: Enforced via `requirePermission("invoices.read" | "invoices.create" | "invoices.update" | "invoices.issue")` against `permissions.catalog.ts`.
- **Tenant Isolation**: Enforced at middleware (`resolveOrganizationContext`), service (`createTenantScope`), and PostgreSQL schema (`@@unique([id, organizationId])` + composite foreign keys with `ON DELETE RESTRICT`).
- **Input & Mass-Assignment Hardening**: `.strict()` Zod schemas reject unknown fields (`status`, `totalAmount`, `organizationId`, `invoiceNumber`, etc.); Prisma queries are parameterized against SQL injection.
- **Document Security**: `LocalDocumentStorageAdapter` blocks path traversal, validates `.pdf` and `application/pdf`, enforces 10 MB limit, never exposes `storageKey` in API responses, and verifies SHA-256 checksums on download.
