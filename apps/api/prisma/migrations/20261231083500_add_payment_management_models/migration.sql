-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE', 'CARD', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentSource" AS ENUM ('MANUAL', 'OFFLINE', 'PAYMENT_GATEWAY', 'SYSTEM');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentRefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentActivityType" AS ENUM ('PAYMENT_RECORDED', 'PAYMENT_UPDATED', 'PAYMENT_PROCESSING_STARTED', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'PAYMENT_CANCELLED', 'PAYMENT_ALLOCATED', 'PAYMENT_ALLOCATION_REVERSED', 'PAYMENT_REFUND_REQUESTED', 'PAYMENT_REFUND_PROCESSING', 'PAYMENT_REFUND_SUCCEEDED', 'PAYMENT_REFUND_FAILED', 'PAYMENT_REFUND_CANCELLED', 'PAYMENT_REVERSED', 'PAYMENT_STATUS_CHANGED');

-- CreateEnum
CREATE TYPE "PaymentProviderEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED');

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "paymentNumber" VARCHAR(64),
    "paymentReference" VARCHAR(64) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "amount" DECIMAL(18,4) NOT NULL,
    "allocatedAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unallocatedAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "refundedAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "paymentSource" "PaymentSource" NOT NULL DEFAULT 'MANUAL',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3),
    "transactionReference" VARCHAR(128),
    "providerName" VARCHAR(64),
    "providerReference" VARCHAR(128),
    "failureReason" VARCHAR(500),
    "notes" TEXT,
    "metadata" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "allocatedAmount" DECIMAL(18,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "allocationDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "reversedAt" TIMESTAMP(3),
    "reversedById" TEXT,
    "reversalReason" VARCHAR(500),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_status_history" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,
    "previousStatus" "PaymentStatus",
    "newStatus" "PaymentStatus" NOT NULL,
    "reason" VARCHAR(500),
    "comments" VARCHAR(500),
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_refunds" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,
    "refundReference" VARCHAR(64) NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "reason" VARCHAR(500) NOT NULL,
    "status" "PaymentRefundStatus" NOT NULL DEFAULT 'PENDING',
    "providerReference" VARCHAR(128),
    "failureReason" VARCHAR(500),
    "initiatedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_activities" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,
    "activityType" "PaymentActivityType" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_idempotency_keys" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "paymentId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_provider_events" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" UUID,
    "providerName" VARCHAR(64) NOT NULL,
    "providerEventId" VARCHAR(128) NOT NULL,
    "eventType" VARCHAR(100) NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "PaymentProviderEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "errorMessage" VARCHAR(500),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "payment_provider_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_number_sequences" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "seriesKey" VARCHAR(64) NOT NULL DEFAULT 'DEFAULT',
    "prefix" VARCHAR(32) NOT NULL DEFAULT 'RCPT-',
    "padding" INTEGER NOT NULL DEFAULT 6,
    "currentValue" INTEGER NOT NULL DEFAULT 0,
    "financialYear" VARCHAR(16),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_number_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payments_organizationId_customerId_idx" ON "payments"("organizationId", "customerId");

-- CreateIndex
CREATE INDEX "payments_organizationId_status_idx" ON "payments"("organizationId", "status");

-- CreateIndex
CREATE INDEX "payments_organizationId_currency_idx" ON "payments"("organizationId", "currency");

-- CreateIndex
CREATE INDEX "payments_organizationId_paymentDate_idx" ON "payments"("organizationId", "paymentDate");

-- CreateIndex
CREATE INDEX "payments_organizationId_transactionReference_idx" ON "payments"("organizationId", "transactionReference");

-- CreateIndex
CREATE INDEX "payments_organizationId_deletedAt_idx" ON "payments"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "payments_organizationId_createdAt_idx" ON "payments"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payments_id_organizationId_key" ON "payments"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organizationId_paymentNumber_key" ON "payments"("organizationId", "paymentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organizationId_paymentReference_key" ON "payments"("organizationId", "paymentReference");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organizationId_providerName_providerReference_key" ON "payments"("organizationId", "providerName", "providerReference");

-- CreateIndex
CREATE INDEX "payment_allocations_organizationId_paymentId_idx" ON "payment_allocations"("organizationId", "paymentId");

-- CreateIndex
CREATE INDEX "payment_allocations_organizationId_invoiceId_idx" ON "payment_allocations"("organizationId", "invoiceId");

-- CreateIndex
CREATE INDEX "payment_allocations_organizationId_invoiceId_isActive_idx" ON "payment_allocations"("organizationId", "invoiceId", "isActive");

-- CreateIndex
CREATE INDEX "payment_allocations_organizationId_paymentId_isActive_idx" ON "payment_allocations"("organizationId", "paymentId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_id_organizationId_key" ON "payment_allocations"("id", "organizationId");

-- CreateIndex
CREATE INDEX "payment_status_history_organizationId_paymentId_createdAt_idx" ON "payment_status_history"("organizationId", "paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "payment_status_history_paymentId_createdAt_idx" ON "payment_status_history"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "payment_status_history_changedById_idx" ON "payment_status_history"("changedById");

-- CreateIndex
CREATE INDEX "payment_refunds_organizationId_paymentId_idx" ON "payment_refunds"("organizationId", "paymentId");

-- CreateIndex
CREATE INDEX "payment_refunds_organizationId_status_idx" ON "payment_refunds"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_refunds_id_organizationId_key" ON "payment_refunds"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_refunds_organizationId_refundReference_key" ON "payment_refunds"("organizationId", "refundReference");

-- CreateIndex
CREATE INDEX "payment_activities_organizationId_paymentId_createdAt_idx" ON "payment_activities"("organizationId", "paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "payment_activities_paymentId_createdAt_idx" ON "payment_activities"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "payment_activities_actorId_idx" ON "payment_activities"("actorId");

-- CreateIndex
CREATE INDEX "payment_idempotency_keys_expiresAt_idx" ON "payment_idempotency_keys"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_idempotency_keys_organizationId_idempotencyKey_key" ON "payment_idempotency_keys"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "payment_provider_events_organizationId_paymentId_idx" ON "payment_provider_events"("organizationId", "paymentId");

-- CreateIndex
CREATE INDEX "payment_provider_events_status_receivedAt_idx" ON "payment_provider_events"("status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_events_providerName_providerEventId_key" ON "payment_provider_events"("providerName", "providerEventId");

-- CreateIndex
CREATE INDEX "payment_number_sequences_organizationId_idx" ON "payment_number_sequences"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_number_sequences_organizationId_seriesKey_key" ON "payment_number_sequences"("organizationId", "seriesKey");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_customerId_organizationId_fkey" FOREIGN KEY ("customerId", "organizationId") REFERENCES "customers"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_status_history" ADD CONSTRAINT "payment_status_history_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_status_history" ADD CONSTRAINT "payment_status_history_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_status_history" ADD CONSTRAINT "payment_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_refunds" ADD CONSTRAINT "payment_refunds_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_refunds" ADD CONSTRAINT "payment_refunds_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_refunds" ADD CONSTRAINT "payment_refunds_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_refunds" ADD CONSTRAINT "payment_refunds_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_activities" ADD CONSTRAINT "payment_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_activities" ADD CONSTRAINT "payment_activities_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_activities" ADD CONSTRAINT "payment_activities_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_idempotency_keys" ADD CONSTRAINT "payment_idempotency_keys_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_idempotency_keys" ADD CONSTRAINT "payment_idempotency_keys_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_provider_events" ADD CONSTRAINT "payment_provider_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_provider_events" ADD CONSTRAINT "payment_provider_events_paymentId_organizationId_fkey" FOREIGN KEY ("paymentId", "organizationId") REFERENCES "payments"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_number_sequences" ADD CONSTRAINT "payment_number_sequences_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
