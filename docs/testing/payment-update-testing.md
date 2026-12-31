# Payment Update Testing

## Test Suite

[payments.update.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/payments.update.integration.test.ts)

Covers `PENDING` metadata updates + audit activity, invoice balance immutability, optimistic locking & concurrent race (`[200, 409]`), `SUCCEEDED`/`FAILED` field locks (`409`), protected field mass-assignment rejection (`400`), and RBAC/tenant isolation (`401`/`403`/`404`).
