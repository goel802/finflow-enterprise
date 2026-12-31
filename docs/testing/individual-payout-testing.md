# Individual Payout Management Testing

- **Test File:** [payouts.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/payouts/__tests__/payouts.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Individual payout listing, search (`Alpha`), amount filter, and details with masked bank account (`accountNumberLast4`, zero ciphertext exposure).
  2. Paginated `PayoutItem` retrieval.
  3. `PATCH` update (`scheduledDate`) and `.strict()` rejection of protected financial fields (`netAmount`).
  4. Multi-partner batch cancellation of one payout: releases commissions (`isActive = false`), updates parent batch totals (`5000.0000 -> 3000.0000`), keeps batch `DRAFT` and sibling payout `PENDING_REVIEW`.
  5. Cancellation guards (`PROCESSING` -> `409`, `COMPLETED` -> `409`), RBAC (`401`/`403`), and cross-tenant isolation (`404`).
