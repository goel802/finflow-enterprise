# Payment Data Model

## Entity-Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Payment : owns
    Customer ||--o{ Payment : pays
    Payment ||--o{ PaymentAllocation : allocates
    Invoice ||--o{ PaymentAllocation : settled_by
    Payment ||--o{ PaymentStatusHistory : tracks
    Payment ||--o{ PaymentRefund : refunds
    Payment ||--o{ PaymentActivity : logs
    Payment ||--o{ PaymentIdempotencyKey : guards
    Payment ||--o{ PaymentProviderEvent : receives
    Organization ||--o{ PaymentNumberSequence : configures
```

## Models & Responsibilities

| Model | Table | Responsibility |
| --- | --- | --- |
| `Payment` | `payments` | Core payment transaction/receipt header with `Decimal(18,4)` `amount`, `allocatedAmount`, `unallocatedAmount`, `refundedAmount`, `paymentMethod`, `paymentSource`, `status`, `version`, and external/provider references. |
| `PaymentAllocation` | `payment_allocations` | Join table linking `Payment` M:N `Invoice` with `allocatedAmount`, `currency`, and soft reversal (`isActive`, `reversedAt`, `reversedById`, `reversalReason`). |
| `PaymentStatusHistory` | `payment_status_history` | Append-only transition log (`previousStatus` → `newStatus`, `changedById`, `reason`, `comments`). |
| `PaymentRefund` | `payment_refunds` | Separate refund records against settled payments (`PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `CANCELLED`). |
| `PaymentActivity` | `payment_activities` | Append-only operational audit log (`PaymentActivityType`, description, metadata, actor). |
| `PaymentIdempotencyKey` | `payment_idempotency_keys` | Idempotency keys (`organizationId`, `idempotencyKey`, `requestHash`, `paymentId`, `expiresAt`). |
| `PaymentProviderEvent` | `payment_provider_events` | Future gateway webhook deduplication (`providerName`, `providerEventId`, `payloadHash`, `status`). |
| `PaymentNumberSequence` | `payment_number_sequences` | Concurrency-safe per-organization receipt/payment numbering sequence (`seriesKey`, `prefix`, `padding`, `currentValue`, optional `financialYear`). |
