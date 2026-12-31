# Payment & Refund State Transitions (Phase 10.7)

## Payment State Machine (`PAYMENT_TRANSITION_MATRIX`)

| From Status | Allowed To Statuses | Notes |
| --- | --- | --- |
| `PENDING` | `PROCESSING`, `SUCCEEDED`, `FAILED`, `CANCELLED` | Initial recorded state; does not affect invoice balances. |
| `PROCESSING` | `SUCCEEDED`, `FAILED` | Settlement/clearing in progress. |
| `SUCCEEDED` | *(none directly)* | Receipt confirmed (`RCPT-XXXXXX` assigned). Transitions to `PARTIALLY_REFUNDED` / `REFUNDED` are system-derived only when refunds succeed. |
| `FAILED` | *(none)* | Terminal; requires `reason`. |
| `CANCELLED` | *(none)* | Terminal; requires `reason`. Blocked if active allocations exist (`409 PAYMENT_HAS_ACTIVE_ALLOCATIONS`). |
| `PARTIALLY_REFUNDED` | *(none directly)* | System-derived when `0 < refundedAmount < amount`. Moves to `REFUNDED` only when cumulative succeeded refunds equal `amount`. |
| `REFUNDED` | *(none)* | Terminal; system-derived when `refundedAmount == amount`. |

## Refund State Machine (`REFUND_TRANSITION_MATRIX`)

| From Status | Allowed To Statuses | Notes |
| --- | --- | --- |
| `PENDING` | `PROCESSING`, `SUCCEEDED`, `FAILED`, `CANCELLED` | Reserves refundable balance. |
| `PROCESSING` | `SUCCEEDED`, `FAILED` | Continues reserving refundable balance. |
| `SUCCEEDED` | *(none)* | Terminal; recomputes `Payment.refundedAmount`, `Payment.unallocatedAmount`, and derives `Payment.status`. |
| `FAILED` | *(none)* | Terminal; requires `reason`; releases reserved refundable balance. |
| `CANCELLED` | *(none)* | Terminal; requires `reason`; releases reserved refundable balance. |
