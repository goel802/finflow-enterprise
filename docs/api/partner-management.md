# Partner Management API

## Create Partner

Creates a new organization-scoped partner (`INDIVIDUAL` or `BUSINESS`) in `PENDING` lifecycle status and `PENDING` verification state, along with optional addresses, optional contacts, an initial `PartnerVerification` record (`KYC` or `KYB`), and a `PARTNER_CREATED` activity record atomically.

- **Method & Path**: `POST /api/v1/partners`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `partners.create`

---

### Partner Code Generation

- Automatically allocates `PTR-000001`, `PTR-000002`, etc., scoped per organization.
- Uses a PostgreSQL transaction-scoped advisory lock (`pg_advisory_xact_lock`) + `MAX(partnerCode)` + 5-attempt bounded retry on `P2002` unique constraint collisions.

---

### Initial Lifecycle Status

- `status`: `PENDING`
- `verificationStatus`: `PENDING`
- `onboardingDate`: Current server timestamp
- Client-supplied `status`, `verificationStatus`, `bankAccounts`, `organizationId`, or `createdBy` fields are rejected (`400 Bad Request`).

---

### Request Payload Examples

#### Individual Partner

```json
{
  "partnerType": "INDIVIDUAL",
  "firstName": "Rahul",
  "lastName": "Sharma",
  "email": "rahul@example.com",
  "phone": "+919876543210",
  "taxId": "TAX_IDENTIFIER",
  "notes": "Referral partner",
  "addresses": [
    {
      "addressType": "BUSINESS",
      "addressLine1": "123 Main Street",
      "city": "Gurugram",
      "state": "Haryana",
      "postalCode": "122001",
      "country": "India",
      "isDefault": true
    }
  ],
  "contacts": []
}
```

#### Business Partner

```json
{
  "partnerType": "BUSINESS",
  "businessName": "ABC Technologies Pvt Ltd",
  "email": "contact@abc.com",
  "phone": "+919876543210",
  "taxId": "GST_IDENTIFIER",
  "registrationNumber": "REGISTRATION_VALUE",
  "notes": "Enterprise referral partner",
  "addresses": [],
  "contacts": [
    {
      "firstName": "Amit",
      "lastName": "Verma",
      "email": "amit@abc.com",
      "phone": "+919876543210",
      "designation": "Business Manager",
      "isPrimary": true
    }
  ]
}
```

---

### Validation Rules

- `partnerType` must be `INDIVIDUAL` or `BUSINESS`.
- `INDIVIDUAL` requires non-empty `firstName` and `lastName`.
- `BUSINESS` requires non-empty `businessName`.
- At most one address in `addresses` may have `isDefault: true`.
- At most one contact in `contacts` may have `isPrimary: true`.
- Rejects unexpected fields (`.strict()`), including `bankAccounts`, `status`, `verificationStatus`, and `organizationId`.

---

### Success Response (`201 Created`)

```json
{
  "success": true,
  "message": "Partner created successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "partnerCode": "PTR-000001",
    "partnerType": "BUSINESS",
    "firstName": null,
    "lastName": null,
    "businessName": "ABC Technologies Pvt Ltd",
    "email": "contact@abc.com",
    "phone": "+919876543210",
    "status": "PENDING",
    "verificationStatus": "PENDING",
    "onboardingDate": "2026-12-30T12:35:00.000Z",
    "notes": "Enterprise referral partner",
    "addresses": [],
    "contacts": [],
    "createdAt": "2026-12-30T12:35:00.000Z",
    "updatedAt": "2026-12-30T12:35:00.000Z"
  }
}
```

---

### Error Responses

| Status | Condition |
| --- | --- |
| `400 Bad Request` | Invalid payload, missing required fields, multiple defaults/primaries, or unexpected fields |
| `401 Unauthorized` | Missing or invalid bearer token |
| `403 Forbidden` | Missing/inactive org membership or missing `partners.create` permission |
| `409 Conflict` | Partner code allocation conflict after bounded retries |
| `500 Internal Server Error` | Unexpected server/database failure |


---

## List Partners

Lists organization-scoped partners with database-level search (including multi-token full-name matching), filtering, deterministic sorting, and pagination.

- **Method & Path**: `GET /api/v1/partners`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `partners.read`

---

### Query Parameters

| Parameter | Type | Default | Constraints / Description |
| --- | --- | --- | --- |
| `page` | integer | `1` | Minimum `1` |
| `limit` | integer | `10` | Minimum `1`, maximum `100` |
| `search` | string | — | Trimmed, max 100 chars; case-insensitive search across `partnerCode`, `firstName`, `lastName`, full name tokens, `businessName`, `email`, `phone` |
| `partnerType` | enum | — | `INDIVIDUAL` or `BUSINESS` |
| `status` | enum | — | `DRAFT`, `PENDING`, `ACTIVE`, `INACTIVE`, `SUSPENDED`, or `ARCHIVED`. Default excludes `ARCHIVED` and soft-deleted records unless `status=ARCHIVED` is requested. |
| `verificationStatus` | enum | — | `PENDING`, `IN_REVIEW`, `VERIFIED`, `REJECTED`, or `RESUBMISSION_REQUIRED` |
| `startDate` | string | — | Inclusive lower bound on `createdAt` (`YYYY-MM-DD` UTC or ISO-8601) |
| `endDate` | string | — | Inclusive upper bound on `createdAt` (`YYYY-MM-DD` UTC or ISO-8601). Must be `>= startDate`. |
| `sortBy` | enum | `createdAt` | Allowlist: `createdAt`, `updatedAt`, `partnerCode`, `firstName`, `lastName`, `businessName`, `status`, `verificationStatus` |
| `sortOrder` | enum | `desc` | `asc` or `desc` (always paired with `id ASC` tie-breaker) |

Unknown query parameters (including `organizationId`) are rejected with `400 Bad Request`.

---

### Example Request

```text
GET /api/v1/partners?page=1&limit=10&search=rahul&partnerType=INDIVIDUAL&status=ACTIVE&verificationStatus=VERIFIED&sortBy=createdAt&sortOrder=desc
```

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Partners fetched successfully",
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "partnerCode": "PTR-000001",
      "partnerType": "INDIVIDUAL",
      "firstName": "Rahul",
      "lastName": "Sharma",
      "businessName": null,
      "email": "rahul@example.com",
      "phone": "+919876543210",
      "status": "ACTIVE",
      "verificationStatus": "VERIFIED",
      "onboardingDate": "2026-12-30T12:35:00.000Z",
      "createdAt": "2026-12-30T12:35:00.000Z",
      "updatedAt": "2026-12-30T12:35:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```


---

## Get Partner Details

Retrieves a single non-archived, non-deleted partner strictly scoped to the active organization, including addresses, contacts, verification history, safe document metadata, and up to 10 recent activities.

- **Method & Path**: `GET /api/v1/partners/:partnerId`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `partners.read`

---

### Path Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `partnerId` | UUID string | Partner identifier |

---

### Related Information & Sensitive-Data Exclusions

- **Included**:
  - `addresses` (up to 50, ordered `isDefault DESC`)
  - `contacts` (up to 50, ordered `isPrimary DESC`)
  - `verifications` (full verification history up to 50, newest first, with safe `reviewer: { id, firstName, lastName }`)
  - `documents` (safe metadata: `id`, `documentType`, `name`, `mimeType`, `fileSize`, `verificationStatus`, `verifiedAt`, `rejectionReason`, `createdAt`)
  - `recentActivities` (up to 10 newest `PartnerActivity` entries with safe `actor: { id, firstName, lastName }`)
- **Excluded**:
  - `bankAccounts` and `accountNumberEncrypted` (omitted entirely; no dedicated banking-read permission exists in this step)
  - `PartnerDocument.storageKey` and public URLs
  - `taxId`, `registrationNumber`, `deletedAt`, `organizationId`, and `PartnerActivity.metadata`

---

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Partner fetched successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "partnerCode": "PTR-000001",
    "partnerType": "BUSINESS",
    "firstName": null,
    "lastName": null,
    "businessName": "ABC Technologies Pvt Ltd",
    "email": "contact@abc.com",
    "phone": "+919876543210",
    "status": "ACTIVE",
    "verificationStatus": "VERIFIED",
    "onboardingDate": "2026-12-30T12:35:00.000Z",
    "notes": "Enterprise referral partner",
    "createdBy": { "id": "usr_123", "firstName": "FinFlow", "lastName": "Admin" },
    "updatedBy": null,
    "addresses": [],
    "contacts": [],
    "verifications": [],
    "documents": [],
    "recentActivities": [],
    "createdAt": "2026-12-30T12:35:00.000Z",
    "updatedAt": "2026-12-30T12:35:00.000Z"
  }
}
```

### Error Responses

- `400 Bad Request`: Invalid `partnerId` UUID or missing/invalid `X-Organization-Id`.
- `401 Unauthorized`: Missing or invalid bearer token.
- `403 Forbidden`: Missing `partners.read` permission or inactive org/membership.
- `404 Not Found`: Partner does not exist, is archived/soft-deleted, or belongs to another organization.
- `500 Internal Server Error`: Standardized server error without stack traces or DB internals.


---

## Update Partner Profile

- **Method & Path**: `PATCH /api/v1/partners/:partnerId`
- **Required Permission**: `partners.update`
- **Updatable Fields**: `firstName`, `lastName`, `businessName`, `email`, `phone`, `taxId`, `registrationNumber`, `notes`.
- **Rules**: Rejects empty `{}` payloads, `partnerCode`, `organizationId`, `createdBy`, `status`, and `verificationStatus` with `400`. `INDIVIDUAL` retains `firstName`/`lastName`; `BUSINESS` retains `businessName`. Archived partners return `409 Conflict`.

## Update Partner Status

- **Method & Path**: `PATCH /api/v1/partners/:partnerId/status`
- **Required Permission**: `partners.update`
- **Request Body**: `{ "status": "ACTIVE" | "INACTIVE" | "SUSPENDED" }`
- **Rules**: `ACTIVE` requires `verificationStatus === "VERIFIED"` (`409 Conflict` otherwise). Repeated identical status updates are idempotent. See [partner-status-lifecycle.md](file:///d:/Projects/finflow-enterprise/docs/architecture/partner-status-lifecycle.md).

## Soft Archive Partner

- **Method & Path**: `DELETE /api/v1/partners/:partnerId`
- **Required Permission**: `partners.delete`
- **Behavior**: Sets `status = "ARCHIVED"` and `deletedAt`, records `PARTNER_ARCHIVED` atomically, preserves all related and financial records, and is idempotent on repeat calls.


---

## Partner Addresses

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/addresses` | `partners.read` | List addresses (`{ data: { items } }`) |
| `POST` | `/api/v1/partners/:partnerId/addresses` | `partners.update` | Create address (`201`) |
| `PATCH` | `/api/v1/partners/:partnerId/addresses/:addressId` | `partners.update` | Partially update address (`200`) |
| `PATCH` | `/api/v1/partners/:partnerId/addresses/:addressId/default` | `partners.update` | Set default address (`200`) |
| `DELETE` | `/api/v1/partners/:partnerId/addresses/:addressId` | `partners.update` | Delete unreferenced address (`200`, or `409` if referenced) |

## Partner Contacts

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/contacts` | `partners.read` | List contacts (`{ data: { items } }`) |
| `POST` | `/api/v1/partners/:partnerId/contacts` | `partners.update` | Create contact (`201`) |
| `PATCH` | `/api/v1/partners/:partnerId/contacts/:contactId` | `partners.update` | Partially update contact (`200`) |
| `PATCH` | `/api/v1/partners/:partnerId/contacts/:contactId/primary` | `partners.update` | Set primary contact (`200`) |
| `DELETE` | `/api/v1/partners/:partnerId/contacts/:contactId` | `partners.update` | Delete unreferenced contact (`200`, or `409` if referenced) |

See [partner-addresses-and-contacts.md](file:///d:/Projects/finflow-enterprise/docs/architecture/partner-addresses-and-contacts.md) for default/primary concurrency and deletion rules.


---

## Partner KYC Documents

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/documents` | `partners.read` | List active document metadata (`storageKey` excluded) |
| `POST` | `/api/v1/partners/:partnerId/documents` | `partners.update` | Register document metadata (`201`) |
| `GET` | `/api/v1/partners/:partnerId/documents/:documentId` | `partners.read` | Get document metadata |
| `PATCH` | `/api/v1/partners/:partnerId/documents/:documentId` | `partners.update` | Update `name` / `documentType` (non-verified only) |
| `DELETE` | `/api/v1/partners/:partnerId/documents/:documentId` | `partners.update` | Soft-archive document (`deletedAt`) |
| `POST` | `/api/v1/partners/:partnerId/documents/:documentId/download-url` | `partners.read` | Returns `501` until private object storage is configured |
| `POST` | `/api/v1/partners/:partnerId/documents/:documentId/review` | `partners.verify` | Review document (`IN_REVIEW`, `VERIFIED`, `REJECTED`, etc.) |

## Partner Verification Workflow

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/verification` | `partners.read` | Get `verificationStatus` and full `PartnerVerification` history |
| `POST` | `/api/v1/partners/:partnerId/verification/submit` | `partners.update` | Submit `PENDING` partner for `IN_REVIEW` (requires mandatory KYC doc) |
| `POST` | `/api/v1/partners/:partnerId/verification/review` | `partners.verify` | Approve (`VERIFIED`) or reject (`REJECTED` with `rejectionReason`) |
| `POST` | `/api/v1/partners/:partnerId/verification/resubmit` | `partners.update` | Resubmit `REJECTED` / `RESUBMISSION_REQUIRED` partner |

See [partner-kyc-and-verification.md](file:///d:/Projects/finflow-enterprise/docs/architecture/partner-kyc-and-verification.md) for state transitions and storage limitations.


---

## Partner Bank Accounts

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/bank-accounts` | `partners.read` | List active bank accounts (masked `accountNumberLast4` only) |
| `POST` | `/api/v1/partners/:partnerId/bank-accounts` | `partners.update` | Add bank account (AES-256-GCM encrypted at rest, `201`) |
| `GET` | `/api/v1/partners/:partnerId/bank-accounts/:bankAccountId` | `partners.read` | Get safe bank account details |
| `PATCH` | `/api/v1/partners/:partnerId/bank-accounts/:bankAccountId` | `partners.update` | Update bank details (re-encrypts & resets verification to `PENDING`) |
| `PATCH` | `/api/v1/partners/:partnerId/bank-accounts/:bankAccountId/primary` | `partners.update` | Set primary bank account (requires `VERIFIED`) |
| `DELETE` | `/api/v1/partners/:partnerId/bank-accounts/:bankAccountId` | `partners.update` | Soft-deactivate bank account (`deletedAt`, blocks if active payouts exist) |
| `POST` | `/api/v1/partners/:partnerId/bank-accounts/:bankAccountId/verify` | `partners.verify` | Internal reviewer verification (`VERIFIED` or `REJECTED` with reason) |

See [partner-bank-account-security.md](file:///d:/Projects/finflow-enterprise/docs/security/partner-bank-account-security.md) for AES-256-GCM encryption, key management, and retention details.


---

## Partner Activities & Audit Logs

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/partners/:partnerId/activities` | `partners.read` | Paginated chronological activity timeline (`page`, `limit`, `activityType`, `actorUserId`, `startDate`, `endDate`, `sortOrder`) |
| `GET` | `/api/v1/partners/:partnerId/activities/:activityId` | `partners.read` | Get single sanitized activity entry |
| `GET` | `/api/v1/partners/:partnerId/audit-logs` | `audit_logs.read` | Returns `501` until persistent `SecurityAuditLog` DB storage is configured |

See [partner-activity-and-audit.md](file:///d:/Projects/finflow-enterprise/docs/architecture/partner-activity-and-audit.md) for metadata allowlist sanitization and `PartnerActivity` vs. `SecurityAuditLogger` separation.
