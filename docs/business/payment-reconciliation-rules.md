# Payment Reconciliation Rules

- `Invoice.amountPaid` is recomputed authoritatively as `SUM(active PaymentAllocation.allocatedAmount)` where `Payment.status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED')`.
- `Invoice.balanceDue = Invoice.totalAmount - Invoice.amountPaid`.
- When `balanceDue == 0`, `Invoice.status` transitions to `PAID`.
- When `amountPaid > 0` and `balanceDue > 0`, `Invoice.status` transitions to `PARTIALLY_PAID`.
- `PENDING` and `FAILED` payments are never included in `Invoice.amountPaid`.
