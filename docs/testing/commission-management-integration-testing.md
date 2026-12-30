# Commission Management Integration Testing

## 1. Test Environment & Safety
- **Test Runner:** Node.js built-in test runner (`tsx --test`) against dedicated PostgreSQL test database `finflow_enterprise_test` (`.env.test`).
- **Safety:** No production/dev database writes; deterministic per-run fixtures cleaned up in `after` hooks; zero `prisma migrate reset` executions.

## 2. Test Suites
1. [commissions.db.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commissions.db.test.ts) — DB constraints, composite FKs, `Decimal(18,4)` precision, idempotent seed.
2. [commission-plans.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-plans.api.test.ts) — Plan & Rule CRUD, concurrent `PLN-000001` generation, tier validation, last-rule guard, historical rule lock.
3. [commission-calculation.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-calculation.test.ts) — Pure `FIXED_AMOUNT`, `PERCENTAGE`, `TIERED` unit tests + eligibility, idempotency, 3-way concurrency, and tampering protection.
4. [commission-workflow.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-workflow.api.test.ts) — Review, approval, rejection, hold/release, adjustment ledger, `paidAmount` protection, and concurrent approvals.
5. [commission-read.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-read.api.test.ts) — Listing, search, filters, sorting, details, history, activities, and multi-currency summary.
6. [commissions.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/commissions.integration.test.ts) — 6-role RBAC matrix, full cross-tenant isolation, and end-to-end lifecycle.
