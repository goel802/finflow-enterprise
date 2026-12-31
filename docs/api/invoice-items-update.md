# Invoice Items Update API

## Endpoint

`PATCH /api/v1/invoices/:invoiceId/items`

- **Permission**: `invoices.update`
- **Editable Status**: `DRAFT` only (`409 INVOICE_NOT_EDITABLE` otherwise).
- **Semantics**: **Complete item-list replacement** within a single database transaction. Existing `InvoiceItem` and item-level `InvoiceTax` / `InvoiceDiscount` rows are replaced atomically, and `Invoice` totals are recalculated using `calculateInvoiceDraft`.
- **Discounts**: If `discounts` is provided in the payload, invoice-level discounts are also replaced; if omitted, existing invoice-level discounts are preserved and re-applied.
- **Concurrency**: Supports optional `version` field (`409 INVOICE_VERSION_CONFLICT` on mismatch) and locks the invoice row with `SELECT ... FOR UPDATE`.
