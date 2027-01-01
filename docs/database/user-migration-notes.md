# User Migration Notes (Phase 12.2)

- **Zero new migrations created in Phase 12.2**: Existing `User`, `Organization`, `OrganizationMembership`, `AuthSession`, `PasswordResetToken`, `Invitation`, `Role`, `Permission`, `RolePermission`, and `MembershipRole` tables are already present and applied across the 23 verified migrations on PostgreSQL (`127.0.0.1:5433`).
- Avoided speculative columns (`phoneNumber`, `lastLoginAt`, `deletedAt`) to keep the schema minimal and strictly aligned with active auth/user services.
- Verified with `prisma validate` (`exit 0`).
