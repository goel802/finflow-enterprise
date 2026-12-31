# Invoice Lifecycle Testing

## Test Suite

[invoices.lifecycle.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.lifecycle.integration.test.ts)

Covers:
- Full lifecycle: `DRAFT` → `PENDING_APPROVAL` → `REJECTED` → `PENDING_APPROVAL` → `APPROVED` → `ISSUED`
- Approval queue RBAC & filtering
- Rejection reason validation & history preservation
- Invalid transition rejections (`DRAFT` → `approve`, `DRAFT` → `issue`, `DRAFT` → `resubmit`, duplicate `issue`)
- Concurrent `approve` vs `reject` race (`[200, 409]`)
- Concurrent issuance on two approved invoices producing distinct `invoiceNumber`s
- Cross-organization (`403`) and unauthenticated (`401`) access rejections
