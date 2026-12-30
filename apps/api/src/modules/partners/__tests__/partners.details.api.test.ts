import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { errorHandler } from "../../../middleware/error-handler.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";
import { signAccessToken } from "../../auth/token.service.js";
import { getPartnerById } from "../partners.service.js";

describe("Phase 6.4 — Partner Details API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  let richPartnerId: string;
  let minimalPartnerId: string;
  let archivedPartnerId: string;
  let orgBPartnerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_READ_PRT_DTL_${fixtures.runId}`,
        description: "Role without partners.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoPrtRead",
        lastName: "Detail",
        email: `noprt-dtl-${fixtures.runId}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    noReadUserId = noReadUser.id;
    noReadToken = await signAccessToken(noReadUser.id);
    const mem = await prisma.organizationMembership.create({
      data: {
        userId: noReadUser.id,
        organizationId: fixtures.orgA.id,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: mem.id,
        roleId: noReadRole.id,
        organizationId: fixtures.orgA.id,
      },
    });

    // 1. Rich Business Partner with addresses, contacts, verification history, documents, bank account, and 12 activities
    const rich = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000101",
        partnerType: "BUSINESS",
        businessName: "Rich Partner Enterprise LLP",
        email: "rich@partner.test",
        phone: "+919822222201",
        taxId: "SENSITIVE-PRT-TAX",
        registrationNumber: "SENSITIVE-REG-NO",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        onboardingDate: new Date("2026-12-01T10:00:00.000Z"),
        notes: "Strategic channel partner",
        createdBy: fixtures.actors.ownerA.userId,
        updatedBy: fixtures.actors.adminA.userId,
      },
    });
    richPartnerId = rich.id;

    await prisma.partnerAddress.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          addressType: "SHIPPING",
          addressLine1: "Warehouse 5",
          city: "Pune",
          country: "India",
          isDefault: false,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          addressType: "REGISTERED",
          addressLine1: "HQ Suite 100",
          city: "Mumbai",
          country: "India",
          isDefault: true,
        },
      ],
    });

    await prisma.partnerContact.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          firstName: "Secondary",
          lastName: "Person",
          isPrimary: false,
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          firstName: "Primary",
          lastName: "Person",
          email: "primary@partner.test",
          isPrimary: true,
        },
      ],
    });

    await prisma.partnerVerification.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          verificationType: "KYB",
          status: "REJECTED",
          submittedAt: new Date("2026-12-01T10:00:00.000Z"),
          reviewedAt: new Date("2026-12-02T10:00:00.000Z"),
          reviewedBy: fixtures.actors.adminA.userId,
          rejectionReason: "Expired certificate",
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: rich.id,
          verificationType: "KYB",
          status: "VERIFIED",
          submittedAt: new Date("2026-12-03T10:00:00.000Z"),
          reviewedAt: new Date("2026-12-04T10:00:00.000Z"),
          reviewedBy: fixtures.actors.ownerA.userId,
          remarks: "Updated certificate verified",
        },
      ],
    });

    await prisma.partnerDocument.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: rich.id,
        documentType: "BUSINESS_REGISTRATION",
        documentName: "incorporation-cert.pdf",
        storageKey: "tenants/secret/internal/incorporation-cert.pdf",
        mimeType: "application/pdf",
        fileSize: 512000,
        verificationStatus: "VERIFIED",
        uploadedBy: fixtures.actors.salesManagerA.userId,
        verifiedBy: fixtures.actors.ownerA.userId,
        verifiedAt: new Date("2026-12-04T10:00:00.000Z"),
      },
    });

    await prisma.partnerBankAccount.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: rich.id,
        accountHolderName: "Rich Partner Enterprise LLP",
        bankName: "Internal Test Bank",
        accountNumberEncrypted: "enc:v1:must-never-leak-through-details",
        accountNumberLast4: "8899",
        ifscCode: "ITBK0000123",
        isPrimary: true,
      },
    });

    await prisma.partnerActivity.createMany({
      data: Array.from({ length: 12 }, (_, idx) => ({
        organizationId: fixtures.orgA.id,
        partnerId: rich.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "PARTNER_UPDATED" as const,
        description: `Partner Activity #${idx + 1}`,
        metadata: { internalSecret: "do-not-expose" },
        createdAt: new Date(Date.UTC(2026, 11, idx + 1, 10, 0, 0)),
      })),
    });

    // 2. Minimal Individual Partner
    const minimal = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000102",
        partnerType: "INDIVIDUAL",
        firstName: "Minimal",
        lastName: "Partner",
        status: "PENDING",
        verificationStatus: "PENDING",
      },
    });
    minimalPartnerId = minimal.id;

    // 3. Archived Partner
    const archived = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000103",
        partnerType: "BUSINESS",
        businessName: "Archived Partner Corp",
        status: "ARCHIVED",
        deletedAt: new Date("2026-12-10T10:00:00.000Z"),
      },
    });
    archivedPartnerId = archived.id;

    // 4. Org B Partner
    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000101",
        partnerType: "BUSINESS",
        businessName: "Org B Confidential Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    orgBPartnerId = orgB.id;
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
    await prisma.partnerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerVerification.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerBankAccount.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerDocument.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partnerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.partner.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await fixtures.cleanup();
    if (noReadUserId) {
      await prisma.user.deleteMany({ where: { id: noReadUserId } });
    }
  });

  it("retrieves rich business partner details with addresses, contacts, verification history, safe document metadata, latest 10 activities, and excludes banking/storageKey/taxId", async () => {
    const res = await fetch(`${apiBase}/partners/${richPartnerId}`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: Record<string, unknown> & {
        id: string;
        partnerCode: string;
        addresses: Array<{ isDefault: boolean; addressType: string }>;
        contacts: Array<{ isPrimary: boolean; firstName: string }>;
        verifications: Array<{
          status: string;
          reviewer: Record<string, unknown> | null;
        }>;
        documents: Array<Record<string, unknown> & { name: string }>;
        recentActivities: Array<Record<string, unknown> & { description: string }>;
        createdBy: Record<string, unknown> | null;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Partner fetched successfully");
    assert.equal(body.data.id, richPartnerId);
    assert.equal(body.data.partnerCode, "PTR-000101");

    // Addresses & Contacts ordered default/primary first
    assert.equal(body.data.addresses.length, 2);
    assert.equal(body.data.addresses[0].isDefault, true);
    assert.equal(body.data.contacts.length, 2);
    assert.equal(body.data.contacts[0].isPrimary, true);

    // Verification history preserved (newest first)
    assert.equal(body.data.verifications.length, 2);
    assert.equal(body.data.verifications[0].status, "VERIFIED");
    assert.equal(body.data.verifications[1].status, "REJECTED");
    assert.equal("email" in (body.data.verifications[0].reviewer ?? {}), false);

    // Safe document metadata without storageKey
    assert.equal(body.data.documents.length, 1);
    assert.equal(body.data.documents[0].name, "incorporation-cert.pdf");
    assert.equal("storageKey" in body.data.documents[0], false);

    // Latest 10 activities without metadata
    assert.equal(body.data.recentActivities.length, 10);
    assert.equal(body.data.recentActivities[0].description, "Partner Activity #12");
    assert.equal("metadata" in body.data.recentActivities[0], false);

    // Sensitive fields & banking omitted
    assert.equal("bankAccounts" in body.data, false);
    assert.equal("accountNumberEncrypted" in body.data, false);
    assert.equal("taxId" in body.data, false);
    assert.equal("registrationNumber" in body.data, false);
    assert.equal("deletedAt" in body.data, false);
    assert.equal("organizationId" in body.data, false);
    assert.equal("email" in (body.data.createdBy ?? {}), false);
  });

  it("retrieves minimal individual partner with empty collections and null optional fields", async () => {
    const res = await fetch(`${apiBase}/partners/${minimalPartnerId}`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        partnerType: string;
        businessName: string | null;
        addresses: unknown[];
        contacts: unknown[];
        verifications: unknown[];
        documents: unknown[];
        recentActivities: unknown[];
        createdBy: unknown;
      };
    };
    assert.equal(body.data.partnerType, "INDIVIDUAL");
    assert.equal(body.data.businessName, null);
    assert.deepEqual(body.data.addresses, []);
    assert.deepEqual(body.data.contacts, []);
    assert.deepEqual(body.data.verifications, []);
    assert.deepEqual(body.data.documents, []);
    assert.deepEqual(body.data.recentActivities, []);
    assert.equal(body.data.createdBy, null);
  });

  it("returns 400 for invalid partnerId, 404 for nonexistent/archived/cross-org partner, and 401/403 for auth/RBAC", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    assert.equal(
      (await fetch(`${apiBase}/partners/not-a-uuid`, { headers })).status,
      400,
    );

    const missingRes = await fetch(`${apiBase}/partners/${randomUUID()}`, {
      headers,
    });
    assert.equal(missingRes.status, 404);
    const missingBody = (await missingRes.json()) as { message: string };

    assert.equal(
      (await fetch(`${apiBase}/partners/${archivedPartnerId}`, { headers }))
        .status,
      404,
    );

    // Cross-org access returns identical 404
    const crossRes = await fetch(`${apiBase}/partners/${orgBPartnerId}`, {
      headers,
    });
    assert.equal(crossRes.status, 404);
    const crossBody = (await crossRes.json()) as { message: string };
    assert.equal(crossBody.message, missingBody.message);

    // 401 unauthenticated
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${richPartnerId}`, {
          headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
        })
      ).status,
      401,
    );

    // 403 missing partners.read
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${richPartnerId}`, {
          headers: {
            Authorization: `Bearer ${noReadToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      403,
    );
  });

  it("handles database errors via centralized errorHandler without exposing internals", async () => {
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    const miniApp = express();
    miniApp.get("/boom", async (_req, _res, next) => {
      try {
        await getPartnerById(ctx, richPartnerId, {
          findPartner: async () => {
            throw new Error("SELECT * FROM partners internal db error");
          },
        });
      } catch (err) {
        next(err);
      }
    });
    miniApp.use(errorHandler);

    const miniServer = await startTestServer(miniApp);
    try {
      const res = await fetch(`${miniServer.baseUrl}/boom`);
      assert.equal(res.status, 500);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.success, false);
      assert.equal(body.message, "Internal server error");
      assert.equal("stack" in body, false);
    } finally {
      await miniServer.close();
    }
  });
});
