# Reporting Query Performance Notes (Phase 11.5)

- Time-series bucketing operates on allowlisted granularity enums only (zero dynamic SQL identifiers).
- Comparison queries execute in parallel via `Promise.all` (`groupBy` aggregates on PostgreSQL).
- No stale caching layer introduced; all reports reflect live committed PostgreSQL state.
