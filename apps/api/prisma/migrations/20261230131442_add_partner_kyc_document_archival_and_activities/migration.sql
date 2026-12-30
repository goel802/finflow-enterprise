-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DOCUMENT_ADDED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DOCUMENT_UPDATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DOCUMENT_ARCHIVED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DOCUMENT_VERIFIED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DOCUMENT_REJECTED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_VERIFICATION_SUBMITTED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_VERIFICATION_APPROVED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_VERIFICATION_REJECTED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_VERIFICATION_RESUBMITTED';

-- AlterTable
ALTER TABLE "partner_documents" ADD COLUMN     "deletedAt" TIMESTAMP(3);
