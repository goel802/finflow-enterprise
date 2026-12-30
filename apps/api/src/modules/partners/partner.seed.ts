import type { PrismaClient } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";

export interface SeedPartnerFixtureResult {
  partnersSeeded: number;
  addressesSeeded: number;
  contactsSeeded: number;
  documentsSeeded: number;
  bankAccountsSeeded: number;
  verificationsSeeded: number;
  activitiesSeeded: number;
}

/**
 * Idempotently seeds development-only Partner Management fixtures for an organization.
 * Uses non-real placeholder ciphertext for bank account storage and refuses to run in production.
 */
export async function seedDevelopmentPartners(
  organizationId: string,
  actorUserId: string,
  db: PrismaClient = prisma,
): Promise<SeedPartnerFixtureResult> {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to seed development partner fixtures in production.",
    );
  }

  const verifiedAt = new Date("2026-12-15T10:00:00.000Z");

  const individualPartner = await db.partner.upsert({
    where: {
      organizationId_partnerCode: {
        organizationId,
        partnerCode: "PRT-IND-001",
      },
    },
    update: {
      partnerType: "INDIVIDUAL",
      firstName: "Siddharth",
      lastName: "Joshi",
      businessName: null,
      email: "siddharth.joshi@partner.test",
      phone: "+91-98200-77889",
      status: "ACTIVE",
      verificationStatus: "VERIFIED",
      onboardingDate: verifiedAt,
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      partnerCode: "PRT-IND-001",
      partnerType: "INDIVIDUAL",
      firstName: "Siddharth",
      lastName: "Joshi",
      email: "siddharth.joshi@partner.test",
      phone: "+91-98200-77889",
      status: "ACTIVE",
      verificationStatus: "VERIFIED",
      onboardingDate: verifiedAt,
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const businessPartner = await db.partner.upsert({
    where: {
      organizationId_partnerCode: {
        organizationId,
        partnerCode: "PRT-BUS-001",
      },
    },
    update: {
      partnerType: "BUSINESS",
      firstName: null,
      lastName: null,
      businessName: "Vanguard Channel Partners LLP",
      email: "finance@vanguardpartners.test",
      phone: "+91-22-6600-7700",
      registrationNumber: "LLP-AAF-9081",
      status: "DRAFT",
      verificationStatus: "IN_REVIEW",
      updatedBy: actorUserId,
      deletedAt: null,
    },
    create: {
      organizationId,
      partnerCode: "PRT-BUS-001",
      partnerType: "BUSINESS",
      businessName: "Vanguard Channel Partners LLP",
      email: "finance@vanguardpartners.test",
      phone: "+91-22-6600-7700",
      registrationNumber: "LLP-AAF-9081",
      status: "DRAFT",
      verificationStatus: "IN_REVIEW",
      createdBy: actorUserId,
      updatedBy: actorUserId,
    },
  });

  const addressSeeds = [
    {
      id: "41111111-1111-4111-8111-111111111001",
      partnerId: individualPartner.id,
      addressType: "REGISTERED" as const,
      addressLine1: "12 Marine Drive",
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400020",
      country: "India",
      isDefault: true,
    },
    {
      id: "41111111-1111-4111-8111-111111111002",
      partnerId: businessPartner.id,
      addressType: "BUSINESS" as const,
      addressLine1: "Suite 800, Cyber Hub",
      city: "Gurugram",
      state: "Haryana",
      postalCode: "122002",
      country: "India",
      isDefault: true,
    },
  ];

  for (const addr of addressSeeds) {
    await db.partnerAddress.upsert({
      where: { id: addr.id },
      update: { ...addr },
      create: { ...addr, organizationId },
    });
  }

  const contactSeeds = [
    {
      id: "42222222-2222-4222-8222-222222222001",
      partnerId: businessPartner.id,
      firstName: "Ananya",
      lastName: "Sen",
      email: "ananya.sen@vanguardpartners.test",
      phone: "+91-98111-22334",
      designation: "Managing Partner",
      isPrimary: true,
    },
  ];

  for (const contact of contactSeeds) {
    await db.partnerContact.upsert({
      where: { id: contact.id },
      update: { ...contact },
      create: { ...contact, organizationId },
    });
  }

  const docSeeds = [
    {
      id: "43333333-3333-4333-8333-333333333001",
      partnerId: individualPartner.id,
      documentType: "IDENTITY_PROOF" as const,
      documentName: "partner-kyc-id.pdf",
      storageKey: `tenants/${organizationId}/partners/${individualPartner.id}/kyc-id.pdf`,
      mimeType: "application/pdf",
      fileSize: 245760,
      verificationStatus: "VERIFIED" as const,
      uploadedBy: actorUserId,
      verifiedBy: actorUserId,
      verifiedAt,
    },
  ];

  for (const doc of docSeeds) {
    await db.partnerDocument.upsert({
      where: { id: doc.id },
      update: { ...doc },
      create: { ...doc, organizationId },
    });
  }

  const bankSeeds = [
    {
      id: "44444444-4444-4444-8444-444444444001",
      partnerId: individualPartner.id,
      accountHolderName: "Siddharth Joshi",
      bankName: "FinFlow Dev Bank",
      accountNumberEncrypted: "enc:v1:dev-placeholder-do-not-use-in-prod",
      accountNumberLast4: "4242",
      ifscCode: "FFDB0000001",
      branchName: "Mumbai Fort",
      accountType: "SAVINGS" as const,
      isPrimary: true,
      verificationStatus: "VERIFIED" as const,
      verifiedBy: actorUserId,
      verifiedAt,
    },
  ];

  for (const bank of bankSeeds) {
    await db.partnerBankAccount.upsert({
      where: { id: bank.id },
      update: { ...bank },
      create: { ...bank, organizationId },
    });
  }

  const verificationSeeds = [
    {
      id: "45555555-5555-4555-8555-555555555001",
      partnerId: individualPartner.id,
      verificationType: "KYC" as const,
      status: "VERIFIED" as const,
      reviewedBy: actorUserId,
      reviewedAt: verifiedAt,
      remarks: "Initial KYC verified in development fixture.",
    },
  ];

  for (const ver of verificationSeeds) {
    await db.partnerVerification.upsert({
      where: { id: ver.id },
      update: { ...ver },
      create: { ...ver, organizationId },
    });
  }

  const activitySeeds = [
    {
      id: "46666666-6666-4666-8666-666666666001",
      partnerId: individualPartner.id,
      activityType: "PARTNER_CREATED" as const,
      description: "Created individual partner PRT-IND-001 (Siddharth Joshi).",
      metadata: { partnerCode: "PRT-IND-001", partnerType: "INDIVIDUAL" },
    },
    {
      id: "46666666-6666-4666-8666-666666666002",
      partnerId: individualPartner.id,
      activityType: "PARTNER_VERIFIED" as const,
      description: "Partner PRT-IND-001 KYC verified.",
      metadata: { verificationType: "KYC" },
    },
  ];

  for (const act of activitySeeds) {
    await db.partnerActivity.upsert({
      where: { id: act.id },
      update: { ...act },
      create: { ...act, organizationId, actorUserId },
    });
  }

  return {
    partnersSeeded: 2,
    addressesSeeded: addressSeeds.length,
    contactsSeeded: contactSeeds.length,
    documentsSeeded: docSeeds.length,
    bankAccountsSeeded: bankSeeds.length,
    verificationsSeeded: verificationSeeds.length,
    activitiesSeeded: activitySeeds.length,
  };
}
