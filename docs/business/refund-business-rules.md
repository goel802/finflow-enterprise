# Refund Business Rules

- Only `SUCCEEDED` or `PARTIALLY_REFUNDED` payments can have refund requests created.
- `refundableBalance = Payment.amount - SUM(PaymentRefund.amount WHERE status IN ('PENDING', 'PROCESSING', 'SUCCEEDED'))`.
- `PENDING` and `PROCESSING` refunds reserve refundable balance under a `SELECT ... FOR UPDATE` lock to prevent concurrent over-refunds.
- Creating a `PENDING` refund does **not** change `Payment.refundedAmount`, `Payment.status`, or `Invoice` balances. Refund confirmation/settlement belongs to Phase 10.7.
- Currency must match `Payment.currency`.
