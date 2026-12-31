# Payment Reversal Rules

- Allocation reversal is distinct from a refund: it invalidates an allocation (`isActive = false`, `reversedAt`, `reversedById`, `reversalReason`) without deleting the row.
- Mandatory `reason` required for every reversal.
- Reversing an already-reversed allocation returns `409 ALLOCATION_ALREADY_REVERSED`.
- When the parent payment is `SUCCEEDED` or `PARTIALLY_REFUNDED`, `reconcileInvoicePaymentReversalWithTx` recomputes `Invoice.amountPaid`, `Invoice.balanceDue`, and transitions `PAID` → `PARTIALLY_PAID` / `ISSUED` or `PARTIALLY_PAID` → `ISSUED`.
