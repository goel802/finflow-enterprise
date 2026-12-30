# Partner Management Architecture

## 1. Overview

The Partner Management module (`apps/api/src/modules/partners/`) models channel, affiliate, and referral partners for FinFlow Enterprise, supporting `INDIVIDUAL` and `BUSINESS` onboarding, multi-address and multi-contact profiles, KYC/KYB document metadata, encrypted bank account references, immutable verification history, and business activity timelines.

## 2. Partner Lifecycle vs. Verification Lifecycle

Partner operational status (`PartnerStatus`) and compliance verification state (`PartnerVerificationState`) are intentionally decoupled:

```mermaid
stateDiagram-v2
    [*] --> DRAFT: PARTNER_CREATED
    DRAFT --> ACTIVE: PARTNER_ACTIVATED (when VERIFIED)
    ACTIVE --> INACTIVE: Deactivated
    INACTIVE --> ACTIVE: Reactivated
    ACTIVE --> SUSPENDED: PARTNER_SUSPENDED
    SUSPENDED --> ACTIVE: PARTNER_ACTIVATED
    DRAFT --> ARCHIVED: PARTNER_ARCHIVED
    ACTIVE --> ARCHIVED: PARTNER_ARCHIVED
    INACTIVE --> ARCHIVED: PARTNER_ARCHIVED
    SUSPENDED --> ARCHIVED: PARTNER_ARCHIVED
```

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> IN_REVIEW: PARTNER_SUBMITTED
    IN_REVIEW --> VERIFIED: PARTNER_VERIFIED
    IN_REVIEW --> REJECTED: PARTNER_REJECTED
    IN_REVIEW --> RESUBMISSION_REQUIRED: Resubmission requested
    RESUBMISSION_REQUIRED --> IN_REVIEW: Resubmitted
```

- A partner is eligible for commission payouts (`isPartnerEligibleForPayouts`) **only** when `status === "ACTIVE"`, `verificationStatus === "VERIFIED"`, and `deletedAt === null`.

## 3. Banking Data Protection & Unresolved Dependency

- `PartnerBankAccount` stores **only** `accountNumberEncrypted` (`TEXT`) and `accountNumberLast4` (`VARCHAR(4)`). Plain-text account numbers, CVVs, PINs, and banking passwords are never stored.
- **Unresolved Dependency**: `apps/api/src/config/env.ts` does not currently define a `BANK_ACCOUNT_ENCRYPTION_KEY` or KMS provider, and no dedicated encryption service exists yet. Before Phase 6 APIs accept real bank account numbers, an AES-256-GCM / KMS-backed encryption service with external key management must be provisioned.

## 4. Organization Isolation & Financial History

- Every partner entity is scoped by `organizationId` with composite foreign keys `(partnerId, organizationId)` referencing `partners(id, organizationId)` using `ON DELETE RESTRICT`.
- Future `Commission` and `Payout` tables will reference `partners(id, organizationId)` with `ON DELETE RESTRICT`, ensuring partner archival (`status = ARCHIVED`, `deletedAt` set) never deletes financial history.
