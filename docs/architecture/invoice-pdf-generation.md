# Invoice PDF Generation

## Library & Rendering

Uses `pdfkit` (`^0.21.0`) in [invoice-pdf-template.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-pdf-template.service.ts) to render A4 PDFs with:
- Preview banner (`DRAFT PREVIEW — NOT AN OFFICIAL TAX INVOICE`) for `PREVIEW` mode.
- Company header, invoice metadata, immutable customer & billing/shipping address snapshots.
- Multi-page line items table with repeated headers, wrapped descriptions, tax breakdown, financial summary, notes, terms, and `Page X of Y` footers.

## Historical Integrity

- `OFFICIAL` (`ISSUED_INVOICE`) PDFs require `ISSUED` (or `PARTIALLY_PAID`/`PAID`) status and reuse existing `READY` documents for the same `invoiceVersion` without overwriting.
- Data is read exclusively from persisted invoice snapshots and line/tax records.
