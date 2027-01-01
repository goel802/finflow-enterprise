# Organization Settings Access Control (Phase 12.9)

- Requires `authenticate`, `resolveOrganizationContext`, `requireMatchingOrganizationParam` (`403` on cross-tenant `:id`), and `settings.read` / `settings.update`.
- Zod `.strict()` blocks mass assignment (e.g., `organizationId`).
- Updates emit structured `ORGANIZATION_UPDATED` audit events via `defaultSecurityAuditLogger`.
