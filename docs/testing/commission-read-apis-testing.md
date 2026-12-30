# Commission Read APIs Testing

- **Test File:** [commission-read.api.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-read.api.test.ts)
- **Test Database:** `finflow_enterprise_test` (`.env.test`).
- **Covered Scenarios:**
  1. Commission listing with search (`Apex`), status filtering, sorting, and pagination.
  2. Commission details with `adjustmentSummary`, exclusion of `taxId`, and `payouts: []` (`NOT_IMPLEMENTED`).
  3. Status history and activity timeline pagination and ordering.
  4. Multi-currency financial summary (`INR` and `USD` separated), exclusion of `CANCELLED` commissions from monetary totals, and exclusion of `PENDING` adjustments from effective totals.
  5. Security: `limit > 100` (`400`), `organizationId` query param tampering (`400`), cross-tenant access (`404`), and unauthenticated access (`401`).
