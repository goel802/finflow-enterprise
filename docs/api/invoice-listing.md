# Invoice Listing API

## Endpoint

`GET /api/v1/invoices`

## Authentication & Authorization

- **Authentication**: Bearer JWT (`authenticate`).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext`).
- **Permission**: `invoices.read` (`requirePermission("invoices.read")`).

## Query Parameters

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `page` | integer ≥ 1 | `1` | Page number |
| `limit` | integer `1..100` | `20` | Page size (max `100`) |
| `search` | string (max 150) | — | Case-insensitive match on `invoiceNumber`, `invoiceReference`, or tenant-scoped customer `customerCode`, `businessName`, `firstName`, `lastName` |
| `status` | `InvoiceStatus` | — | Filter by persisted status |
| `customerId` | UUID | — | Filter by customer ID |
| `currency` | 3-letter ISO | — | Filter by currency (e.g. `INR`, `USD`) |
| `issueDateFrom` / `issueDateTo` | ISO date | — | Inclusive `issueDate` range |
| `dueDateFrom` / `dueDateTo` | ISO date | — | Inclusive `dueDate` range |
| `minAmount` / `maxAmount` | decimal string | — | Inclusive `totalAmount` range |
| `overdue` | `"true"` \| `"false"` | — | Derived overdue filter (`status IN (ISSUED, PARTIALLY_PAID)` AND `dueDate < now` AND `balanceDue > 0`) |
| `sortBy` | allowlist | `createdAt` | One of `issueDate`, `dueDate`, `totalAmount`, `createdAt`, `status`, `invoiceNumber` |
| `sortOrder` | `asc` \| `desc` | `desc` | Sort direction (paired with `{ id: sortOrder }` tie-breaker) |

## Response (`200 OK`)

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "invoiceNumber": "INV-93-0001",
      "invoiceReference": "INV-REF-93-002",
      "status": "ISSUED",
      "isOverdue": true,
      "currency": "INR",
      "issueDate": "2025-01-01T00:00:00.000Z",
      "dueDate": "2025-01-15T00:00:00.000Z",
      "subtotal": "11000.0000",
      "discountTotal": "1000.0000",
      "taxableAmount": "10000.0000",
      "taxTotal": "1800.0000",
      "totalAmount": "11800.0000",
      "amountPaid": "0.0000",
      "balanceDue": "11800.0000",
      "customer": {
        "id": "uuid",
        "customerCode": "CUST-93-A1",
        "customerType": "BUSINESS",
        "displayName": "Orion Fintech Pvt Ltd"
      },
      "createdAt": "2026-12-31T00:00:00.000Z",
      "updatedAt": "2026-12-31T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```
