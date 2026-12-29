# Customer Management API Reference

Base URL: `/api/v1/customers`  
Required Headers on all endpoints:
- `Authorization: Bearer <accessToken>`
- `X-Organization-Id: <organizationId>`

---

## Endpoint Summary

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/customers` | `customers.create` | Create customer with optional addresses & contacts |
| `GET` | `/api/v1/customers` | `customers.read` | List, search, filter, sort, and paginate customers |
| `GET` | `/api/v1/customers/:customerId` | `customers.read` | Get customer details with addresses, contacts, and up to 10 recent activities |
| `PATCH` | `/api/v1/customers/:customerId` | `customers.update` | Partially update customer profile |
| `PATCH` | `/api/v1/customers/:customerId/status` | `customers.update` | Transition customer status (`ACTIVE` <-> `INACTIVE`) |
| `DELETE` | `/api/v1/customers/:customerId` | `customers.delete` | Soft-delete / archive customer (`ARCHIVED` + `deletedAt`) |
| `GET` | `/api/v1/customers/:customerId/addresses` | `customers.read` | List customer addresses |
| `POST` | `/api/v1/customers/:customerId/addresses` | `customers.update` | Create customer address |
| `PATCH` | `/api/v1/customers/:customerId/addresses/:addressId` | `customers.update` | Update customer address |
| `DELETE` | `/api/v1/customers/:customerId/addresses/:addressId` | `customers.update` | Delete unreferenced customer address |
| `GET` | `/api/v1/customers/:customerId/contacts` | `customers.read` | List customer contacts |
| `POST` | `/api/v1/customers/:customerId/contacts` | `customers.update` | Create customer contact |
| `PATCH` | `/api/v1/customers/:customerId/contacts/:contactId` | `customers.update` | Update customer contact |
| `DELETE` | `/api/v1/customers/:customerId/contacts/:contactId` | `customers.update` | Delete unreferenced customer contact |
| `GET` | `/api/v1/customers/:customerId/activities` | `customers.read` | List paginated customer activity timeline |
| `GET` | `/api/v1/customers/:customerId/activities/:activityId` | `customers.read` | Get single customer activity entry |

---

## Detailed Endpoint Specifications

For full request/response payload examples, query parameter tables, validation rules, and error schemas, see [customers.md](file:///d:/Projects/finflow-enterprise/docs/api/customers.md).

### Key Standardized Error Codes

- `400 Bad Request`: Invalid UUID, invalid/empty body, invalid query params, or unexpected/protected fields (`organizationId`, `createdBy`, `customerCode`, etc.).
- `401 Unauthorized`: Missing or invalid JWT access token.
- `403 Forbidden`: Missing/inactive organization membership, suspended organization, or missing RBAC permission (`customers.*`).
- `404 Not Found`: Customer, address, contact, or activity does not exist, is archived (for details/subresource listing), or belongs to another organization.
- `409 Conflict`: Mutation attempted on an `ARCHIVED` customer, duplicate contact email on the same customer, customer code allocation conflict after bounded retries, or deletion blocked by `P2003` foreign-key references.
- `500 Internal Server Error`: Unexpected server or database error (no stack traces or SQL details exposed).
