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
  archivePartner,
  updatePartner,
  updatePartnerStatus,
} from "../partners.service.js";

describe("Phase 6.5 — Partner Update, Status & Archival API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let indPartnerId: string;
  let bizPartnerId: string;
  let unverifiedPartnerId: string;
  let archiveTargetId: string;
  let orgBPartnerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const ind = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000201",
        partnerType: "INDIVIDUAL",
        firstName: "Rohan",
        lastName: "Das",
        email: "rohan@partner.test",
        phone: "+919833333301",
        notes: "Initial note",
        status: "PENDING",
        verificationStatus: "VERIFIED",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    indPartnerId = ind.id;

    const biz = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000202",
        partnerType: "BUSINESS",
        businessName: "Alpha Channel LLP",
        email: "shared@partner.test",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    bizPartnerId = biz.id;

    const unverified = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000203",
        partnerType: "BUSINESS",
        businessName: "Unverified Partner Corp",
        email: "shared@partner.test",
        status: "PENDING",
        verificationStatus: "PENDING",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    unverifiedPartnerId = unverified.id;

    const arch = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000204",
        partnerType: "BUSINESS",
        businessName: "Archivable Partner Ltd",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
        createdBy: fixtures.actors.ownerA.userId,
      },
    });
    archiveTargetId = arch.id;

    await prisma.partnerAddress.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: arch.id,
        addressType: "REGISTERED",
        addressLine1: "1 Preserve Rd",
        city: "Mumbai",
        country: "India",
        isDefault: true,
      },
    });
    await prisma.partnerContact.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: arch.id,
        firstName: "Keep",
        lastName: "Contact",
        isPrimary: true,
      },
    });
    await prisma.partnerVerification.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerId: arch.id,
        verificationType: "KYB",
        status: "VERIFIED",
      },
    });

    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000201",
        partnerType: "INDIVIDUAL",
        firstName: "OrgB",
        lastName: "Partner",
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
  });

  it("updates INDIVIDUAL and BUSINESS partners partially, normalizes email, preserves non-unique emails, and logs safe PARTNER_UPDATED metadata", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const indRes = await fetch(`${apiBase}/partners/${indPartnerId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        firstName: "  Rohan Kumar ",
        email: "Rohan.New@Partner.Test",
        taxId: "SENSITIVE-TAX-VALUE",
      }),
    });
    assert.equal(indRes.status, 200);
    const indBody = (await indRes.json()) as {
      data: Record<string, unknown> & {
        firstName: string;
        lastName: string;
        email: string;
        notes: string;
      };
    };
    assert.equal(indBody.data.firstName, "Rohan Kumar");
    assert.equal(indBody.data.lastName, "Das");
    assert.equal(indBody.data.email, "rohan.new@partner.test");
    assert.equal(indBody.data.notes, "Initial note");
    assert.equal("taxId" in indBody.data, false);

    // Verify metadata records changedFields without sensitive taxId value
    const act = await prisma.partnerActivity.findFirstOrThrow({
      where: { partnerId: indPartnerId, activityType: "PARTNER_UPDATED" },
    });
    assert.equal(
      JSON.stringify(act.metadata).includes("SENSITIVE-TAX-VALUE"),
      false,
    );

    // Business update
    const bizRes = await fetch(`${apiBase}/partners/${bizPartnerId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        businessName: "Alpha Global Channel LLP",
      }),
    });
    assert.equal(bizRes.status, 200);
  });

  it("rejects empty payloads, invalid emails, required-field clearing, and protected fields (partnerCode, organizationId, status)", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const badPayloads = [
      {},
      { email: "not-an-email" },
      { firstName: "" },
      { partnerCode: "PTR-999999" },
      { organizationId: fixtures.orgB.id },
      { createdBy: fixtures.actors.ownerB.userId },
      { status: "ACTIVE" },
      { verificationStatus: "VERIFIED" },
    ];

    for (const payload of badPayloads) {
      const res = await fetch(`${apiBase}/partners/${indPartnerId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
    }

    const clearBiz = await fetch(`${apiBase}/partners/${bizPartnerId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ businessName: "   " }),
    });
    assert.equal(clearBiz.status, 400);
  });

  it("enforces status transition rules, verification gate for ACTIVE, idempotency, and concurrent safety", async () => {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Unverified partner cannot transition to ACTIVE -> 409
    const activateUnverified = await fetch(
      `${apiBase}/partners/${unverifiedPartnerId}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(activateUnverified.status, 409);

    // Verified partner transitions PENDING -> ACTIVE -> SUSPENDED -> INACTIVE -> ACTIVE
    for (const nextStatus of ["ACTIVE", "SUSPENDED", "INACTIVE", "ACTIVE"]) {
      const res = await fetch(`${apiBase}/partners/${indPartnerId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: nextStatus }),
      });
      assert.equal(res.status, 200);
    }

    // Repeated ACTIVE is idempotent (no extra PARTNER_STATUS_CHANGED)
    const repeatRes = await fetch(
      `${apiBase}/partners/${indPartnerId}/status`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(repeatRes.status, 200);

    const statusActivities = await prisma.partnerActivity.findMany({
      where: {
        partnerId: indPartnerId,
        activityType: "PARTNER_STATUS_CHANGED",
      },
    });
    assert.equal(statusActivities.length, 4);

    // Invalid status value (ARCHIVED, DRAFT) -> 400
    for (const badStatus of ["ARCHIVED", "DRAFT"]) {
      const res = await fetch(`${apiBase}/partners/${indPartnerId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: badStatus }),
      });
      assert.equal(res.status, 400);
    }

    // Concurrent status updates serialize cleanly
    const [r1, r2] = await Promise.all([
      fetch(`${apiBase}/partners/${indPartnerId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "INACTIVE" }),
      }),
      fetch(`${apiBase}/partners/${indPartnerId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "SUSPENDED" }),
      }),
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
  });

  it("soft-archives partners idempotently, preserves all related records, and blocks archived updates/status changes", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const archRes = await fetch(`${apiBase}/partners/${archiveTargetId}`, {
      method: "DELETE",
      headers: ownerHeaders,
    });
    assert.equal(archRes.status, 200);
    const archBody = (await archRes.json()) as {
      data: { status: string; deletedAt: string };
    };
    assert.equal(archBody.data.status, "ARCHIVED");
    assert.ok(archBody.data.deletedAt);

    // Repeated archival is idempotent
    const repeatArch = await fetch(`${apiBase}/partners/${archiveTargetId}`, {
      method: "DELETE",
      headers: ownerHeaders,
    });
    assert.equal(repeatArch.status, 200);

    const archActivities = await prisma.partnerActivity.findMany({
      where: {
        partnerId: archiveTargetId,
        activityType: "PARTNER_ARCHIVED",
      },
    });
    assert.equal(archActivities.length, 1);

    // Partner and related records are never physically deleted
    const partnerRow = await prisma.partner.findUnique({
      where: { id: archiveTargetId },
    });
    assert.ok(partnerRow);
    assert.equal(
      await prisma.partnerAddress.count({ where: { partnerId: archiveTargetId } }),
      1,
    );
    assert.equal(
      await prisma.partnerContact.count({ where: { partnerId: archiveTargetId } }),
      1,
    );
    assert.equal(
      await prisma.partnerVerification.count({
        where: { partnerId: archiveTargetId },
      }),
      1,
    );

    // Archived partner cannot be updated or activated via /status -> 409
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${archiveTargetId}`, {
          method: "PATCH",
          headers: ownerHeaders,
          body: JSON.stringify({ notes: "Blocked" }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${archiveTargetId}/status`, {
          method: "PATCH",
          headers: ownerHeaders,
          body: JSON.stringify({ status: "ACTIVE" }),
        })
      ).status,
      409,
    );
  });

  it("enforces authentication, RBAC permissions, cross-tenant isolation, and transaction rollback", async () => {
    // 401 unauthenticated
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${indPartnerId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({ notes: "Unauth" }),
        })
      ).status,
      401,
    );

    // 403 missing partners.update (VIEWER)
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${indPartnerId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({ notes: "Denied" }),
        })
      ).status,
      403,
    );

    // 403 missing partners.delete (ADMIN has update but not delete)
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${indPartnerId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${fixtures.actors.adminA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      403,
    );

    // Cross-org update, status, archive -> 404
    const orgAHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}`, {
          method: "PATCH",
          headers: orgAHeaders,
          body: JSON.stringify({ firstName: "Hijack" }),
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/status`, {
          method: "PATCH",
          headers: orgAHeaders,
          body: JSON.stringify({ status: "INACTIVE" }),
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}`, {
          method: "DELETE",
          headers: orgAHeaders,
        })
      ).status,
      404,
    );

    // Transaction rollback on activity failure
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    const before = await prisma.partner.findUniqueOrThrow({
      where: { id: indPartnerId },
    });

    await assert.rejects(() =>
      updatePartner(
        ctx,
        indPartnerId,
        { notes: "Rolled back" },
        {
          beforeActivityWrite: async () => {
            throw new Error("Simulated activity failure");
          },
        },
      ),
    );
    await assert.rejects(() =>
      updatePartnerStatus(
        ctx,
        indPartnerId,
        { status: "ACTIVE" },
        {
          beforeActivityWrite: async () => {
            throw new Error("Simulated status activity failure");
          },
        },
      ),
    );
    await assert.rejects(() =>
      archivePartner(ctx, indPartnerId, {
        beforeActivityWrite: async () => {
          throw new Error("Simulated archive activity failure");
        },
      }),
    );

    const after = await prisma.partner.findUniqueOrThrow({
      where: { id: indPartnerId },
    });
    assert.equal(after.notes, before.notes);
    assert.equal(after.status, before.status);
    assert.equal(after.deletedAt, null);
  });
});
