# Report Export Access Control (Phase 11.7)

- Route requires `authenticate`, `resolveOrganizationContext`, and `requireAllPermissions(["reports.read", "reports.export"])`.
- Service additionally enforces domain-specific read permissions via `prismaPermissionResolver` (`403` if missing).
- Tenant isolation enforced server-side from `ctx.organizationId`.
- Security headers: `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Disposition: attachment`.
- CSV cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` to prevent formula injection.
