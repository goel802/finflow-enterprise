# Reporting Integration Test Strategy (Phase 11.8)

## Executed Suites

1. `src/modules/reports/__tests__/reporting-filters.test.ts` — Unit tests for UTC date presets, leap-year/month-end comparisons, `Decimal`-safe % change (incl. `prev = 0`), and time bucketing.
2. `src/modules/reports/__tests__/report-export.test.ts` — Unit tests for CSV formula injection neutralization, RFC 4180 escaping, and PDF `%PDF-` rendering.
3. `src/test/integration/reports.dashboard.integration.test.ts` — Dashboard KPIs, currency separation, excluded statuses, overdue snapshot, tenant isolation.
4. `src/test/integration/reports.financial.integration.test.ts` — All 5 financial report endpoints, refund vs reversal separation, validation, tenant isolation.
5. `src/test/integration/reports.partners.integration.test.ts` — Overview, performance, rankings, operations, detail summary, Phase 11.3 reuse, cross-tenant `404`.
6. `src/test/integration/reports.charts.integration.test.ts` — All 7 chart endpoints, comparison integration, `401`, tenant isolation.
7. `src/test/integration/reports.export.integration.test.ts` — `CSV` and `PDF` export streaming, `400` on `XLSX`, `401` unauth, `403` `VIEWER`.
