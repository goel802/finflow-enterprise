# Chart & Visualization Data APIs (Phase 11.6)

| Endpoint | Required Permissions | Output Shapes |
| --- | --- | --- |
| `GET /api/v1/reports/charts/financial-trends` | `reports.read` + `invoices.read` + `payments.read` | Time-series per currency + optional `comparison` |
| `GET /api/v1/reports/charts/invoices` | `reports.read` + `invoices.read` | Status distribution, paid vs outstanding/overdue, issuance trend |
| `GET /api/v1/reports/charts/payments` | `reports.read` + `payments.read` | Status & method distributions, payment/refund/reversal trends |
| `GET /api/v1/reports/charts/commissions` | `reports.read` + `commissions.read` | Status distribution, partner distribution, earned/paid trends |
| `GET /api/v1/reports/charts/payouts` | `reports.read` + `payouts.read` | Status distribution, partner distribution, completed/pending/failed trends |
| `GET /api/v1/reports/charts/partners` | `reports.read` + `partners.read` | Status distribution, onboarding trends, top partners ranking |
| `GET /api/v1/reports/charts/operations` | `reports.read` + `partners.read` | Onboarding, commission & payout count trends (`processingDurationTrends: null`) |
