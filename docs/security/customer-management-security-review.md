# Customer Management Security Review

## 1. Executive Summary

A security review of `apps/api/src/modules/customers/` and its supporting middleware (`authenticate.ts`, `organization-context.ts`, `authorize.ts`, `tenant-scope.ts`) found **0 Critical** and **0 High** severity vulnerabilities. Three **Medium** and three **Low** findings are documented below with concrete recommendations.

---

## 2. Control Verification Summary

| Domain | Control | Status | Evidence |
| --- | --- | --- | --- |
| Authentication | JWT bearer verification on all 16 routes | Implemented | `authenticate` middleware in `customers.routes.ts` |
| Authorization | Granular RBAC (`customers.read`, `create`, `update`, `delete`) | Implemented | `requirePermission(...)` in `customers.routes.ts` |
| Tenant Isolation | Header-derived `OrganizationContext` + `createTenantScope` + composite FKs | Implemented | `organization-context.ts`, `tenant-scope.ts`, `schema.prisma` |
| Input Security | Zod `.strict()` schemas, parameterized Prisma queries | Implemented | `customers.schemas.ts`, no raw SQL string interpolation |
| Data Protection | `taxId`, `deletedAt`, `passwordHash`, `metadata` excluded from responses & logs | Implemented | Explicit Prisma `select` in all services |
| Audit Separation | `CustomerActivity` (DB) separated from `PinoSecurityAuditLogger` | Implemented | `customer-activities.service.ts`, `security-audit.service.ts` |

---

## 3. Findings by Severity

### Critical
- None identified.

### High
- None identified.

### Medium

1. **M-1: Default Address & Primary Contact Uniqueness Enforced in Service Layer Only**
   - *Observation*: `CustomerAddress.isDefault` (one per `customerId, addressType`) and `CustomerContact.isPrimary` (one per `customerId`) are enforced via PostgreSQL advisory locks + `updateMany` inside `customer-subresources.service.ts`, rather than database partial unique indexes.
   - *Risk*: Out-of-band scripts or future services bypassing `customer-subresources.service.ts` could insert multiple default/primary rows.
   - *Remediation*: Add PostgreSQL partial unique indexes (`WHERE "isDefault" = true` and `WHERE "isPrimary" = true`) in a future migration when Prisma partial-index management is standardized.

2. **M-2: Hard Delete on Unreferenced Addresses & Contacts**
   - *Observation*: `deleteCustomerAddress` and `deleteCustomerContact` physically delete the row (`tx.customerAddress.delete`, `tx.customerContact.delete`), relying on `ON DELETE RESTRICT` (`P2003`) to block deletion once financial tables reference them.
   - *Risk*: If a future financial module stores an address/contact ID without a foreign key constraint, deletion would succeed.
   - *Remediation*: Ensure all future financial models (`Invoice`, `Payment`) either snapshot address/contact text or define explicit composite foreign keys with `ON DELETE RESTRICT`.

3. **M-3: ESLint Not Installed in API Workspace**
   - *Observation*: `pnpm lint` in `apps/api` references `eslint src`, but `apps/api/node_modules/.bin/eslint.cmd` is not present.
   - *Risk*: Security-relevant lint rules (e.g., `no-explicit-any`, unsafe patterns) are not enforced automatically.
   - *Remediation*: Install `eslint` and `@typescript-eslint/*` in `apps/api` devDependencies.

### Low

1. **L-1: `taxId` Omitted Without Role-Based Reveal Policy**
   - *Observation*: `taxId` can be stored on create/update but is omitted from all read responses (`listCustomers`, `getCustomerById`) because no dedicated `customers.tax_id.read` permission exists.
   - *Remediation*: Add an explicit permission in `permissions.catalog.ts` if authorized finance roles require masked/unmasked `taxId` retrieval.

2. **L-2: Duplicate Validation Schema Module (`customer.validation.ts` vs `customers.schemas.ts`)**
   - *Observation*: `customer.validation.ts` (Phase 5.1) and `customers.schemas.ts` (Phase 5.2+) both define customer profile Zod schemas.
   - *Remediation*: Consolidate `customer.validation.ts` into `customers.schemas.ts` in a cleanup pass.

3. **L-3: `P2002` Detection in `customers.service.ts`**
   - *Observation*: `isCustomerCodeUniqueViolation` checks `meta.target` array or defaults to `true` on `P2002`.
   - *Remediation*: Safe today because `(organizationId, customerCode)` is the only unique constraint on `customers` other than `id`, but keep explicit if new unique constraints are added.
