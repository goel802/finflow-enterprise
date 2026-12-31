-- CreateEnum
CREATE TYPE "PayoutProcessingAttemptStatus" AS ENUM ('INITIATED', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "payout_processing_attempts" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "payoutId" UUID NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "idempotencyKey" VARCHAR(128),
    "providerName" VARCHAR(64) NOT NULL,
    "providerReference" VARCHAR(128),
    "requestReference" VARCHAR(64) NOT NULL,
    "status" "PayoutProcessingAttemptStatus" NOT NULL DEFAULT 'INITIATED',
    "responseCode" VARCHAR(64),
    "responseMessage" VARCHAR(500),
    "isSimulated" BOOLEAN NOT NULL DEFAULT true,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_processing_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payout_processing_attempts_organizationId_payoutId_attemptN_idx" ON "payout_processing_attempts"("organizationId", "payoutId", "attemptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payout_processing_attempts_payoutId_attemptNumber_key" ON "payout_processing_attempts"("payoutId", "attemptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payout_processing_attempts_organizationId_idempotencyKey_key" ON "payout_processing_attempts"("organizationId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "payout_processing_attempts" ADD CONSTRAINT "payout_processing_attempts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_processing_attempts" ADD CONSTRAINT "payout_processing_attempts_payoutId_organizationId_fkey" FOREIGN KEY ("payoutId", "organizationId") REFERENCES "payouts"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
