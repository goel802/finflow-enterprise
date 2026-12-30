# Commission Calculation Design

> **Implementation Status:** Data representation (`Decimal(18,4)`, `Decimal(9,4)`, `calculationSnapshot`) is **Implemented** in Phase 7.1. The calculation engine service is **Planned (Phase 7.2+)**.

## 1. Calculation Types (`CommissionCalculationType`)

1. **`FIXED_AMOUNT`**:
   - Awards a fixed monetary amount (`commissionValue`) per eligible source transaction.
   - `commissionRate` on `PartnerCommission` is `null`.
2. **`PERCENTAGE`**:
   - Awards `(baseAmount * commissionValue) / 100`.
   - `commissionValue` is stored as a percentage (e.g., `10.0000` for 10%).
   - `minimumAmount` and `maximumAmount` act as floor/cap bounds after calculation.
3. **`TIERED`**:
   - Evaluates structured, Zod-validated tier brackets in `CommissionRule.conditions.tiers`:
     ```json
     {
       "currency": "INR",
       "tiers": [
         { "minBaseAmount": "0.0000", "maxBaseAmount": "100000.0000", "ratePercent": "5.0000" },
         { "minBaseAmount": "100000.0001", "maxBaseAmount": "500000.0000", "ratePercent": "8.0000" },
         { "minBaseAmount": "500000.0001", "maxBaseAmount": null, "ratePercent": "12.0000" }
       ]
     }
     ```
   - Never executes arbitrary code or `eval` on `conditions` JSON; only whitelisted schema keys are evaluated by the future calculation service.

---

## 2. Rule Priority & Conflict Resolution

- Rules within a `CommissionPlan` are ordered by `priority ASC, id ASC` (lower integer = higher priority).
- By default, **first-matching active rule** applies per `(partnerId, sourceType, sourceReferenceId)` unless a plan explicitly enables multi-rule stacking in Phase 7.2+.
- Modifying or deactivating a `CommissionRule` **never** retroactively recalculates existing `PartnerCommission` rows because each ledger entry stores its own immutable `calculationSnapshot`.

---

## 3. Financial Precision & Rounding Rules

- **Monetary Columns:** PostgreSQL `NUMERIC(18,4)` (`@db.Decimal(18,4)`) for `baseAmount`, `commissionAmount`, `paidAmount`, `CommissionRule.commissionValue`, `minimumAmount`, `maximumAmount`, and `CommissionAdjustment.amount`.
- **Rate Column:** PostgreSQL `NUMERIC(9,4)` (`@db.Decimal(9,4)`) for `commissionRate`.
- **Currency:** 3-character ISO-4217 code (`VarChar(3)`, default `"INR"`).
- **Rounding Policy (for Phase 7.2+ calculation engine):**
  - Use exact decimal arithmetic (e.g., `Decimal.js` / Prisma `Decimal`) — **never** native IEEE-754 floating-point math.
  - Round intermediate calculations to 4 decimal places (`ROUND_HALF_EVEN` / banker's rounding) and final payable currency amounts to 2 decimal places when settling payouts.

---

## 4. Calculation Snapshot (`calculationSnapshot`)

Every `PartnerCommission` stores a `JsonB` snapshot capturing:
- `planId`, `planCode`, `planName`
- `ruleId`, `ruleName`, `calculationType`, `priority`
- `inputs`: `baseAmount`, `currency`, `sourceType`, `sourceReferenceId`
- `appliedRate` / `appliedTier` / `floorApplied` / `capApplied`
- `roundingMode` and `calculatedAt`

This guarantees full auditability even if the underlying plan or rule is later edited or archived.
