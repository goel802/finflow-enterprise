# Payout Financial Integrity Review (Phase 8.9)

## Invariants Verified
1. **Decimal Arithmetic:** All monetary calculations use `Prisma.Decimal` (precision `18,4`), never JavaScript floating-point math.
2. **Duplicate Allocation Prevention:** Active `PayoutItem` allocations are protected inside `prisma.$transaction` and verified under concurrent `POST /api/v1/payouts/batches` requests (`201` + `409`).
3. **Immutable Historical Amounts:** Reconciling or resolving discrepancies never modifies `Payout.netAmount`, `Payout.grossAmount`, or `PartnerCommission.commissionAmount`.
4. **Currency Isolation:** `GET /api/v1/payouts/summary`, `GET /api/v1/payouts/reconciliation/summary`, and `GET /api/v1/payouts/batches/:batchId` group monetary totals strictly by `currency`.
