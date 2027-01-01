# Reporting Filtering, Grouping & Comparison Architecture (Phase 11.5)

Centralized module: `apps/api/src/modules/reports/reporting-filters.ts`.

Reusable components:
- `reportingDatePresetSchema` (`today`, `yesterday`, `this_week`, `last_week`, `this_month`, `last_month`, `this_quarter`, `last_quarter`, `this_year`, `last_year`, `custom`)
- `reportingComparisonTypeSchema` (`previous_period`, `previous_month`, `previous_quarter`, `previous_year`, `custom_comparison`)
- `reportingTimeGroupingSchema` (`day`, `week`, `month`, `quarter`, `year`)
- `resolveReportingDateRange`, `resolveComparisonPeriod`, `computeDecimalComparison`, `bucketDate`

Integrated cleanly into `GET /api/v1/reports/financial/collections` without breaking existing contracts.
