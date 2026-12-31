# Payment Update API

## Endpoint

`PATCH /api/v1/payments/:paymentId`

- **Permission**: `payments.create` (reused from [permissions.catalog.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/rbac/permissions.catalog.ts); no separate `payments.update` key exists).
- **Editable Fields**:
  - `PENDING`: `paymentDate`, `paymentMethod`, `transactionReference`, `notes` (plus optional `version` and `reason`).
  - `PROCESSING` / `SUCCEEDED` / `PARTIALLY_REFUNDED` / `REFUNDED` / `FAILED` / `CANCELLED`: `notes` only (`409 PAYMENT_FIELD_LOCKED` for any other field).
- **Protected Fields (rejected with `400`)**: `id`, `organizationId`, `paymentNumber`, `paymentReference`, `customerId`, `amount`, `currency`, `status`, `allocatedAmount`, `unallocatedAmount`, `refundedAmount`, `paymentSource`, `receivedAt`, `providerName`, `providerReference`, `createdById`, `createdAt`, `updatedAt`.
- **Concurrency**: Acquires `SELECT ... FOR UPDATE` inside `prisma.$transaction`, verifies optional `version` (`409 PAYMENT_VERSION_CONFLICT` on mismatch), and increments `version`.
