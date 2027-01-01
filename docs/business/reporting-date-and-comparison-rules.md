# Reporting Date & Comparison Rules (Phase 11.5)

1. **Timezone Policy**: All date presets and boundaries resolve deterministically in UTC (`00:00:00.000Z` inclusive to `23:59:59.999Z` inclusive).
2. **ISO Weeks**: `this_week` / `last_week` run Monday–Sunday; `week` buckets use ISO-8601 week numbering (`YYYY-Www`).
3. **Leap Years & Month Ends**: `shiftUtcMonthsClamped` clamps day-of-month to the target month's last day (e.g., `2024-02-29` shifted `-12` months yields `2023-02-28`).
4. **Comparison Math**: `absoluteChange = current - previous` (`Prisma.Decimal`, 4dp `ROUND_HALF_UP`). When `previous == 0`, `percentageChange` is explicitly `null` (never `Infinity` or `NaN`).
5. **Currency Isolation**: Comparisons are always computed independently per `currency`.
