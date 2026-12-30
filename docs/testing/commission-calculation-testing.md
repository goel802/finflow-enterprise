# Commission Calculation Testing

- **Test File:** [commission-calculation.test.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/commissions/__tests__/commission-calculation.test.ts)
- **Database:** Dedicated test database (`finflow_enterprise_test` via `.env.test`).
- **Covered Scenarios:**
  1. Pure `FIXED_AMOUNT` calculator (valid, zero, floor/cap, negative rejection).
  2. Pure `PERCENTAGE` calculator (exact, `HALF_UP` rounding up/down, `> 100%` rejection).
  3. Pure `TIERED` bracket calculator (all boundaries, overlapping tier rejection, tier gap rejection, invalid currency).
  4. End-to-end `POST /api/v1/commissions/calculate` (snapshot, `PENDING_REVIEW` status, `COM-000001` code, `CommissionStatusHistory`, `CommissionActivity`).
  5. Idempotency & concurrency (repeated request `409 DUPLICATE_COMMISSION`, 3-way concurrent duplicate test yielding `[201, 409, 409]`).
  6. Eligibility, RBAC (`401`/`403`), cross-tenant isolation (`404`), and client-supplied `commissionAmount` tampering (`400`).
