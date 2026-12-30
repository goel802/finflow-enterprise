# Partner Status Lifecycle

## 1. Operational Status vs. Verification Status

Partner operational status (`PartnerStatus`: `DRAFT`, `PENDING`, `ACTIVE`, `INACTIVE`, `SUSPENDED`, `ARCHIVED`) is decoupled from compliance verification (`PartnerVerificationState`: `PENDING`, `IN_REVIEW`, `VERIFIED`, `REJECTED`, `RESUBMISSION_REQUIRED`).

## 2. Allowed Transitions (`PATCH /api/v1/partners/:partnerId/status`)

| Current Status | Allowed Next Statuses | Additional Guard |
| --- | --- | --- |
| `DRAFT` | `ACTIVE`, `INACTIVE`, `SUSPENDED` | `ACTIVE` requires `verificationStatus === "VERIFIED"` |
| `PENDING` | `ACTIVE`, `INACTIVE`, `SUSPENDED` | `ACTIVE` requires `verificationStatus === "VERIFIED"` |
| `ACTIVE` | `INACTIVE`, `SUSPENDED` | — |
| `INACTIVE` | `ACTIVE`, `SUSPENDED` | `ACTIVE` requires `verificationStatus === "VERIFIED"` |
| `SUSPENDED` | `ACTIVE`, `INACTIVE` | `ACTIVE` requires `verificationStatus === "VERIFIED"` |
| `ARCHIVED` | None (via `/status`) | Requires explicit restoration workflow |

- Repeated identical status updates are idempotent and do not emit duplicate `PARTNER_STATUS_CHANGED` activities.
- Concurrent status updates acquire `pg_advisory_xact_lock(hashtext('partner_status:' || partnerId))` inside `prisma.$transaction`.

## 3. Soft Archival (`DELETE /api/v1/partners/:partnerId`)

- Sets `status = "ARCHIVED"`, `deletedAt = <timestamp>`, and `updatedBy = ctx.userId`.
- Never physically deletes `Partner`, `PartnerAddress`, `PartnerContact`, `PartnerDocument`, `PartnerBankAccount`, `PartnerVerification`, `PartnerActivity`, or financial history (`Commission`, `Payout`, `Invoice`, `Payment`).
