# Reporting Performance Strategy (Phase 11.1)

## Initial Strategy: Direct Read-Only PostgreSQL Aggregations

For initial rollout (Phase 11.2+), FinFlow Enterprise will use **direct read-only PostgreSQL aggregations** via Prisma (`groupBy`, `aggregate`, `count`, and parameterized `$queryRaw` for `DATE_TRUNC` time-series bucketing) executed inside `reports.repository.ts`.

### Why Not Materialized Views or Redis Caching Yet?

- Guarantees **real-time financial accuracy** (zero stale balances after invoice issuance, payment confirmation, refund, or reversal).
- Zero extra migration complexity, refresh jobs, or invalidation bugs until real query latency justifies them.
- Reuses existing PostgreSQL 17 indexes on `organizationId`, `status`, `currency`, `createdAt`, `scheduledDate`, and `deletedAt`.

## Recommended Future Indexes (Add Only When Verified by `EXPLAIN ANALYZE`)

- `invoices (organizationId, deletedAt, issueDate)` and `(organizationId, status, dueDate)` for aging & date-bounded reports.
- `payments (organizationId, deletedAt, receivedAt)` for collection timelines.
- `payment_refunds (organizationId, status, completedAt)` for refund settlement reporting.
- `partner_commissions (organizationId, status, earnedAt)` and `(organizationId, approvedAt)`.
- `payouts (organizationId, status, completedAt)`.

## Safeguards & Scalability

1. **Bounded date ranges**: Cap time-series endpoints (`day` granularity ≤ 366 days, `month` ≤ 60 months).
2. **Parallel independent queries**: Execute unrelated domain aggregates via `Promise.all` (separate queries for commissions and payouts to prevent Cartesian joins).
3. **Pagination**: Enforce `limit <= 100` with unique `id` tie-breaker on all tabular reports.
4. **Escalation path**: Introduce PostgreSQL materialized views or background rollup tables only when measured p95 latency exceeds acceptable SLA thresholds under production-scale row counts.
