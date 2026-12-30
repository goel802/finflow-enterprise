# Commission Calculation Engine Architecture

> **Implementation Status:** Implemented in Phase 7.3 (`POST /api/v1/commissions/calculate`). Commission approval workflows and payout settlement remain planned for Phases 7.4+.

## 1. Modular Pipeline

```
POST /api/v1/commissions/calculate
  └─ authenticate → resolveOrganizationContext → requirePermission("commissions.create")
       └─ calculateCommissionController (Zod schema validation)
            └─ calculateAndCreateCommission (commission-calculation.service.ts)
                 ├─ 1. Partner Eligibility Validator (ACTIVE, VERIFIED, not archived, tenant-scoped)
                 ├─ 2. Commission Plan Resolver (explicit planId or unambiguous ACTIVE plan covering earnedAt)
                 ├─ 3. Commission Rule Resolver (highest-priority active rule matching currency & sourceType)
                 ├─ 4. Pure Decimal Calculators (commission-calculators.ts: FIXED_AMOUNT | PERCENTAGE | TIERED)
                 ├─ 5. Calculation Snapshot Builder (immutable v1.0 JSONB payload)
                 └─ 6. Transactional Persistence (COM-000001 + PartnerCommission + StatusHistory + Activity)
```

## 2. Separation of Concerns

- **Pure Calculators (`commission-calculators.ts`):** Zero Prisma dependencies; all arithmetic uses `Prisma.Decimal` (`decimal.js`).
- **Orchestration & Persistence (`commission-calculation.service.ts`):** Handles tenant-scoped Prisma queries, `pg_advisory_xact_lock` reference generation, and atomic transactions.
- **Idempotency:** Enforced both inside the transaction and at the PostgreSQL layer via `@@unique([organizationId, partnerId, sourceType, sourceReferenceId, commissionRuleId])`, returning `409 DUPLICATE_COMMISSION` on retries or concurrent duplicates.

## 3. Known Integration Limitations

- `Invoice`, `Payment`, and `Subscription` models are not yet implemented; Phase 7.3 validates `sourceType` (`MANUAL`, `INVOICE`, `PAYMENT`, `SUBSCRIPTION`, `REFERRAL`, `OTHER`) and `sourceReferenceId` without querying external transaction tables.
