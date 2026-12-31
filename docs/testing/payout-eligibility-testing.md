# Payout Eligibility Testing

- **Test File:** [payout-eligibility.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/payouts/__tests__/payout-eligibility.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Eligible listing with search, amount filter, exclusion of `PENDING_REVIEW` and inactive-partner commissions, and exclusion of `accountNumberEncrypted`.
  2. Eligibility details for eligible and ineligible commissions, including `hasVerifiedBankAccount` without exposing bank numbers.
  3. Selection validation (`/eligibility/validate`) with mixed eligible/ineligible items.
  4. Multi-currency preview (`/eligibility/preview`) grouping totals separately by currency and flagging `singleCurrencyBatchCompatible: false`.
  5. Duplicate IDs (`400`), cross-tenant access (`404`), and unauthenticated access (`401`).
