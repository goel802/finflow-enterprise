# Commission Adjustment Ledger Design

> **Implementation Status:** Implemented in Phase 7.4 (`/api/v1/commissions/:commissionId/adjustments/*`).

## 1. Immutable Original Amount + Ledger Pattern

- `PartnerCommission.commissionAmount` and `calculationSnapshot` are **never** overwritten by adjustments.
- Adjustments (`ADDITION`, `DEDUCTION`, `REVERSAL`) are recorded in `commission_adjustments` (`CommissionAdjustment`) with concurrency-safe `ADJ-000001` references and start in `PENDING`.
- **Effective Balance Formula (Decimal arithmetic):**
  - `netCommissionAmount = originalAmount + sum(APPROVED ADDITION) - sum(APPROVED DEDUCTION + APPROVED REVERSAL)`
  - `remainingPayableAmount = netCommissionAmount - paidAmount`

## 2. Approval Safeguards

- Adjustments can only be requested and approved on `APPROVED` or `PARTIALLY_PAID` commissions (`PAID`, `REJECTED`, `CANCELLED`, `DRAFT`, `PENDING_REVIEW`, `ON_HOLD` are blocked).
- Approving an adjustment uses a conditional `updateMany({ where: { id, status: "PENDING" } })` inside `prisma.$transaction` so concurrent approvals cannot apply the same adjustment twice.
- Any adjustment that would cause `netCommissionAmount < 0` or `netCommissionAmount < paidAmount` is rejected with `409 Conflict`.
