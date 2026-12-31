# Payout Lifecycle (Phases 8.1–8.10)

## Batch Status Lifecycle (`PayoutBatchStatus`)
- `DRAFT` → `PENDING_REVIEW` (`submit`) | `CANCELLED` (`cancel`)
- `PENDING_REVIEW` → `APPROVED` (`approve`) | `REJECTED` (`reject`)
- `APPROVED` → `PROCESSING` (`process`)
- `PROCESSING` → `COMPLETED` | `PARTIALLY_COMPLETED` | `FAILED` (synced from child `Payout` statuses)
- `FAILED` / `PARTIALLY_COMPLETED` → `PROCESSING` (when eligible child `FAILED` payouts are retried)

## Individual Payout Lifecycle (`PayoutStatus`)
- `PENDING_REVIEW` → `APPROVED` (on batch approval) | `CANCELLED` (before processing)
- `APPROVED` → `PROCESSING` (`process`)
- `PROCESSING` → `COMPLETED` | `FAILED`
- `FAILED` → `PROCESSING` (`retry`, up to `MAX_PAYOUT_RETRIES = 3`, when `retryable = true`)

## Reconciliation Lifecycle (`PayoutReconciliationStatus`)
- On `COMPLETED` payout: exact match → `MATCHED`; variance ≠ `0.0000` → `DISCREPANCY`
- `DISCREPANCY` → `UNDER_REVIEW` (`review` `START_REVIEW`) | `REJECTED` (`review` `REJECT`) | `RESOLVED` (`resolve`)
- `UNDER_REVIEW` → `REJECTED` (`review` `REJECT`) | `RESOLVED` (`resolve`)

See also [payout-lifecycle-and-history.md](file:///d:/Projects/finflow-enterprise/docs/business/payout-lifecycle-and-history.md).
