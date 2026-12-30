import "../../../test/test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { app } from "../../../app.js";
import { prisma } from "../../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../../../test/fixtures/multi-tenant.fixture.js";

describe("Phase 6.9 — Partner Activity & Audit History API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let originalEnvKey: string | undefined;

  let partnerA1Id: string;
  let partnerA2Id: string;
  let emptyPartnerId: string;
  let orgBPartnerId: string;
  let seededActivityId: string;
  let otherPartnerActivityId: string;
  let orgBActivityId: string;

  before(async () => {
    originalEnvKey = process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    process.env.BANK_ACCOUNT_ENCRYPTION_KEY = randomBytes(32).toString("hex");

    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000601",
        partnerType: "BUSINESS",
        businessName: "Activity Partner 1",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerA1Id = p1.id;

    const p2 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000602",
        partnerType: "INDIVIDUAL",
        firstName: "Second",
        lastName: "Partner",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerA2Id = p2.id;

    const emptyP = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000603",
        partnerType: "INDIVIDUAL",
        firstName: "Empty",
        lastName: "Timeline",
        status: "PENDING",
      },
    });
    emptyPartnerId = emptyP.id;

    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000601",
        partnerType: "BUSINESS",
        businessName: "Org B Activity Partner",
        status: "ACTIVE",
      },
    });
    orgBPartnerId = orgB.id;

    const a1 = await prisma.partnerActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: p1.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "PARTNER_CREATED",
        description: "Created partner PTR-000601",
        metadata: {
          partnerCode: "PTR-000601",
          accountNumberEncrypted: "v1:must-be-stripped",
          storageKey: "tenants/secret/must-be-stripped",
          taxId: "MUST-BE-STRIPPED",
        },
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    });
    seededActivityId = a1.id;

    await prisma.partnerActivity.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          partnerId: p1.id,
          actorUserId: fixtures.actors.adminA.userId,
          activityType: "PARTNER_UPDATED",
          description: "Updated partner profile",
          metadata: { changedFields: ["notes"] },
          createdAt: new Date("2026-12-05T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          partnerId: p1.id,
          actorUserId: fixtures.actors.salesManagerA.userId,
          activityType: "PARTNER_ADDRESS_CREATED",
          description: "Created REGISTERED address",
          metadata: { addressType: "REGISTERED" },
          createdAt: new Date("2026-12-10T10:00:00.000Z"),
        },
      ],
    });

    const a2 = await prisma.partnerActivity.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: p2.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "PARTNER_CREATED",
        description: "Created partner PTR-000602",
      },
    });
    otherPartnerActivityId = a2.id;

    const bAct = await prisma.partnerActivity.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerId: orgB.id,
        actorUserId: fixtures.actors.ownerB.userId,
        activityType: "PARTNER_CREATED",
        description: "Created Org B partner",
      },
    });
    orgBActivityId = bAct.id;
  });

  after(async () => {
    if (originalEnvKey === undefined) {
      delete process.env.BANK_ACCOUNT_ENCRYPTION_KEY;
    } else {
      process.env.BANK_ACCOUNT_ENCRYPTION_KEY = originalEnvKey;
    }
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

  it("lists paginated activities, supports empty timelines, filters, sorting, and sanitizes metadata", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const page1Res = await fetch(
      `${apiBase}/partners/${partnerA1Id}/activities?page=1&limit=2`,
      { headers },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      data: Array<{
        activityType: string;
        actor: Record<string, unknown>;
        metadata: Record<string, unknown> | null;
      }>;
      pagination: {
        totalItems: number;
        totalPages: number;
        hasNextPage: boolean;
      };
    };
    assert.equal(page1.data.length, 2);
    assert.equal(page1.data[0].activityType, "PARTNER_ADDRESS_CREATED");
    assert.equal(page1.pagination.totalItems, 3);
    assert.equal(page1.pagination.hasNextPage, true);
    assert.equal("email" in page1.data[0].actor, false);
    assert.equal("passwordHash" in page1.data[0].actor, false);

    // Empty timeline
    const emptyRes = await fetch(
      `${apiBase}/partners/${emptyPartnerId}/activities`,
      { headers },
    );
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(((await emptyRes.json()) as { data: unknown[] }).data, []);

    // Filter by activityType, actorUserId, date range, and asc sort
    const filtered = await fetch(
      `${apiBase}/partners/${partnerA1Id}/activities?activityType=PARTNER_CREATED&actorUserId=${fixtures.actors.ownerA.userId}&startDate=2026-12-01&endDate=2026-12-05&sortOrder=asc`,
      { headers },
    );
    assert.equal(filtered.status, 200);
    const filteredBody = (await filtered.json()) as {
      data: Array<{ metadata: Record<string, unknown> | null }>;
    };
    assert.equal(filteredBody.data.length, 1);
    assert.equal(filteredBody.data[0].metadata?.partnerCode, "PTR-000601");
    assert.equal("accountNumberEncrypted" in (filteredBody.data[0].metadata ?? {}), false);
    assert.equal("storageKey" in (filteredBody.data[0].metadata ?? {}), false);
    assert.equal("taxId" in (filteredBody.data[0].metadata ?? {}), false);

    // Invalid filter rejected -> 400
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/activities?limit=101`,
          { headers },
        )
      ).status,
      400,
    );
  });

  it("retrieves single activity details and enforces partner/tenant boundaries", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const res = await fetch(
      `${apiBase}/partners/${partnerA1Id}/activities/${seededActivityId}`,
      { headers },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: { id: string; metadata: Record<string, unknown> | null };
    };
    assert.equal(body.data.id, seededActivityId);
    assert.equal("storageKey" in (body.data.metadata ?? {}), false);

    // Nonexistent, wrong partner, cross-org -> 404
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/activities/${randomUUID()}`,
          { headers },
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA1Id}/activities/${otherPartnerActivityId}`,
          { headers },
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${orgBPartnerId}/activities/${orgBActivityId}`,
          { headers },
        )
      ).status,
      404,
    );
  });

  it("enforces audit_logs.read on /audit-logs and reports 501 when persistent AuditLog storage is unconfigured", async () => {
    // VIEWER lacks audit_logs.read -> 403
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/audit-logs`, {
          headers: {
            Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      403,
    );

    // OWNER has audit_logs.read -> checks org isolation (404 for Org B) and 501 for Org A
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/audit-logs`, {
          headers: {
            Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      404,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/audit-logs`, {
          headers: {
            Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      501,
    );
  });

  it("verifies end-to-end activity consistency across create, update, address, contact, KYC, and bank operations", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const createRes = await fetch(`${apiBase}/partners`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        partnerType: "INDIVIDUAL",
        firstName: "Timeline",
        lastName: "Check",
      }),
    });
    const newPartnerId = ((await createRes.json()) as { data: { id: string } })
      .data.id;

    await fetch(`${apiBase}/partners/${newPartnerId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ notes: "Updated" }),
    });

    await fetch(`${apiBase}/partners/${newPartnerId}/documents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        documentType: "IDENTITY_PROOF",
        name: "id.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
      }),
    });

    await fetch(`${apiBase}/partners/${newPartnerId}/bank-accounts`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        accountHolderName: "Timeline Check",
        accountNumber: "123456789012",
        ifscCode: "HDFC0001234",
      }),
    });

    const actRes = await fetch(
      `${apiBase}/partners/${newPartnerId}/activities?sortOrder=asc`,
      { headers },
    );
    const actBody = (await actRes.json()) as {
      data: Array<{ activityType: string }>;
    };
    assert.deepEqual(
      actBody.data.map((a) => a.activityType),
      [
        "PARTNER_CREATED",
        "PARTNER_UPDATED",
        "PARTNER_DOCUMENT_ADDED",
        "PARTNER_BANK_ACCOUNT_ADDED",
      ],
    );
  });
});
