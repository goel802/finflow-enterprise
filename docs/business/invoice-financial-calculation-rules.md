# Invoice Financial Calculation Rules

## Precision & Arithmetic Standards

- **Monetary Fields**: Stored as `Decimal(18, 4)` in PostgreSQL and manipulated exclusively via `Prisma.Decimal` (never JavaScript `number` floating-point arithmetic).
- **Rate / Percentage Fields**: Stored as `Decimal(9, 4)` (e.g., `18.0000` for 18%).
- **Rounding Policy**: Intermediate line calculations and final totals use deterministic rounding (`ROUND_HALF_UP` to 2 or 4 decimal places per currency/organization policy; stored at 4 decimal places in `Decimal(18, 4)` to prevent intermediate truncation drift).

## Deterministic Calculation Sequence

1. **Line Gross Amount**:
   `grossAmount = quantity * unitPrice`
   - `quantity > 0` and `unitPrice >= 0` (negative quantities are disallowed unless an explicit credit-note workflow is introduced in a future phase).
2. **Line-Level Discount**:
   - If `discountType == FIXED_AMOUNT`: `discountAmount = discountValue` (must satisfy `0 <= discountAmount <= grossAmount`).
   - If `discountType == PERCENTAGE`: `discountAmount = grossAmount * (discountValue / 100)` (must satisfy `0 <= discountValue <= 100`).
   - `lineNetAfterLineDiscount = grossAmount - discountAmount`.
3. **Invoice-Level Discount Allocation** (when `InvoiceDiscount` with `invoiceItemId = null` exists):
   - Invoice-level discounts are applied to `sum(lineNetAfterLineDiscount)` **before** tax calculation (standard pre-tax trade discount) unless a post-tax discount policy is explicitly configured.
   - To prevent double-discounting, line-level discounts and invoice-level discounts are tracked separately and summed into `Invoice.discountTotal`.
   - Total `discountTotal` must never exceed `subtotal`, ensuring `taxableAmount >= 0`.
4. **Line & Invoice Taxable Amount**:
   - `InvoiceItem.taxableAmount` = `lineNetAfterLineDiscount` (minus any proportional invoice-level discount allocation if applicable).
   - `Invoice.taxableAmount` = `sum(InvoiceItem.taxableAmount)` = `Invoice.subtotal - Invoice.discountTotal`.
5. **Tax Calculation**:
   - Each `InvoiceTax` computes `taxAmount = taxableAmount * (taxRate / 100)`.
   - `InvoiceItem.taxAmount` = `sum(item InvoiceTax.taxAmount)`.
   - `InvoiceItem.lineTotal` = `InvoiceItem.taxableAmount + InvoiceItem.taxAmount`.
   - `Invoice.taxTotal` = `sum(all InvoiceTax.taxAmount)`.
6. **Invoice Total & Balances**:
   - `Invoice.totalAmount` = `Invoice.taxableAmount + Invoice.taxTotal`.
   - `Invoice.amountPaid` = `sum(active PaymentAllocations)` (initialized to `0.0000`).
   - `Invoice.balanceDue` = `Invoice.totalAmount - Invoice.amountPaid`.

## Reproducibility & Historical Integrity

All computed amounts (`grossAmount`, `discountAmount`, `taxableAmount`, `taxAmount`, `lineTotal`, `subtotal`, `discountTotal`, `taxTotal`, `totalAmount`) are persisted as historical snapshots so that future changes to tax rules or product prices never alter issued invoices.
