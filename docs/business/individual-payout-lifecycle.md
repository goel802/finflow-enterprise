# Individual Payout Lifecycle & Business Rules

## 1. Independent Payout Statuses
- `Payout.status`: `PENDING_REVIEW`, `APPROVED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`.
- Parent `PayoutBatch.status` remains independent when a single partner's `Payout` is cancelled.

## 2. Update & Cancellation Rules
- **Update (`PATCH /api/v1/payouts/:payoutId`):** Only `scheduledDate` is editable, and only when `payout.status === "PENDING_REVIEW"` and `batch.status === "DRAFT"`. Financial fields (`grossAmount`, `adjustmentAmount`, `netAmount`, `currency`, `status`) are rejected by `.strict()` Zod validation.
- **Cancel (`POST /api/v1/payouts/:payoutId/cancel`):**
  - Blocked for `COMPLETED`, `PROCESSING`, or already `CANCELLED` payouts, and blocked when the parent batch is `PROCESSING`, `COMPLETED`, or `PARTIALLY_COMPLETED`.
  - Sets `Payout.status = "CANCELLED"`, sets `PayoutItem.isActive = false` (preserving financial allocation history), recomputes parent `PayoutBatch` totals across remaining non-cancelled payouts, and appends `PayoutStatusHistory` + `PayoutActivity`.
