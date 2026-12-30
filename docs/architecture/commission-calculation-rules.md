# Commission Calculation Rules & Eligibility Policy

## 1. Partner Eligibility Policy

A partner is eligible for commission calculation **only** when:
1. Partner exists in the authenticated `organizationId`.
2. `deletedAt === null` (not archived).
3. `status === "ACTIVE"`.
4. `verificationStatus === "VERIFIED"`.

## 2. Plan Resolution Policy

- If `commissionPlanId` is supplied, the plan must belong to `organizationId`, be `ACTIVE`, not archived, and satisfy `effectiveFrom <= earnedAt <= effectiveTo` (when `effectiveTo` is non-null).
- If `commissionPlanId` is omitted, the engine looks for `ACTIVE` plans covering `earnedAt`. If **zero** match → `404 COMMISSION_PLAN_NOT_FOUND`. If **more than one** matches → `422 INVALID_COMMISSION_CONFIGURATION` (deterministic: never guesses between overlapping active plans).

## 3. Rule Resolution & Tier Policy

- Rules are evaluated in deterministic order: `priority ASC, id ASC`.
- **Single-rule policy:** The first active rule whose `conditions.currency` and `conditions.sourceTypes` (when configured) match the request is selected.
- **Tiered calculation policy:** **Bracket-based** (per Phase 7.2). The entire `baseAmount` is multiplied by the `rate` of the matching bracket (`minAmount <= baseAmount <= maxAmount`).
