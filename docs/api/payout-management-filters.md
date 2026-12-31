# Payout Management Filters & Sorting Reference (Phase 8.8)

## `GET /api/v1/payouts`
- **Pagination:** `page` (default `1`), `limit` (default `10`, max `100`).
- **Search:** `search` matches `payoutReference`, `externalReference`, `batchReference`, `partnerCode`, `businessName`, `firstName`, `lastName` (case-insensitive).
- **Filters:** `status`, `batchId`, `partnerId`, `currency`, `paymentMethod`, `processingStatus`, `reconciliationStatus`, `hasRetryableFailure` (`true` | `false`), `dateFrom`, `dateTo`, `scheduledDateFrom`, `scheduledDateTo`, `minAmount`, `maxAmount`.
- **Sort Allowlist (`sortBy`):** `createdAt`, `updatedAt`, `payoutReference`, `netAmount`, `grossAmount`, `scheduledDate`, `scheduledAt`, `status`.
- **Sort Order:** `asc` | `desc`.

## `GET /api/v1/payouts/:payoutId/items`
- **Filters:** `search` (`commissionReference`), `commissionStatus`, `sourceType`, `dateFrom`, `dateTo`, `minAmount`, `maxAmount`.
- **Sort Allowlist (`sortBy`):** `createdAt`, `payableAmount`, `commissionAmount`.

## `GET /api/v1/payouts/batches`
- **Filters:** `search`, `status`, `currency`, `createdById`, `dateFrom`, `dateTo`, `minAmount`, `maxAmount`, `scheduledDateFrom`, `scheduledDateTo`.
- **Sort Allowlist (`sortBy`):** `createdAt`, `updatedAt`, `batchReference`, `batchName`, `totalAmount`, `scheduledDate`, `status`.
