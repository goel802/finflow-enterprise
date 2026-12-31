# Invoice Editing Rules

- **Editable Status**: Only `DRAFT` invoices may be modified or soft-deleted. `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `ISSUED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`, and `VOID` invoices are immutable through update/delete endpoints.
- **Optimistic & Pessimistic Concurrency**: Every `Invoice` carries a `version` integer (`@default(1)`). Updates acquire a `FOR UPDATE` row lock inside `prisma.$transaction`, verify `version` if provided by the client, and atomically increment `version`.
- **Snapshot Policy**: Drafts refresh customer/address snapshots when `customerId` or address IDs are updated; issued invoices never mutate historical snapshots.
- **Soft Deletion**: Only `DRAFT` invoices without `InvoiceApproval` records can be soft-deleted (`deletedAt`). All append-only audit and status history records are preserved.
