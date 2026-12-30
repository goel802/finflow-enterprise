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
import { signAccessToken } from "../../auth/token.service.js";
import { PartnerConflictError } from "../partners.service.js";
import {
  deletePartnerAddress,
  deletePartnerContact,
} from "../partner-subresources.service.js";

describe("Phase 6.6 — Partner Addresses & Contacts Management API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  let partnerA1Id: string;
  let partnerA2Id: string;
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
        name: `NO_READ_PRT_SUB_${fixtures.runId}`,
        description: "Role without partners.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoPrtSub",
        lastName: "Tester",
        email: `noprt-sub-${fixtures.runId}@finflow.test`,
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

    const p1 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000301",
        partnerType: "BUSINESS",
        businessName: "Subresource Partner 1",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerA1Id = p1.id;

    const p2 = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000302",
        partnerType: "BUSINESS",
        businessName: "Subresource Partner 2",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
    });
    partnerA2Id = p2.id;

    const arch = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgA.id,
        partnerCode: "PTR-000303",
        partnerType: "BUSINESS",
        businessName: "Archived Partner",
        status: "ARCHIVED",
        deletedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    });
    archivedPartnerId = arch.id;

    const orgB = await prisma.partner.create({
      data: {
        organizationId: fixtures.orgB.id,
        partnerCode: "PTR-000301",
        partnerType: "BUSINESS",
        businessName: "Org B Partner",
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

  it("supports full address lifecycle, single-default-per-partner enforcement, /default endpoint, concurrent updates, and FK protection", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // Create default REGISTERED address
    const c1 = await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        addressType: "REGISTERED",
        addressLine1: "100 Main Rd",
        city: "Mumbai",
        country: "India",
        isDefault: true,
      }),
    });
    assert.equal(c1.status, 201);
    const addr1 = ((await c1.json()) as { data: { id: string } }).data;

    // Creating a second address with isDefault=true (even of a different addressType) clears addr1
    const c2 = await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        addressType: "BILLING",
        addressLine1: "200 Billing Ave",
        city: "Pune",
        country: "India",
        isDefault: true,
      }),
    });
    assert.equal(c2.status, 201);
    const addr2 = ((await c2.json()) as { data: { id: string } }).data;

    // List addresses -> only addr2 is default
    const listRes = await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
      headers: readHeaders,
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string; isDefault: boolean }> };
    };
    assert.equal(listBody.data.items.length, 2);
    assert.equal(listBody.data.items.filter((a) => a.isDefault).length, 1);
    assert.equal(listBody.data.items[0].id, addr2.id);

    // PATCH /default switches default back to addr1
    const defRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/addresses/${addr1.id}/default`,
      { method: "PATCH", headers: updateHeaders },
    );
    assert.equal(defRes.status, 200);
    assert.equal(
      ((await defRes.json()) as { data: { isDefault: boolean } }).data.isDefault,
      true,
    );

    // Update address fields
    const patchRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/addresses/${addr2.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ city: "Navi Mumbai" }),
      },
    );
    assert.equal(patchRes.status, 200);

    // Concurrent /default updates leave exactly 1 default
    await Promise.all([
      fetch(`${apiBase}/partners/${partnerA1Id}/addresses/${addr1.id}/default`, {
        method: "PATCH",
        headers: updateHeaders,
      }),
      fetch(`${apiBase}/partners/${partnerA1Id}/addresses/${addr2.id}/default`, {
        method: "PATCH",
        headers: updateHeaders,
      }),
    ]);
    const defaults = await prisma.partnerAddress.findMany({
      where: { partnerId: partnerA1Id, isDefault: true },
    });
    assert.equal(defaults.length, 1);

    // Invalid address payload & cross-partner/cross-org access
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({
            addressType: "INVALID",
            city: "Mumbai",
            organizationId: fixtures.orgB.id,
          }),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA2Id}/addresses/${addr1.id}`,
          {
            method: "PATCH",
            headers: updateHeaders,
            body: JSON.stringify({ city: "Hijack" }),
          },
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/addresses`, {
          headers: readHeaders,
        })
      ).status,
      404,
    );

    // Financial-reference protection (simulated P2003)
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(
      () =>
        deletePartnerAddress(ctx, partnerA1Id, addr2.id, {
          onBeforeDelete: async () => {
            throw { code: "P2003" };
          },
        }),
      (err: unknown) => err instanceof PartnerConflictError,
    );

    // Delete unused address
    const delRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/addresses/${addr2.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(delRes.status, 200);
  });

  it("supports full contact lifecycle, /primary endpoint, concurrent updates, and FK protection", async () => {
    const updateHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.salesManagerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };
    const readHeaders = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const c1 = await fetch(`${apiBase}/partners/${partnerA1Id}/contacts`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        firstName: "Asha",
        lastName: "Kulkarni",
        email: "asha@partner.test",
        isPrimary: true,
      }),
    });
    assert.equal(c1.status, 201);
    const contact1 = ((await c1.json()) as { data: { id: string } }).data;

    const c2 = await fetch(`${apiBase}/partners/${partnerA1Id}/contacts`, {
      method: "POST",
      headers: updateHeaders,
      body: JSON.stringify({
        firstName: "Vikram",
        lastName: "Patel",
        email: "vikram@partner.test",
        isPrimary: true,
      }),
    });
    assert.equal(c2.status, 201);
    const contact2 = ((await c2.json()) as { data: { id: string } }).data;

    const listRes = await fetch(`${apiBase}/partners/${partnerA1Id}/contacts`, {
      headers: readHeaders,
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string; isPrimary: boolean }> };
    };
    assert.equal(listBody.data.items.length, 2);
    assert.equal(listBody.data.items.filter((c) => c.isPrimary).length, 1);
    assert.equal(listBody.data.items[0].id, contact2.id);

    // PATCH /primary switches primary back to contact1
    const primRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/contacts/${contact1.id}/primary`,
      { method: "PATCH", headers: updateHeaders },
    );
    assert.equal(primRes.status, 200);

    // Update contact
    const patchRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/contacts/${contact2.id}`,
      {
        method: "PATCH",
        headers: updateHeaders,
        body: JSON.stringify({ designation: "Partner Lead" }),
      },
    );
    assert.equal(patchRes.status, 200);

    // Concurrent /primary updates leave exactly 1 primary
    await Promise.all([
      fetch(
        `${apiBase}/partners/${partnerA1Id}/contacts/${contact1.id}/primary`,
        { method: "PATCH", headers: updateHeaders },
      ),
      fetch(
        `${apiBase}/partners/${partnerA1Id}/contacts/${contact2.id}/primary`,
        { method: "PATCH", headers: updateHeaders },
      ),
    ]);
    const primaries = await prisma.partnerContact.findMany({
      where: { partnerId: partnerA1Id, isPrimary: true },
    });
    assert.equal(primaries.length, 1);

    // Invalid contact payload & cross-partner/cross-org access
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/contacts`, {
          method: "POST",
          headers: updateHeaders,
          body: JSON.stringify({ firstName: "Bad", email: "not-email" }),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(
          `${apiBase}/partners/${partnerA2Id}/contacts/${contact1.id}`,
          { method: "DELETE", headers: updateHeaders },
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${orgBPartnerId}/contacts`, {
          headers: readHeaders,
        })
      ).status,
      404,
    );

    // Financial-reference protection on contact delete
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };
    await assert.rejects(
      () =>
        deletePartnerContact(ctx, partnerA1Id, contact2.id, {
          onBeforeDelete: async () => {
            throw { code: "P2003" };
          },
        }),
      (err: unknown) => err instanceof PartnerConflictError,
    );

    // Delete unused contact
    const delRes = await fetch(
      `${apiBase}/partners/${partnerA1Id}/contacts/${contact2.id}`,
      { method: "DELETE", headers: updateHeaders },
    );
    assert.equal(delRes.status, 200);
  });

  it("enforces authentication, permissions (partners.read / partners.update), and archived partner restrictions", async () => {
    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
          headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
        })
      ).status,
      401,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/contacts`, {
          headers: {
            Authorization: `Bearer ${noReadToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
        })
      ).status,
      403,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/partners/${partnerA1Id}/addresses`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({
            addressType: "BILLING",
            addressLine1: "1 Denied",
            city: "Mumbai",
            country: "India",
          }),
        })
      ).status,
      403,
    );

    assert.equal(
      (
        await fetch(`${apiBase}/partners/${archivedPartnerId}/addresses`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
            [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
          },
          body: JSON.stringify({
            addressType: "BILLING",
            addressLine1: "1 Archived",
            city: "Mumbai",
            country: "India",
          }),
        })
      ).status,
      409,
    );
  });
});
