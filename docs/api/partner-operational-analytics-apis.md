# Partner & Operational Analytics APIs (Phase 11.4)

| Endpoint | Required Permissions | Notes |
| --- | --- | --- |
| `GET /api/v1/reports/partners/overview` | `reports.read` + `partners.read` | Partner status & verification counts + period onboarding/creation |
| `GET /api/v1/reports/partners/performance` | `reports.read` + `partners.read` + `commissions.read` + `payouts.read` | Paginated per-partner commission & payout metrics grouped by currency |
| `GET /api/v1/reports/partners/rankings` | `reports.read` + `partners.read` | Allowlisted `metric`; requires `currency` for monetary rankings; `partnerId` tie-breaker |
| `GET /api/v1/reports/partners/commissions` | `reports.read` + `commissions.read` | Reuses Phase 11.3 `getCommissionFinancialReportController` |
| `GET /api/v1/reports/partners/payouts` | `reports.read` + `payouts.read` | Reuses Phase 11.3 `getPayoutFinancialReportController` |
| `GET /api/v1/reports/partners/operations` | `reports.read` + `partners.read` | Onboarding, verification, commission & payout queue counts |
| `GET /api/v1/reports/partners/:partnerId/summary` | `reports.read` + `partners.read` | Single-partner read-only summary (`404` on cross-tenant/missing) |
