# Commission Approval & Adjustment Security

- **RBAC Mapping (using existing `permissions.catalog.ts`):**
  - `GET /pending-review`, `GET /:id/review`, `GET /:id/adjustments`, `GET /:id/adjustments/:adjustmentId` → `commissions.read`
  - `POST /:id/review`, `POST /:id/approve`, `POST /:id/reject`, `POST .../adjustments/:adjustmentId/approve`, `POST .../adjustments/:adjustmentId/reject` → `commissions.approve`
  - `POST /:id/hold`, `POST /:id/release-hold`, `POST /:id/adjustments` → `commissions.update`
- **Tenant Isolation:** Every query and conditional update scopes by `organizationId` from trusted `OrganizationContext`; cross-tenant IDs return `404`.
- **Sensitive Data Exclusion:** Review details expose only `id`, `partnerCode`, `partnerType`, `firstName`, `lastName`, and `businessName` for partners — never `taxId`, `PartnerBankAccount`, or encrypted payloads.
- **Audit Separation:** `CommissionStatusHistory` records state transitions, `CommissionActivity` records business events, and `defaultSecurityAuditLogger` records security audit events separately.
