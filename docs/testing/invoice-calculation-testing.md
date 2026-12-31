# Invoice Calculation Testing

## Test Suites

1. **Unit Tests**: [invoice-calculation.service.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoice-calculation.service.test.ts)
   - Line calculations, zero-price, tax-exempt items, high-precision quantities
   - Proportional invoice-discount allocation with recurring decimals (`100 / 3`) and exact remainder reconciliation
   - Halfway `ROUND_HALF_UP` rounding, large amounts, existing `amountPaid` balance calculation, deterministic repeatability
   - Currency display scales (`INR`/`USD`=2, `JPY`=0, `KWD`=3)
   - Rejection of zero/negative quantity, negative price, excessive discounts, invalid tax rates, duplicate tax types
2. **Integration Tests**:
   - [invoices.creation.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.creation.integration.test.ts)
   - [invoices.update.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.update.integration.test.ts)
   - [invoices.read.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.read.integration.test.ts)
   - [invoices.schema.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.schema.integration.test.ts)
