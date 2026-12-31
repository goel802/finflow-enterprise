# Payout Processing Testing

- **Test File:** [payout-processing.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/payouts/__tests__/payout-processing.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Sandbox payout execution (`COMPLETED`, `isSimulated: true`, commission remains `APPROVED`).
  2. Idempotent replay (`Idempotency-Key`), duplicate processing rejection (`409`), and 3-way concurrent processing (`[200, 409, 409]`).
  3. Retryable failure (`TIMEOUT`), failed payout listing (`/payouts/failed`), successful retry (attempt #2), non-retryable block (`422`), and retry limit enforcement (`MAX_PAYOUT_RETRIES = 3`).
  4. Multi-partner batch processing producing `PARTIALLY_COMPLETED`.
  5. RBAC (`403` for `FINANCE_EXECUTIVE`) and cross-tenant isolation (`404`).
