# Commission Lifecycle & Adjustment Design

> **Implementation Status:** Database enums, status history (`CommissionStatusHistory`), adjustment table (`CommissionAdjustment`), and activity table (`CommissionActivity`) are **Implemented** in Phase 7.1. State-transition APIs are **Planned (Phase 7.2+)**.

## 1. Commission Plan Lifecycle (`CommissionPlanStatus`)

- `DRAFT` → `ACTIVE` (requires at least one active valid rule and valid `effectiveFrom <= effectiveTo`)
- `ACTIVE` → `INACTIVE` (pauses new commission generation without affecting historical records)
- `DRAFT` / `INACTIVE` → `ARCHIVED` (sets `deletedAt`; plans referenced by `PartnerCommission` cannot be physically deleted)

---

## 2. Partner Commission Lifecycle (`PartnerCommissionStatus`)

```
DRAFT ──▶ PENDING_REVIEW ──▶ APPROVED ──▶ PARTIALLY_PAID ──▶ PAID
  │              │               │
  ▼              ▼               ▼
CANCELLED     REJECTED        ON_HOLD ──▶ APPROVED
                                 │
                                 ▼
                              CANCELLED
```

- Every valid transition appends an immutable row to `commission_status_history` (`previousStatus`, `newStatus`, `changedBy`, `reason`, `metadata`).
- Normal application APIs must **never** mutate or delete `commission_status_history` rows.
- `APPROVED` commissions are locked against rule edits; corrections must go through `CommissionAdjustment`.

---

## 3. Commission Adjustment Model (`CommissionAdjustment`)

- **Types:** `ADDITION` (+), `DEDUCTION` (-), `REVERSAL` (-full/partial).
- `CommissionAdjustment.amount` is always stored as a positive `Decimal(18,4)` magnitude; `adjustmentType` determines its arithmetic sign.
- **Original Amount Preservation:** Approving an adjustment **never** overwrites `PartnerCommission.commissionAmount`. Instead, net payable commission is derived as:
  $$\text{NetCommission} = \text{commissionAmount} + \sum \text{Approved ADDITION} - \sum \text{Approved (DEDUCTION + REVERSAL)}$$
  $$\text{RemainingPayable} = \text{NetCommission} - \text{paidAmount}$$
- **Payout Protection:** Adjustments that would reduce `NetCommission` below `paidAmount` on `PARTIALLY_PAID` or `PAID` commissions must be rejected or routed through a future payout clawback workflow.

---

## 4. Activity vs. Security Audit Separation

- **`CommissionActivity` (`commission_activities`):** Business-level events (creation, submission, approval, rejection, adjustments, payment recording) visible in the partner/commission timeline.
- **Security `AuditLog`:** Authentication, RBAC denials, and administrative security events remain separate and are never mixed into `commission_activities`.
