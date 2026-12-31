# Individual Payout Management API Specification

> **Implementation Status:** Implemented in Phase 8.4 (`/api/v1/payouts/*`).

## 1. Endpoints

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/payouts` | `payouts.read` | Paginated listing with search, batch/partner/status/currency/date/amount filters |
| `GET` | `/api/v1/payouts/:payoutId` | `payouts.read` | Full payout details, batch & partner info, masked bank account, financial & audit history |
| `GET` | `/api/v1/payouts/:payoutId/items` | `payouts.read` | Paginated `PayoutItem` commission allocations for the payout |
| `PATCH` | `/api/v1/payouts/:payoutId` | `payouts.create` | Update `scheduledDate` while payout is `PENDING_REVIEW` and batch is `DRAFT` |
| `POST` | `/api/v1/payouts/:payoutId/cancel` | `payouts.create` | Cancel individual payout, release `PayoutItem`s (`isActive = false`), recompute batch totals |
