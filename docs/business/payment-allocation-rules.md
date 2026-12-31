# Payment Allocation Rules

## Creation-Time Validation (Phase 10.2)

- Duplicate `invoiceId` entries in the same request are rejected (`400`).
- Each invoice must belong to `ctx.organizationId` and `input.customerId`, match `input.currency`, have `status IN ('ISSUED', 'PARTIALLY_PAID')`, and have `allocation.amount <= invoice.balanceDue`.
- `SUM(allocations.amount) <= payment.amount`.
- Pending allocations on a `PENDING` payment do **not** update `Invoice.amountPaid`, `Invoice.balanceDue`, or `Invoice.status`.
- Cross-organization allocations are blocked at both service level and PostgreSQL composite-FK level.
