# Payout Management Read APIs (Phase 8.8)

## Overview
Consolidated, organization-scoped read API layer for Payout Management, requiring `authenticate`, `resolveOrganizationContext`, and `requirePermission("payouts.read")`.

## Endpoints
- `GET /api/v1/payouts` — Paginated payout listing with search, status/processing/reconciliation/retryable-failure filters, and allowlisted sorting.
- `GET /api/v1/payouts/:payoutId` — Enriched payout profile including batch, partner, latest processing attempt/failure, reconciliation, and linked commission items.
- `GET /api/v1/payouts/:payoutId/items` — Paginated payout items with `commissionStatus`, `sourceType`, date, and amount filters.
- `GET /api/v1/payouts/:payoutId/processing-attempts` — Sanitized processing attempt history.
- `GET /api/v1/payouts/:payoutId/history` — Unified chronological timeline combining `PayoutStatusHistory` and `PayoutActivity` (payout + batch scope).
- `GET /api/v1/payouts/:payoutId/activities` — Paginated `PayoutActivity` feed with `activityType` and date filters.
- `GET /api/v1/payouts/batches` & `GET /api/v1/payouts/batches/:batchId` — Batch listing and details with per-status counts, currency-grouped totals, reconciliation summary, and approvals.
- `GET /api/v1/payouts/summary` — Organization payout dashboard summary with status counts, `Prisma.Decimal` totals grouped by `currency`, and operational failure/reconciliation metrics.
