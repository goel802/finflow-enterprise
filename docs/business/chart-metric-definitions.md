# Chart Metric Definitions (Phase 11.6)

- **No fabricated empty periods**: Only buckets with real records are returned (chronologically sorted per currency).
- **No currency mixing**: Time-series and distributions always include `currency`; monetary partner rankings require an explicit `currency` parameter.
- **Separate reversals & refunds**: `successfulRefundAmount` and `reversalAdjustmentAmount` are distinct series fields.
- **Honest omitted durations**: `processingDurationTrends` is explicitly `null` because reliable lifecycle duration columns do not exist across all domains.
