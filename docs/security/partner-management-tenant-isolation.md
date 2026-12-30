# Partner Management Tenant Isolation & Security Evidence

## 1. Tenant Isolation Controls

- Every Partner route enforces `authenticate` -> `resolveOrganizationContext` -> `requirePermission(...)`.
- `organizationId` is derived exclusively from `OrganizationContext` (`createTenantScope(ctx)`).
- Composite unique key `partners(id, organizationId)` and composite foreign keys on all 6 child tables prevent cross-organization child rows at the PostgreSQL layer.
- Cross-organization reads, mutations, and mixed-ID requests (e.g., Partner A1 with Partner B1's address/contact/document/bankAccount/activity ID) all return `404 Not Found`.

## 2. RBAC Verification Matrix

| Role | `partners.read` | `partners.create` | `partners.update` | `partners.delete` | `partners.verify` | `audit_logs.read` |
| --- | --- | --- | --- | --- | --- | --- |
| `OWNER` | Allow | Allow | Allow | Allow | Allow | Allow |
| `ADMIN` | Allow | Allow | Allow | Deny (`403`) | Allow | Allow |
| `FINANCE_MANAGER` | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) | Allow | Allow |
| `FINANCE_EXECUTIVE` | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) |
| `SALES_MANAGER` | Allow | Allow | Allow | Deny (`403`) | Allow | Deny (`403`) |
| `VIEWER` | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) |

## 3. Banking & Concurrency Evidence

- **Encryption**: AES-256-GCM with per-encryption random 96-bit IV, `v1:<iv>:<tag>:<ciphertext>` format, AAD bound to `organizationId:partnerId`, and fail-closed `503` when `BANK_ACCOUNT_ENCRYPTION_KEY` is absent.
- **Concurrency**: PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) serialize `PTR-XXXXXX` code allocation, default address switching, primary contact switching, primary bank account switching, status transitions, document reviews, and partner verification reviews.
