# Role Management Access Control (Phase 12.6)

- All `/api/v1/roles/*` routes require `authenticate`, `resolveOrganizationContext`, and explicit `roles.*` permissions.
- Every query applies `createTenantScope(ctx)` so roles are strictly isolated per organization.
- System-managed roles (`isSystemManaged = true`) are protected against modification/deletion.
