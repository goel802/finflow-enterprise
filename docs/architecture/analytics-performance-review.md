# Analytics Performance Review (Phase 11.9)

- **Query Strategy**: Direct PostgreSQL read-only aggregations (`groupBy`, `count`, distinct) executed in parallel via `Promise.all`.
- **Join Safety**: Commissions and payouts queried separately (no `PayoutItem` join multiplication); payments queried without allocation/refund joins on paginated lists.
- **Bounding**: `limit <= 100` on all tabular reports; exports capped at `100` rows synchronously; date-range spans bounded.
- **Caching**: No stale caching or materialized views added; all KPIs reflect live committed PostgreSQL state.
- **Future Index Candidates**: `(organizationId, deletedAt, issueDate)` & `(organizationId, status, dueDate)` on `invoices`; `(organizationId, deletedAt, receivedAt)` on `payments`; `(organizationId, status, completedAt)` on `payment_refunds` and `payouts`; `(organizationId, status, earnedAt)` on `partner_commissions`.
