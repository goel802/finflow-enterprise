# System & Organization Role Boundaries (Phase 12.5)

- Every `Role` belongs strictly to one `Organization` (`organizationId` NOT NULL).
- Default roles provisioned per organization (`OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `SALES_MANAGER`, `VIEWER`) are flagged `isSystemManaged = true`.
- Custom roles created per organization have `isSystemManaged = false` and cannot be assigned outside their owning organization (enforced by PostgreSQL composite foreign keys).
- No platform-wide `SUPER_ADMIN` role is granted to ordinary organization users.
