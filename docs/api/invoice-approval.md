# Invoice Approval & Lifecycle APIs

- `POST /api/v1/invoices/:invoiceId/submit` (`invoices.update`)
- `GET /api/v1/invoices/approval-queue` (`invoices.issue`)
- `POST /api/v1/invoices/:invoiceId/approve` (`invoices.issue`)
- `POST /api/v1/invoices/:invoiceId/reject` (`invoices.issue`) — body: `{ "reason": "...", "comments"?: "...", "version"?: number }`
- `POST /api/v1/invoices/:invoiceId/resubmit` (`invoices.update`)

All transition endpoints accept optional `{ "version": number, "comments"?: string }` and return `200 OK` with the updated invoice, or `409 Conflict` on invalid status transitions or stale `version`.
