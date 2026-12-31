# Payment Allocation Rules

## Core Invariants

1. Only payments with `status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED')` may create active `PaymentAllocation` records.
2. `SUM(active PaymentAllocation.allocatedAmount)` for a payment must never exceed `Payment.amount - Payment.refundedAmount`.
3. `Payment.unallocatedAmount = Payment.amount - Payment.allocatedAmount - Payment.refundedAmount` (non-negative).
4. `PaymentAllocation.allocatedAmount` must not exceed the target `Invoice.balanceDue` (unless an explicit overpayment credit policy is introduced later).
5. `Payment.currency == PaymentAllocation.currency == Invoice.currency` (no implicit FX conversion).
6. Cross-organization allocation is blocked at the PostgreSQL layer via composite FKs `(paymentId, organizationId)` and `(invoiceId, organizationId)`.

## Unallocated Payments

- Funds received in excess of current invoice allocations remain on `Payment.unallocatedAmount` and are available for future allocations against eligible invoices for the same customer and currency.
