-- CreateEnum
CREATE TYPE "PartnerType" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "PartnerStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PartnerVerificationState" AS ENUM ('PENDING', 'IN_REVIEW', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED');

-- CreateEnum
CREATE TYPE "PartnerAddressType" AS ENUM ('REGISTERED', 'BUSINESS', 'BILLING', 'SHIPPING', 'OTHER');

-- CreateEnum
CREATE TYPE "PartnerDocumentType" AS ENUM ('IDENTITY_PROOF', 'TAX_CERTIFICATE', 'BUSINESS_REGISTRATION', 'BANK_PROOF', 'ADDRESS_PROOF', 'AGREEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "PartnerBankAccountType" AS ENUM ('CHECKING', 'SAVINGS', 'CURRENT', 'OTHER');

-- CreateEnum
CREATE TYPE "PartnerVerificationType" AS ENUM ('KYC', 'KYB', 'BANK_ACCOUNT', 'TAX', 'COMPLIANCE');

-- CreateEnum
CREATE TYPE "PartnerActivityType" AS ENUM ('PARTNER_CREATED', 'PARTNER_UPDATED', 'PARTNER_SUBMITTED', 'PARTNER_VERIFIED', 'PARTNER_REJECTED', 'PARTNER_SUSPENDED', 'PARTNER_ACTIVATED', 'PARTNER_ARCHIVED', 'DOCUMENT_UPLOADED', 'DOCUMENT_VERIFIED', 'DOCUMENT_REJECTED', 'BANK_ACCOUNT_ADDED', 'BANK_ACCOUNT_UPDATED', 'ADDRESS_ADDED', 'CONTACT_ADDED');

-- CreateTable
CREATE TABLE "partners" (
    "id" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "partnerCode" VARCHAR(64) NOT NULL,
    "partnerType" "PartnerType" NOT NULL,
    "firstName" VARCHAR(100),
    "lastName" VARCHAR(100),
    "businessName" VARCHAR(200),
    "email" VARCHAR(320),
    "phone" VARCHAR(40),
    "taxId" VARCHAR(64),
    "registrationNumber" VARCHAR(100),
    "status" "PartnerStatus" NOT NULL DEFAULT 'DRAFT',
    "verificationStatus" "PartnerVerificationState" NOT NULL DEFAULT 'PENDING',
    "onboardingDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_addresses" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "addressType" "PartnerAddressType" NOT NULL,
    "addressLine1" VARCHAR(255) NOT NULL,
    "addressLine2" VARCHAR(255),
    "city" VARCHAR(120) NOT NULL,
    "state" VARCHAR(120),
    "postalCode" VARCHAR(30),
    "country" VARCHAR(100) NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_contacts" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    "email" VARCHAR(320),
    "phone" VARCHAR(40),
    "designation" VARCHAR(120),
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_documents" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "documentType" "PartnerDocumentType" NOT NULL,
    "documentName" VARCHAR(200) NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "verificationStatus" "PartnerVerificationState" NOT NULL DEFAULT 'PENDING',
    "uploadedBy" TEXT,
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_bank_accounts" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "accountHolderName" VARCHAR(150) NOT NULL,
    "bankName" VARCHAR(150) NOT NULL,
    "accountNumberEncrypted" TEXT NOT NULL,
    "accountNumberLast4" VARCHAR(4) NOT NULL,
    "ifscCode" VARCHAR(20),
    "branchName" VARCHAR(150),
    "accountType" "PartnerBankAccountType" NOT NULL DEFAULT 'CURRENT',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "verificationStatus" "PartnerVerificationState" NOT NULL DEFAULT 'PENDING',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_verifications" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "verificationType" "PartnerVerificationType" NOT NULL,
    "status" "PartnerVerificationState" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "rejectionReason" VARCHAR(500),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partner_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_activities" (
    "id" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "activityType" "PartnerActivityType" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partners_organizationId_status_idx" ON "partners"("organizationId", "status");

-- CreateIndex
CREATE INDEX "partners_organizationId_verificationStatus_idx" ON "partners"("organizationId", "verificationStatus");

-- CreateIndex
CREATE INDEX "partners_organizationId_partnerType_idx" ON "partners"("organizationId", "partnerType");

-- CreateIndex
CREATE INDEX "partners_organizationId_deletedAt_idx" ON "partners"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "partners_organizationId_createdAt_idx" ON "partners"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "partners_organizationId_email_idx" ON "partners"("organizationId", "email");

-- CreateIndex
CREATE INDEX "partners_organizationId_businessName_idx" ON "partners"("organizationId", "businessName");

-- CreateIndex
CREATE INDEX "partners_organizationId_lastName_firstName_idx" ON "partners"("organizationId", "lastName", "firstName");

-- CreateIndex
CREATE UNIQUE INDEX "partners_id_organizationId_key" ON "partners"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "partners_organizationId_partnerCode_key" ON "partners"("organizationId", "partnerCode");

-- CreateIndex
CREATE INDEX "partner_addresses_organizationId_partnerId_idx" ON "partner_addresses"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "partner_addresses_partnerId_addressType_isDefault_idx" ON "partner_addresses"("partnerId", "addressType", "isDefault");

-- CreateIndex
CREATE INDEX "partner_contacts_organizationId_partnerId_idx" ON "partner_contacts"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "partner_contacts_partnerId_isPrimary_idx" ON "partner_contacts"("partnerId", "isPrimary");

-- CreateIndex
CREATE INDEX "partner_contacts_organizationId_email_idx" ON "partner_contacts"("organizationId", "email");

-- CreateIndex
CREATE INDEX "partner_documents_organizationId_partnerId_idx" ON "partner_documents"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "partner_documents_organizationId_verificationStatus_idx" ON "partner_documents"("organizationId", "verificationStatus");

-- CreateIndex
CREATE INDEX "partner_documents_partnerId_documentType_idx" ON "partner_documents"("partnerId", "documentType");

-- CreateIndex
CREATE INDEX "partner_bank_accounts_organizationId_partnerId_idx" ON "partner_bank_accounts"("organizationId", "partnerId");

-- CreateIndex
CREATE INDEX "partner_bank_accounts_partnerId_isPrimary_idx" ON "partner_bank_accounts"("partnerId", "isPrimary");

-- CreateIndex
CREATE INDEX "partner_bank_accounts_organizationId_verificationStatus_idx" ON "partner_bank_accounts"("organizationId", "verificationStatus");

-- CreateIndex
CREATE INDEX "partner_verifications_organizationId_partnerId_createdAt_idx" ON "partner_verifications"("organizationId", "partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "partner_verifications_organizationId_status_idx" ON "partner_verifications"("organizationId", "status");

-- CreateIndex
CREATE INDEX "partner_verifications_partnerId_verificationType_createdAt_idx" ON "partner_verifications"("partnerId", "verificationType", "createdAt");

-- CreateIndex
CREATE INDEX "partner_activities_organizationId_partnerId_createdAt_idx" ON "partner_activities"("organizationId", "partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "partner_activities_partnerId_createdAt_idx" ON "partner_activities"("partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "partner_activities_actorUserId_idx" ON "partner_activities"("actorUserId");

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "partners_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "partners_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "partners_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_addresses" ADD CONSTRAINT "partner_addresses_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_addresses" ADD CONSTRAINT "partner_addresses_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_contacts" ADD CONSTRAINT "partner_contacts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_contacts" ADD CONSTRAINT "partner_contacts_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_documents" ADD CONSTRAINT "partner_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_documents" ADD CONSTRAINT "partner_documents_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_documents" ADD CONSTRAINT "partner_documents_uploadedBy_fkey" FOREIGN KEY ("uploadedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_documents" ADD CONSTRAINT "partner_documents_verifiedBy_fkey" FOREIGN KEY ("verifiedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_bank_accounts" ADD CONSTRAINT "partner_bank_accounts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_bank_accounts" ADD CONSTRAINT "partner_bank_accounts_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_bank_accounts" ADD CONSTRAINT "partner_bank_accounts_verifiedBy_fkey" FOREIGN KEY ("verifiedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_verifications" ADD CONSTRAINT "partner_verifications_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_verifications" ADD CONSTRAINT "partner_verifications_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_verifications" ADD CONSTRAINT "partner_verifications_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_activities" ADD CONSTRAINT "partner_activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_activities" ADD CONSTRAINT "partner_activities_partnerId_organizationId_fkey" FOREIGN KEY ("partnerId", "organizationId") REFERENCES "partners"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_activities" ADD CONSTRAINT "partner_activities_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
