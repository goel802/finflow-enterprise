-- CreateEnum
CREATE TYPE "CommissionPlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CommissionCalculationType" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE', 'TIERED');

-- CreateEnum
CREATE TYPE "CommissionSourceType" AS ENUM ('INVOICE', 'PAYMENT', 'SUBSCRIPTION', 'REFERRAL', 'MANUAL', 'OTHER');

-- CreateEnum
CREATE TYPE "PartnerCommissionStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'ON_HOLD', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommissionAdjustmentType" AS ENUM ('ADDITION', 'DEDUCTION', 'REVERSAL');

-- CreateEnum
CREATE TYPE "CommissionAdjustmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommissionActivityType" AS ENUM ('PLAN_CREATED', 'PLAN_UPDATED', 'PLAN_ACTIVATED', 'PLAN_DEACTIVATED', 'PLAN_ARCHIVED', 'RULE_CREATED', 'RULE_UPDATED', 'RULE_DEACTIVATED', 'COMMISSION_CREATED', 'COMMISSION_SUBMITTED', 'COMMISSION_APPROVED', 'COMMISSION_REJECTED', 'COMMISSION_PUT_ON_HOLD', 'COMMISSION_RELEASED', 'COMMISSION_CANCELLED', 'COMMISSION_ADJUSTMENT_REQUESTED', 'COMMISSION_ADJUSTMENT_APPROVED', 'COMMISSION_ADJUSTMENT_REJECTED', 'COMMISSION_PAYMENT_RECORDED');

-- CreateTable
CREATE TABLE "commission_plans" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planCode" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "status" "CommissionPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "commission_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_rules" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "commissionPlanId" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "calculationType" "CommissionCalculationType" NOT NULL,
    "commissionValue" DECIMAL(18,4) NOT NULL,
    "minimumAmount" DECIMAL(18,4),
    "maximumAmount" DECIMAL(18,4),
    "priority" INTEGER NOT NULL DEFAULT 100,
    "conditions" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_commissions" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerId" UUID NOT NULL,
    "commissionPlanId" UUID NOT NULL,
    "commissionRuleId" UUID,
    "commissionReference" VARCHAR(64) NOT NULL,
    "sourceType" "CommissionSourceType" NOT NULL,
    "sourceReferenceId" VARCHAR(128) NOT NULL,
    "sourceReferenceCode" VARCHAR(100),
    "baseAmount" DECIMAL(18,4) NOT NULL,
    "commissionType" "CommissionCalculationType" NOT NULL,
    "commissionRate" DECIMAL(9,4),
    "commissionAmount" DECIMAL(18,4) NOT NULL,
    "paidAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "calculationSnapshot" JSONB NOT NULL,
    "status" "PartnerCommissionStatus" NOT NULL DEFAULT 'DRAFT',
    "earnedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedBy" TEXT,
    "rejectionReason" VARCHAR(500),
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_adjustments" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerCommissionId" UUID NOT NULL,
    "adjustmentReference" VARCHAR(64) NOT NULL,
    "adjustmentType" "CommissionAdjustmentType" NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "CommissionAdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "requestedBy" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_status_history" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerCommissionId" UUID NOT NULL,
    "previousStatus" "PartnerCommissionStatus",
    "newStatus" "PartnerCommissionStatus" NOT NULL,
    "changedBy" TEXT,
    "reason" VARCHAR(500),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_activities" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerCommissionId" UUID NOT NULL,
    "actorUserId" TEXT,
    "activityType" "CommissionActivityType" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "commission_plans_organizationId_status_idx" ON "commission_plans"("organizationId", "status");

-- CreateIndex
CREATE INDEX "commission_plans_organizationId_effectiveFrom_effectiveTo_idx" ON "commission_plans"("organizationId", "effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE INDEX "commission_plans_organizationId_deletedAt_idx" ON "commission_plans"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "commission_plans_organizationId_createdAt_idx" ON "commission_plans"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "commission_plans_id_organizationId_key" ON "commission_plans"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_plans_organizationId_planCode_key" ON "commission_plans"("organizationId", "planCode");

-- CreateIndex
CREATE INDEX "commission_rules_organizationId_commissionPlanId_idx" ON "commission_rules"("organizationId", "commissionPlanId");

-- CreateIndex
CREATE INDEX "commission_rules_commissionPlanId_isActive_priority_idx" ON "commission_rules"("commissionPlanId", "isActive", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "commission_rules_id_organizationId_key" ON "commission_rules"("id", "organizationId");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_partnerId_idx" ON "partner_commissions"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_status_idx" ON "partner_commissions"("organizationId", "status");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_earnedAt_idx" ON "partner_commissions"("organizationId", "earnedAt");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_createdAt_idx" ON "partner_commissions"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_commissionPlanId_idx" ON "partner_commissions"("organizationId", "commissionPlanId");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_commissionRuleId_idx" ON "partner_commissions"("organizationId", "commissionRuleId");

-- CreateIndex
CREATE INDEX "partner_commissions_organizationId_sourceReferenceId_idx" ON "partner_commissions"("organizationId", "sourceReferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "partner_commissions_id_organizationId_key" ON "partner_commissions"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "partner_commissions_organizationId_commissionReference_key" ON "partner_commissions"("organizationId", "commissionReference");

-- CreateIndex
CREATE UNIQUE INDEX "partner_commissions_organizationId_partnerId_sourceType_sou_key" ON "partner_commissions"("organizationId", "partnerId", "sourceType", "sourceReferenceId", "commissionRuleId");

-- CreateIndex
CREATE INDEX "commission_adjustments_organizationId_partnerCommissionId_idx" ON "commission_adjustments"("organizationId", "partnerCommissionId");

-- CreateIndex
CREATE INDEX "commission_adjustments_organizationId_status_idx" ON "commission_adjustments"("organizationId", "status");

-- CreateIndex
CREATE INDEX "commission_adjustments_organizationId_createdAt_idx" ON "commission_adjustments"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "commission_adjustments_id_organizationId_key" ON "commission_adjustments"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_adjustments_organizationId_adjustmentReference_key" ON "commission_adjustments"("organizationId", "adjustmentReference");

-- CreateIndex
CREATE INDEX "commission_status_history_organizationId_partnerCommissionI_idx" ON "commission_status_history"("organizationId", "partnerCommissionId", "createdAt");

-- CreateIndex
CREATE INDEX "commission_status_history_partnerCommissionId_createdAt_idx" ON "commission_status_history"("partnerCommissionId", "createdAt");

-- CreateIndex
CREATE INDEX "commission_status_history_changedBy_idx" ON "commission_status_history"("changedBy");

-- CreateIndex
CREATE INDEX "commission_activities_organizationId_partnerCommissionId_cr_idx" ON "commission_activities"("organizationId", "partnerCommissionId", "createdAt");

-- CreateIndex
CREATE INDEX "commission_activities_partnerCommissionId_createdAt_idx" ON "commission_activities"("partnerCommissionId", "createdAt");

-- CreateIndex
CREATE INDEX "commission_activities_actorUserId_idx" ON "commission_activities"("actorUserId");

-- AddForeignKey
ALTER TABLE "commission_plans" ADD CONSTRAINT "commission_plans_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_plans" ADD CONSTRAINT "commission_plans_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_plans" ADD CONSTRAINT "commission_plans_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_commissionPlanId_organizationId_fkey" FOREIGN KEY ("commissionPlanId", "organizationId") REFERENCES "commission_plans"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_commissionPlanId_organizationId_fkey" FOREIGN KEY ("commissionPlanId", "organizationId") REFERENCES "commission_plans"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_commissionRuleId_organizationId_fkey" FOREIGN KEY ("commissionRuleId", "organizationId") REFERENCES "commission_rules"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_rejectedBy_fkey" FOREIGN KEY ("rejectedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_commissions" ADD CONSTRAINT "partner_commissions_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_partnerCommissionId_organizationId_fkey" FOREIGN KEY ("partnerCommissionId", "organizationId") REFERENCES "partner_commissions"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustments" ADD CONSTRAINT "commission_adjustments_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_status_history" ADD CONSTRAINT "commission_status_history_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_status_history" ADD CONSTRAINT "commission_status_history_partnerCommissionId_organization_fkey" FOREIGN KEY ("partnerCommissionId", "organizationId") REFERENCES "partner_commissions"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_status_history" ADD CONSTRAINT "commission_status_history_changedBy_fkey" FOREIGN KEY ("changedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_activities" ADD CONSTRAINT "commission_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_activities" ADD CONSTRAINT "commission_activities_partnerCommissionId_organizationId_fkey" FOREIGN KEY ("partnerCommissionId", "organizationId") REFERENCES "partner_commissions"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_activities" ADD CONSTRAINT "commission_activities_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
