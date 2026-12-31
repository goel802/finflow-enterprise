# Payment Query Testing

## Test Suite

[payments.read.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/payments.read.integration.test.ts)

Covers listing pagination/search/filters/sorting, invalid parameter rejection (`400`), details with allocations/history/refunds, cross-tenant `404`/`403`, multi-currency summary accuracy without allocation double-counting, and `SUCCEEDED` vs `PENDING` refund handling.
