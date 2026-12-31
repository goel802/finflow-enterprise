# Payment Creation Testing

## Test Suite

[payments.creation.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/payments.creation.integration.test.ts)

Covers:
- Multi-invoice allocation (`15000.00` = `10000.00` + `5000.00`) verifying `Invoice.amountPaid` remains `0.0000` for `PENDING` payments.
- Unallocated payment creation.
- Validation rejections (cross-tenant customer/invoice, customer mismatch, currency mismatch, `DRAFT` invoice allocation, exceeding invoice balance/payment amount, duplicate invoice allocation, mass assignment).
- `Idempotency-Key` replay (`200`) and conflict (`409`), duplicate `providerReference` (`409`), concurrent `paymentReference` uniqueness, and RBAC (`401` / `403`).
