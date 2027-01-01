# User Lifecycle Rules (Phase 12.1)

Grounded in existing `User`, `OrganizationMembership`, `Invitation`, and `auth` flows:

1. **Invitation (`Invitation` -> `OrganizationMembership`)**: Admin invites by email with assigned `InvitationRole` records (`users.invite`). Tokens are hashed and expire; acceptance creates or links `OrganizationMembership` atomically.
2. **Active Member**: Holds `ACTIVE` membership and assigned `MembershipRole` entries within the active organization.
3. **Suspension / Deactivation**: Soft lifecycle update via `PATCH /api/v1/organizations/:id/members/:membershipId` (`users.update`). Authoritative `prismaPermissionResolver` immediately denies requests when `membership.status !== "ACTIVE"` or `organization.status !== "ACTIVE"`.
4. **Removal**: Handled via `DELETE /api/v1/organizations/:id/members/:membershipId` without destroying historical financial records (`onDelete: SetNull` / `Restrict` preserved).
5. **Owner Protection**: Last-owner / owner-role mutation protection events (`OWNER_PROTECTION_BLOCKED`, `OWNER_ROLE_CHANGE_BLOCKED`) are already defined in `security-audit.service.ts`.
6. **Password & Session Lifecycle**: Password reset uses hashed `PasswordResetToken`; active sessions can be listed and revoked via `GET /auth/sessions` and `DELETE /auth/sessions/:id`.
