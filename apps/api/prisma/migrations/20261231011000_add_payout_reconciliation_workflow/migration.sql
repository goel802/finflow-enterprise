-- CreateEnum
CREATE TYPE "PayoutReconciliationResolutionType" AS ENUM ('CONFIRMED_EXTERNAL_CHARGE', 'PROVIDER_CORRECTION', 'DATA_ENTRY_CORRECTION', 'ACCEPTED_VARIANCE', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PayoutActivityType" ADD VALUE 'PAYOUT_RECONCILIATION_DISCREPANCY';
ALTER TYPE "PayoutActivityType" ADD VALUE 'PAYOUT_RECONCILIATION_REVIEWED';
ALTER TYPE "PayoutActivityType" ADD VALUE 'PAYOUT_RECONCILIATION_RESOLVED';
ALTER TYPE "PayoutActivityType" ADD VALUE 'PAYOUT_RECONCILIATION_REJECTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PayoutReconciliationStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "PayoutReconciliationStatus" ADD VALUE 'RESOLVED';
ALTER TYPE "PayoutReconciliationStatus" ADD VALUE 'REJECTED';

-- DropIndex
DROP INDEX "payout_reconciliations_organizationId_payoutId_idx";

-- AlterTable
ALTER TABLE "payout_reconciliations" ADD COLUMN     "processingAttemptId" UUID,
ADD COLUMN     "reconciliationSource" VARCHAR(64),
ADD COLUMN     "resolutionNotes" VARCHAR(1000),
ADD COLUMN     "resolutionReason" VARCHAR(500),
ADD COLUMN     "resolutionType" "PayoutReconciliationResolutionType",
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "resolvedById" TEXT,
ADD COLUMN     "reviewComments" VARCHAR(500),
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT,
ADD COLUMN     "statementDate" TIMESTAMP(3),
ADD COLUMN     "supportingReference" VARCHAR(128);

-- CreateIndex
CREATE INDEX "payout_reconciliations_organizationId_reconciledAt_idx" ON "payout_reconciliations"("organizationId", "reconciledAt");

-- CreateIndex
CREATE UNIQUE INDEX "payout_reconciliations_organizationId_payoutId_key" ON "payout_reconciliations"("organizationId", "payoutId");

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_processingAttemptId_fkey" FOREIGN KEY ("processingAttemptId") REFERENCES "payout_processing_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_reconciliations" ADD CONSTRAINT "payout_reconciliations_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
