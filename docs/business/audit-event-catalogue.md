# Audit Event Catalogue (Phase 12.11)

Authoritative event names in `apps/api/src/modules/auth/security-audit.service.ts` cover:
- Auth/Security (`REGISTER_*`, `LOGIN_*`, `LOGOUT`, `PASSWORD_*`, `SESSION_REVOKED`, `REFRESH_TOKEN_REUSE_DETECTED`)
- Org/RBAC/Users (`ORGANIZATION_*`, `MEMBER_*`, `OWNER_*`, `ROLE_*`, `INVITATION_*`, `PERMISSION_DENIED`)
- Financial Domains (`CUSTOMER_*`, `PARTNER_*`, `COMMISSION_*`, `PAYOUT_*`, `INVOICE_*`, `PAYMENT_*`)

Persistent `audit_logs` records can now be queried via `GET /api/v1/audit-logs`.
