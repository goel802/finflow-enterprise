# Commission Management Architecture Overview

> **Implementation Status:** Phase 7.1 (**Database Design & Domain Modeling**) is **Implemented**. REST APIs, calculation services, and frontend UI are **Planned (Phase 7.2+)** and not yet implemented.

## 1. Domain Overview

The Commission Management module models the enterprise partner commission lifecycle inside FinFlow Enterprise:
1. **Commission Plan Configuration (`CommissionPlan`)** — Organization-scoped plans with lifecycle status (`DRAFT`, `ACTIVE`, `INACTIVE`, `ARCHIVED`) and effective date windows (`effectiveFrom`, `effectiveTo`).
2. **Commission Rules (`CommissionRule`)** — Calculation rules (`FIXED_AMOUNT`, `PERCENTAGE`, `TIERED`) attached to a plan with priority ordering, amount caps/floors, and structured JSON conditions.
3. **Partner Commission Ledger (`PartnerCommission`)** — Immutable-snapshot ledger entries recording earned commissions per partner, source reference, base amount, rate, calculated amount, paid amount, and approval metadata.
4. **Commission Adjustments (`CommissionAdjustment`)** — Auditable `ADDITION`, `DEDUCTION`, and `REVERSAL` records that preserve the original `PartnerCommission.commissionAmount` without overwriting historical figures.
5. **Lifecycle & Activity Trails (`CommissionStatusHistory`, `CommissionActivity`)** — Append-only state transition history and business activity timeline, strictly separated from security `AuditLog` streams.

---

## 2. Entity Relationship Summary

```
Organization (1) ──< CommissionPlan (N) ──< CommissionRule (N)
      │                    │                       │
      │                    └───────────┬───────────┘
      │                                ▼
      └──< Partner (1) ────────< PartnerCommission (N)
                                       ├──< CommissionAdjustment (N)
                                       ├──< CommissionStatusHistory (N)
                                       └──< CommissionActivity (N)
```

---

## 3. Tenant Isolation & Referential Integrity

- Every commission table includes `organizationId` and `ON DELETE RESTRICT` foreign keys to `organizations(id)`.
- Parent models (`CommissionPlan`, `CommissionRule`, `PartnerCommission`, and existing `Partner`) define `@@unique([id, organizationId])`.
- Child models reference their parent via **composite foreign keys** `(parentId, organizationId)` with `ON DELETE RESTRICT`, making cross-tenant references physically impossible at the PostgreSQL constraint layer.
- Historical financial records are never cascade-deleted. `CommissionPlan` uses `deletedAt` soft archival; `PartnerCommission` uses `CANCELLED` / `REJECTED` lifecycle states rather than physical deletion.

---

## 4. Multi-Tenancy & RBAC Readiness

Existing entries in `apps/api/src/modules/rbac/permissions.catalog.ts`:
- `commissions.read`
- `commissions.create`
- `commissions.update`
- `commissions.approve`

Planned RBAC additions required before Phase 7.2+ API implementation:
- `commissions.reject` (or governed under `commissions.approve`)
- `commissions.adjust`
- `commissions.manage_plans`

Per Phase 7.1 constraints, `permissions.catalog.ts` was not modified in this phase.

---

## 5. Future Payout Management Integration

The `Payout` module does not yet exist in `schema.prisma`. To avoid circular dependencies while preparing for Payout Management:
- `PartnerCommission` tracks `paidAmount` (`Decimal(18,4)`, default `0`) and payout-settlement statuses (`PARTIALLY_PAID`, `PAID`).
- Future Payout Management will introduce a `PayoutItem` (or `PayoutCommissionAllocation`) join table referencing `(partnerCommissionId, organizationId)` with `ON DELETE RESTRICT`.
- Adjustments on `PAID` or `PARTIALLY_PAID` commissions will be constrained by remaining unpaid balance or handled via future payout clawback/offset rules.

---

## 6. Known Dependencies & Limitations

1. **Source Transaction Modules (`Invoice`, `Payment`):** Not yet modeled in `schema.prisma`. `PartnerCommission` uses `sourceType` (`CommissionSourceType`) + `sourceReferenceId` + `sourceReferenceCode` to remain decoupled until those modules are built.
2. **Payout Module:** Not yet modeled in `schema.prisma`.
3. **PostgreSQL `NULL` Uniqueness on `commissionRuleId`:** The composite unique index `(organizationId, partnerId, sourceType, sourceReferenceId, commissionRuleId)` prevents duplicate rule-driven commissions; when `commissionRuleId` is `NULL` (manual/ad-hoc commissions), PostgreSQL treats `NULL` values as distinct unless application-level idempotency or a partial unique index is enforced in Phase 7.2+.
