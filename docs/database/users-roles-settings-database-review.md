# Users, Roles & Settings Database Review (Phase 12.13)

- Prisma `7.10.1` (`prisma.config.ts`, `prisma-client` generator, `@prisma/adapter-pg`).
- `25` migrations applied cleanly on both `finflow_enterprise` and `finflow_enterprise_test` (`127.0.0.1:5433`).
- Latest migrations: `20270101053000_add_organization_settings`, `20270101060000_add_audit_logs`.
- Referential safety: `onDelete: Restrict` on `OrganizationMembership`, `MembershipRole`, `AuditLog.organization`; `onDelete: SetNull` on `AuditLog.actorUser`; `onDelete: Cascade` on `OrganizationSettings` (1:1).
