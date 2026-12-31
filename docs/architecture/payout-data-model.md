# Payout Data Model

> **Implementation Status:** Implemented in `apps/api/prisma/schema.prisma` and applied via migration `20261231002155_add_payout_management_models`.

## 1. Enums
- **`PayoutBatchStatus`**: `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `PROCESSING`, `PARTIALLY_COMPLETED`, `COMPLETED`, `FAILED`, `CANCELLED`
- **`PayoutStatus`**: `PENDING_REVIEW`, `APPROVED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`
- **`PayoutPaymentMethod`**: `BANK_TRANSFER`, `NEFT`, `RTGS`, `IMPS`, `UPI`, `WIRE`, `ACH`, `OTHER`
- **`PayoutApprovalAction`**: `SUBMITTED`, `APPROVED`, `REJECTED`, `CANCELLED`
- **`PayoutFailureCategory`**: `BANK_VALIDATION`, `INSUFFICIENT_FUNDS`, `PROVIDER_ERROR`, `TIMEOUT`, `COMPLIANCE_HOLD`, `NETWORK`, `OTHER`
- **`PayoutReconciliationStatus`**: `PENDING`, `MATCHED`, `DISCREPANCY`, `UNMATCHED`, `REVERSED`
- **`PayoutActivityType`**: `BATCH_CREATED`, `BATCH_SUBMITTED`, `BATCH_APPROVED`, `BATCH_REJECTED`, `BATCH_PROCESSING_STARTED`, `BATCH_COMPLETED`, `BATCH_PARTIALLY_COMPLETED`, `BATCH_FAILED`, `BATCH_CANCELLED`, `PAYOUT_CREATED`, `PAYOUT_INITIATED`, `PAYOUT_COMPLETED`, `PAYOUT_FAILED`, `PAYOUT_RETRIED`, `PAYOUT_CANCELLED`, `PAYOUT_RECONCILED`

## 2. Tables & Key Constraints
- **`payout_batches` (`PayoutBatch`)**: `@@unique([id, organizationId])`, `@@unique([organizationId, batchReference])`, single-currency `currency` (`VarChar(3)`), `totalAmount` (`Decimal(18,4)`).
- **`payouts` (`Payout`)**: `@@unique([id, organizationId])`, `@@unique([organizationId, payoutReference])`, `@@unique([organizationId, payoutBatchId, partnerId])`, composite FKs to `payout_batches` and `partners` (`ON DELETE RESTRICT`).
- **`payout_items` (`PayoutItem`)**: composite FKs to `payouts` and `partner_commissions` (`ON DELETE RESTRICT`), plus partial unique index `payout_items_active_commission_key` on `(organizationId, partnerCommissionId) WHERE isActive = true`.
- **`payout_approvals` (`PayoutApproval`)**: composite FK to `payout_batches` (`ON DELETE RESTRICT`).
- **`payout_status_history` (`PayoutStatusHistory`)**: composite FKs to `payout_batches` and `payouts` (`ON DELETE RESTRICT`), plus DB check constraint `payout_status_history_target_xor_chk` enforcing `(payoutBatchId IS NOT NULL AND payoutId IS NULL) OR (payoutBatchId IS NULL AND payoutId IS NOT NULL)`.
- **`payout_activities` (`PayoutActivity`)**: composite FKs to `payout_batches` and `payouts` (`ON DELETE RESTRICT`).
- **`payout_failures` (`PayoutFailure`)**: composite FK to `payouts` (`ON DELETE RESTRICT`).
- **`payout_reconciliations` (`PayoutReconciliation`)**: `@@unique([organizationId, reconciliationReference])`, composite FK to `payouts` (`ON DELETE RESTRICT`).
