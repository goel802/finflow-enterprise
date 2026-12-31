# Dashboard KPI API (Phase 11.2)

## Endpoint

`GET /api/v1/reports/dashboard`

### Authentication & Authorization

- Requires valid JWT (`authenticate`) and active organization context (`resolveOrganizationContext`).
- Requires `reports.read`.
- **Defense-in-depth section gating**: Each section is queried and returned only when the actor also holds the corresponding domain read permission (`invoices.read`, `payments.read`, `commissions.read`, `payouts.read`, `partners.read`).

### Query Parameters

| Parameter | Type | Default | Rules |
| --- | --- | --- | --- |
| `from` | `YYYY-MM-DD` | 365 days before today (UTC) | Valid calendar date |
| `to` | `YYYY-MM-DD` | Today (UTC) | Must be `>= from`; max span 3660 days |
| `currency` | ISO-4217 (3 letters) | *(all currencies, grouped)* | Uppercased automatically |
| `timezone` | String (max 64) | `UTC` | Included in response metadata |

Unknown parameters (including `organizationId`) are rejected with `400` via Zod `.strict()`.

### Response Structure

Monetary values are grouped strictly by `currency` inside `byCurrency` arrays and serialized as fixed 4-decimal strings (`"0.0000"`).
