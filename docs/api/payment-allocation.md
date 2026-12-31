# Payment Allocation API

- `POST /api/v1/payments/:paymentId/allocations` (`payments.create`)
  - Allocates a confirmed (`SUCCEEDED` or `PARTIALLY_REFUNDED`) payment to one or more eligible (`ISSUED` or `PARTIALLY_PAID`) invoices.
  - Updates `Payment.allocatedAmount`, `Payment.unallocatedAmount`, and invokes `reconcileInvoicePaymentAllocationWithTx` to update `Invoice.amountPaid`, `Invoice.balanceDue`, and `Invoice.status`.
- `GET /api/v1/payments/:paymentId/allocations` (`payments.read`)
  - Returns payment balances and allocation history.
