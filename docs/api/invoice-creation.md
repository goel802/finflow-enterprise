# Invoice Creation API

## Endpoint

`POST /api/v1/invoices`

Creates a new `DRAFT` invoice with line items, discounts, configured taxes, customer/address snapshots, initial status history, and activity audit trail.

## Authentication & Authorization

- **Authentication**: Bearer JWT (`authenticate` middleware).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext` middleware). Client-supplied `organizationId` in the request body is ignored.
- **Permission**: `invoices.create` (`requirePermission("invoices.create")`).

## Headers

| Header | Required | Description |
| --- | --- | --- |
| `Authorization` | Yes | `Bearer <accessToken>` |
| `x-organization-id` | Yes | Active organization ID |
| `Idempotency-Key` | No | Optional key (max 128 chars) for safe retries (24-hour TTL). |

## Request Body

```json
{
  "customerId": "uuid",
  "currency": "INR",
  "issueDate": "2026-12-31",
  "dueDate": "2027-01-30",
  "supplyDate": "2026-12-31",
  "placeOfSupply": "27-Maharashtra",
  "billingAddressId": "uuid",
  "shippingAddressId": "uuid",
  "notes": "Invoice notes",
  "termsAndConditions": "Payment terms",
  "discounts": [
    {
      "discountName": "Volume Rebate",
      "discountType": "FIXED_AMOUNT",
      "discountValue": "500.00"
    }
  ],
  "items": [
    {
      "description": "Frontend development services",
      "itemType": "SERVICE",
      "itemCode": "SAC-998314",
      "quantity": "10",
      "unitOfMeasure": "HOUR",
      "unitPrice": "1500.00",
      "discount": {
        "discountName": "Line 10%",
        "discountType": "PERCENTAGE",
        "discountValue": "10"
      },
      "taxes": [
        { "taxName": "CGST 9%", "taxCode": "CGST", "taxType": "CGST", "taxRate": "9" },
        { "taxName": "SGST 9%", "taxCode": "SGST", "taxType": "SGST", "taxRate": "9" }
      ]
    }
  ]
}
```

## Responses

- `201 Created`: Fresh draft invoice created (`success: true, idempotentReplay: false, data: { ... }`).
- `200 OK`: Idempotent replay (`success: true, idempotentReplay: true, data: { ... }`).
- `400 Bad Request`: Zod validation failure, invalid calculation, or invalid customer address.
- `401 Unauthorized` / `403 Forbidden`: Missing/invalid auth, missing `invoices.create` permission, or unauthorized organization.
- `404 Not Found`: Customer not found in active organization.
- `409 Conflict`: `Idempotency-Key` reused with a different request payload.
- `422 Unprocessable Entity`: Customer status is not `ACTIVE`.
