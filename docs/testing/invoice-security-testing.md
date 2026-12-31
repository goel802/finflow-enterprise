# Invoice Security Testing

Verified in [invoices.e2e.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.e2e.integration.test.ts), [invoices.documents.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.documents.integration.test.ts), and [document-storage.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/infrastructure/storage/document-storage.test.ts):

- **Authentication & RBAC**: 401 on unauthenticated requests; 403 on unauthorized role actions across `VIEWER`, `SALES_MANAGER`, `ADMIN`, `FINANCE_EXECUTIVE`, `FINANCE_MANAGER`, `OWNER`.
- **Tenant Isolation**: 403 on cross-org header; 404 on cross-tenant invoice/customer/document IDs; database composite FKs block cross-tenant inserts.
- **SQL Injection & Input Hardening**: Parameterized Prisma queries safely handle SQLi strings in `search`; `.strict()` Zod schemas block mass-assignment and invalid enums/UUIDs.
- **Storage Hardening**: Path traversal blocked, MIME/extension/size validated, SHA-256 checksum verified on download, no physical paths leaked.
