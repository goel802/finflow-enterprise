# Role Assignment Lifecycle Rules (Phase 12.8)

- Roles are assigned to `OrganizationMembership` (tenant-scoped), never globally to `User`.
- `PUT /api/v1/users/:userId/roles` uses atomic replacement semantics inside `prisma.$transaction`.
- Target membership must be `ACTIVE` (`422` otherwise).
- Duplicate `roleIds` in a single request are rejected (`400`).
