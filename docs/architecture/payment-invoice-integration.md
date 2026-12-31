# Payment–Invoice Integration Contract

## Current Invoice Integration Gaps Discovered (Phase 10.1 Inspection)

1. No service method currently exists in [invoice-lifecycle.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-lifecycle.service.ts) to apply or reverse payment allocations on `Invoice`.
2. `INVOICE_TRANSITION_MATRIX.PAID` is currently `[]` (no transition back to `PARTIALLY_PAID` or `ISSUED` when a payment allocation is reversed or refunded on a fully paid invoice).

Per Phase 10.1 scope boundaries, the Invoice module service was **not** modified in this phase; only the opposite Prisma relation `paymentAllocations PaymentAllocation[]` was added to `model Invoice`.

## Required Integration Contract for Phase 10.2+

- **Payment Management owns**: `Payment`, `PaymentAllocation`, `PaymentRefund`, `PaymentStatusHistory`, `PaymentActivity`, `PaymentIdempotencyKey`, `PaymentProviderEvent`, `PaymentNumberSequence`.
- **Invoice Management owns**: `Invoice.amountPaid`, `Invoice.balanceDue`, `Invoice.status`, `InvoiceStatusHistory`, `InvoiceActivity`.
- Future payment allocation/reversal services will invoke a centralized Invoice payment-reconciliation helper inside the same `prisma.$transaction` (locking `Invoice` `FOR UPDATE`), recomputing `amountPaid = SUM(active PaymentAllocation.allocatedAmount)`, `balanceDue = totalAmount - amountPaid`, and transitioning `Invoice.status` (`ISSUED` ↔ `PARTIALLY_PAID` ↔ `PAID`).
