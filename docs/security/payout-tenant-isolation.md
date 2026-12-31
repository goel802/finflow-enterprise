# Payout Tenant Isolation Security Review (Phase 8.9)

## Controls Verified
1. All payout routes apply `authenticate` → `resolveOrganizationContext` → `requirePermission(...)`.
2. Every Prisma query scopes by `organizationId` from `requireOrganizationContext(req)`, never trusting client-supplied `organizationId`.
3. Cross-tenant requests from Organization B against Organization A's `payoutId`, `batchId`, `reconciliationId`, `processing-attempts`, `history`, `activities`, `approve`, `process`, and `reconciliation` return `404` without leaking record existence.
4. Cross-tenant commission IDs passed to `POST /api/v1/payouts/batches` are rejected before allocation.
