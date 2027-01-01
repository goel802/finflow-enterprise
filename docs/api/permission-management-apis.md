# Permission Management APIs (Phase 12.7)

Existing implemented endpoints in `apps/api/src/modules/rbac/rbac.routes.ts`:

| Endpoint | Middleware | Status |
| --- | --- | --- |
| `GET /api/v1/permissions` | `authenticate`, `resolveOrganizationContext` | **VERIFIED** (global read-only catalogue ordered by module/key) |
| `PUT /api/v1/roles/:id/permissions` | `authenticate`, `resolveOrganizationContext`, `requirePermission("roles.update")` | **VERIFIED** (transactional replacement; protects system roles) |
| `GET /api/v1/roles/:id` | `requirePermission("roles.read")` | **VERIFIED** (returns full assigned `permissions` array) |

`GET /api/v1/permissions/:permissionId` and standalone `GET /api/v1/roles/:roleId/permissions` are not separately mounted (covered by `GET /permissions` and `GET /roles/:id`).
