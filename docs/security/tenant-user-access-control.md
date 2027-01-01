# Tenant User Access Control (Phase 12.1)

1. `requireMatchingOrganizationParam` ensures `:id` route parameters match the validated `X-Organization-Id` context (`403` on mismatch).
2. `MembershipRole`, `InvitationRole`, and `Role` carry explicit `organizationId` scoping so organization-specific roles cannot be assigned across tenants.
3. Inactive or suspended memberships immediately lose access through `prismaPermissionResolver`.
4. Organization settings (Phase 12.2+) must be strictly keyed by `organizationId` (`@unique`) and require `settings.read` / `settings.update`.
