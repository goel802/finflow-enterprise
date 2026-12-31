# Payout RBAC Review (Phase 8.9)

## Permission Mapping (`permissions.catalog.ts`)
- `payouts.read`: View payouts, batches, items, processing attempts, history, activities, reconciliation records, and dashboard summary (`OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `VIEWER`).
- `payouts.create`: Create/update/cancel draft batches, submit for review, update/cancel pending payouts (`OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`).
- `payouts.process`: Execute sandbox payout processing, retry failed payouts, create reconciliations, review discrepancies (`OWNER`, `ADMIN`, `FINANCE_MANAGER`).
- `payouts.approve`: Approve/reject submitted batches and resolve reconciliation discrepancies (`OWNER`, `ADMIN`, `FINANCE_MANAGER`).

## Verified Negative Cases
- Unauthenticated requests return `401`.
- Revoked/inactive memberships return `403`.
- `VIEWER` is denied all mutations (`403`).
- `FINANCE_EXECUTIVE` is denied `approve`, `process`, `reconciliation`, `review`, and `resolve` (`403`).
