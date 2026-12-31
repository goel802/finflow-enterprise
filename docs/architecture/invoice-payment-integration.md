# Invoice & Payment Integration Boundary

## Current State

No Payment Management models exist in the current Prisma schema (`apps/api/prisma/schema.prisma`). In accordance with Phase 9.1 boundaries, no speculative payment tables or duplicate payment transactions are created in this phase.

## Ownership Boundary

- **Invoice Management Owns**:
  - `Invoice` totals (`totalAmount`, `amountPaid`, `balanceDue`)
  - `InvoiceStatus` transitions (`ISSUED` -> `PARTIALLY_PAID` -> `PAID`, and reversals back to `PARTIALLY_PAID` or `ISSUED`)
  - `InvoiceActivity` (`INVOICE_PAYMENT_ALLOCATED`, `INVOICE_PAYMENT_REVERSED`) and `InvoiceStatusHistory`
- **Future Payment Management Will Own**:
  - `Payment` (incoming customer payment receipt, payment method, provider reference, settlement status)
  - `InvoicePaymentAllocation` (join table linking `Payment` 1 -> N `Invoice` with `allocatedAmount`, `organizationId` composite FKs, and reversal/refund tracking)

## How Partial & Full Payments Will Update Invoices Safely

1. Inside a single database transaction (`prisma.$transaction`), the Payment service will lock the target `Invoice` row (`SELECT ... FOR UPDATE`), verify `status IN ('ISSUED', 'PARTIALLY_PAID')` and `allocatedAmount <= balanceDue`.
2. It will create the `InvoicePaymentAllocation` record.
3. It will recompute `amountPaid = SUM(active allocations)` and `balanceDue = totalAmount - amountPaid` using `Prisma.Decimal`.
4. It will update `Invoice.status`:
   - `balanceDue == 0` -> `PAID`
   - `0 < amountPaid < totalAmount` -> `PARTIALLY_PAID`
5. It will append `InvoiceStatusHistory` (if status changed) and `InvoiceActivity` (`INVOICE_PAYMENT_ALLOCATED`).

## How Reversals & Refunds Will Affect Invoice Balances

- A payment reversal or refund creates a compensating reversal record (or marks the allocation reversed) in Payment Management, never deleting the original payment record.
- `Invoice.amountPaid` is decremented, `Invoice.balanceDue` is incremented, and `Invoice.status` transitions back to `PARTIALLY_PAID` (if `amountPaid > 0`) or `ISSUED` (if `amountPaid == 0`), recorded in `InvoiceStatusHistory` and `InvoiceActivity` (`INVOICE_PAYMENT_REVERSED`).
