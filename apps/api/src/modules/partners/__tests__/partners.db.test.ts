import "../../../test/test-env.js";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../infrastructure/database/prisma.js";
import {
  isPartnerEligibleForPayouts,
  partnerBankAccountStorageSchema,
  partnerDocumentMetadataSchema,
  validatePartnerProfile,
} from "../partner.validation.js";

describe("Phase 6.1 — Partner Management Database Constraints & Integrity", () => {
  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdOrgIds.length > 0) {
      await prisma.partnerActivity.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerVerification.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerBankAccount.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerDocument.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerContact.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partnerAddress.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.partner.deleteMany({
        where: { organizationId: { in: createdOrgIds } },
      });
      await prisma.organization.deleteMany({
        where: { id: { in: createdOrgIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  async function createTestOrg(label: string) {
    const suffix = randomUUID().slice(0, 8);
    const org = await prisma.organization.create({
      data: {
        name: `Prt Test ${label} ${suffix}`,
        slug: `prt-test-${label.toLowerCase()}-${suffix}`,
      },
    });
    createdOrgIds.push(org.id);
    return org;
  }

  async function createTestUser(label: string) {
    const suffix = randomUUID().slice(0, 8);
    const user = await prisma.user.create({
      data: {
        firstName: label,
        lastName: "Tester",
        email: `prt-${label.toLowerCase()}-${suffix}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    createdUserIds.push(user.id);
    return user;
  }

  it("enforces partnerCode uniqueness per organization and allows the same code across organizations", async () => {
    const orgA = await createTestOrg("OrgA");
    const orgB = await createTestOrg("OrgB");

    const pA = await prisma.partner.create({
      data: {
        organizationId: orgA.id,
        partnerCode: "PRT-001",
        partnerType: "INDIVIDUAL",
        firstName: "Arjun",
        lastName: "Mehta",
      },
    });
    assert.equal(pA.partnerCode, "PRT-001");

    await assert.rejects(
      () =>
        prisma.partner.create({
          data: {
            organizationId: orgA.id,
            partnerCode: "PRT-001",
            partnerType: "BUSINESS",
            businessName: "Duplicate Partner",
          },
        }),
      (err: { code?: string }) => err.code === "P2002",
    );

    const pB = await prisma.partner.create({
      data: {
        organizationId: orgB.id,
        partnerCode: "PRT-001",
        partnerType: "BUSINESS",
        businessName: "Org B Partner",
      },
    });
    assert.equal(pB.partnerCode, "PRT-001");
  });

  it("validates INDIVIDUAL/BUSINESS partner records, banking encryption rules, and document storage key policies", () => {
    const ind = validatePartnerProfile({
      partnerCode: "PRT-IND-1",
      partnerType: "INDIVIDUAL",
      firstName: "Riya",
      lastName: "Kapoor",
    });
    assert.equal(ind.partnerType, "INDIVIDUAL");

    const biz = validatePartnerProfile({
      partnerCode: "PRT-BUS-1",
      partnerType: "BUSINESS",
      businessName: "Apex Channel LLP",
    });
    assert.equal(biz.partnerType, "BUSINESS");

    assert.throws(() =>
      validatePartnerProfile({
        partnerCode: "PRT-BAD-1",
        partnerType: "INDIVIDUAL",
        firstName: "MissingLast",
      }),
    );
    assert.throws(() =>
      validatePartnerProfile({
        partnerCode: "PRT-BAD-2",
        partnerType: "BUSINESS",
        firstName: "NoBusinessName",
      }),
    );

    // Banking storage rejects plain-text account numbers
    assert.throws(() =>
      partnerBankAccountStorageSchema.parse({
        accountHolderName: "Riya Kapoor",
        bankName: "Test Bank",
        accountNumberEncrypted: "123456789012",
        accountNumberLast4: "9012",
      }),
    );
    const validBank = partnerBankAccountStorageSchema.parse({
      accountHolderName: "Riya Kapoor",
      bankName: "Test Bank",
      accountNumberEncrypted: "enc:v1:kms-ciphertext-payload",
      accountNumberLast4: "9012",
    });
    assert.equal(validBank.accountNumberLast4, "9012");

    // Document storage rejects public URLs and unsupported MIME types
    assert.throws(() =>
      partnerDocumentMetadataSchema.parse({
        documentType: "IDENTITY_PROOF",
        documentName: "id.pdf",
        storageKey: "https://public-bucket.example.com/id.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      }),
    );
    const validDoc = partnerDocumentMetadataSchema.parse({
      documentType: "IDENTITY_PROOF",
      documentName: "id.pdf",
      storageKey: "tenants/org1/partners/p1/id.pdf",
      mimeType: "application/pdf",
      fileSize: 1024,
    });
    assert.equal(validDoc.documentType, "IDENTITY_PROOF");
  });

  it("rejects cross-organization child records at the database FK level", async () => {
    const orgA = await createTestOrg("CrossA");
    const orgB = await createTestOrg("CrossB");
    const user = await createTestUser("Actor");

    const partnerA = await prisma.partner.create({
      data: {
        organizationId: orgA.id,
        partnerCode: "PRT-CROSS-1",
        partnerType: "BUSINESS",
        businessName: "Org A Partner",
        createdBy: user.id,
      },
    });

    await assert.rejects(
      () =>
        prisma.partnerAddress.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            addressType: "REGISTERED",
            addressLine1: "Cross St",
            city: "Mumbai",
            country: "India",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    await assert.rejects(
      () =>
        prisma.partnerContact.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            firstName: "Cross",
            lastName: "Contact",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    await assert.rejects(
      () =>
        prisma.partnerDocument.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            documentType: "KYC" === "KYC" ? "IDENTITY_PROOF" : "OTHER",
            documentName: "doc.pdf",
            storageKey: "tenants/b/doc.pdf",
            mimeType: "application/pdf",
            fileSize: 512,
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    await assert.rejects(
      () =>
        prisma.partnerBankAccount.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            accountHolderName: "Cross Holder",
            bankName: "Bank",
            accountNumberEncrypted: "enc:v1:placeholder",
            accountNumberLast4: "1234",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    await assert.rejects(
      () =>
        prisma.partnerVerification.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            verificationType: "KYB",
            status: "PENDING",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );

    await assert.rejects(
      () =>
        prisma.partnerActivity.create({
          data: {
            organizationId: orgB.id,
            partnerId: partnerA.id,
            actorUserId: user.id,
            activityType: "PARTNER_CREATED",
            description: "Cross org attempt",
          },
        }),
      (err: { code?: string }) => err.code === "P2003",
    );
  });

  it("preserves verification history, blocks hard deletion with Restrict FK, and enforces safe archival", async () => {
    const org = await createTestOrg("Lifecycle");
    const reviewer = await createTestUser("Reviewer");

    const partner = await prisma.partner.create({
      data: {
        organizationId: org.id,
        partnerCode: "PRT-LIFE-1",
        partnerType: "BUSINESS",
        businessName: "Lifecycle Partner LLP",
        status: "DRAFT",
        verificationStatus: "PENDING",
      },
    });

    // Record multiple verification decisions without overwriting history
    await prisma.partnerVerification.create({
      data: {
        organizationId: org.id,
        partnerId: partner.id,
        verificationType: "KYB",
        status: "REJECTED",
        reviewedBy: reviewer.id,
        reviewedAt: new Date("2026-12-01T10:00:00.000Z"),
        rejectionReason: "Blurry registration document",
      },
    });
    await prisma.partnerVerification.create({
      data: {
        organizationId: org.id,
        partnerId: partner.id,
        verificationType: "KYB",
        status: "VERIFIED",
        reviewedBy: reviewer.id,
        reviewedAt: new Date("2026-12-02T10:00:00.000Z"),
        remarks: "Re-uploaded clear document verified",
      },
    });

    const history = await prisma.partnerVerification.findMany({
      where: { partnerId: partner.id, organizationId: org.id },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(history.length, 2);
    assert.equal(history[0].status, "REJECTED");
    assert.equal(history[1].status, "VERIFIED");

    // Hard deleting partner with child verification records is blocked (P2003)
    await assert.rejects(
      () => prisma.partner.delete({ where: { id: partner.id } }),
      (err: { code?: string }) => err.code === "P2003",
    );

    // Payout eligibility requires ACTIVE + VERIFIED + deletedAt === null
    assert.equal(
      isPartnerEligibleForPayouts("ACTIVE", "VERIFIED", null),
      true,
    );
    assert.equal(
      isPartnerEligibleForPayouts("DRAFT", "VERIFIED", null),
      false,
    );
    assert.equal(
      isPartnerEligibleForPayouts("ACTIVE", "PENDING", null),
      false,
    );

    const archived = await prisma.partner.update({
      where: { id: partner.id },
      data: {
        status: "ARCHIVED",
        deletedAt: new Date(),
      },
    });
    assert.equal(
      isPartnerEligibleForPayouts(
        archived.status,
        archived.verificationStatus,
        archived.deletedAt,
      ),
      false,
    );
  });
});
