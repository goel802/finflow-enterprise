import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";
import {
  PartnerCodeConflictError,
  createPartner,
  formatPartnerCode,
  parsePartnerCodeSequence,
} from "../partners.service.js";

describe("Phase 6.2 — Partner Creation & Onboarding API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;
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
  });

  it("formats and parses organization-scoped partner codes", () => {
    assert.equal(formatPartnerCode(1), "PTR-000001");
    assert.equal(formatPartnerCode(88), "PTR-000088");
    assert.equal(parsePartnerCodeSequence("PTR-000001"), 1);
    assert.equal(parsePartnerCodeSequence("CUS-000001"), 0);
  });

  it("creates an INDIVIDUAL partner with addresses, PENDING status/verification, KYC verification record, and PARTNER_CREATED activity", async () => {
    const res = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        partnerType: "INDIVIDUAL",
        firstName: "  Rahul ",
        lastName: " Sharma ",
        email: "Rahul@Partner.Test",
        phone: "+919876543210",
        taxId: "SECRET-TAX-1",
        notes: "Referral partner",
        addresses: [
          {
            addressType: "BUSINESS",
            addressLine1: "123 Main Street",
            city: "Gurugram",
            state: "Haryana",
            postalCode: "122001",
            country: "India",
            isDefault: true,
          },
        ],
        contacts: [],
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: Record<string, unknown> & {
        id: string;
        partnerCode: string;
        partnerType: string;
        firstName: string;
        lastName: string;
        email: string;
        status: string;
        verificationStatus: string;
        onboardingDate: string;
        addresses: Array<{ addressType: string; isDefault: boolean }>;
        contacts: unknown[];
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Partner created successfully");
    assert.equal(body.data.partnerCode, "PTR-000001");
    assert.equal(body.data.partnerType, "INDIVIDUAL");
    assert.equal(body.data.firstName, "Rahul");
    assert.equal(body.data.lastName, "Sharma");
    assert.equal(body.data.email, "rahul@partner.test");
    assert.equal(body.data.status, "PENDING");
    assert.equal(body.data.verificationStatus, "PENDING");
    assert.ok(body.data.onboardingDate);
    assert.equal(body.data.addresses.length, 1);
    assert.equal(body.data.addresses[0].isDefault, true);

    // Sensitive/internal fields must not be exposed
    assert.equal("taxId" in body.data, false);
    assert.equal("registrationNumber" in body.data, false);
    assert.equal("createdBy" in body.data, false);
    assert.equal("organizationId" in body.data, false);

    // Verify initial PartnerVerification & PARTNER_CREATED activity
    const verifications = await prisma.partnerVerification.findMany({
      where: { partnerId: body.data.id, organizationId: fixtures.orgA.id },
    });
    assert.equal(verifications.length, 1);
    assert.equal(verifications[0].verificationType, "KYC");
    assert.equal(verifications[0].status, "PENDING");

    const activities = await prisma.partnerActivity.findMany({
      where: { partnerId: body.data.id, organizationId: fixtures.orgA.id },
    });
    assert.equal(activities.length, 1);
    assert.equal(activities[0].activityType, "PARTNER_CREATED");
    assert.equal(activities[0].actorUserId, fixtures.actors.salesManagerA.userId);
  });

  it("creates a BUSINESS partner with contacts, increments partnerCode, and creates KYB verification record", async () => {
    const res = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        partnerType: "BUSINESS",
        businessName: "ABC Technologies Pvt Ltd",
        email: "contact@abc.com",
        phone: "+919876543210",
        taxId: "27AABCA1234F1Z5",
        registrationNumber: "U72900MH2026PTC123456",
        notes: "Enterprise referral partner",
        addresses: [],
        contacts: [
          {
            firstName: "Amit",
            lastName: "Verma",
            email: "amit@abc.com",
            phone: "+919876543210",
            designation: "Business Manager",
            isPrimary: true,
          },
        ],
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        id: string;
        partnerCode: string;
        partnerType: string;
        businessName: string;
        status: string;
        verificationStatus: string;
        contacts: Array<{ firstName: string; isPrimary: boolean }>;
      };
    };

    assert.equal(body.data.partnerCode, "PTR-000002");
    assert.equal(body.data.partnerType, "BUSINESS");
    assert.equal(body.data.businessName, "ABC Technologies Pvt Ltd");
    assert.equal(body.data.status, "PENDING");
    assert.equal(body.data.verificationStatus, "PENDING");
    assert.equal(body.data.contacts.length, 1);
    assert.equal(body.data.contacts[0].isPrimary, true);

    const verif = await prisma.partnerVerification.findFirstOrThrow({
      where: { partnerId: body.data.id },
    });
    assert.equal(verif.verificationType, "KYB");
  });

  it("allows the same PTR-000001 partnerCode in a separate organization", async () => {
    const res = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        partnerType: "BUSINESS",
        businessName: "Org B First Partner",
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as { data: { partnerCode: string } };
    assert.equal(body.data.partnerCode, "PTR-000001");
  });

  it("rejects missing fields, invalid email/phone, invalid partnerType, multiple defaults/primaries, banking fields, and client-supplied status/orgId with 400", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const invalidPayloads = [
      { partnerType: "INDIVIDUAL", firstName: "OnlyFirst" },
      { partnerType: "BUSINESS", firstName: "NotBusinessName" },
      { partnerType: "CUSTOMER", firstName: "Bad", lastName: "Type" },
      {
        partnerType: "INDIVIDUAL",
        firstName: "Bad",
        lastName: "Email",
        email: "bad-email",
      },
      {
        partnerType: "INDIVIDUAL",
        firstName: "Bad",
        lastName: "Phone",
        phone: "12",
      },
      // Multiple default addresses
      {
        partnerType: "BUSINESS",
        businessName: "Multi Default Corp",
        addresses: [
          {
            addressType: "BUSINESS",
            addressLine1: "1 St",
            city: "Mumbai",
            country: "India",
            isDefault: true,
          },
          {
            addressType: "BILLING",
            addressLine1: "2 St",
            city: "Pune",
            country: "India",
            isDefault: true,
          },
        ],
      },
      // Multiple primary contacts
      {
        partnerType: "BUSINESS",
        businessName: "Multi Primary Corp",
        contacts: [
          { firstName: "A", lastName: "One", isPrimary: true },
          { firstName: "B", lastName: "Two", isPrimary: true },
        ],
      },
      // Plaintext banking data rejected
      {
        partnerType: "BUSINESS",
        businessName: "Bank Spoof Corp",
        bankAccounts: [{ accountNumber: "1234567890" }],
      },
      // Client-supplied status / verificationStatus / organizationId rejected
      {
        partnerType: "BUSINESS",
        businessName: "Status Spoof",
        status: "ACTIVE",
      },
      {
        partnerType: "BUSINESS",
        businessName: "Org Spoof",
        organizationId: fixtures.orgB.id,
      },
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${apiBase}/partners`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
    }
  });

  it("enforces authentication (401), partners.create permission (403), and cross-organization isolation (403)", async () => {
    const validBody = JSON.stringify({
      partnerType: "INDIVIDUAL",
      firstName: "Auth",
      lastName: "Test",
    });

    const unauth = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: validBody,
    });
    assert.equal(unauth.status, 401);

    const viewer = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: validBody,
    });
    assert.equal(viewer.status, 403);

    const crossOrg = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: validBody,
    });
    assert.equal(crossOrg.status, 403);
  });

  it("handles concurrent partner creations safely, retries on genuine code collisions, and rolls back on nested failure", async () => {
    const requests = Array.from({ length: 4 }, (_, idx) =>
      fetch(`${apiBase}/partners`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
          [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
        },
        body: JSON.stringify({
          partnerType: "INDIVIDUAL",
          firstName: `Concurrent${idx}`,
          lastName: "Partner",
        }),
      }),
    );

    const responses = await Promise.all(requests);
    const codes = new Set<string>();
    for (const res of responses) {
      assert.equal(res.status, 201);
      const body = (await res.json()) as { data: { partnerCode: string } };
      codes.add(body.data.partnerCode);
    }
    assert.equal(codes.size, 4);

    // Bounded retry on collision
    const ctx = {
      userId: fixtures.actors.ownerB.userId,
      organizationId: fixtures.orgB.id,
      membershipId: fixtures.actors.ownerB.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    const recovered = await createPartner(
      ctx,
      {
        partnerType: "INDIVIDUAL",
        firstName: "Retry",
        lastName: "Ok",
        addresses: [],
        contacts: [],
      },
      {
        allocatePartnerCode: async (_tx, _orgId, attemptOffset) =>
          attemptOffset === 0 ? "PTR-000001" : "PTR-000999",
      },
    );
    assert.equal(recovered.partnerCode, "PTR-000999");

    await assert.rejects(
      () =>
        createPartner(
          ctx,
          {
            partnerType: "INDIVIDUAL",
            firstName: "Retry",
            lastName: "Fail",
            addresses: [],
            contacts: [],
          },
          { allocatePartnerCode: async () => "PTR-000001" },
        ),
      (err: unknown) => err instanceof PartnerCodeConflictError,
    );

    // Transaction rollback on nested failure
    const beforeCount = await prisma.partner.count({
      where: { organizationId: fixtures.orgA.id },
    });
    await assert.rejects(() =>
      createPartner(ctx, {
        partnerType: "INDIVIDUAL",
        firstName: "Rollback",
        lastName: "Partner",
        addresses: [
          {
            addressType: "BUSINESS",
            addressLine1: "1 Rollback St",
            city: "Mumbai",
            country: "X".repeat(150),
            isDefault: true,
          },
        ],
        contacts: [],
      }),
    );
    const afterCount = await prisma.partner.count({
      where: { organizationId: fixtures.orgA.id },
    });
    assert.equal(afterCount, beforeCount);
  });
});
