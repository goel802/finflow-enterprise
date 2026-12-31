# Refund & Reversal Invoice Integration

- `PENDING` / `FAILED` refunds never mutate `Invoice.amountPaid`, `Invoice.balanceDue`, or `Invoice.status`.
- Allocation reversals invoke `reconcileInvoicePaymentReversalWithTx` inside the same `prisma.$transaction`, appending `InvoiceStatusHistory` (on status change) and `InvoiceActivity` (`INVOICE_PAYMENT_REVERSED`).
- Refund settlement (`PENDING` → `SUCCEEDED`) and any policy-driven automatic allocation adjustment are explicitly bounded to Phase 10.7.
