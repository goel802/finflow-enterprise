# Partner KYC Documents and Verification Architecture

## 1. Document Storage Architecture

- **Current Status**: No private object storage provider (S3, GCS, R2, or MinIO) is configured in `apps/api/src/infrastructure/`.
- **Safe Metadata Registration**: `POST /api/v1/partners/:partnerId/documents` registers validated document metadata (`documentType`, `name`, `mimeType`, `fileSize`) and generates an unpredictable internal `storageKey` (`tenants/<orgId>/partners/<partnerId>/docs/<uuid>`).
- **Security Controls**:
  - `storageKey` is **never** returned in API responses or logged.
  - Binary file bytes are **never** stored in PostgreSQL.
  - `POST /api/v1/partners/:partnerId/documents/:documentId/download-url` enforces authentication, `partners.read`, and tenant/partner/document ownership, then returns `501 Not Implemented` until a private object storage provider is integrated.
- **Data Retention**: `DELETE /api/v1/partners/:partnerId/documents/:documentId` performs a soft-archive (`deletedAt` timestamp) rather than physical deletion.

## 2. Verification Lifecycle & State Machines

### Document Review (`POST /api/v1/partners/:partnerId/documents/:documentId/review`)

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> IN_REVIEW
    IN_REVIEW --> VERIFIED
    IN_REVIEW --> REJECTED
    REJECTED --> PENDING
    REJECTED --> RESUBMISSION_REQUIRED
    RESUBMISSION_REQUIRED --> IN_REVIEW
```

### Partner Verification (`PartnerVerification`)

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> IN_REVIEW: /verification/submit
    IN_REVIEW --> VERIFIED: /verification/review (VERIFIED)
    IN_REVIEW --> REJECTED: /verification/review (REJECTED)
    REJECTED --> IN_REVIEW: /verification/resubmit
    RESUBMISSION_REQUIRED --> IN_REVIEW: /verification/resubmit
```

- Every submission, review, and resubmission appends a new `PartnerVerification` row, preserving full chronological audit history.
- Approving verification sets `Partner.verificationStatus = "VERIFIED"` without automatically activating `Partner.status`.
- Concurrent submissions and reviews are serialized per partner/document using PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`).
