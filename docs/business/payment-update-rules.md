# Payment Update Rules

- Metadata updates never modify `Payment.amount`, `Payment.currency`, `Payment.status`, `PaymentAllocation` records, `PaymentRefund` records, or `Invoice` balances.
- Only `PENDING` payments allow changing `paymentDate`, `paymentMethod`, or `transactionReference`.
- Once a payment moves past `PENDING`, only administrative `notes` can be updated.
- Every update appends a `PAYMENT_UPDATED` record to `PaymentActivity` capturing `changedFields`, `previousValues`, `newValues`, `reason`, and version transition.
