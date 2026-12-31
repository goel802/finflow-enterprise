# Invoice Document Testing

## Test Suites

1. **Storage Unit Tests**: [document-storage.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/infrastructure/storage/document-storage.test.ts)
2. **Document API Integration Tests**: [invoices.documents.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.documents.integration.test.ts)

## Commands

```bash
cd apps/api
./node_modules/.bin/tsx --test src/infrastructure/storage/document-storage.test.ts
./node_modules/.bin/tsx --test src/test/integration/invoices.documents.integration.test.ts
```
