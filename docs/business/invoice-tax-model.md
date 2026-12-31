# Invoice Tax Model

## Design Principles

1. **No Shared Tax Configuration Yet**: Inspection of the existing schema confirmed that no shared tax-rate or tax-rule master table exists. Phase 9.1 stores tax lines directly on `InvoiceTax` (`invoice_taxes`).
2. **Historical Snapshot Guarantee**: Every `InvoiceTax` row stores `taxName`, `taxCode`, `taxType`, `taxRate` (`Decimal(9, 4)`), `taxableAmount` (`Decimal(18, 4)`), and `taxAmount` (`Decimal(18, 4)`). Updating any future tax configuration will never mutate issued invoices.
3. **Extensible Jurisdictions**: `InvoiceTaxType` supports `GST`, `CGST`, `SGST`, `IGST`, `UTGST`, `CESS`, `VAT`, `SALES_TAX`, and `OTHER` without hardcoding India-specific GST rules into the core schema.

## Granularity

`InvoiceTax` supports both:
- **Line-level taxes**: `invoiceItemId` is set, linking the tax component (e.g., 9% `CGST` + 9% `SGST`) to a specific `InvoiceItem`.
- **Invoice-level taxes**: `invoiceItemId` is `NULL`, for invoice-wide taxes or consolidated tax summaries.

## Consistency Invariants (Enforced by Application Services in Phase 9.2+)

- `Invoice.taxTotal` must equal `SUM(InvoiceTax.taxAmount)` for that invoice.
- When line-level taxes are used, `InvoiceItem.taxAmount` must equal `SUM(InvoiceTax.taxAmount)` for that item.
- Duplicate tax types on the same `invoiceItemId` (e.g., two `CGST` rows on the same line) should be prevented by service-layer validation.

## Open Tax-Policy Questions Requiring Business Confirmation

- Whether intra-state vs. inter-state GST (`CGST`+`SGST` vs. `IGST`) will be determined automatically from `Organization` state vs. `Invoice.placeOfSupply` / `billingAddressSnapshot.state`.
- Whether `CESS` is calculated on `taxableAmount` or on `taxAmount` (compound tax) for applicable HSN/SAC codes.
- Whether tax-inclusive pricing mode is required in addition to tax-exclusive pricing.
- Whether rounding is performed per tax component per line or at the invoice summary level.
