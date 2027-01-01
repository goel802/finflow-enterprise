# Role Lifecycle Rules (Phase 12.6)

- Roles are created strictly inside the caller's active organization (`isSystemManaged = false`).
- Duplicate role names within the same organization return `409 Conflict` (`P2002`).
- Default roles (`OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `SALES_MANAGER`, `VIEWER`) have `isSystemManaged = true` and are protected from tampering.
- Roles use safe deletion (`DELETE /api/v1/roles/:id`) rather than an `isActive` status toggle.
