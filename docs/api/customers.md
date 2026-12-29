# Customer Management API

## Create Customer

Creates a new organization-scoped customer (`INDIVIDUAL` or `BUSINESS`), optional addresses, optional contacts, and an initial `CUSTOMER_CREATED` activity record atomically.

- **Method & Path**: `POST /api/v1/customers`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.create`

---

### Request Headers

| Header | Required | Description |
| --- | --- | --- |
| `Authorization` | Yes | Bearer JWT access token |
| `X-Organization-Id` | Yes | Active organization ID for the authenticated user |
| `Content-Type` | Yes | `application/json` |

---

### Request Payload Examples

#### Individual Customer

```json
{
  "customerType": "INDIVIDUAL",
  "firstName": "Rahul",
  "lastName": "Sharma",
  "email": "rahul@example.com",
  "phone": "+919876543210",
  "taxId": null,
  "notes": "Premium customer",
  "addresses": [
    {
      "addressType": "BILLING",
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

#### Business Customer

```json
{
  "customerType": "BUSINESS",
  "businessName": "ABC Technologies Pvt Ltd",
  "email": "contact@abc.com",
  "phone": "+919876543210",
  "taxId": "27AABCA1234F1Z5",
  "notes": "Enterprise customer",
  "addresses": [],
  "contacts": [
    {
      "firstName": "Amit",
      "lastName": "Verma",
      "email": "amit@abc.com",
      "phone": "+919876543210",
      "designation": "Finance Manager",
      "isPrimary": true
    }
  ]
}
```

---

### Validation Rules

- Unknown/unexpected fields at the root level or inside `addresses` / `contacts` (including `organizationId`, `createdBy`, `customerCode`, `status`) are rejected (`400`).
- `customerType` must be `INDIVIDUAL` or `BUSINESS`.
- `INDIVIDUAL` requires non-empty `firstName` and `lastName`.
- `BUSINESS` requires non-empty `businessName`.
- `email` (when provided) must be a valid email address (max 320 chars, normalized to lowercase).
- `phone` (when provided) must match `/^\+?[0-9\s\-().]{7,20}$/`.
- `addresses` (max 20):
  - `addressType` must be `BILLING`, `BUSINESS`, `SHIPPING`, or `OTHER`.
  - `addressLine1`, `city`, and `country` are required.
  - At most one address per `addressType` may set `isDefault: true`.
- `contacts` (max 20):
  - `firstName` and `lastName` are required.
  - At most one contact may set `isPrimary: true`.

---

### Success Response (`201 Created`)

```json
{
  "success": true,
  "message": "Customer created successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customerCode": "CUS-000001",
    "customerType": "INDIVIDUAL",
    "firstName": "Rahul",
    "lastName": "Sharma",
    "businessName": null,
    "email": "rahul@example.com",
    "phone": "+919876543210",
    "status": "ACTIVE",
    "notes": "Premium customer",
    "addresses": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "addressType": "BILLING",
        "addressLine1": "123 Main Street",
        "addressLine2": null,
        "city": "Gurugram",
        "state": "Haryana",
        "postalCode": "122001",
        "country": "India",
        "isDefault": true
      }
    ],
    "contacts": [],
    "createdAt": "2026-12-29T06:15:00.000Z",
    "updatedAt": "2026-12-29T06:15:00.000Z"
  }
}
```

---

### Error Responses

| Status | Condition | Example Body |
| --- | --- | --- |
| `400 Bad Request` | Missing/invalid `X-Organization-Id` or validation error | `{ "success": false, "message": "Invalid customer payload", "errors": { ... } }` |
| `401 Unauthorized` | Missing or invalid bearer token | `{ "success": false, "message": "Authentication required" }` |
| `403 Forbidden` | Inactive/missing org membership or missing `customers.create` permission | `{ "success": false, "message": "Insufficient permissions for this operation" }` |
| `409 Conflict` | Customer code allocation conflict after bounded retries | `{ "success": false, "message": "Unable to allocate a unique customer code after multiple attempts" }` |
| `500 Internal Server Error` | Unexpected server/database failure | `{ "success": false, "message": "Internal server error" }` |


---

## List Customers

Lists organization-scoped customers with database-level search, filtering, deterministic sorting, and pagination.

- **Method & Path**: `GET /api/v1/customers`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.read`

---

### Query Parameters

| Parameter | Type | Default | Constraints / Description |
| --- | --- | --- | --- |
| `page` | integer | `1` | Minimum `1` |
| `limit` | integer | `10` | Minimum `1`, maximum `100` |
| `search` | string | — | Trimmed, max 100 chars; case-insensitive `contains` across `customerCode`, `firstName`, `lastName`, `businessName`, `email`, `phone` |
| `customerType` | enum | — | `INDIVIDUAL` or `BUSINESS` |
| `status` | enum | — | `ACTIVE`, `INACTIVE`, or `ARCHIVED`. Default listing excludes `ARCHIVED` and soft-deleted (`deletedAt != null`) customers unless `status=ARCHIVED` is explicitly requested. |
| `sortBy` | enum | `createdAt` | Allowed: `createdAt`, `updatedAt`, `customerCode`, `firstName`, `businessName` |
| `sortOrder` | enum | `desc` | `asc` or `desc` (always paired with `id ASC` tie-breaker) |
| `createdFrom` | string | — | Inclusive lower bound (`YYYY-MM-DD` expands to `00:00:00.000Z` UTC, or full ISO-8601 timestamp) |
| `createdTo` | string | — | Inclusive upper bound (`YYYY-MM-DD` expands to `23:59:59.999Z` UTC, or full ISO-8601 timestamp). Must be `>= createdFrom`. |

Unknown query parameters (including `organizationId`) are rejected with `400 Bad Request`.

---

### Filter & Sorting Examples

```text
GET /api/v1/customers?page=1&limit=10&search=rahul&customerType=INDIVIDUAL&status=ACTIVE&sortBy=createdAt&sortOrder=desc
GET /api/v1/customers?customerType=BUSINESS&sortBy=businessName&sortOrder=asc
GET /api/v1/customers?createdFrom=2026-12-01&createdTo=2026-12-31&status=ARCHIVED
```

---

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Customers fetched successfully",
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "customerCode": "CUS-000001",
      "customerType": "INDIVIDUAL",
      "firstName": "Rahul",
      "lastName": "Sharma",
      "businessName": null,
      "email": "rahul@example.com",
      "phone": "+919876543210",
      "status": "ACTIVE",
      "createdAt": "2026-12-29T06:15:00.000Z",
      "updatedAt": "2026-12-29T06:15:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 50,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

---

### Error Responses

| Status | Condition | Example Body |
| --- | --- | --- |
| `400 Bad Request` | Invalid pagination, sort field, date range, or unknown query parameter | `{ "success": false, "message": "Invalid customer query parameters", "errors": { ... } }` |
| `401 Unauthorized` | Missing or invalid bearer token | `{ "success": false, "message": "Authentication required" }` |
| `403 Forbidden` | Missing/inactive org membership or missing `customers.read` permission | `{ "success": false, "message": "Insufficient permissions for this operation" }` |
| `500 Internal Server Error` | Unexpected server/database failure | `{ "success": false, "message": "Internal server error" }` |


---

## Get Customer Details

Retrieves a single non-archived, non-deleted customer strictly scoped to the active organization, including addresses, contacts, and up to 10 recent activities.

- **Method & Path**: `GET /api/v1/customers/:customerId`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.read`

---

### Path Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `customerId` | UUID string | Customer identifier |

---

### Related Data Behavior

- **Addresses**: Up to 50 addresses belonging to the customer and active organization, ordered with `isDefault DESC`, `addressType ASC`, `createdAt ASC`, `id ASC`.
- **Contacts**: Up to 50 contacts belonging to the customer and active organization, ordered with `isPrimary DESC`, `createdAt ASC`, `id ASC`.
- **Recent Activities**: Up to 10 `CustomerActivity` records for the customer and active organization, ordered newest first (`createdAt DESC`, `id DESC`). Sensitive `metadata` and security audit logs are excluded.
- **Sensitive Fields**: `taxId`, `deletedAt`, and `organizationId` are omitted. `createdBy`, `updatedBy`, and activity `actor` expose only `{ id, firstName, lastName }`.

---

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Customer fetched successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customerCode": "CUS-000001",
    "customerType": "INDIVIDUAL",
    "firstName": "Rahul",
    "lastName": "Sharma",
    "businessName": null,
    "email": "rahul@example.com",
    "phone": "+919876543210",
    "status": "ACTIVE",
    "notes": "Premium customer",
    "createdBy": {
      "id": "usr_123",
      "firstName": "FinFlow",
      "lastName": "Admin"
    },
    "updatedBy": null,
    "addresses": [],
    "contacts": [],
    "recentActivities": [],
    "createdAt": "2026-12-29T06:15:00.000Z",
    "updatedAt": "2026-12-29T06:15:00.000Z"
  }
}
```

---

### Error Responses

| Status | Condition | Example Body |
| --- | --- | --- |
| `400 Bad Request` | Invalid `customerId` UUID or missing/invalid `X-Organization-Id` | `{ "success": false, "message": "Invalid customer ID", "errors": { ... } }` |
| `401 Unauthorized` | Missing or invalid bearer token | `{ "success": false, "message": "Authentication required" }` |
| `403 Forbidden` | Missing/inactive org membership or missing `customers.read` permission | `{ "success": false, "message": "Insufficient permissions for this operation" }` |
| `404 Not Found` | Customer does not exist, is archived/soft-deleted, or belongs to another organization | `{ "success": false, "message": "Customer not found" }` |
| `500 Internal Server Error` | Unexpected server/database failure | `{ "success": false, "message": "Internal server error" }` |


---

## Update Customer

Partially updates allowed profile fields on a non-archived customer and records a `CUSTOMER_UPDATED` activity entry atomically.

- **Method & Path**: `PATCH /api/v1/customers/:customerId`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.update`

### Updatable Fields

- `firstName`, `lastName`, `businessName`, `email`, `phone`, `taxId`, `notes`
- At least one field must be provided (empty `{}` is rejected with `400`).
- Protected fields (`id`, `customerCode`, `customerType`, `organizationId`, `status`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`, `deletedAt`) are rejected with `400`.
- `INDIVIDUAL` customers must retain non-empty `firstName` and `lastName`; `BUSINESS` customers must retain non-empty `businessName`.
- Archived customers cannot be updated (`409 Conflict`).

### Request Example

```json
{
  "firstName": "Rahul Kumar",
  "email": "rahul.kumar@example.com"
}
```

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Customer updated successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customerCode": "CUS-000001",
    "customerType": "INDIVIDUAL",
    "firstName": "Rahul Kumar",
    "lastName": "Sharma",
    "businessName": null,
    "email": "rahul.kumar@example.com",
    "phone": "+919876543210",
    "status": "ACTIVE",
    "notes": "Premium customer",
    "createdAt": "2026-12-29T06:15:00.000Z",
    "updatedAt": "2026-12-29T06:25:00.000Z"
  }
}
```

---

## Update Customer Status

Transitions a non-archived customer between `ACTIVE` and `INACTIVE` idempotently.

- **Method & Path**: `PATCH /api/v1/customers/:customerId/status`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.update`

### Rules

- Supported `status` values: `ACTIVE`, `INACTIVE` (`ARCHIVED` is rejected with `400`; use `DELETE /api/v1/customers/:customerId`).
- Repeated identical status updates are idempotent and do not create duplicate `CUSTOMER_STATUS_CHANGED` activity records.
- Archived customers cannot change status via this endpoint (`409 Conflict`).
- Only `ACTIVE` customers (`deletedAt === null`) are eligible for new financial transactions.

### Request & Response Example (`200 OK`)

```json
{
  "status": "INACTIVE"
}
```

```json
{
  "success": true,
  "message": "Customer status updated successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customerCode": "CUS-000001",
    "customerType": "INDIVIDUAL",
    "firstName": "Rahul Kumar",
    "lastName": "Sharma",
    "businessName": null,
    "email": "rahul.kumar@example.com",
    "phone": "+919876543210",
    "status": "INACTIVE",
    "createdAt": "2026-12-29T06:15:00.000Z",
    "updatedAt": "2026-12-29T06:26:00.000Z"
  }
}
```

---

## Archive Customer (Soft Delete)

Soft-deletes/archives a customer (`status = ARCHIVED`, `deletedAt = <timestamp>`) without removing historical addresses, contacts, activities, or financial records.

- **Method & Path**: `DELETE /api/v1/customers/:customerId`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.delete`

### Rules

- Repeated archival is idempotent and does not produce duplicate `CUSTOMER_ARCHIVED` activity records.
- Physical deletion is never performed.

### Success Response (`200 OK`)

```json
{
  "success": true,
  "message": "Customer archived successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customerCode": "CUS-000001",
    "status": "ARCHIVED",
    "deletedAt": "2026-12-29T06:27:00.000Z"
  }
}
```

### Mutation Error Responses

| Status | Condition |
| --- | --- |
| `400 Bad Request` | Invalid `customerId`, empty payload, invalid field/status, or protected field supplied |
| `401 Unauthorized` | Missing or invalid bearer token |
| `403 Forbidden` | Missing `customers.update` / `customers.delete` permission or invalid org context |
| `404 Not Found` | Customer does not exist or belongs to another organization |
| `409 Conflict` | Attempt to update or change status of an already `ARCHIVED` customer |
| `500 Internal Server Error` | Unexpected server/database failure |


---

## Customer Addresses

- `GET /api/v1/customers/:customerId/addresses` (`customers.read`) — Lists all addresses for the customer, ordered with `isDefault DESC`.
- `POST /api/v1/customers/:customerId/addresses` (`customers.update`) — Creates an address (`201`). When `isDefault: true`, atomically unsets any previous default of the same `addressType` under a PostgreSQL transaction-scoped advisory lock and records `CUSTOMER_ADDRESS_ADDED` (plus `DEFAULT_ADDRESS_CHANGED` if replacing an existing default).
- `PATCH /api/v1/customers/:customerId/addresses/:addressId` (`customers.update`) — Partially updates an address (`200`), atomically switching default if `isDefault: true` and recording `CUSTOMER_ADDRESS_UPDATED` / `DEFAULT_ADDRESS_CHANGED`.
- `DELETE /api/v1/customers/:customerId/addresses/:addressId` (`customers.update`) — Deletes an address (`200`) unless referenced by financial records (`409 Conflict` on FK constraint) and records `CUSTOMER_ADDRESS_REMOVED`.

### Address Request Example (`POST` / `PATCH`)

```json
{
  "addressType": "BILLING",
  "addressLine1": "123 Main Street",
  "addressLine2": "Suite 400",
  "city": "Gurugram",
  "state": "Haryana",
  "postalCode": "122001",
  "country": "India",
  "isDefault": true
}
```

---

## Customer Contacts

- `GET /api/v1/customers/:customerId/contacts` (`customers.read`) — Lists all contacts for the customer, ordered with `isPrimary DESC`.
- `POST /api/v1/customers/:customerId/contacts` (`customers.update`) — Creates a contact (`201`). Prevents duplicate contact emails within the same customer (`409`). When `isPrimary: true`, atomically unsets any previous primary contact under a PostgreSQL transaction-scoped advisory lock and records `CUSTOMER_CONTACT_ADDED` (plus `PRIMARY_CONTACT_CHANGED` if replacing an existing primary).
- `PATCH /api/v1/customers/:customerId/contacts/:contactId` (`customers.update`) — Partially updates a contact (`200`), atomically switching primary status if `isPrimary: true` and recording `CUSTOMER_CONTACT_UPDATED` / `PRIMARY_CONTACT_CHANGED`.
- `DELETE /api/v1/customers/:customerId/contacts/:contactId` (`customers.update`) — Deletes a contact (`200`) unless referenced by financial records (`409 Conflict` on FK constraint) and records `CUSTOMER_CONTACT_REMOVED`.

### Contact Request Example (`POST` / `PATCH`)

```json
{
  "firstName": "Amit",
  "lastName": "Verma",
  "email": "amit@abc.com",
  "phone": "+919876543210",
  "designation": "Finance Manager",
  "isPrimary": true
}
```

### Subresource Error Responses

- `400 Bad Request`: Invalid `customerId`, `addressId`, `contactId`, or invalid/empty payload.
- `401 Unauthorized`: Missing or invalid bearer token.
- `403 Forbidden`: Missing `customers.read` / `customers.update` permission or invalid org context.
- `404 Not Found`: Customer, address, or contact does not exist or belongs to another customer/organization.
- `409 Conflict`: Archived customer mutation, duplicate contact email on the same customer, or deletion blocked by financial-record foreign key references.


---

## Customer Activities (Timeline)

### List Customer Activities

- **Method & Path**: `GET /api/v1/customers/:customerId/activities`
- **Authentication**: Required (`Authorization: Bearer <accessToken>`)
- **Organization Context**: Required (`X-Organization-Id: <organizationId>`)
- **Required Permission**: `customers.read`

#### Query Parameters

| Parameter | Type | Default | Constraints / Description |
| --- | --- | --- | --- |
| `page` | integer | `1` | Minimum `1` |
| `limit` | integer | `20` | Minimum `1`, maximum `100` |
| `activityType` | enum | — | Filter by `CustomerActivityType` |
| `actorUserId` | string | — | Filter by actor user ID |
| `createdFrom` | string | — | Inclusive lower bound (`YYYY-MM-DD` UTC or ISO-8601) |
| `createdTo` | string | — | Inclusive upper bound (`YYYY-MM-DD` UTC or ISO-8601) |
| `sortOrder` | enum | `desc` | `asc` or `desc` (with `id` tie-breaker) |

#### Supported Activity Types

`CUSTOMER_CREATED`, `CUSTOMER_UPDATED`, `CUSTOMER_STATUS_CHANGED`, `CUSTOMER_ARCHIVED`, `CUSTOMER_RESTORED`, `CUSTOMER_CONTACT_ADDED`, `CUSTOMER_CONTACT_UPDATED`, `CUSTOMER_CONTACT_REMOVED`, `CUSTOMER_ADDRESS_ADDED`, `CUSTOMER_ADDRESS_UPDATED`, `CUSTOMER_ADDRESS_REMOVED`, `DEFAULT_ADDRESS_CHANGED`, `PRIMARY_CONTACT_CHANGED`

### Get Activity Details

- **Method & Path**: `GET /api/v1/customers/:customerId/activities/:activityId`
- **Required Permission**: `customers.read`
- Returns `404 Not Found` if the activity does not exist or belongs to another customer or organization.

### Security & Metadata Restrictions

- `CustomerActivity` records business-level customer changes only and is strictly separated from `SecurityAuditLogger` security/governance events.
- `metadata`, `passwordHash`, tokens, and actor email addresses are never returned by these endpoints; `actor` exposes only `{ userId, firstName, lastName }`.

### Activity Response Example (`200 OK`)

```json
{
  "success": true,
  "message": "Customer activities fetched successfully",
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440010",
      "activityType": "CUSTOMER_CREATED",
      "description": "Created individual customer CUS-000001 (Rahul Sharma).",
      "actor": {
        "userId": "usr_123",
        "firstName": "FinFlow",
        "lastName": "Admin"
      },
      "createdAt": "2026-12-29T06:15:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalItems": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```
