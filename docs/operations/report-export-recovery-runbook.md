# Report Export Recovery Runbook (Phase 11.8)

- Current exports (`POST /api/v1/reports/exports`) execute **synchronously** and stream directly to the HTTP response without writing persistent files or creating background jobs.
- On error (`400`/`403`/`500`), no orphaned files or partial DB records are left behind; clients can safely retry immediately.
- Once **BullMQ** and `ReportExport` DB persistence are introduced, add stuck-job reconciliation and expired-file cleanup procedures here.
