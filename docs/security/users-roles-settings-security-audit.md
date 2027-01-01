# Users, Roles & Settings Security Audit (Phase 12.12)

- **Authentication**: JWT + CSRF-protected rotating opaque refresh tokens + Argon2id password hashing verified.
- **Tenant Isolation**: Server-side `resolveOrganizationContext` + `requireMatchingOrganizationParam` + PostgreSQL composite FKs on `MembershipRole` / `InvitationRole` verified across Org A/B.
- **RBAC**: Live `prismaPermissionResolver` denies inactive memberships, inactive organizations, and missing permissions immediately.
- **Audit Protection**: Recursive metadata redaction (`sanitizeAuditMetadata`), append-only API (no `PATCH`/`DELETE`), `onDelete: Restrict` on `organization`.
