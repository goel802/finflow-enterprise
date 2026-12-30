-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_BANK_ACCOUNT_ADDED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_BANK_ACCOUNT_UPDATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_PRIMARY_BANK_ACCOUNT_CHANGED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_BANK_ACCOUNT_VERIFIED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_BANK_ACCOUNT_REJECTED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_BANK_ACCOUNT_DEACTIVATED';

-- AlterTable
ALTER TABLE "partner_bank_accounts" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "rejectionReason" VARCHAR(500);
