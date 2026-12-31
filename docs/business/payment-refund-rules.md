# Payment Refund Rules

## Core Rules

1. A refund record (`PaymentRefund`) represents a refund request/execution against a confirmed payment (`SUCCEEDED` or `PARTIALLY_REFUNDED`).
2. Creating a `PENDING` refund does **not** reduce `Payment.refundedAmount` or modify `Invoice.amountPaid`.
3. Only `SUCCEEDED` refunds increment `Payment.refundedAmount`.
4. `SUM(SUCCEEDED PaymentRefund.amount) <= Payment.amount` (strictly enforced inside a row-locked transaction).
5. Multiple partial refunds are supported; when `refundedAmount == amount`, `Payment.status` transitions to `REFUNDED` (otherwise `PARTIALLY_REFUNDED`).
6. Total confirmed refunds cannot exceed the original eligible payment amount.

## Open Business Policy Questions

- Whether a refund on an allocated payment automatically reverses invoice allocations or creates a separate credit note/customer credit balance.
- Whether `PaymentRefund` requires maker-checker approval (`initiatedById != approvedById`) before execution.
