# Payment Allocation Testing

## Test Suite

[payments.allocation.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/payments.allocation.integration.test.ts)

Covers multi-invoice allocation & reconciliation (₹20,000 payment -> ₹5,000 + ₹10,000 + ₹5,000 -> `PAID`/`PARTIALLY_PAID`), `GET /payments/:id/allocations`, `GET /invoices/:id/payments`, ineligible status/customer/currency/balance rejections, RBAC/tenant isolation, and concurrent payment/invoice over-allocation races (`[201, 422]`).
