# Partner Activity and Audit History Architecture

## 1. PartnerActivity vs. Security Audit Logs

- **`PartnerActivity` (`partner_activities` table)**: Records business-level partner lifecycle events (profile, address, contact, KYC/verification, and bank account actions) atomically inside `prisma.$transaction`.
- **`SecurityAuditLogger` (`PinoSecurityAuditLogger`)**: Emits security/governance events (`PERMISSION_DENIED`, `PARTNER_CREATED`, `PARTNER_VERIFICATION_APPROVED`, etc.) to the structured Pino audit stream. There is currently **no** persistent `AuditLog` database table in `schema.prisma`.
- Because no persistent `AuditLog` table exists, `GET /api/v1/partners/:partnerId/audit-logs` enforces `audit_logs.read` and tenant ownership (`404` on cross-tenant partner), then returns `501 Not Implemented` without duplicating `PartnerActivity` into `AuditLog`.

## 2. Metadata Sanitization Policy

- All `PartnerActivity.metadata` returned by `GET /activities` and `GET /activities/:activityId` passes through `sanitizePartnerActivityMetadata`, which enforces an explicit key allowlist (`partnerCode`, `partnerType`, `changedFields`, `previousStatus`, `nextStatus`, `recordId`, `addressType`, `documentId`, `documentType`, `bankAccountId`, `accountType`, etc.).
- Sensitive keys (`accountNumber`, `accountNumberEncrypted`, `storageKey`, `taxId`, `passwordHash`, `token`, `downloadUrl`) are stripped even if present in historical JSON rows.
- `actor` exposes only `{ id, firstName, lastName }`.
