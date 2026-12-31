# Payout Management Architecture Overview

> **Implementation Status:** Phase 8.1 (**Database Design & Domain Modeling**) is **Implemented**. Payout APIs, batch execution, and payment gateway integrations are **Planned (Phase 8.2+)** and not yet implemented.

## 1. Domain Overview

The Payout Management module models partner disbursement lifecycles on top of approved `PartnerCommission` records:
1. **`PayoutBatch`** — Single-currency batch grouping individual partner payouts (`DRAFT → PENDING_REVIEW → APPROVED → PROCESSING → COMPLETED / PARTIALLY_COMPLETED / FAILED`).
2. **`Payout`** — Consolidated per-partner payout within a batch, tracking independent disbursement status (`PENDING_REVIEW`, `APPROVED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`) without storing unencrypted banking details.
3. **`PayoutItem`** — Commission-to-payout allocation ledger preserving `commissionAmount`, `adjustmentAmount`, `payableAmount`, and `isActive` so cancelled payouts retain audit history while allowing re-allocation.
4. **`PayoutApproval`** — Append-only batch approval/rejection/cancellation decision log.
5. **`PayoutStatusHistory` & `PayoutActivity`** — Append-only state transitions (enforced with a DB XOR check constraint) and business event timeline.
6. **`PayoutFailure` & `PayoutReconciliation`** — Traceable failure logs (supporting safe retries) and post-disbursement reconciliation without mutating original payout amounts.

---

## 2. Tenant Isolation & Financial Integrity

- Every payout table includes `organizationId` and `ON DELETE RESTRICT` foreign keys to `organizations(id)`.
- Composite FKs `(parentId, organizationId)` link `Payout → PayoutBatch`, `Payout → Partner`, `PayoutItem → Payout`, and `PayoutItem → PartnerCommission` (`ON DELETE RESTRICT`), preventing cross-tenant references and cascading financial deletes.
- PostgreSQL partial unique index `payout_items_active_commission_key` on `(organizationId, partnerCommissionId) WHERE isActive = true` blocks allocating the same commission to multiple active payouts.
- All monetary columns use PostgreSQL `NUMERIC(18,4)` (`@db.Decimal(18,4)`).
