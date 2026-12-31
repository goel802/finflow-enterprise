# Reporting API Contracts (Phase 11.1 — Design Only)

> **Note**: None of these endpoints are implemented in Phase 11.1.

## Common Query Parameters

- `from`: ISO date string (`YYYY-MM-DD`, optional; defaults per report, bounded max range e.g. 366 days for trend endpoints)
- `to`: ISO date string (`YYYY-MM-DD`, optional; must be `>= from`)
- `currency`: Optional 3-letter ISO-4217 code (when omitted, monetary metrics are returned grouped by `currency`)
- `page` (default `1`), `limit` (default `20`, max `100`) on tabular endpoints

## Standard Response Envelope

```json
{
  "success": true,
  "data": {
    "period": { "from": "2026-01-01", "to": "2026-12-31", "timezone": "UTC" },
    "byCurrency": [
      {
        "currency": "INR",
        "metrics": {
          "totalInvoiceValue": "1250000.0000",
          "confirmedCollections": "950000.0000",
          "outstandingInvoiceBalance": "300000.0000"
        }
      }
    ]
  }
}
```

## Planned Endpoints

| Endpoint | Purpose | Required Permissions | Grouping / Notes |
| --- | --- | --- | --- |
| `GET /api/v1/reports/dashboard` | Executive KPI snapshot | `reports.read` | Counts + currency-grouped KPIs |
| `GET /api/v1/reports/financial/overview` | Combined billing, collection, refund & receivable overview | `reports.read` + `invoices.read` + `payments.read` | By currency |
| `GET /api/v1/reports/financial/invoices` | Invoice status & aging report | `reports.read` + `invoices.read` | Aging buckets (current, 1-30, 31-60, 61-90, 90+ days) |
| `GET /api/v1/reports/financial/payments` | Payment status, refund & reversal breakdown | `reports.read` + `payments.read` | By currency & method |
| `GET /api/v1/reports/financial/collections` | Net confirmed collections timeline | `reports.read` + `payments.read` | `granularity=day\|week\|month` |
| `GET /api/v1/reports/operations/commissions` | Commission lifecycle totals | `reports.read` + `commissions.read` | By status & currency |
| `GET /api/v1/reports/operations/payouts` | Payout totals & success rate | `reports.read` + `payouts.read` | By status & currency |
| `GET /api/v1/reports/operations/partners` | Partner counts & performance leaderboard | `reports.read` + `partners.read` | Paginated (`limit <= 100`), allowlisted `sortBy` |
| `GET /api/v1/reports/trends` | Time-series trends | `reports.read` | `metric`, `granularity=day\|week\|month`, bounded range |

## Error Cases

- `400`: Invalid date range (`to < from`), invalid currency, invalid enum, `limit > 100`, unallowlisted `sortBy`, max range exceeded.
- `401`: Unauthenticated request.
- `403`: Missing `reports.read` or required domain `*.read` permission.
