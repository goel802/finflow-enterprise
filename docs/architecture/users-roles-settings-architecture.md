# Users, Roles & Settings Architecture (Phase 12.1)

## Existing Verified Baseline (Reuse — Do Not Duplicate)

Inspection of `apps/api/src/modules/` and `apps/api/prisma/schema.prisma` confirmed that **identity, authentication, sessions, invitations, memberships, and RBAC are already implemented**:

- **`auth`** (`apps/api/src/modules/auth/`): Registration, login, rotating opaque refresh tokens with CSRF, logout, `/user`, session list/revoke, forgot/reset/change password, Argon2id, JWT, rate limiting.
- **`organizations`** (`apps/api/src/modules/organizations/`): Org creation/listing/detail/update, member listing/detail/status/removal, member role assignment (`PUT /organizations/:id/members/:membershipId/roles`).
- **`invitations`** (`apps/api/src/modules/invitations/`): Invite creation, list, resend, revoke, and public acceptance (`POST /invitations/accept`).
- **`rbac`** (`apps/api/src/modules/rbac/`): `GET /permissions`, full role CRUD (`/roles`), role permission assignment (`PUT /roles/:id/permissions`), 38 seeded permission keys in `permissions.catalog.ts`.
- **`security-audit.service.ts`**: Structured Pino security audit logging (no DB `AuditLog` table yet).

## Phase 12 Net-New Gap

- **`OrganizationSettings`** model and APIs (`GET / PATCH /api/v1/organizations/:id/settings`) for regional, company profile, financial display, notification, and security preference storage.
- **Persistent `AuditLog`** model (optional) if queryable in-app audit history (`audit_logs.read`) is required beyond Pino logs.
- **Self-service profile update** (`PATCH /api/v1/auth/user`) if users should edit their own `firstName`/`lastName`.
