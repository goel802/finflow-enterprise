# Payment Lifecycle

## Statuses (`PaymentStatus`)

- `PENDING` — Payment recorded/initiated; money not yet confirmed. **Must not** increase `Invoice.amountPaid`.
- `PROCESSING` — In transit with bank/gateway. **Must not** increase `Invoice.amountPaid`.
- `SUCCEEDED` — Confirmed/settled funds received. Eligible for invoice allocation and refund.
- `FAILED` — Failed settlement. **Must not** increase `Invoice.amountPaid`.
- `CANCELLED` — Cancelled prior to settlement. **Must not** increase `Invoice.amountPaid`.
- `PARTIALLY_REFUNDED` — `0 < refundedAmount < amount`.
- `REFUNDED` — `refundedAmount == amount`.

## State Transition Matrix

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> PROCESSING
    PENDING --> SUCCEEDED
    PENDING --> FAILED
    PENDING --> CANCELLED
    PROCESSING --> SUCCEEDED
    PROCESSING --> FAILED
    SUCCEEDED --> PARTIALLY_REFUNDED
    SUCCEEDED --> REFUNDED
    PARTIALLY_REFUNDED --> PARTIALLY_REFUNDED
    PARTIALLY_REFUNDED --> REFUNDED
```

## Reversal vs. Refund

- **Payment Allocation Reversal**: Marks an existing `PaymentAllocation` inactive (`isActive = false`, `reversedAt`, `reversedById`, `reversalReason`) without deleting it, freeing `allocatedAmount` back to `unallocatedAmount` and updating the invoice balance.
- **Refund (`PaymentRefund`)**: Returns money to the customer against a `SUCCEEDED` / `PARTIALLY_REFUNDED` payment. The original `Payment` row is never deleted or overwritten.
