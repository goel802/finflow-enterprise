# Invoice Issuance API

## Endpoint

`POST /api/v1/invoices/:invoiceId/issue`

- **Permission**: `invoices.issue`
- **Preconditions**: `status === "APPROVED"`, `invoiceNumber === null`, valid `customerSnapshot`, valid financial reconciliation.
- **Behavior**: Locks the `Invoice` row (`FOR UPDATE`), acquires a `FOR UPDATE` lock on `InvoiceNumberSequence` (`seriesKey = "DEFAULT"`, `prefix = "INV-"`), assigns the next `invoiceNumber`, sets `status = "ISSUED"`, `issuedAt`, `issuedById`, `issueDate` (if null), increments `version`, and appends `InvoiceStatusHistory` + `InvoiceActivity` in one transaction.
- **Post-Issuance Immutability**: `PATCH /:id`, `PATCH /:id/items`, `DELETE /:id`, and duplicate `POST /:id/issue` all return `409 Conflict`.
