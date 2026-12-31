# Invoice Creation Business Rules

## Customer & Tenant Validation

- `customerId` must belong to the authenticated user's active `organizationId` and must not be soft-deleted (`deletedAt IS NULL`).
- Customer must have `status = ACTIVE` (`INACTIVE` and `ARCHIVED` customers are rejected with `422`).
- Optional `billingAddressId` and `shippingAddressId` must belong to `(customerId, organizationId)`. When omitted, the customer's default `BILLING` / `SHIPPING` address is captured.

## Snapshots

- `customerSnapshot` captures `customerId`, `customerCode`, `customerType`, `displayName`, `email`, `phone`, `taxId`, and primary contact details.
- `billingAddressSnapshot` and `shippingAddressSnapshot` capture the resolved address fields at creation time.

## Financial Calculation & Rounding

- All arithmetic uses `Prisma.Decimal` with `ROUND_HALF_UP` to 4 decimal places (`Decimal(18, 4)`).
- Sequence:
  1. `grossAmount = quantity * unitPrice` (`quantity > 0`, `unitPrice >= 0`).
  2. Line-level discount (`FIXED_AMOUNT` or `PERCENTAGE`, `0 <= discountAmount <= grossAmount`).
  3. Invoice-level pre-tax discounts (`discounts[]`), proportionally allocated across items with remainder adjustment on the last positive item so `SUM(item.taxableAmount) == invoice.taxableAmount`.
  4. Line taxes (`taxes[]`): `taxAmount = item.taxableAmount * (taxRate / 100)`. Duplicate non-`OTHER` `taxType` values on the same item are rejected.
  5. `totalAmount = taxableAmount + taxTotal`, `amountPaid = 0.0000`, `balanceDue = totalAmount`.
- Client-submitted totals (`subtotal`, `totalAmount`, etc.) are never accepted.

## Numbering & Transaction Policy

- `DRAFT` invoices receive an atomic internal `invoiceReference` (`INV-REF-000001`, etc.) via `InvoiceNumberSequence` (`SELECT ... FOR UPDATE` on `seriesKey = "DRAFT_REF"`).
- `invoiceNumber` remains `null` until issuance (Phase 9.1 policy).
- All writes (`Invoice`, `InvoiceItem`, `InvoiceDiscount`, `InvoiceTax`, `InvoiceStatusHistory`, `InvoiceActivity`, `InvoiceIdempotencyKey`) execute in a single `prisma.$transaction`.

## Known Limitations & Unresolved Decisions

- No shared tax-rate master table exists yet; tax components are supplied explicitly on items as historical `InvoiceTax` snapshots without hardcoded GST/CGST/SGST/IGST jurisdiction logic.
- Draft snapshot refresh behavior on future `PATCH /api/v1/invoices/:id` updates will be finalized in the Invoice Update phase.
