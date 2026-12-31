# Payment Summary API

## Endpoint

`GET /api/v1/payments/summary`

- **Permission**: `payments.read`
- **Optional Filters**: `startDate`, `endDate` (`paymentDate`), `currency`, `customerId`.
- **Aggregation Semantics**:
  - Aggregated directly on `payments` so multi-invoice allocations **never** duplicate payment totals.
  - `confirmedAmount`: sum of `amount` for `status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')`.
  - `pendingAmount`: sum of `amount` for `status IN ('PENDING', 'PROCESSING')`.
  - `failedAmount`: sum of `amount` for `status = 'FAILED'`.
  - `refundedAmount`: sum of `amount` from persisted `PaymentRefund` rows with `status = 'SUCCEEDED'`.
  - `netConfirmedAmount = confirmedAmount - refundedAmount`.
  - Currencies are **never** added together.
