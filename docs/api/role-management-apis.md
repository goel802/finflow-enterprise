# Role Management APIs (Phase 12.6 — Existing Implementation Verified)

Implemented in `apps/api/src/modules/rbac/` (mounted at `/api/v1/roles`):

| Endpoint | Permission | Status |
| --- | --- | --- |
| `GET /api/v1/roles` | `roles.read` | **VERIFIED** (paginated, search, `permissionCount`, `assignedMembershipsCount`) |
| `POST /api/v1/roles` | `roles.create` | **VERIFIED** (org-scoped, normalized name, unique per org) |
| `GET /api/v1/roles/:id` | `roles.read` | **VERIFIED** (includes permissions array) |
| `PATCH /api/v1/roles/:id` | `roles.update` | **VERIFIED** (protects `isSystemManaged` roles) |
| `DELETE /api/v1/roles/:id` | `roles.delete` | **VERIFIED** (safe delete; blocks system/assigned roles) |
| `PATCH /api/v1/roles/:id/status` | — | **Not implemented** (`Role` model has no `isActive` column; uses `DELETE`) |
