-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED', 'VOID');

-- CreateEnum
CREATE TYPE "InvoiceItemType" AS ENUM ('PRODUCT', 'SERVICE', 'FEE', 'EXPENSE', 'OTHER');

-- CreateEnum
CREATE TYPE "InvoiceDiscountType" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "InvoiceTaxType" AS ENUM ('GST', 'CGST', 'SGST', 'IGST', 'UTGST', 'CESS', 'VAT', 'SALES_TAX', 'OTHER');

-- CreateEnum
CREATE TYPE "InvoiceApprovalAction" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InvoiceActivityType" AS ENUM ('INVOICE_CREATED', 'INVOICE_UPDATED', 'INVOICE_DELETED', 'INVOICE_ITEM_ADDED', 'INVOICE_ITEM_UPDATED', 'INVOICE_ITEM_REMOVED', 'INVOICE_DISCOUNT_APPLIED', 'INVOICE_DISCOUNT_REMOVED', 'INVOICE_TAX_APPLIED', 'INVOICE_TAX_REMOVED', 'INVOICE_SUBMITTED', 'INVOICE_APPROVED', 'INVOICE_REJECTED', 'INVOICE_ISSUED', 'INVOICE_CANCELLED', 'INVOICE_VOIDED', 'INVOICE_PAYMENT_ALLOCATED', 'INVOICE_PAYMENT_REVERSED', 'INVOICE_STATUS_CHANGED');

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "invoiceNumber" VARCHAR(64),
    "invoiceReference" VARCHAR(64) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "issueDate" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "supplyDate" TIMESTAMP(3),
    "placeOfSupply" VARCHAR(120),
    "subtotal" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "discountTotal" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "taxableAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "taxTotal" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "amountPaid" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "balanceDue" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "termsAndConditions" TEXT,
    "customerSnapshot" JSONB,
    "billingAddressSnapshot" JSONB,
    "shippingAddressSnapshot" JSONB,
    "submittedAt" TIMESTAMP(3),
    "submittedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedById" TEXT,
    "rejectionReason" VARCHAR(500),
    "issuedAt" TIMESTAMP(3),
    "issuedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancellationReason" VARCHAR(500),
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" VARCHAR(500),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "itemType" "InvoiceItemType" NOT NULL DEFAULT 'SERVICE',
    "itemCode" VARCHAR(64),
    "description" VARCHAR(500) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unitOfMeasure" VARCHAR(32),
    "unitPrice" DECIMAL(18,4) NOT NULL,
    "grossAmount" DECIMAL(18,4) NOT NULL,
    "discountType" "InvoiceDiscountType",
    "discountValue" DECIMAL(18,4),
    "discountAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "taxableAmount" DECIMAL(18,4) NOT NULL,
    "taxRate" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(18,4) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_taxes" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "invoiceItemId" UUID,
    "taxName" VARCHAR(100) NOT NULL,
    "taxCode" VARCHAR(64),
    "taxType" "InvoiceTaxType" NOT NULL DEFAULT 'OTHER',
    "taxRate" DECIMAL(9,4) NOT NULL,
    "taxableAmount" DECIMAL(18,4) NOT NULL,
    "taxAmount" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_taxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_discounts" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "invoiceItemId" UUID,
    "discountName" VARCHAR(120) NOT NULL,
    "discountType" "InvoiceDiscountType" NOT NULL,
    "discountValue" DECIMAL(18,4) NOT NULL,
    "discountAmount" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_status_history" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "previousStatus" "InvoiceStatus",
    "newStatus" "InvoiceStatus" NOT NULL,
    "reason" VARCHAR(500),
    "comments" VARCHAR(500),
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_approvals" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "action" "InvoiceApprovalAction" NOT NULL,
    "previousStatus" "InvoiceStatus" NOT NULL,
    "newStatus" "InvoiceStatus" NOT NULL,
    "actorId" TEXT,
    "comments" VARCHAR(500),
    "reason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_activities" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" UUID NOT NULL,
    "activityType" "InvoiceActivityType" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_number_sequences" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "seriesKey" VARCHAR(64) NOT NULL DEFAULT 'DEFAULT',
    "prefix" VARCHAR(32) NOT NULL DEFAULT 'INV-',
    "padding" INTEGER NOT NULL DEFAULT 6,
    "currentValue" INTEGER NOT NULL DEFAULT 0,
    "financialYear" VARCHAR(16),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_number_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoices_organizationId_customerId_idx" ON "invoices"("organizationId", "customerId");

-- CreateIndex
CREATE INDEX "invoices_organizationId_status_idx" ON "invoices"("organizationId", "status");

-- CreateIndex
CREATE INDEX "invoices_organizationId_dueDate_idx" ON "invoices"("organizationId", "dueDate");

-- CreateIndex
CREATE INDEX "invoices_organizationId_issueDate_idx" ON "invoices"("organizationId", "issueDate");

-- CreateIndex
CREATE INDEX "invoices_organizationId_deletedAt_idx" ON "invoices"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "invoices_organizationId_createdAt_idx" ON "invoices"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_id_organizationId_key" ON "invoices"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_organizationId_invoiceNumber_key" ON "invoices"("organizationId", "invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_organizationId_invoiceReference_key" ON "invoices"("organizationId", "invoiceReference");

-- CreateIndex
CREATE INDEX "invoice_items_organizationId_invoiceId_idx" ON "invoice_items"("organizationId", "invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_items_id_organizationId_key" ON "invoice_items"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_items_invoiceId_lineNumber_key" ON "invoice_items"("invoiceId", "lineNumber");

-- CreateIndex
CREATE INDEX "invoice_taxes_organizationId_invoiceId_idx" ON "invoice_taxes"("organizationId", "invoiceId");

-- CreateIndex
CREATE INDEX "invoice_taxes_organizationId_invoiceItemId_idx" ON "invoice_taxes"("organizationId", "invoiceItemId");

-- CreateIndex
CREATE INDEX "invoice_taxes_invoiceId_taxType_idx" ON "invoice_taxes"("invoiceId", "taxType");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_taxes_id_organizationId_key" ON "invoice_taxes"("id", "organizationId");

-- CreateIndex
CREATE INDEX "invoice_discounts_organizationId_invoiceId_idx" ON "invoice_discounts"("organizationId", "invoiceId");

-- CreateIndex
CREATE INDEX "invoice_discounts_organizationId_invoiceItemId_idx" ON "invoice_discounts"("organizationId", "invoiceItemId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_discounts_id_organizationId_key" ON "invoice_discounts"("id", "organizationId");

-- CreateIndex
CREATE INDEX "invoice_status_history_organizationId_invoiceId_createdAt_idx" ON "invoice_status_history"("organizationId", "invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_status_history_invoiceId_createdAt_idx" ON "invoice_status_history"("invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_status_history_changedById_idx" ON "invoice_status_history"("changedById");

-- CreateIndex
CREATE INDEX "invoice_approvals_organizationId_invoiceId_createdAt_idx" ON "invoice_approvals"("organizationId", "invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_approvals_actorId_idx" ON "invoice_approvals"("actorId");

-- CreateIndex
CREATE INDEX "invoice_activities_organizationId_invoiceId_createdAt_idx" ON "invoice_activities"("organizationId", "invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_activities_invoiceId_createdAt_idx" ON "invoice_activities"("invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_activities_actorId_idx" ON "invoice_activities"("actorId");

-- CreateIndex
CREATE INDEX "invoice_number_sequences_organizationId_idx" ON "invoice_number_sequences"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_number_sequences_organizationId_seriesKey_key" ON "invoice_number_sequences"("organizationId", "seriesKey");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customerId_organizationId_fkey" FOREIGN KEY ("customerId", "organizationId") REFERENCES "customers"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_taxes" ADD CONSTRAINT "invoice_taxes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_taxes" ADD CONSTRAINT "invoice_taxes_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_taxes" ADD CONSTRAINT "invoice_taxes_invoiceItemId_organizationId_fkey" FOREIGN KEY ("invoiceItemId", "organizationId") REFERENCES "invoice_items"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_discounts" ADD CONSTRAINT "invoice_discounts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_discounts" ADD CONSTRAINT "invoice_discounts_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_discounts" ADD CONSTRAINT "invoice_discounts_invoiceItemId_organizationId_fkey" FOREIGN KEY ("invoiceItemId", "organizationId") REFERENCES "invoice_items"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_status_history" ADD CONSTRAINT "invoice_status_history_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_status_history" ADD CONSTRAINT "invoice_status_history_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_status_history" ADD CONSTRAINT "invoice_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_approvals" ADD CONSTRAINT "invoice_approvals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_approvals" ADD CONSTRAINT "invoice_approvals_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_approvals" ADD CONSTRAINT "invoice_approvals_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_activities" ADD CONSTRAINT "invoice_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_activities" ADD CONSTRAINT "invoice_activities_invoiceId_organizationId_fkey" FOREIGN KEY ("invoiceId", "organizationId") REFERENCES "invoices"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_activities" ADD CONSTRAINT "invoice_activities_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_number_sequences" ADD CONSTRAINT "invoice_number_sequences_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

