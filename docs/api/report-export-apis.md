# Report Export APIs (Phase 11.7)

## Implemented

`POST /api/v1/reports/exports`

- Requires `reports.read`, `reports.export`, and matching domain read permissions (`invoices.read`, `payments.read`, `commissions.read`, `payouts.read`, `partners.read`).
- Supported `reportType`: `DASHBOARD`, `INVOICE_FINANCIAL`, `PAYMENT_FINANCIAL`, `COLLECTIONS`, `COMMISSION_FINANCIAL`, `PAYOUT_FINANCIAL`, `PARTNER_PERFORMANCE`, `PARTNER_OPERATIONS`.
- Supported `format`: `CSV`, `PDF` (streams synchronously with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `X-Report-Checksum`).
- Row cap: `100` rows per tabular export (aligned with existing reporting pagination cap).

## Blocked / Deferred

- **`XLSX` format**: Blocked until `exceljs` or `xlsx` is approved and installed.
- **Async job endpoints (`GET /exports`, `GET /exports/:id`, `GET /exports/:id/download`)**: Blocked until `bullmq` and `ReportExport` persistence are approved and added.
