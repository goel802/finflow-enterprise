# Commission Read Model & Financial Summary Architecture

> **Implementation Status:** Implemented in Phase 7.5 (`GET /api/v1/commissions`, `GET /api/v1/commissions/summary`, `GET /api/v1/commissions/:commissionId`, `GET /api/v1/commissions/:commissionId/history`, `GET /api/v1/commissions/:commissionId/activities`).

## 1. Read Query Optimization

- **Listing (`GET /api/v1/commissions`):** Uses Prisma `select` to fetch only summary columns and excludes `calculationSnapshot` JSONB payloads. Pagination (`skip`, `take`) and deterministic sorting (`[sortBy]: sortOrder, id: sortOrder`) execute at the PostgreSQL layer.
- **Details (`GET /api/v1/commissions/:commissionId`):** Loads full `calculationSnapshot`, historical plan/rule references, review metadata, and `APPROVED` adjustments in a single scoped lookup.
- **History & Activities:** Separate paginated endpoints (`/history`, `/activities`) verify parent commission ownership `(id, organizationId)` before querying child rows.

## 2. Financial Summary Methodology (`GET /api/v1/commissions/summary`)

- **Currency Separation:** Monetary totals are grouped strictly by `currency` (`INR`, `USD`, `EUR`, `GBP`) using `Prisma.Decimal` — different currencies are never summed together.
- **Cancelled Exclusion:** `CANCELLED` commissions are counted in `counts.cancelledCount` but excluded from all monetary totals.
- **Adjustment Aggregation:** Only `APPROVED` adjustments are included in `totalApprovedAdjustmentsNet` and `totalEffectiveApprovedAmount`; `PENDING` and `REJECTED` adjustments are excluded.
