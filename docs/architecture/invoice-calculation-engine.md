# Invoice Calculation Engine Architecture

## Single Source of Truth

[invoice-calculation.service.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-calculation.service.ts) is the sole authoritative financial calculation engine for FinFlow Enterprise's Invoice Management module.

### Consumers
- `POST /api/v1/invoices` (`createDraftInvoice`)
- `PATCH /api/v1/invoices/:invoiceId/items` (`updateDraftInvoiceItems`)
- Future approval, issuance, and payment-reconciliation workflows

## Calculation Sequence

1. Validate line inputs (`quantity > 0`, `unitPrice >= 0`).
2. Compute `grossAmount = roundScale4(quantity * unitPrice)`.
3. Apply line-level discount (`FIXED_AMOUNT` or `PERCENTAGE`) → `netAfterLineDiscount`.
4. Compute invoice-level pre-tax discounts sequentially against remaining `netAfterAllLineDiscounts`.
5. Proportionally allocate invoice-level discount across positive-net items, assigning any rounding remainder to the last positive-net item.
6. Compute `itemTaxableAmount = netAfterLineDiscount - allocatedInvoiceDiscount`.
7. Compute each item's `InvoiceTax` (`roundScale4(itemTaxableAmount * taxRate / 100)`), rejecting duplicate non-`OTHER` `taxType` entries on the same item.
8. Aggregate `subtotal`, `discountTotal`, `taxableAmount`, `taxTotal`, `totalAmount`, and `balanceDue = totalAmount - amountPaid`.
9. Run `assertInvoiceReconciliation` using exact `Prisma.Decimal.eq()` comparisons (no floating-point epsilon).
