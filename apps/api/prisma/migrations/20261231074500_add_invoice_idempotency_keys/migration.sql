-- CreateTable
CREATE TABLE "invoice_idempotency_keys" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoice_idempotency_keys_expiresAt_idx" ON "invoice_idempotency_keys"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_idempotency_keys_organizationId_idempotencyKey_key" ON "invoice_idempotency_keys"("organizationId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "invoice_idempotency_keys" ADD CONSTRAINT "invoice_idempotency_keys_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_idempotency_keys" ADD CONSTRAINT "invoice_idempotency_keys_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
