# Payment Allocation Workflow

1. Lock `Payment` row (`FOR UPDATE`), verify `status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED')`.
2. Compute `availableBalance = amount - refundedAmount - SUM(active allocations)`.
3. Lock all target `Invoice` rows in sorted UUID order (`FOR UPDATE` to prevent deadlocks).
4. Validate customer match, currency match, invoice status (`ISSUED` or `PARTIALLY_PAID`), and `allocAmount <= balanceDue`.
5. Insert `PaymentAllocation` rows and invoke `reconcileInvoicePaymentAllocationWithTx` for each invoice.
6. Update `Payment.allocatedAmount` / `unallocatedAmount`, increment `version`, and append `PAYMENT_ALLOCATED` activity.
