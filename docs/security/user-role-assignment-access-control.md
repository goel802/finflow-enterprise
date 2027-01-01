# User Role Assignment Access Control (Phase 12.8)

- Protected by `authenticate`, `resolveOrganizationContext`, and `requirePermission("roles.assign")` (or `users.read` for listing).
- Cross-tenant role IDs are rejected both at service validation (`400`) and PostgreSQL composite FK level on `MembershipRole`.
- Last active `OWNER` cannot be stripped via `PUT` or `DELETE` (`409 LAST_OWNER_PROTECTION`).
- Audit events emitted: `MEMBER_ROLE_ASSIGNED`, `MEMBER_ROLE_REMOVED`.
