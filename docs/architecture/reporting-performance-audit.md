# Reporting Performance Audit (Phase 11.8)

## Architecture Assessment

- **Direct PostgreSQL Aggregations**: Uses `groupBy`, `count`, and parallel `Promise.all` queries.
- **No Join Multiplication**: Commissions and payouts are queried separately (never joined flat through `PayoutItem`); payments are never joined to allocations/refunds in paginated list queries.
- **Bounded Queries**: All tabular reports enforce `limit <= 100`; exports cap rows at `100` synchronously.
- **No Stale Caching**: Zero Redis caching or materialized views added; financial reports always reflect live committed PostgreSQL state.

## Recommended Future Indexes (Add When Measured Row Counts Justify)

- `invoices (organizationId, deletedAt, issueDate)` and `(organizationId, status, dueDate)`
- `payments (organizationId, deletedAt, receivedAt)`
- `payment_refunds (organizationId, status, completedAt)`
- `partner_commissions (organizationId, status, earnedAt)`
- `payouts (organizationId, status, completedAt)`
