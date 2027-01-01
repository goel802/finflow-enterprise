# Users, Roles & Settings Data Model (Phase 12.1)

## Existing Verified Models (`apps/api/prisma/schema.prisma`)

- `User` (CUID PK)
- `Organization` (CUID PK, unique `slug`)
- `OrganizationMembership` (unique `[userId, organizationId]`, status lifecycle)
- `Invitation` & `InvitationRole` (hashed tokens, expiry, org-scoped roles)
- `PasswordResetToken` (unique `tokenHash`)
- `Permission` (unique `key`), `Role` (org-scoped), `RolePermission`, `MembershipRole` (org-scoped)

## Proposed New Models (No Migration Yet)

1. **`OrganizationSettings`**: 1:1 with `Organization` (`organizationId @unique`, `onDelete: Cascade`). Stores legal profile, regional defaults (`timezone`, `defaultCurrency`, `dateFormat`, `locale`), financial display preferences, `notificationPreferences`, and basic security preferences.
2. **`AuditLog` (optional)**: Persistent queryable table mirroring `SecurityAuditRecord` if UI-browsable audit logs are required beyond Pino logs.
