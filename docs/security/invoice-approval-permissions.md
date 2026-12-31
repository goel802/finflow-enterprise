# Invoice Approval Permissions

| Endpoint | Permission | Default Roles |
| --- | --- | --- |
| `POST /api/v1/invoices/:id/submit` | `invoices.update` | `OWNER`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE` |
| `POST /api/v1/invoices/:id/resubmit` | `invoices.update` | `OWNER`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE` |
| `GET /api/v1/invoices/approval-queue` | `invoices.issue` | `OWNER`, `FINANCE_MANAGER` |
| `POST /api/v1/invoices/:id/approve` | `invoices.issue` | `OWNER`, `FINANCE_MANAGER` |
| `POST /api/v1/invoices/:id/reject` | `invoices.issue` | `OWNER`, `FINANCE_MANAGER` |
| `POST /api/v1/invoices/:id/issue` | `invoices.issue` | `OWNER`, `FINANCE_MANAGER` |

Every endpoint enforces `authenticate`, `resolveOrganizationContext`, and `requirePermission(...)`, deriving `userId` and `organizationId` exclusively from the authenticated context.
