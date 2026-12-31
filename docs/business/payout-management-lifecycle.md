# Payout Management Lifecycle & Business Rules

## 1. Single-Currency Batch Policy
Each `PayoutBatch` has a mandatory `currency` (default `INR`). All `Payout` and `PayoutItem` records within a batch must match the batch currency so `totalAmount` is always exact without FX mixing.

## 2. Partial Payouts & Commission Settlement
- `PartnerCommission` already provides `paidAmount` (`Decimal(18,4)`) and statuses `PARTIALLY_PAID` and `PAID`.
- In Phase 8.2+, when a `Payout` transitions to `COMPLETED`, its `PayoutItem.payableAmount` will be added to `PartnerCommission.paidAmount` inside the same database transaction, transitioning `PartnerCommission.status` to `PARTIALLY_PAID` or `PAID` when `paidAmount >= netCommissionAmount`.
- `PartnerCommission.commissionAmount` and `calculationSnapshot` are never mutated.

## 3. Open Business Decisions for Phase 8.2+
1. **Partial Commission Allocation:** Whether a single `PartnerCommission` can be partially allocated across multiple batches sequentially or must be allocated in full once `APPROVED`.
2. **Maker-Checker for Payouts:** Whether the user who creates/submits a `PayoutBatch` (`payouts.create`) can also approve it (`payouts.approve`), or if strict maker-checker separation should be enforced.
3. **Payment Provider Integration:** Selection of disbursement rails (e.g., RazorpayX / Cashfree / bank SFTP) and webhook reconciliation secret management.
