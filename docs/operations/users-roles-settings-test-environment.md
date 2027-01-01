# Users, Roles & Settings Test Environment (Phase 12.12)

- Database: PostgreSQL 17 (`127.0.0.1:5433`, `finflow_enterprise_test`)
- Migrations: `25` migrations applied (`20270101053000_add_organization_settings`, `20270101060000_add_audit_logs`)
- Runner: `.\node_modules\.bin\tsx.cmd --test --test-concurrency=1`
- Env guard: `apps/api/src/test/test-env.ts` enforces `NODE_ENV=test` and `_test` database suffix.
