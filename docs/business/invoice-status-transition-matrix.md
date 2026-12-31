# Invoice Status Transition Matrix

| From Status | Allowed To Status | Trigger / Endpoint | Notes |
| --- | --- | --- | --- |
| `DRAFT` | `PENDING_APPROVAL` | `POST /api/v1/invoices/:id/submit` | Validates items, customer & financial totals |
| `PENDING_APPROVAL` | `APPROVED` | `POST /api/v1/invoices/:id/approve` | Creates `InvoiceApproval (APPROVED)` |
| `PENDING_APPROVAL` | `REJECTED` | `POST /api/v1/invoices/:id/reject` | Mandatory `reason`, creates `InvoiceApproval (REJECTED)` |
| `REJECTED` | `PENDING_APPROVAL` | `POST /api/v1/invoices/:id/resubmit` | Preserves prior rejection history |
| `APPROVED` | `ISSUED` | `POST /api/v1/invoices/:id/issue` | Assigns `invoiceNumber` atomically |

- Direct `DRAFT` → `ISSUED` is blocked.
- `OVERDUE` is derived at read/query time (`status IN ('ISSUED', 'PARTIALLY_PAID') AND dueDate < now AND balanceDue > 0`).
