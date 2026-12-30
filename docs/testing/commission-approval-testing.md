# Commission Approval & Adjustment Testing

- **Test File:** [commission-workflow.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-workflow.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Pending-review listing & review details (excluding `accountNumberEncrypted` and bank fields).
  2. Concurrent 3-way approval (`[200, 409, 409]`) & duplicate approval rejection (`409`).
  3. Rejection with mandatory reason & blocking approval of rejected commissions.
  4. Hold with mandatory reason, blocking approval while `ON_HOLD`, and `release-hold` returning to `PENDING_REVIEW` (never silent approval).
  5. Adjustment lifecycle (`ADDITION`, `DEDUCTION`, `REVERSAL`), concurrent adjustment approval (`[200, 409, 409]`), original `commissionAmount` preservation, and blocking reversals that would drop `netCommissionAmount` below `paidAmount`.
  6. Auth (`401`), RBAC (`403`), and cross-tenant isolation (`404`).
