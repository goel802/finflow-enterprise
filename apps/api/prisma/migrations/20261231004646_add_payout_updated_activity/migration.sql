/*
  Warnings:

  - You are about to drop the `payout_idempotency_keys` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterEnum
ALTER TYPE "PayoutActivityType" ADD VALUE 'PAYOUT_UPDATED';

-- DropForeignKey
ALTER TABLE "payout_idempotency_keys" DROP CONSTRAINT "payout_idempotency_keys_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "payout_idempotency_keys" DROP CONSTRAINT "payout_idempotency_keys_payoutBatchId_organizationId_fkey";

-- DropTable
DROP TABLE "payout_idempotency_keys";
