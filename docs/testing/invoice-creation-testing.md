# Invoice Creation Testing

## Test Suites

1. **Unit Tests**: [invoice-calculation.service.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-calculation.service.test.ts)
   - Single-item and multi-item `Decimal` calculations
   - Line-level and invoice-level discount allocation & exact reconciliation
   - `ROUND_HALF_UP` 4-decimal rounding
   - Rejection of invalid discounts and duplicate tax types
2. **Integration Tests**: [invoices.creation.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.creation.integration.test.ts)
   - End-to-end `POST /api/v1/invoices` draft creation with items, discounts, taxes, snapshots, status history, and activity
   - Cross-tenant customer rejection, inactive customer rejection, date/quantity/item validation
   - Server-authoritative totals (ignoring client-supplied totals and `organizationId`)
   - Authentication (`401`), RBAC (`403` for `viewerA`), cross-org access (`403`)
   - `Idempotency-Key` replay (`200`), payload conflict (`409`), and concurrent reference generation

## Commands

```bash
cd apps/api
./node_modules/.bin/tsx --test src/modules/invoices/invoice-calculation.service.test.ts
./node_modules/.bin/tsx --test src/test/integration/invoices.creation.integration.test.ts
```

All integration tests run against the isolated `_test` database enforced by [test-env.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/test-env.ts).
