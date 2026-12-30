-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_ADDRESS_CREATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_ADDRESS_UPDATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_ADDRESS_DELETED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_DEFAULT_ADDRESS_CHANGED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_CONTACT_CREATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_CONTACT_UPDATED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_CONTACT_DELETED';
ALTER TYPE "PartnerActivityType" ADD VALUE 'PARTNER_PRIMARY_CONTACT_CHANGED';
