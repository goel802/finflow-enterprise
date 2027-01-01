# RBAC Database Design (Phase 12.5)

The enterprise RBAC database foundation is **already implemented and migrated** in `apps/api/prisma/schema.prisma` (zero duplicate models or unnecessary migrations added).

| Model | Table | Key Constraints & Guarantees |
| --- | --- | --- |
| `Permission` | `permissions` | Global catalogue; `@unique key`, `@@index([module])` |
| `Role` | `roles` | Strictly org-scoped (`organizationId` NOT NULL); `isSystemManaged`; `@@unique([id, organizationId])`, `@@unique([organizationId, name])` |
| `RolePermission` | `role_permissions` | `@@id([roleId, permissionId])`; `onDelete: Cascade` (role), `onDelete: Restrict` (permission) |
| `MembershipRole` | `membership_roles` | `@@id([membershipId, roleId])`; composite FKs enforce same `organizationId` at PostgreSQL level |
| `InvitationRole` | `invitation_roles` | `@@id([invitationId, roleId])`; composite FKs enforce same `organizationId` at PostgreSQL level |
