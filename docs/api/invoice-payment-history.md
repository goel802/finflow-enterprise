# Invoice Payment History API

## Endpoint

`GET /api/v1/invoices/:invoiceId/payments`

- **Permission**: `invoices.read`
- Registered on the existing `invoicesRouter` (reusing `getInvoicePaymentHistory`).
- Returns invoice financial summary (`totalAmount`, `amountPaid`, `balanceDue`, `status`) and chronological `PaymentAllocation` history linked to each `Payment` summary.
