# Payment Lifecycle — Invoice Integration (Phase 10.7)

## Integration Boundary

Payment confirmation (`transitionPaymentStatus` → `SUCCEEDED`) integrates with Invoice Management strictly through:

- `apps/api/src/modules/invoices/invoice-payment-integration.service.ts`
  - `reconcileInvoicePaymentAllocationWithTx(tx, input)`
  - `reconcileInvoicePaymentReversalWithTx(tx, input)`

## Execution Flow on Payment Confirmation

1. Lock `Payment` row `FOR UPDATE`.
2. Load active `PaymentAllocation` rows (`isActive = true`) ordered by `invoiceId ASC, id ASC` for deterministic deadlock-free locking.
3. For each allocation, lock target `Invoice` row `FOR UPDATE` and verify:
   - Same organization & `deletedAt === null`
   - Same `customerId`
   - Same `currency`
   - Invoice status is `ISSUED` or `PARTIALLY_PAID`
   - `allocatedAmount <= balanceDue`
4. Invoke `reconcileInvoicePaymentAllocationWithTx(tx, ...)` to update `Invoice.amountPaid`, `Invoice.balanceDue`, `Invoice.status` (`PARTIALLY_PAID` / `PAID`), `InvoiceStatusHistory`, and `InvoiceActivity`.
5. Commit atomically with `Payment.status = "SUCCEEDED"`, `paymentNumber`, `receivedAt`, `PaymentStatusHistory`, and `PaymentActivity`.

If any invoice validation fails, the entire transaction rolls back so payment confirmation and invoice reconciliation never diverge.
