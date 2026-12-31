# Financial Reporting Rules (Phase 11.1)

1. **Currency Separation**: Never aggregate amounts across different currencies. Every monetary summary returns rows keyed by `currency` (ISO-4217 3-letter code) or filters to an explicit `currency` parameter.
2. **Invoice Value ≠ Recognized Revenue**: FinFlow does not implement an ASC 606 / IFRS 15 revenue recognition engine. Report `totalInvoiceValue` as billed value, never as "recognized revenue".
3. **Confirmed Collections Only**: `PENDING`, `PROCESSING`, `FAILED`, and `CANCELLED` payments must never be counted as collections. Only `SUCCEEDED`, `PARTIALLY_REFUNDED`, and `REFUNDED` payments qualify.
4. **Refund Settlement Semantics**: Refund requests (`PENDING`, `PROCESSING`) and failed/cancelled refunds (`FAILED`, `CANCELLED`) must never reduce net collections. Only `PaymentRefund` records with `status = 'SUCCEEDED'` reduce `netReceivedAmount`.
5. **Reversals ≠ Refunds**: Allocation reversals (`PaymentAllocation.isActive = false`) represent accounting reallocation corrections, not returned cash. Always report `reversedAllocationAmount` separately from `successfulRefundAmount`.
6. **Authoritative Invoice Balances**: Always read persisted `Invoice.amountPaid` and `Invoice.balanceDue` (maintained transactionally by `invoice-payment-integration.service.ts`). Never recompute them independently in the reporting layer.
7. **No Commission/Payout Double Counting**: Never join `PartnerCommission -> PayoutItem -> Payout` in a single flat aggregation. Compute commission totals from `partner_commissions` and payout totals from `payouts` in separate queries.
8. **Date & Timezone Semantics**: All database timestamps are stored in UTC. Date-range filters (`from`, `to`) must normalize inclusively (`from` at `00:00:00.000Z`, `to` at `23:59:59.999Z`) and filter on each metric's business date field (`issueDate`, `dueDate`, `receivedAt`, `completedAt`, `earnedAt`, `approvedAt`) rather than defaulting to `createdAt`.
