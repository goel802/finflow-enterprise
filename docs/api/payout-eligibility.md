# Payout Eligibility & Commission Selection API Specification

> **Implementation Status:** Implemented in Phase 8.2 (`/api/v1/payouts/eligible-commissions*`, `/api/v1/payouts/eligibility/*`).

## 1. Endpoints

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/payouts/eligible-commissions` | `payouts.read` | Paginated listing of eligible commissions with search & filters |
| `GET` | `/api/v1/payouts/eligible-commissions/:commissionId` | `payouts.read` | Detailed eligibility evaluation, snapshot, adjustments & allocations |
| `POST` | `/api/v1/payouts/eligibility/validate` | `payouts.read` | Per-commission validation for a candidate `commissionIds` list |
| `POST` | `/api/v1/payouts/eligibility/preview` | `payouts.read` | Decimal payout preview grouped by currency and partner |
