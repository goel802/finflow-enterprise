# Commission Data Model

> **Implementation Status:** Implemented in `apps/api/prisma/schema.prisma` and applied via migration `20261230153325_add_commission_management_models`.

## 1. Enums

- **`CommissionPlanStatus`**: `DRAFT`, `ACTIVE`, `INACTIVE`, `ARCHIVED`
- **`CommissionCalculationType`**: `FIXED_AMOUNT`, `PERCENTAGE`, `TIERED`
- **`CommissionSourceType`**: `INVOICE`, `PAYMENT`, `SUBSCRIPTION`, `REFERRAL`, `MANUAL`, `OTHER`
- **`PartnerCommissionStatus`**: `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `ON_HOLD`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`
- **`CommissionAdjustmentType`**: `ADDITION`, `DEDUCTION`, `REVERSAL`
- **`CommissionAdjustmentStatus`**: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`
- **`CommissionActivityType`**: `PLAN_CREATED`, `PLAN_UPDATED`, `PLAN_ACTIVATED`, `PLAN_DEACTIVATED`, `PLAN_ARCHIVED`, `RULE_CREATED`, `RULE_UPDATED`, `RULE_DEACTIVATED`, `COMMISSION_CREATED`, `COMMISSION_SUBMITTED`, `COMMISSION_APPROVED`, `COMMISSION_REJECTED`, `COMMISSION_PUT_ON_HOLD`, `COMMISSION_RELEASED`, `COMMISSION_CANCELLED`, `COMMISSION_ADJUSTMENT_REQUESTED`, `COMMISSION_ADJUSTMENT_APPROVED`, `COMMISSION_ADJUSTMENT_REJECTED`, `COMMISSION_PAYMENT_RECORDED`

---

## 2. Tables & Key Constraints

### `commission_plans` (`CommissionPlan`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `planCode` (`VarChar(64)`), `name` (`VarChar(150)`), `description`, `status` (default `DRAFT`), `effectiveFrom`, `effectiveTo`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`, `deletedAt`
- **Unique Constraints:** `(id, organizationId)`, `(organizationId, planCode)`
- **Indexes:** `(organizationId, status)`, `(organizationId, effectiveFrom, effectiveTo)`, `(organizationId, deletedAt)`, `(organizationId, createdAt)`

### `commission_rules` (`CommissionRule`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `commissionPlanId` (`UUID`), `name` (`VarChar(150)`), `description`, `calculationType`, `commissionValue` (`Decimal(18,4)`), `minimumAmount` (`Decimal(18,4)`), `maximumAmount` (`Decimal(18,4)`), `priority` (`Int`, default `100`), `conditions` (`JsonB`), `isActive` (default `true`), `createdAt`, `updatedAt`
- **Foreign Keys:** `(commissionPlanId, organizationId) -> commission_plans(id, organizationId)` (`ON DELETE RESTRICT`)
- **Unique Constraints:** `(id, organizationId)`
- **Indexes:** `(organizationId, commissionPlanId)`, `(commissionPlanId, isActive, priority)`

### `partner_commissions` (`PartnerCommission`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `partnerId` (`UUID`), `commissionPlanId` (`UUID`), `commissionRuleId` (`UUID?`), `commissionReference` (`VarChar(64)`), `sourceType`, `sourceReferenceId` (`VarChar(128)`), `sourceReferenceCode` (`VarChar(100)?`), `baseAmount` (`Decimal(18,4)`), `commissionType`, `commissionRate` (`Decimal(9,4)?`), `commissionAmount` (`Decimal(18,4)`), `paidAmount` (`Decimal(18,4)`, default `0`), `currency` (`VarChar(3)`, default `"INR"`), `calculationSnapshot` (`JsonB`), `status` (default `DRAFT`), `earnedAt`, `submittedAt`, `reviewedAt`, `reviewedBy`, `approvedAt`, `approvedBy`, `rejectedAt`, `rejectedBy`, `rejectionReason`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`
- **Foreign Keys:**
  - `(partnerId, organizationId) -> partners(id, organizationId)` (`ON DELETE RESTRICT`)
  - `(commissionPlanId, organizationId) -> commission_plans(id, organizationId)` (`ON DELETE RESTRICT`)
  - `(commissionRuleId, organizationId) -> commission_rules(id, organizationId)` (`ON DELETE RESTRICT`)
- **Unique Constraints:** `(id, organizationId)`, `(organizationId, commissionReference)`, `(organizationId, partnerId, sourceType, sourceReferenceId, commissionRuleId)`
- **Indexes:** `(organizationId, partnerId)`, `(organizationId, status)`, `(organizationId, earnedAt)`, `(organizationId, createdAt)`, `(organizationId, commissionPlanId)`, `(organizationId, commissionRuleId)`, `(organizationId, sourceReferenceId)`

### `commission_adjustments` (`CommissionAdjustment`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `partnerCommissionId` (`UUID`), `adjustmentReference` (`VarChar(64)`), `adjustmentType`, `amount` (`Decimal(18,4)`), `reason` (`VarChar(500)`), `status` (default `PENDING`), `requestedBy`, `reviewedBy`, `reviewedAt`, `createdAt`, `updatedAt`
- **Foreign Keys:** `(partnerCommissionId, organizationId) -> partner_commissions(id, organizationId)` (`ON DELETE RESTRICT`)
- **Unique Constraints:** `(id, organizationId)`, `(organizationId, adjustmentReference)`
- **Indexes:** `(organizationId, partnerCommissionId)`, `(organizationId, status)`, `(organizationId, createdAt)`

### `commission_status_history` (`CommissionStatusHistory`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `partnerCommissionId` (`UUID`), `previousStatus`, `newStatus`, `changedBy`, `reason`, `metadata` (`JsonB`), `createdAt`
- **Foreign Keys:** `(partnerCommissionId, organizationId) -> partner_commissions(id, organizationId)` (`ON DELETE RESTRICT`)
- **Indexes:** `(organizationId, partnerCommissionId, createdAt)`, `(partnerCommissionId, createdAt)`, `(changedBy)`

### `commission_activities` (`CommissionActivity`)
- **Primary Key:** `id` (`UUID`)
- **Key Fields:** `organizationId`, `partnerCommissionId` (`UUID`), `actorUserId`, `activityType`, `description` (`VarChar(500)`), `metadata` (`JsonB`), `createdAt`
- **Foreign Keys:** `(partnerCommissionId, organizationId) -> partner_commissions(id, organizationId)` (`ON DELETE RESTRICT`)
- **Indexes:** `(organizationId, partnerCommissionId, createdAt)`, `(partnerCommissionId, createdAt)`, `(actorUserId)`
