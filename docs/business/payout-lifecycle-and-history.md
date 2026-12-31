# Payout Lifecycle and History Design (Phase 8.8)

## History Aggregation (`GET /api/v1/payouts/:payoutId/history`)
Payout lifecycle events are persisted across two append-only tables:
1. `PayoutStatusHistory` (`STATUS_HISTORY` source): captures batch and individual payout state transitions.
2. `PayoutActivity` (`ACTIVITY` source): captures business events (creation, submission, approval, rejection, processing, retry, reconciliation, review, resolution).

The read service merges both sources at query time for the target `payoutId` and its parent `payoutBatchId` (batch-level events where `payoutId IS NULL`), sorting deterministically by `(timestamp, sourceOrder, id)` without duplicating persisted records.

## Summary Metrics (`GET /api/v1/payouts/summary`)
- **Counts:** Uses `PayoutStatus` (`PENDING_REVIEW`, `APPROVED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`) plus `draftBatches` from `PayoutBatchStatus.DRAFT` (since `PayoutStatus` does not have a `DRAFT` enum value).
- **Monetary Totals:** Grouped strictly by `currency` using `Prisma.Decimal` via database `groupBy`; different currencies are never summed together.
