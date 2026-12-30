# Partner Management Security Review

## 1. Executive Summary

A comprehensive security review of `apps/api/src/modules/partners/` and `apps/api/src/infrastructure/crypto/bank-encryption.service.ts` identified **0 Critical**, **0 High**, **3 Medium**, and **3 Low** findings. All core multi-tenancy, RBAC, Zod input validation, and AES-256-GCM banking encryption controls are implemented and verified by `42` automated Partner tests (`0` failed, `0` skipped).

---

## 2. Control Verification Summary

| Control Area | Status | Evidence |
| --- | --- | --- |
| Authentication | Implemented | `authenticate` on all 38 Partner routes in `partners.routes.ts` |
| RBAC Authorization | Implemented | `requirePermission("partners.read" \| "create" \| "update" \| "delete" \| "verify" \| "audit_logs.read")` |
| Tenant Isolation | Implemented | `createTenantScope(ctx)`, composite FKs `(partnerId, organizationId)`, uniform `404` |
| Input Security | Implemented | Zod `.strict()` schemas, IFSC & account number regex, allowlisted `sortBy`, no raw SQL interpolation |
| Banking Encryption | Implemented | AES-256-GCM (`bank-encryption.service.ts`), random 96-bit IV, AAD `orgId:partnerId`, `v1` versioned format |
| KYC & Document Access | Implemented (Metadata) | `storageKey` excluded from all responses; `501` on `/download-url` until private object storage is configured |
| Audit & Activity Separation | Implemented | `PartnerActivity` (DB, allowlist-sanitized) separated from `PinoSecurityAuditLogger`; `/audit-logs` returns `501` |

---

## 3. Security Findings by Severity

### Critical
- None identified.

### High
- None identified.

### Medium

1. **M-1: Private Object Storage Not Configured for KYC Documents**
   - *Evidence*: `partner-kyc.service.ts` (`requestPartnerDocumentDownloadUrl` throws `StorageNotConfiguredError` `501`).
   - *Impact*: Document metadata and review workflows work, but actual file uploads/downloads cannot run until S3/GCS/R2 signed-URL storage is provisioned.

2. **M-2: Single-Default / Single-Primary Uniqueness Enforced via Service Advisory Locks Only**
   - *Evidence*: `partner-subresources.service.ts` and `partner-bank.service.ts` use `pg_advisory_xact_lock` + `updateMany` rather than DB partial unique indexes.
   - *Impact*: Out-of-band direct SQL writes bypassing the service layer could insert multiple default/primary rows.

3. **M-3: Persistent Security `AuditLog` Table & ESLint Binary Not Configured**
   - *Evidence*: `partner-activities.service.ts` (`listPartnerAuditLogs` throws `AuditLogStorageNotConfiguredError` `501`); `apps/api/node_modules/.bin/eslint.cmd` is absent.
   - *Impact*: Security audit events are emitted to Pino stdout rather than a queryable DB table, and ESLint rules are not enforced in CI.

### Low

1. **L-1: External Penny-Drop Bank Verification Not Connected**
   - *Evidence*: `partner-bank.service.ts` (`verifyPartnerBankAccount` records `reviewMode: "INTERNAL_REVIEW"`).
   - *Impact*: Bank account verification relies on authorized internal reviewers (`partners.verify`) until a banking verification provider is integrated.

2. **L-2: `taxId` and `registrationNumber` Omitted From Read Responses**
   - *Evidence*: `partners.service.ts` (`listPartners`, `getPartnerById`).
   - *Impact*: Safe default-deny; future roles requiring `taxId` visibility will need an explicit permission.

3. **L-3: Duplicate Schema Definitions in `partner.validation.ts` vs `partners.schemas.ts`**
   - *Evidence*: `partner.validation.ts` (Phase 6.1) and `partners.schemas.ts` (Phase 6.2+).
   - *Impact*: Minor maintenance overhead; API routes use `partners.schemas.ts` exclusively.
