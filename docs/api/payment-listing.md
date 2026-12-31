# Payment Listing API

## Endpoint

`GET /api/v1/payments`

- **Permission**: `payments.read`
- **Pagination**: `page` (default `1`), `limit` (default `20`, max `100`).
- **Search**: `search` (matches `paymentNumber`, `paymentReference`, `transactionReference`, and tenant-scoped customer `customerCode`, `businessName`, `firstName`, `lastName`, `email`).
- **Filters**: `status`, `paymentMethod`, `paymentSource`, `customerId`, `invoiceId` (active allocations), `currency`, `startDate`/`endDate` (`paymentDate`), `minAmount`/`maxAmount`.
- **Sorting**: `sortBy` allowlist (`createdAt`, `updatedAt`, `paymentDate`, `amount`, `paymentNumber`, `status`), `sortOrder` (`asc` | `desc`), deterministic `{ id: sortOrder }` tie-breaker.
