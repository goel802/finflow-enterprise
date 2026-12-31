# Invoice Details API

## Endpoint

`GET /api/v1/invoices/:invoiceId`

## Authentication & Authorization

- **Authentication**: Bearer JWT (`authenticate`).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext`).
- **Permission**: `invoices.read` (`requirePermission("invoices.read")`).

## Response Structure

Returns the complete invoice scoped to `organizationId` and `deletedAt IS NULL` (or `404 Not Found` if missing or cross-tenant):

- **Header**: `id`, `version`, `invoiceNumber`, `invoiceReference`, `status`, `isOverdue`, `currency`, `issueDate`, `dueDate`, `supplyDate`, `placeOfSupply`, `notes`, `termsAndConditions`.
- **Financials**: `subtotal`, `discountTotal`, `taxableAmount`, `taxTotal`, `totalAmount`, `amountPaid`, `balanceDue` (all `Decimal(18, 4)` strings).
- **Snapshots**: `customerSnapshot`, `billingAddressSnapshot`, `shippingAddressSnapshot`.
- **Items & Breakdowns**: `items` (ordered by `lineNumber`, including item `taxes`), `invoiceTaxes`, `discounts`.
- **Audit**: `createdById`, `updatedById`, `createdAt`, `updatedAt`, `statusHistory` (ascending), `activities` (ascending).
