# Payout Management Read APIs Testing Guide (Phase 8.8)

## Test Suite
- File: `apps/api/src/modules/payouts/__tests__/payout-read.api.test.ts`
- Database: Dedicated `finflow_enterprise_test` database via `.env.test`.

## Covered Scenarios
1. **Extended Listing & Batch Details:** `paymentMethod`, `processingStatus`, `reconciliationStatus`, `externalReference` search, `scheduledAt` sort alias, `limit > 100` rejection (`400`), invalid `sortBy` rejection (`400`), and batch `processingSummary`/`reconciliationSummary`/`totalsByCurrency`.
2. **Enriched Details & Items:** Processing/reconciliation/commission item summaries, sensitive field masking (`accountNumberEncrypted` excluded), and `commissionStatus`/`sourceType` item filtering.
3. **History & Activities:** Deterministic chronological ordering across `PayoutStatusHistory` + `PayoutActivity`, and `activityType` filtering.
4. **Dashboard Summary & Security:** Per-currency `Prisma.Decimal` aggregation, empty-organization summary behavior, and `404` cross-tenant isolation.
