# Invoice Discount Rules

## Supported Discount Levels & Types

- **Line-level (`InvoiceItem.discount*` + `InvoiceDiscount` with `invoiceItemId`)**: `FIXED_AMOUNT` or `PERCENTAGE` (`0 <= value <= 100`).
- **Invoice-level (`InvoiceDiscount` with `invoiceItemId = null`)**: `FIXED_AMOUNT` or `PERCENTAGE` (`0 <= value <= 100`).

## Stacking & Allocation Policy

- Line-level discounts apply first to each item's `grossAmount`.
- Invoice-level discounts apply **pre-tax** against the sum of `netAfterLineDiscount` across all items.
- Invoice-level discounts are allocated proportionally across positive-net items, with any rounding remainder placed on the last positive-net item so `SUM(allocated) == totalInvoiceDiscount` exactly.
- Discounts cannot exceed the applicable base amount (`DISCOUNT_EXCEEDS_AMOUNT`) and cannot produce negative taxable amounts (`NEGATIVE_TAXABLE_AMOUNT`).

## Unresolved Policy Confirmation

- Post-tax (after-tax) discount mode is not implemented and remains flagged for business confirmation.
