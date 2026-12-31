# Payout Reconciliation Testing Guide (Phase 8.7)

## Test Suite
- File: `apps/api/src/modules/payouts/__tests__/payout-reconciliation.api.test.ts`
- Database: Dedicated `finflow_enterprise_test` database via `.env.test`.

## Covered Scenarios
1. **Reconciliation Creation:** Pending list filtering, exclusion of `FAILED` payouts, exact match (`MATCHED`), lower/higher actual amounts (`DISCREPANCY`), currency mismatch (`400`), invalid negative amounts (`400`), strict rejection of client-supplied `expectedAmount` (`400`), duplicate protection (`409`).
2. **Discrepancy Review & Resolution:** `DISCREPANCY` → `UNDER_REVIEW` → `RESOLVED`, missing `resolutionReason` validation (`400`), RBAC `403` for `FINANCE_EXECUTIVE`, immutability of `RESOLVED` records (`409`), and preservation of `Payout` and `PartnerCommission` amounts.
3. **Tenant Isolation & Concurrency:** Cross-organization `404` isolation, simultaneous `Promise.all` reconciliation attempts (`201` + `409`), and multi-currency (`INR` + `USD`) summary aggregation without mixing currencies.
