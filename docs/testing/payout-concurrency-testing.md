# Payout Concurrency Testing (Phase 8.9)

## Tested Concurrent Scenarios
1. **Concurrent Batch Creation (`payout-e2e-security.api.test.ts`):** Simultaneous `POST /api/v1/payouts/batches` with identical `commissionIds` → `201` + `409`.
2. **Concurrent Approval/Rejection (`payout-approval.api.test.ts`):** Simultaneous approve/reject on the same batch → only 1 transition succeeds.
3. **Concurrent Processing (`payout-processing.api.test.ts`):** Simultaneous `POST /api/v1/payouts/:payoutId/process` → `PayoutProcessingAttempt` unique constraint + conditional claim prevents double execution.
4. **Concurrent Reconciliation (`payout-reconciliation.api.test.ts`):** Simultaneous `POST /api/v1/payouts/:payoutId/reconciliation` → `@@unique([organizationId, payoutId])` guarantees `201` + `409`.
