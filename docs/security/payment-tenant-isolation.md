# Payment Tenant Isolation & Security

## Database-Level Isolation

Every payment-domain table includes `organizationId String` referencing `organizations(id)` with `ON DELETE RESTRICT` and composite foreign keys:

- `payments.(customerId, organizationId)` → `customers.(id, organizationId)`
- `payment_allocations.(paymentId, organizationId)` → `payments.(id, organizationId)`
- `payment_allocations.(invoiceId, organizationId)` → `invoices.(id, organizationId)`
- `payment_status_history.(paymentId, organizationId)` → `payments.(id, organizationId)`
- `payment_refunds.(paymentId, organizationId)` → `payments.(id, organizationId)`
- `payment_activities.(paymentId, organizationId)` → `payments.(id, organizationId)`
- `payment_idempotency_keys.(paymentId, organizationId)` → `payments.(id, organizationId)`
- `payment_provider_events.(paymentId, organizationId)` → `payments.(id, organizationId)`

## Data Protection

- Zero card numbers, CVVs, passwords, or bank credentials stored in `Payment` or `metadata`.
- All monetary columns use `DECIMAL(18, 4)`.
- History tables are append-only (`ON DELETE RESTRICT`).
