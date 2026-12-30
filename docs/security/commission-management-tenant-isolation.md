# Commission Management Tenant Isolation

- **Database Layer:** Composite unique keys `@@unique([id, organizationId])` on `CommissionPlan`, `CommissionRule`, `PartnerCommission`, and `Partner` paired with composite foreign keys (`ON DELETE RESTRICT`) prevent cross-tenant linking at the PostgreSQL constraint layer.
- **Application Layer:** Every route executes `authenticate → resolveOrganizationContext → requirePermission`, deriving `organizationId` exclusively from `req.organizationContext` and rejecting `organizationId` in `.strict()` Zod schemas.
- **Verified Cross-Tenant Behavior:** Cross-tenant reads, updates, calculations, approvals, adjustments, history, and activity queries all return `404` (`TenantResourceNotFoundError` / `PARTNER_NOT_FOUND`), preventing tenant resource enumeration.
