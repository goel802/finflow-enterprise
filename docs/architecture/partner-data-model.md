# Partner Data Model

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Partner : "owns (Restrict)"
    User ||--o{ Partner : "createdBy / updatedBy (SetNull)"
    Partner ||--o{ PartnerAddress : "has (Restrict, composite FK)"
    Partner ||--o{ PartnerContact : "has (Restrict, composite FK)"
    Partner ||--o{ PartnerDocument : "stores metadata (Restrict, composite FK)"
    Partner ||--o{ PartnerBankAccount : "stores encrypted ref (Restrict, composite FK)"
    Partner ||--o{ PartnerVerification : "retains history (Restrict, composite FK)"
    Partner ||--o{ PartnerActivity : "logs events (Restrict, composite FK)"

    Partner {
        uuid id PK
        string organizationId FK
        string partnerCode
        enum partnerType "INDIVIDUAL | BUSINESS"
        string firstName
        string lastName
        string businessName
        string email
        string phone
        string taxId
        string registrationNumber
        enum status "DRAFT | PENDING | ACTIVE | INACTIVE | SUSPENDED | ARCHIVED"
        enum verificationStatus "PENDING | IN_REVIEW | VERIFIED | REJECTED | RESUBMISSION_REQUIRED"
        datetime onboardingDate
        datetime deletedAt
    }

    PartnerAddress {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        enum addressType "REGISTERED | BUSINESS | BILLING | SHIPPING | OTHER"
        boolean isDefault
    }

    PartnerContact {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        boolean isPrimary
    }

    PartnerDocument {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        enum documentType
        string storageKey
        string mimeType
        int fileSize
        enum verificationStatus
        datetime deletedAt
    }

    PartnerBankAccount {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        string accountNumberEncrypted
        string accountNumberLast4
        boolean isPrimary
        enum verificationStatus
        string rejectionReason
        datetime deletedAt
    }

    PartnerVerification {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        enum verificationType
        enum status
        datetime reviewedAt
        string reviewedBy FK
    }

    PartnerActivity {
        uuid id PK
        uuid partnerId FK
        string organizationId FK
        string actorUserId FK
        enum activityType
        string description
        json metadata
    }
```

## 2. Constraints, Policies & Indexes

- **`partners`**:
  - `@@unique([id, organizationId])` and `@@unique([organizationId, partnerCode])`.
  - No global uniqueness on `email` or `phone` (partners may be onboarded by multiple organizations).
  - Indexes on `(organizationId, status)`, `(organizationId, verificationStatus)`, `(organizationId, partnerType)`, `(organizationId, deletedAt)`, `(organizationId, createdAt)`, `(organizationId, email)`, `(organizationId, businessName)`, `(organizationId, lastName, firstName)`.
- **Child Tables (`partner_addresses`, `partner_contacts`, `partner_documents`, `partner_bank_accounts`, `partner_verifications`, `partner_activities`)**:
  - Composite FK `(partnerId, organizationId)` -> `partners(id, organizationId)` (`ON DELETE RESTRICT`) prevents cross-organization child records.
  - Default address (`isDefault` per `addressType`), primary contact (`isPrimary`), and primary bank account (`isPrimary`) uniqueness will be enforced transactionally with PostgreSQL advisory locks in the Phase 6 service layer.
- **Archival**:
  - Soft-deleted via `status = ARCHIVED` and `deletedAt`; `ON DELETE RESTRICT` blocks physical deletion of partners with child or financial records.
