# Refund & Reversal Authorization

| Endpoint | Permission | Default Roles |
| --- | --- | --- |
| `POST /api/v1/payments/:paymentId/refunds` | `payments.refund` | `OWNER`, `FINANCE_MANAGER` |
| `POST /api/v1/payments/:paymentId/allocations/:allocationId/reverse` | `payments.refund` | `OWNER`, `FINANCE_MANAGER` |
| `GET /api/v1/payments/:paymentId/refunds` | `payments.read` | `OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `VIEWER` |
| `GET /api/v1/refunds/:refundId` | `payments.read` | `OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `VIEWER` |

Every query is strictly scoped to `ctx.organizationId`; cross-tenant IDs return `404`.
