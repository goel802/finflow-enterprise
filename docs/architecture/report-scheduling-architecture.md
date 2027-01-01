# Report Scheduling Architecture (Phase 11.7 — BLOCKED)

Prerequisite audit verified that `bullmq` is **not installed** in `apps/api/package.json`. No competing in-memory scheduler was introduced. Once `bullmq` and a dedicated Redis queue worker are added, repeatable jobs should resolve UTC-safe previous completed periods (`DAILY`, `WEEKLY`, `MONTHLY`) and reuse `generateReportExport`.
