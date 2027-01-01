# Chart Data Architecture (Phase 11.6)

- Schemas: `apps/api/src/modules/reports/chart-reports.schemas.ts` (reuses Phase 11.5 schemas from `reporting-filters.ts`).
- Service: `apps/api/src/modules/reports/chart-reports.service.ts` (reuses `bucketDate`, `resolveReportingDateRange`, `resolveComparisonPeriod`, `computeDecimalComparison`, and `getPartnerRankingsAnalytics`).
- Frontend charts are intentionally out of scope for Phase 11.6.
