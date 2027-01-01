# Users, Roles & Settings Defect Register (Phase 12.12)

| ID | Severity | Description | Status |
| --- | --- | --- | --- |
| URS-001 | **P2** | Pre-existing `rbac.integration.test.ts` expectations fail (`503 !== 500`, `400 !== 201`) | Open (reported Phase 12.6) |
| URS-002 | **P2** | No OpenAPI/Swagger specification in repository | Open |
| URS-003 | **P2** | Email delivery provider not configured (password-reset emails & email invitations) | Open (Blocked) |
| URS-004 | **P2** | `POST /api/v1/auth/logout-all` has no dedicated HTTP integration test yet (compiled cleanly via `tsc`) | Open |
| URS-005 | **P3** | `eslint` not installed in `apps/api/devDependencies` | Open |
| URS-006 | **P3** | Legacy modules emit Pino audit logs; not yet wired to persistent `recordAuditEvent` | Open |
