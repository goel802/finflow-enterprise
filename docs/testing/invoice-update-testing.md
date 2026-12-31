# Invoice Details, Update & Delete Testing

## Test Suite

[invoices.update.integration.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/test/integration/invoices.update.integration.test.ts)

Covers:
- Complete details retrieval (audit history, activities, snapshots, version).
- Draft metadata updates, customer switching with snapshot refresh, date validation, mass-assignment rejection, and optimistic locking (`409` on stale `version`).
- Complete item-list replacement with recalculation and rollback on invalid payload.
- Soft-delete of eligible draft invoices with history preservation, and rejection of delete/update on `ISSUED` invoices.
- RBAC (`403` for `viewerA`), authentication (`401`), and cross-organization isolation (`403`).

## Command

```bash
cd apps/api
./node_modules/.bin/tsx --test src/test/integration/invoices.update.integration.test.ts
```
