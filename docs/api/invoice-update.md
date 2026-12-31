# Invoice Update & Delete APIs

## 1. Update Draft Invoice Metadata

`PATCH /api/v1/invoices/:invoiceId`

- **Permission**: `invoices.update`
- **Editable Status**: `DRAFT` only (`409 INVOICE_NOT_EDITABLE` otherwise).
- **Editable Fields**: `version` (optional optimistic lock), `customerId`, `currency`, `issueDate`, `dueDate`, `supplyDate`, `placeOfSupply`, `billingAddressId`, `shippingAddressId`, `notes`, `termsAndConditions`.
- **Strictness**: Rejects unknown or protected fields (`status`, `totalAmount`, `organizationId`, `invoiceNumber`, etc.) with `400`.
- **Snapshots**: Changing `customerId` or address IDs refreshes `customerSnapshot`, `billingAddressSnapshot`, and `shippingAddressSnapshot` from validated tenant-owned Customer records.

## 2. Soft-Delete Draft Invoice

`DELETE /api/v1/invoices/:invoiceId`

- **Permission**: `invoices.update`
- **Eligibility**: `DRAFT` invoices with `deletedAt IS NULL` and zero `InvoiceApproval` records.
- **Behavior**: Sets `deletedAt` timestamp and appends `INVOICE_DELETED` to `InvoiceActivity` while preserving `InvoiceStatusHistory` and `InvoiceActivity` records.
