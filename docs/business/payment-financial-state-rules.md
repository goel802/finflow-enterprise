# Payment Financial State Rules (Phase 10.7)

1. **Recording vs. Settlement**: A `PENDING` or `PROCESSING` payment never increases `Invoice.amountPaid` or reduces `Invoice.balanceDue`.
2. **Confirmation (`-> SUCCEEDED`)**:
   - Assigns sequential `paymentNumber` (`RCPT-000001`) using `PaymentNumberSequence` (`seriesKey = "DEFAULT"`).
   - Sets `receivedAt = NOW()`.
   - Reconciles all active attached `PaymentAllocation` records against their target invoices inside the same DB transaction.
   - Guarantees `allocatedAmount + unallocatedAmount == amount - refundedAmount` using `Prisma.Decimal` scale 4 (`ROUND_HALF_UP`).
3. **Failure & Cancellation**:
   - `FAILED` and `CANCELLED` require a non-empty `reason`.
   - Cancelling a payment with active allocations is rejected (`409 PAYMENT_HAS_ACTIVE_ALLOCATIONS`). Active allocations must be explicitly reversed first.
4. **Refunds**:
   - Pending/processing refunds reserve refundable balance (`amount - SUM(PENDING|PROCESSING|SUCCEEDED refunds)`).
   - Only `SUCCEEDED` refunds affect `Payment.refundedAmount` and `Payment.status`.
   - Partial refunds set `Payment.status = PARTIALLY_REFUNDED`; full refunds set `Payment.status = REFUNDED`.
   - `FAILED` and `CANCELLED` refunds automatically free their reserved refundable balance.
5. **Reversals vs. Refunds**: Reversing an allocation (`POST /api/v1/payments/:paymentId/allocations/:allocationId/reverse`) is a soft correction (`isActive = false`) that restores `Payment.unallocatedAmount` and reconciles the invoice without treating the money as refunded.
