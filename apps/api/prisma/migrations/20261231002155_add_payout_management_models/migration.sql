-- CreateEnum
CREATE TYPE "PayoutBatchStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PARTIALLY_COMPLETED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayoutPaymentMethod" AS ENUM ('BANK_TRANSFER', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'WIRE', 'ACH', 'OTHER');

-- CreateEnum
CREATE TYPE "PayoutApprovalAction" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayoutFailureCategory" AS ENUM ('BANK_VALIDATION', 'INSUFFICIENT_FUNDS', 'PROVIDER_ERROR', 'TIMEOUT', 'COMPLIANCE_HOLD', 'NETWORK', 'OTHER');

-- CreateEnum
CREATE TYPE "PayoutReconciliationStatus" AS ENUM ('PENDING', 'MATCHED', 'DISCREPANCY', 'UNMATCHED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PayoutActivityType" AS ENUM ('BATCH_CREATED', 'BATCH_SUBMITTED', 'BATCH_APPROVED', 'BATCH_REJECTED', 'BATCH_PROCESSING_STARTED', 'BATCH_COMPLETED', 'BATCH_PARTIALLY_COMPLETED', 'BATCH_FAILED', 'BATCH_CANCELLED', 'PAYOUT_CREATED', 'PAYOUT_INITIATED', 'PAYOUT_COMPLETED', 'PAYOUT_FAILED', 'PAYOUT_RETRIED', 'PAYOUT_CANCELLED', 'PAYOUT_RECONCILED');

-- CreateTable
CREATE TABLE "payout_batches" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "batchReference" VARCHAR(64) NOT NULL,
    "batchName" VARCHAR(150) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "totalAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "totalPayouts" INTEGER NOT NULL DEFAULT 0,
    "totalCommissionItems" INTEGER NOT NULL DEFAULT 0,
    "status" "PayoutBatchStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledDate" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" VARCHAR(500),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "payout_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutBatchId" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "payoutReference" VARCHAR(64) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "grossAmount" DECIMAL(18,4) NOT NULL,
    "adjustmentAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "netAmount" DECIMAL(18,4) NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "paymentMethod" "PayoutPaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "scheduledDate" TIMESTAMP(3),
    "initiatedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "failureReason" VARCHAR(500),
    "externalReference" VARCHAR(128),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_items" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutId" UUID NOT NULL,
    "partnerCommissionId" UUID NOT NULL,
    "commissionAmount" DECIMAL(18,4) NOT NULL,
    "adjustmentAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "payableAmount" DECIMAL(18,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_approvals" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutBatchId" UUID NOT NULL,
    "action" "PayoutApprovalAction" NOT NULL,
    "performedById" TEXT,
    "comments" VARCHAR(500),
    "previousStatus" "PayoutBatchStatus" NOT NULL,
    "newStatus" "PayoutBatchStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_status_history" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutBatchId" UUID,
    "payoutId" UUID,
    "previousStatus" VARCHAR(40),
    "newStatus" VARCHAR(40) NOT NULL,
    "reason" VARCHAR(500),
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_activities" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutBatchId" UUID,
    "payoutId" UUID,
    "activityType" "PayoutActivityType" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "performedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_failures" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutId" UUID NOT NULL,
    "failureCode" VARCHAR(64) NOT NULL,
    "failureMessage" VARCHAR(500) NOT NULL,
    "failureCategory" "PayoutFailureCategory" NOT NULL DEFAULT 'OTHER',
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_failures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_reconciliations" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutId" UUID NOT NULL,
    "reconciliationReference" VARCHAR(64) NOT NULL,
    "externalReference" VARCHAR(128),
    "expectedAmount" DECIMAL(18,4) NOT NULL,
    "actualAmount" DECIMAL(18,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "status" "PayoutReconciliationStatus" NOT NULL DEFAULT 'PENDING',
    "discrepancyAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "notes" VARCHAR(1000),
    "reconciledById" TEXT,
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_reconciliations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payout_batches_organizationId_status_idx" ON "payout_batches"("organizationId", "status");

-- CreateIndex
CREATE INDEX "payout_batches_organizationId_currency_idx" ON "payout_batches"("organizationId", "currency");

-- CreateIndex
CREATE INDEX "payout_batches_organizationId_scheduledDate_idx" ON "payout_batches"("organizationId", "scheduledDate");

-- CreateIndex
CREATE INDEX "payout_batches_organizationId_deletedAt_idx" ON "payout_batches"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "payout_batches_organizationId_createdAt_idx" ON "payout_batches"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payout_batches_id_organizationId_key" ON "payout_batches"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payout_batches_organizationId_batchReference_key" ON "payout_batches"("organizationId", "batchReference");

-- CreateIndex
CREATE INDEX "payouts_organizationId_payoutBatchId_idx" ON "payouts"("organizationId", "payoutBatchId");

-- CreateIndex
CREATE INDEX "payouts_organizationId_partnerId_idx" ON "payouts"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "payouts_organizationId_status_idx" ON "payouts"("organizationId", "status");

-- CreateIndex
CREATE INDEX "payouts_organizationId_createdAt_idx" ON "payouts"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_id_organizationId_key" ON "payouts"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_organizationId_payoutReference_key" ON "payouts"("organizationId", "payoutReference");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_organizationId_payoutBatchId_partnerId_key" ON "payouts"("organizationId", "payoutBatchId", "partnerId");

-- CreateIndex
CREATE INDEX "payout_items_organizationId_payoutId_idx" ON "payout_items"("organizationId", "payoutId");

-- CreateIndex
CREATE INDEX "payout_items_organizationId_partnerCommissionId_idx" ON "payout_items"("organizationId", "partnerCommissionId");

-- CreateIndex
CREATE UNIQUE INDEX "payout_items_id_organizationId_key" ON "payout_items"("id", "organizationId");

-- CreateIndex
CREATE INDEX "payout_approvals_organizationId_payoutBatchId_createdAt_idx" ON "payout_approvals"("organizationId", "payoutBatchId", "createdAt");

-- CreateIndex
CREATE INDEX "payout_approvals_performedById_idx" ON "payout_approvals"("performedById");

-- CreateIndex
CREATE INDEX "payout_status_history_organizationId_payoutBatchId_createdA_idx" ON "payout_status_history"("organizationId", "payoutBatchId", "createdAt");

-- CreateIndex
CREATE INDEX "payout_status_history_organizationId_payoutId_createdAt_idx" ON "payout_status_history"("organizationId", "payoutId", "createdAt");

-- CreateIndex
CREATE INDEX "payout_status_history_changedById_idx" ON "payout_status_history"("changedById");

-- CreateIndex
CREATE INDEX "payout_activities_organizationId_payoutBatchId_createdAt_idx" ON "payout_activities"("organizationId", "payoutBatchId", "createdAt");

-- CreateIndex
CREATE INDEX "payout_activities_organizationId_payoutId_createdAt_idx" ON "payout_activities"("organizationId", "payoutId", "createdAt");

-- CreateIndex
CREATE INDEX "payout_activities_performedById_idx" ON "payout_activities"("performedById");

-- CreateIndex
CREATE INDEX "payout_failures_organizationId_payoutId_occurredAt_idx" ON "payout_failures"("organizationId", "payoutId", "occurredAt");

-- CreateIndex
CREATE INDEX "payout_failures_organizationId_retryable_resolvedAt_idx" ON "payout_failures"("organizationId", "retryable", "resolvedAt");

-- CreateIndex
CREATE INDEX "payout_reconciliations_organizationId_payoutId_idx" ON "payout_reconciliations"("organizationId", "payoutId");

-- CreateIndex
CREATE INDEX "payout_reconciliations_organizationId_status_idx" ON "payout_reconciliations"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payout_reconciliations_id_organizationId_key" ON "payout_reconciliations"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payout_reconciliations_organizationId_reconciliationReferen_key" ON "payout_reconciliations"("organizationId", "reconciliationReference");

-- AddForeignKey
ALTER TABLE "payout_batches" ADD CONSTRAINT "payout_batches_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_batches" ADD CONSTRAINT "payout_batches_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_batches" ADD CONSTRAINT "payout_batches_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payoutBatchId_organizationId_fkey" FOREIGN KEY ("payoutBatchId", "organizationId") REFERENCES "payout_batches"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_partnerCommissionId_organizationId_fkey" FOREIGN KEY ("partnerCommissionId", "organizationId") REFERENCES "partner_commissions"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_approvals" ADD CONSTRAINT "payout_approvals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_approvals" ADD CONSTRAINT "payout_approvals_payoutBatchId_organizationId_fkey" FOREIGN KEY ("payoutBatchId", "organizationId") REFERENCES "payout_batches"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_approvals" ADD CONSTRAINT "payout_approvals_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_status_history" ADD CONSTRAINT "payout_status_history_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_status_history" ADD CONSTRAINT "payout_status_history_payoutBatchId_organizationId_fkey" FOREIGN KEY ("payoutBatchId", "organizationId") REFERENCES "payout_batches"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_status_history" ADD CONSTRAINT "payout_status_history_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_status_history" ADD CONSTRAINT "payout_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_activities" ADD CONSTRAINT "payout_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_activities" ADD CONSTRAINT "payout_activities_payoutBatchId_organizationId_fkey" FOREIGN KEY ("payoutBatchId", "organizationId") REFERENCES "payout_batches"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_activities" ADD CONSTRAINT "payout_activities_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_activities" ADD CONSTRAINT "payout_activities_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_failures" ADD CONSTRAINT "payout_failures_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_failures" ADD CONSTRAINT "payout_failures_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_reconciledById_fkey" FOREIGN KEY ("reconciledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enforce single active payout allocation per commission while preserving cancelled allocation history
CREATE UNIQUE INDEX "payout_items_active_commission_key" ON "payout_items"("organizationId", "partnerCommissionId") WHERE "isActive" = true;

-- Enforce XOR target reference on payout_status_history (must reference either a batch or a payout)
ALTER TABLE "payout_status_history" ADD CONSTRAINT "payout_status_history_target_xor_chk" CHECK (("payoutBatchId" IS NOT NULL AND "payoutId" IS NULL) OR ("payoutBatchId" IS NULL AND "payoutId" IS NOT NULL));
