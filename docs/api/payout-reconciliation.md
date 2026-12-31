# Payout Reconciliation API (Phase 8.7)

## Overview
Organization-scoped REST APIs for reconciling completed payouts against sandbox provider results or manual external statement entries, reviewing discrepancies, resolving variances, and viewing multi-currency reconciliation summaries.

## Permissions & Authentication
All endpoints require:
1. `authenticate` (JWT Bearer token)
2. `resolveOrganizationContext` (`x-organization-id` header)
3. `requirePermission(...)`:
   - `payouts.read`: Pending list, reconciliation list, details, summary
   - `payouts.process`: Create reconciliation, review discrepancy
   - `payouts.approve`: Resolve discrepancy

---

## Endpoints

### 1. List Payouts Pending Reconciliation
`GET /api/v1/payouts/reconciliation/pending`

Query parameters: `page`, `limit` (max 100), `batchId`, `partnerId`, `currency`, `completedFrom`, `completedTo`, `sortBy`, `sortOrder`.

### 2. Create Reconciliation Record
`POST /api/v1/payouts/:payoutId/reconciliation`

Request body:
```json
{
  "externalReference": "STMT-2026-1234",
  "actualAmount": "10000.00",
  "currency": "INR",
  "reconciliationSource": "MANUAL_STATEMENT",
  "statementDate": "2026-12-31",
  "notes": "Matched against bank statement"
}
```
> Note: `expectedAmount` cannot be supplied by clients; it is always read from the persisted `Payout.netAmount`.

### 3. List Reconciliations
`GET /api/v1/payouts/reconciliation`

Query parameters: `page`, `limit` (max 100), `search`, `status`, `currency`, `partnerId`, `batchId`, `dateFrom`, `dateTo`, `minAmount`, `maxAmount`, `sortBy`, `sortOrder`.

### 4. Get Reconciliation Details
`GET /api/v1/payouts/reconciliation/:reconciliationId`

Returns reconciliation metadata, expected/actual/difference amounts, related payout & batch, latest processing attempt reference, and append-only `PayoutActivity` history.

### 5. Review Discrepancy
`POST /api/v1/payouts/reconciliation/:reconciliationId/review`

Request body:
```json
{
  "action": "START_REVIEW",
  "comments": "Investigating bank wire deduction"
}
```
Supports `action`: `START_REVIEW` (`DISCREPANCY` → `UNDER_REVIEW`) or `REJECT` (`DISCREPANCY` | `UNDER_REVIEW` → `REJECTED`, requires `reason`).

### 6. Resolve Discrepancy
`POST /api/v1/payouts/reconciliation/:reconciliationId/resolve`

Request body:
```json
{
  "resolutionType": "CONFIRMED_EXTERNAL_CHARGE",
  "resolutionReason": "Bank wire fee of INR 50 confirmed on statement",
  "resolutionNotes": "Verified with treasury statement",
  "supportingReference": "BANK-ADVICE-9981"
}
```

### 7. Reconciliation Summary
`GET /api/v1/payouts/reconciliation/summary`

Query parameters: `dateFrom`, `dateTo`, `currency`. Returns counts and monetary totals grouped strictly by `currency`.
