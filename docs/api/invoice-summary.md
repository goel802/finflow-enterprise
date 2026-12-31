# Invoice Summary API

## Endpoint

`GET /api/v1/invoices/summary`

## Authentication & Authorization

- **Authentication**: Bearer JWT (`authenticate`).
- **Tenant Context**: `x-organization-id` header (`resolveOrganizationContext`).
- **Permission**: `invoices.read` (`requirePermission("invoices.read")`).

## Query Parameters

Optional filters (`.strict()`): `currency`, `customerId`, `issueDateFrom`, `issueDateTo`.

## Financial & Status Semantics

- **Status Counts**: `total`, `draft`, `pendingApproval`, `approved`, `rejected`, `issued`, `partiallyPaid`, `paid`, `overdue` (derived), `cancelled`, `void`.
- **Monetary Totals (`totalsByCurrency`)**:
  - Grouped by `currency` — amounts from different currencies are **never** summed together.
  - Computed with `Prisma.Decimal` aggregations (`_sum`) and formatted to 4 decimal places.
  - Only active revenue statuses (`ISSUED`, `PARTIALLY_PAID`, `PAID`) are included in `totalInvoicedAmount`, `totalPaidAmount`, and `totalOutstandingAmount`. `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `CANCELLED`, and `VOID` invoices are excluded from revenue totals.
