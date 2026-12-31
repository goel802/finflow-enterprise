# Payout Management Testing Overview

## Test Suites (`apps/api/src/modules/payouts/__tests__/`)
- `payouts.db.test.ts` — Schema constraints, composite foreign keys, `Decimal(18,4)` precision, XOR history check.
- `payout-eligibility.api.test.ts` — Commission eligibility, preview, validation, cross-tenant checks.
- `payout-batches.api.test.ts` — Batch creation, idempotency, draft updates, cancellation.
- `payouts.api.test.ts` — Individual payout listing, details, items, metadata updates, cancellation.
- `payout-approval.api.test.ts` — Submit, approve, reject, concurrent approval/rejection protection.
- `payout-processing.api.test.ts` — Sandbox processing, failure categorization, retries, retry limits, idempotency.
- `payout-reconciliation.api.test.ts` — Exact match, discrepancies, review, resolution, concurrency, multi-currency summary.
- `payout-read.api.test.ts` — Extended filters, allowlisted sorting, history timeline, activities, dashboard summary.
- `payout-e2e-security.api.test.ts` — Full E2E lifecycle, cross-tenant matrix, RBAC matrix, concurrent allocation.

## Detailed Testing Guides
- [payout-integration-testing.md](file:///d:/Projects/finflow-enterprise/docs/testing/payout-integration-testing.md)
- [payout-concurrency-testing.md](file:///d:/Projects/finflow-enterprise/docs/testing/payout-concurrency-testing.md)
