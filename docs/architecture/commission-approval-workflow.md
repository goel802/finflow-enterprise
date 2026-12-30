# Commission Approval Workflow

> **Implementation Status:** Implemented in Phase 7.4 (`GET /pending-review`, `GET /:id/review`, `POST /:id/review`, `POST /:id/approve`, `POST /:id/reject`, `POST /:id/hold`, `POST /:id/release-hold`).

## 1. Review & Approval Responsibilities

- **Pending Review Queue (`GET /api/v1/commissions/pending-review`):** Lists commissions in `PENDING_REVIEW` scoped by `organizationId`, with safe partner summary fields (`id`, `partnerCode`, `partnerType`, `firstName`, `lastName`, `businessName` — never banking or encryption fields).
- **Review Details (`GET /api/v1/commissions/:commissionId/review`):** Returns full calculation snapshot, plan/rule summary, computed adjustment balance, and recent `CommissionStatusHistory`.
- **Approval (`POST .../approve`):** Requires `PENDING_REVIEW`, valid non-negative `commissionAmount`, and valid `calculationSnapshot`. Atomically transitions to `APPROVED` via conditional `updateMany` and records `approvedBy`, `approvedAt`, `CommissionStatusHistory`, `CommissionActivity`, and security audit log.
- **Rejection (`POST .../reject`):** Requires mandatory `reason`; transitions `PENDING_REVIEW → REJECTED` and preserves the record (never deletes).
- **Hold & Release (`POST .../hold`, `POST .../release-hold`):** Transitions `PENDING_REVIEW → ON_HOLD` (mandatory `reason`) and `ON_HOLD → PENDING_REVIEW` (never silently approves).

## 2. Maker-Checker Policy

No maker-checker separation rule is established in the current `permissions.catalog.ts` or Customer/Partner modules; therefore, Phase 7.4 does not block the creator from approving. Both `createdBy` and `approvedBy` are persisted on `PartnerCommission` so maker-checker enforcement can be enabled later without schema changes.
