-- CreateTable
CREATE TABLE "payout_idempotency_keys" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "payoutBatchId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payout_idempotency_keys_expiresAt_idx" ON "payout_idempotency_keys"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "payout_idempotency_keys_organizationId_idempotencyKey_key" ON "payout_idempotency_keys"("organizationId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "payout_idempotency_keys" ADD CONSTRAINT "payout_idempotency_keys_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_idempotency_keys" ADD CONSTRAINT "payout_idempotency_keys_payoutBatchId_organizationId_fkey" FOREIGN KEY ("payoutBatchId", "organizationId") REFERENCES "payout_batches"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
