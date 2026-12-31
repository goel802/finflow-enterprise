# Invoice Details API

## Endpoint

`GET /api/v1/invoices/:invoiceId`

## Authentication & Authorization

- **Authentication**: Bearer JWT (`authenticate`).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext`).
- **Permission**: `invoices.read` (`requirePermission("invoices.read")`).

## Behavior

- Scoped strictly to `organizationId` and `deletedAt IS NULL`.
- Returns `404 Not Found` if the invoice does not exist or belongs to another organization.
- Returns persisted `customerSnapshot`, `billingAddressSnapshot`, `shippingAddressSnapshot`, `items` (ordered by `lineNumber`), item `taxes`, `invoiceTaxes`, and `discounts` without recalculating from mutable master data.
- Includes derived `isOverdue` boolean.
