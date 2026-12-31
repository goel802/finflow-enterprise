# Invoice Listing, Details & Summary Testing

## Test Suite

[invoices.read.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.read.integration.test.ts)

Covers:
- Listing with pagination, empty results, max limit enforcement (`> 100`), search by invoice number / customer name / customer code, status/currency/date/amount/overdue filters, sorting, and invalid parameter rejection.
- Details retrieval with items, taxes, discounts, snapshots, 404 on missing and cross-tenant invoices.
- Summary counts, multi-currency grouping, exclusion of `DRAFT` invoices from issued revenue totals, and empty summary.
- Security: 401 unauthenticated, 403 cross-organization access.

## Command

```bash
cd apps/api
./node_modules/.bin/tsx --test src/test/integration/invoices.read.integration.test.ts
```
