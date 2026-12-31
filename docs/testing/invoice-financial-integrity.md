# Invoice Financial Integrity

Verified across [invoice-calculation.service.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-calculation.service.test.ts) and integration suites:

- All monetary fields stored as `Decimal(18, 4)` and computed via `Prisma.Decimal` (`ROUND_HALF_UP`).
- `assertInvoiceReconciliation` enforces exact `Decimal.eq()` invariants (`SUM(line.gross) == subtotal`, `SUM(line.taxable) == taxableAmount`, `SUM(line.tax) == taxTotal`, `SUM(line.lineTotal) == totalAmount`).
- Recurring-decimal invoice discounts allocate proportionally with deterministic remainder on the last positive-net item.
- Multi-currency summaries group strictly by `currency` and exclude `DRAFT`, `REJECTED`, `CANCELLED`, and `VOID` from issued revenue totals.
