# Payment Creation API

## Endpoint

`POST /api/v1/payments`

Records a new `PENDING` payment with validated customer details, optional invoice allocations, initial status history, and activity log.

## Authentication & Permissions

- **Authentication**: Bearer JWT (`authenticate`).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext`).
- **Permission**: `payments.create` (`OWNER`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`).
- **Optional Header**: `Idempotency-Key` (max 128 chars, 24-hour TTL).

## Confirmation Boundary

Creating a payment records it with `status = "PENDING"`, `paymentNumber = null`, and `receivedAt = null`. It does **not** increase `Invoice.amountPaid` or reduce `Invoice.balanceDue`.

## Error Responses

- `400`: Invalid payload/decimals, duplicate `invoiceId`, `CUSTOMER_INVOICE_MISMATCH`, `CURRENCY_MISMATCH`, `ALLOCATION_EXCEEDS_PAYMENT_AMOUNT`, protected fields rejected.
- `401` / `403`: Missing auth, missing `payments.create`, or cross-organization access.
- `404`: Customer or invoice not found in active organization.
- `409`: `IDEMPOTENCY_KEY_CONFLICT` or `DUPLICATE_PROVIDER_REFERENCE`.
- `422`: `INVOICE_NOT_ELIGIBLE_FOR_PAYMENT` or `ALLOCATION_EXCEEDS_INVOICE_BALANCE`.
