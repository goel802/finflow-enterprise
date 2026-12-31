# Payout Approval Testing

- **Test File:** [payout-approval.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/payouts/__tests__/payout-approval.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Valid `DRAFT → PENDING_REVIEW → APPROVED` flow, review queue search, and verification that commissions remain `APPROVED` (not `PAID`).
  2. RBAC: `FINANCE_EXECUTIVE` can submit (`200`) but cannot approve (`403`); `FINANCE_MANAGER` / `OWNER` can approve/reject.
  3. Batch integrity revalidation blocking tampered `totalAmount` on submit (`422`).
  4. Rejection with mandatory `reason`, missing reason (`400`), preserving `PayoutItem`s.
  5. 3-way concurrent `approve` + `approve` + `reject` yielding `[200, 409, 409]` and exactly 1 `PayoutApproval` decision row; cross-tenant access (`404`).
