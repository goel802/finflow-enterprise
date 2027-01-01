# RBAC Migration Notes (Phase 12.5)

- **Zero new migrations created in Phase 12.5**: All 5 RBAC tables (`permissions`, `roles`, `role_permissions`, `membership_roles`, `invitation_roles`) are already present in the 23 verified migrations on PostgreSQL (`127.0.0.1:5433`).
- `prisma validate` verified cleanly (`exit 0`, Prisma 7.10.1, `@prisma/adapter-pg`).
