# Payout Processing Workflow & Retry Policy

## 1. State Transitions
- `APPROVED → PROCESSING → COMPLETED`
- `APPROVED → PROCESSING → FAILED`
- `FAILED → PROCESSING` *(retry only when `latestFailure.retryable === true` and `attempts < MAX_PAYOUT_RETRIES + 1`)*

## 2. Retry & Failure Policy
- `MAX_PAYOUT_RETRIES = 3` (maximum 4 total attempts: 1 initial + 3 retries).
- Non-retryable failures (`retryable = false`, e.g., `BANK_VALIDATION`) are blocked with `422 PAYOUT_NOT_RETRYABLE`.
- All `PayoutProcessingAttempt` and `PayoutFailure` records are preserved; successful retries set `resolvedAt` on open failures.

## 3. Batch Status Aggregation
- All non-cancelled child payouts `COMPLETED` → `PayoutBatch.status = "COMPLETED"`
- Mix of `COMPLETED` and `FAILED` (with none `PROCESSING`/`APPROVED`) → `PayoutBatch.status = "PARTIALLY_COMPLETED"`
- All non-cancelled child payouts `FAILED` → `PayoutBatch.status = "FAILED"`
- Any child still `PROCESSING` or `APPROVED` → `PayoutBatch.status = "PROCESSING"`

## 4. Settlement Note
- Sandbox execution does **not** mark `PartnerCommission` as `PAID` or mutate `paidAmount` (deferred to settlement/reconciliation policy).
