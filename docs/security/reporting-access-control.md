# Reporting Access Control & Security Design (Phase 11.1)

## Existing RBAC Alignment

Verified from `apps/api/src/modules/rbac/permissions.catalog.ts`:

| Existing Permission | Roles Granted by Default | Reporting Usage |
| --- | --- | --- |
| `reports.read` | `OWNER`, `ADMIN`, `FINANCE_MANAGER`, `FINANCE_EXECUTIVE`, `SALES_MANAGER`, `VIEWER` | Required for all read-only reporting endpoints |
| `reports.export` | `OWNER`, `ADMIN`, `FINANCE_MANAGER` | Required for Phase 11.7 CSV/PDF/XLSX exports (must also satisfy underlying report read permission) |

**Domain-level defense in depth**: Sensitive financial reports should additionally verify the corresponding domain read permission (`invoices.read`, `payments.read`, `commissions.read`, `payouts.read`, `partners.read`) where a role should not see a specific domain's totals (e.g., `SALES_MANAGER` does not hold `payments.read` or `payouts.read`).

## Optional Future Granular Split (Not Yet Seeded)

If finer-grained report gating is required in a later phase, add and seed:
`reports.dashboard.view`, `reports.financial.view`, `reports.invoices.view`, `reports.payments.view`, `reports.commissions.view`, `reports.payouts.view`, `reports.partners.view`.

## Tenant Isolation & Security Rules

1. Every query strictly filters by `ctx.organizationId` derived from `resolveOrganizationContext`.
2. Zero cross-tenant aggregations or client-supplied `organizationId` parameters.
3. Zod `.strict()` schemas validate `from`, `to`, `currency`, `granularity`, `page`, `limit` (`<= 100`), and allowlisted `sortBy`.
4. Exports must enforce the exact same permission and tenant filters as their underlying report endpoint.
