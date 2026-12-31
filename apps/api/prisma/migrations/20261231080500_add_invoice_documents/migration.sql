-- CreateEnum
CREATE TYPE "InvoiceDocumentType" AS ENUM ('INVOICE_PREVIEW', 'ISSUED_INVOICE');

-- CreateEnum
CREATE TYPE "InvoiceDocumentGenerationStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- AlterEnum
ALTER TYPE "InvoiceActivityType" ADD VALUE 'INVOICE_DOCUMENT_GENERATED';

-- CreateTable
CREATE TABLE "invoice_documents" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "documentType" "InvoiceDocumentType" NOT NULL,
    "documentVersion" INTEGER NOT NULL DEFAULT 1,
    "invoiceVersion" INTEGER NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL DEFAULT 'application/pdf',
    "fileSize" INTEGER NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "generationStatus" "InvoiceDocumentGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" VARCHAR(500),
    "generatedById" TEXT,
    "generatedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoice_documents_organizationId_invoiceId_idx" ON "invoice_documents"("organizationId", "invoiceId");

-- CreateIndex
CREATE INDEX "invoice_documents_organizationId_documentType_idx" ON "invoice_documents"("organizationId", "documentType");

-- CreateIndex
CREATE INDEX "invoice_documents_organizationId_generationStatus_idx" ON "invoice_documents"("organizationId", "generationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_documents_id_organizationId_key" ON "invoice_documents"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_documents_invoiceId_documentType_documentVersion_key" ON "invoice_documents"("invoiceId", "documentType", "documentVersion");

-- AddForeignKey
ALTER TABLE "invoice_documents" ADD CONSTRAINT "invoice_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_documents" ADD CONSTRAINT "invoice_documents_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_documents" ADD CONSTRAINT "invoice_documents_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
