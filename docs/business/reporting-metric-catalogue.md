# Reporting Metric Catalogue (Phase 11.1)

All monetary metrics are **per-organization**, **grouped by `currency`**, and serialized as `DECIMAL(18,4)` strings (returning `"0.0000"` when empty).

## 1. Dashboard Metrics

| Metric | Meaning | Formula | Authoritative Source | Status Filter | Date Field |
| --- | --- | --- | --- | --- | --- |
| `totalInvoiceValue` | Total billed value (**not** recognized revenue) | `SUM(Invoice.totalAmount)` | `Invoice` | `ISSUED`, `PARTIALLY_PAID`, `PAID` (`deletedAt IS NULL`) | `issueDate` |
| `confirmedCollections` | Confirmed customer cash receipts net of settled refunds | `SUM(Payment.amount) - SUM(Payment.refundedAmount)` | `Payment` | `SUCCEEDED`, `PARTIALLY_REFUNDED`, `REFUNDED` (`deletedAt IS NULL`) | `receivedAt` |
| `outstandingInvoiceBalance` | Remaining unpaid invoice receivables | `SUM(Invoice.balanceDue)` | `Invoice` | `ISSUED`, `PARTIALLY_PAID` (`deletedAt IS NULL`) | `issueDate` |
| `overdueInvoiceBalance` | Unpaid balance past due date | `SUM(Invoice.balanceDue)` | `Invoice` | `ISSUED`, `PARTIALLY_PAID` AND `dueDate < NOW()` | `dueDate` |
| `totalCommissions` | Total earned commissions (excluding cancelled/rejected) | `SUM(PartnerCommission.commissionAmount)` | `PartnerCommission` | Exclude `CANCELLED`, `REJECTED` | `earnedAt` |
| `approvedCommissions` | Approved unpaid/paid liability | `SUM(PartnerCommission.commissionAmount)` | `PartnerCommission` | `APPROVED`, `PARTIALLY_PAID`, `PAID` | `approvedAt` |
| `pendingCommissions` | Commissions awaiting review/approval | `SUM(PartnerCommission.commissionAmount)` | `PartnerCommission` | `PENDING_REVIEW`, `ON_HOLD` | `earnedAt` |
| `successfulPayouts` | Completed partner disbursements | `SUM(Payout.netAmount)` | `Payout` | `COMPLETED` | `completedAt` |
| `pendingPayouts` | Payouts awaiting approval/settlement | `SUM(Payout.netAmount)` | `Payout` | `PENDING_REVIEW`, `APPROVED`, `PROCESSING` | `createdAt` |
| `activePartners` | Active partner count | `COUNT(Partner.id)` | `Partner` | `ACTIVE` | *(snapshot / as-of)* |

## 2. Invoice Metrics

- `invoiceCount`, `draftInvoiceCount` (`DRAFT`), `issuedInvoiceCount` (`ISSUED`), `partiallyPaidInvoiceCount` (`PARTIALLY_PAID`), `paidInvoiceCount` (`PAID`), `overdueInvoiceCount` (`ISSUED | PARTIALLY_PAID` and `dueDate < NOW()`).
- Monetary (grouped by currency): `totalInvoiceValue`, `paidAmount` (`SUM(Invoice.amountPaid)`), `outstandingBalance` (`SUM(Invoice.balanceDue)`).

## 3. Payment Metrics

- Transaction counts (currency-independent): `totalPaymentRecords`, `confirmedPaymentCount`, `pendingPaymentCount`, `failedPaymentCount`, `cancelledPaymentCount`.
- Monetary (grouped by currency):
  - `confirmedPaymentAmount`: `SUM(Payment.amount)` where `status IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')`
  - `pendingPaymentAmount`: `SUM(Payment.amount)` where `status IN ('PENDING', 'PROCESSING')`
  - `failedPaymentAmount`: `SUM(Payment.amount)` where `status = 'FAILED'`
  - `successfulRefundAmount`: `SUM(PaymentRefund.amount)` where `status = 'SUCCEEDED'` (date field: `completedAt`)
  - `reversedAllocationAmount`: `SUM(PaymentAllocation.allocatedAmount)` where `isActive = false` (date field: `reversedAt`) — distinct from refunds!
  - `netReceivedAmount`: `confirmedPaymentAmount - successfulRefundAmount`

## 4. Commission Metrics

- `totalCommissionAmount`: `SUM(PartnerCommission.commissionAmount)` (excluding `REJECTED`, `CANCELLED`).
- `pendingCommissionAmount`: `status IN ('PENDING_REVIEW', 'ON_HOLD')`.
- `approvedCommissionAmount`: `status IN ('APPROVED', 'PARTIALLY_PAID', 'PAID')`.
- `rejectedCommissionAmount`: `status = 'REJECTED'`.
- `paidCommissionAmount`: `SUM(PartnerCommission.paidAmount)` — sourced from `PartnerCommission`, **never** summed from joined `PayoutItem` rows to avoid double counting.
- `outstandingCommissionAmount`: `approvedCommissionAmount - paidCommissionAmount` (over `APPROVED`, `PARTIALLY_PAID`).

## 5. Payout Metrics

- `payoutCount`, `payoutSuccessRate` (`completedCount / (completedCount + failedCount)` as fixed 4dp ratio; `"0.0000"` when denominator is 0).
- Monetary (grouped by currency): `successfulPayoutAmount` (`COMPLETED`), `pendingPayoutAmount` (`PENDING_REVIEW | APPROVED | PROCESSING`), `failedPayoutAmount` (`FAILED`), `cancelledPayoutAmount` (`CANCELLED`).

## 6. Partner Metrics

- Counts by `PartnerStatus`: `totalPartners`, `activePartners` (`ACTIVE`), `inactivePartners` (`INACTIVE`), `pendingPartners` (`PENDING`), `draftPartners` (`DRAFT`), `suspendedPartners` (`SUSPENDED`).
- `partnersWithCommissions`: `COUNT(DISTINCT partnerId)` on `PartnerCommission`.
- Per-partner performance: joined separately by `partnerId` + `currency` from `PartnerCommission` and `Payout` (never joining both in one flat `GROUP BY` to avoid Cartesian double counting).
