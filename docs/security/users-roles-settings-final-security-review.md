# Users, Roles & Settings Final Security Review (Phase 12.13)

- **Authentication**: Argon2id (`memoryCost: 19456`), JWT access tokens, rotating opaque refresh tokens with `tokenFamilyId` reuse detection, CSRF-protected `/refresh` & `/logout`, `POST /auth/logout-all`.
- **RBAC & Deny-by-Default**: Live PostgreSQL `prismaPermissionResolver` rejects inactive memberships/orgs and missing permissions immediately.
- **Tenant Isolation**: Server-side `resolveOrganizationContext`, `requireMatchingOrganizationParam`, and PostgreSQL composite FKs on `MembershipRole` / `InvitationRole`.
- **Audit Integrity**: Recursive metadata redaction (`sanitizeAuditMetadata`), append-only API (no `PATCH`/`DELETE`), `onDelete: Restrict` on `organization`.
- **Open P2/P3**: No P0/P1 open. Stateless access tokens remain valid until short expiry (permission-guarded routes still verify active membership live).
