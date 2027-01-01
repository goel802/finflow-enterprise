# Audit Logging Architecture (Phase 12.11)

- **Persistent Store**: New `AuditLog` (`audit_logs`) Prisma model (append-only, org-scoped, `onDelete: Restrict` on `organization`, `onDelete: SetNull` on `actorUser`).
- **Central Service**: `apps/api/src/modules/audit/audit.service.ts` (`recordAuditEvent(input, tx?)` supports optional transactional commits, `sanitizeAuditMetadata`, `listAuditLogs`, `getAuditLogById`).
- **Existing Stream**: Structured Pino logger (`defaultSecurityAuditLogger`) remains active for real-time stdout security events.
- **Domain Activities**: Existing domain-specific activity tables (`InvoiceActivity`, `PaymentActivity`, `CommissionActivity`, `PayoutActivity`, `PartnerActivity`, `CustomerActivity`) remain authoritative for financial state history.
