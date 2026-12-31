# Invoice Integration Testing

## Test Suites

- [invoices.schema.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.schema.integration.test.ts) — Schema, Decimal precision, unique constraints, composite FKs, `ON DELETE RESTRICT`.
- [invoices.creation.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.creation.integration.test.ts) — `POST /api/v1/invoices`, snapshots, idempotency, concurrency.
- [invoices.read.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.read.integration.test.ts) — Listing, search, filters, sorting, details, multi-currency summary.
- [invoices.update.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.update.integration.test.ts) — Metadata update, item replacement, soft-delete, optimistic locking.
- [invoices.lifecycle.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.lifecycle.integration.test.ts) — Submit, approval queue, approve, reject, resubmit, issue, concurrency races.
- [invoices.documents.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.documents.integration.test.ts) — Preview/official PDF generation, storage, checksums, downloads.
- [invoices.e2e.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.e2e.integration.test.ts) — Complete 20-step E2E workflow, RBAC matrix, security hardening, and latency checks.

## Test Database Safety

All integration suites import [test-env.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/test-env.ts), which enforces `NODE_ENV=test` and `DATABASE_URL` ending in `_test` (`finflow_enterprise_test`). Document tests isolate files in `os.tmpdir()`.
