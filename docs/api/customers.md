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
