# Payout Approval Workflow & Business Rules

## 1. Lifecycle Transitions (Phase 8.5)
- `DRAFT → PENDING_REVIEW` (`submit`)
- `PENDING_REVIEW → APPROVED` (`approve`, also transitions child `Payout`s from `PENDING_REVIEW → APPROVED`)
- `PENDING_REVIEW → REJECTED` (`reject`, mandatory `reason`)

## 2. Rejection & Allocation Preservation
- Rejecting a batch sets `PayoutBatch.status = "REJECTED"`, `rejectedAt`, and `rejectionReason`.
- Child `PayoutItem` allocations are **preserved** (`isActive` untouched) for full financial auditability; no automatic resubmission or commission release is performed.

## 3. Maker-Checker Policy Status
- `permissions.catalog.ts` already separates `payouts.create` (`FINANCE_EXECUTIVE`, `FINANCE_MANAGER`, `OWNER`) from `payouts.approve` (`FINANCE_MANAGER`, `OWNER`).
- Strict `createdById !== approvedById` maker-checker enforcement is not enabled by default (consistent with Commission Management); `createdById` and `performedById` are persisted for future enforcement if required.
