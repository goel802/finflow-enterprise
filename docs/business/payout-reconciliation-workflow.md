# Payout Reconciliation Workflow (Phase 8.7)

## Lifecycle Statuses
- `PENDING`
- `MATCHED`
- `DISCREPANCY`
- `UNDER_REVIEW`
- `RESOLVED`
- `REJECTED`
- `UNMATCHED` / `REVERSED` (legacy/reserved)

## Valid Transitions
- Creation on `COMPLETED` payout:
  - Exact match → `MATCHED`
  - Variance ≠ 0 → `DISCREPANCY`
- `DISCREPANCY` → `UNDER_REVIEW` (`review` with `START_REVIEW`)
- `DISCREPANCY` | `UNDER_REVIEW` → `REJECTED` (`review` with `REJECT`, requires `reason`)
- `DISCREPANCY` | `UNDER_REVIEW` → `RESOLVED` (`resolve`, requires `resolutionType` & `resolutionReason`)

Terminal statuses (`MATCHED`, `RESOLVED`, `REJECTED`) cannot be edited or transitioned further through review/resolve endpoints.

## Matching & Tolerance Policy
- **Default Tolerance:** `0.0000` (`RECONCILIATION_TOLERANCE_AMOUNT`). Exact decimal match is required.
- **Currency Validation:** Request `currency` must match `Payout.currency` exactly; otherwise `400 CURRENCY_MISMATCH`.
- **Difference Formula:** `difference = actualAmount - expectedAmount` using `Prisma.Decimal` (no JavaScript floating-point arithmetic, no silent rounding).

## Resolution Types
- `CONFIRMED_EXTERNAL_CHARGE`
- `PROVIDER_CORRECTION`
- `DATA_ENTRY_CORRECTION`
- `ACCEPTED_VARIANCE`
- `OTHER`

## Financial Immutability
Reconciling or resolving a discrepancy never alters `Payout.netAmount`, `Payout.grossAmount`, or `PartnerCommission` records.

## Known Limitations
- Live bank/payment-provider statement imports are intentionally excluded in this phase; reconciliation uses sandbox processing references or manual statement inputs.
