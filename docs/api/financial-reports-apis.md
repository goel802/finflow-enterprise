# Financial Reports APIs (Phase 11.3)

All endpoints are read-only, tenant-scoped, currency-grouped, and require `reports.read` plus the matching domain read permission.

| Endpoint | Required Permissions | Primary Date Field |
| --- | --- | --- |
| `GET /api/v1/reports/financial/invoices` | `reports.read` + `invoices.read` | `issueDate` (aging: live `dueDate`) |
| `GET /api/v1/reports/financial/payments` | `reports.read` + `payments.read` | `paymentDate` (refunds: `completedAt`) |
| `GET /api/v1/reports/financial/collections` | `reports.read` + `payments.read` | `receivedAt` (refunds: `completedAt`, reversals: `reversedAt`) |
| `GET /api/v1/reports/financial/commissions` | `reports.read` + `commissions.read` | `earnedAt` |
| `GET /api/v1/reports/financial/payouts` | `reports.read` + `payouts.read` | `completedAt` (completed) / `createdAt` (other statuses) |

`GET /api/v1/reports/financial/overview` is intentionally deferred because `GET /api/v1/reports/dashboard` (Phase 11.2) already delivers consolidated cross-domain KPIs.
