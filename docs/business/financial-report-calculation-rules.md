# Financial Report Calculation Rules (Phase 11.3)

1. **Currency separation**: Every summary groups strictly by `currency`; no FX conversion is applied.
2. **Decimal precision**: All calculations use `Prisma.Decimal` scale 4 (`ROUND_HALF_UP`).
3. **Collections formula**: `netCollections = grossConfirmedCollections - successfulRefunds`. `reversalAdjustments` (`PaymentAllocation.isActive = false`) are reported separately and never silently conflated with refunds.
4. **No double counting**: Payments are never joined to allocations/refunds in paginated queries; commissions are never joined to `PayoutItem`.
5. **Authoritative invoice balances**: Uses persisted `Invoice.totalAmount`, `Invoice.amountPaid`, and `Invoice.balanceDue`.
