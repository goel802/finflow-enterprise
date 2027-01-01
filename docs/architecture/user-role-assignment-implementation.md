# User Role Assignment Implementation (Phase 12.8)

- Service functions added to `apps/api/src/modules/users/users.service.ts`: `listUserRolesInOrganization`, `replaceUserRolesInOrganization`, `revokeUserRoleInOrganization`.
- Uses existing `OrganizationMembership`, `MembershipRole`, and `Role` models (zero migrations).
- Live PostgreSQL evaluation via `prismaPermissionResolver` ensures role changes take effect immediately with zero stale cache risk.
