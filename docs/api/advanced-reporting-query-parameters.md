# Advanced Reporting Query Parameters (Phase 11.5)

## Supported on `GET /api/v1/reports/financial/collections`

| Parameter | Allowed Values | Notes |
| --- | --- | --- |
| `preset` | `today`, `yesterday`, `this_week`, `last_week`, `this_month`, `last_month`, `this_quarter`, `last_quarter`, `this_year`, `last_year`, `custom` | Overrides default 365-day window when not `custom` |
| `startDate` / `endDate` | `YYYY-MM-DD` | Validated `endDate >= startDate` |
| `compare` | `previous_period`, `previous_month`, `previous_quarter`, `previous_year`, `custom_comparison` | Returns currency-separated `comparison` block |
| `comparisonStartDate` / `comparisonEndDate` | `YYYY-MM-DD` | Required when `compare=custom_comparison` |
| `groupBy` | `currency`, `paymentMethod`, `customer`, `date`, `day`, `week`, `month`, `quarter`, `year` | Deterministic sorted output |
