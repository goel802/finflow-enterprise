# Payout Reconciliation Architecture (Phase 8.7)

## Components
- **Schema (`apps/api/prisma/schema.prisma`):** `PayoutReconciliation` model with `@@unique([organizationId, payoutId])` and `@@unique([organizationId, reconciliationReference])`.
- **Validation (`apps/api/src/modules/payouts/payout-reconciliation.schemas.ts`):** Strict Zod schemas rejecting unknown fields (such as client-supplied `expectedAmount`) and enforcing 4-decimal precision.
- **Service (`apps/api/src/modules/payouts/payout-reconciliation.service.ts`):** Transaction-safe reconciliation creation, conditional `updateMany` state transitions, `Prisma.Decimal` arithmetic, and currency-grouped summaries.
- **Controller (`apps/api/src/modules/payouts/payout-reconciliation.controller.ts`):** Express handlers + `defaultSecurityAuditLogger` integration.
- **Routes (`apps/api/src/modules/payouts/payouts.routes.ts`):** Static `/reconciliation/*` routes mounted before `/:payoutId` to prevent route shadowing.

## Concurrency & Duplicate Protection
1. Database-level unique constraint `@@unique([organizationId, payoutId])` guarantees at most one reconciliation record per payout, catching concurrent `P2002` collisions as `409 RECONCILIATION_ALREADY_EXISTS`.
2. Conditional `updateMany` (`where: { id, organizationId, status: { in: allowedFrom } }`) inside `prisma.$transaction` prevents concurrent review/resolve overwrites.
