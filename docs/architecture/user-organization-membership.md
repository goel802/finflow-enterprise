# User–Organization Membership Design (Phase 12.2)

Implemented in `apps/api/prisma/schema.prisma` as `OrganizationMembership` (`organization_memberships`):

- **Multi-org support**: Users may belong to multiple organizations with distinct roles per tenant.
- **Fields**: `id` (CUID), `userId`, `organizationId`, `status` (`MembershipStatus`: `ACTIVE | INVITED | SUSPENDED | REMOVED`, default `ACTIVE`), `joinedAt`, `createdAt`, `updatedAt`.
- **Constraints**:
  - `@@unique([id, organizationId])` (composite FK anchor for `MembershipRole`)
  - `@@unique([userId, organizationId])` (prevents duplicate membership)
  - `onDelete: Restrict` on both `user` and `organization` relations.
- **Indexes**: `@@index([organizationId, status])`, `@@index([userId, status])`.
