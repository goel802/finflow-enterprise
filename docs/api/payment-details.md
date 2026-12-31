# Payment Details API

## Endpoint

`GET /api/v1/payments/:paymentId`

- **Permission**: `payments.read`
- **Tenant Isolation**: Scoped strictly to `organizationId` and `deletedAt IS NULL`; returns `404` for missing or cross-tenant payments.
- **Response Includes**: Payment fields, non-sensitive `customer` summary, `allocations` (with invoice ref/number/status), `statusHistory`, `activities`, and `refunds`.
