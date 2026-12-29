import "../test-env.js";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../app.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { ORGANIZATION_ID_HEADER } from "../../middleware/organization-context.js";
import {
  createMultiTenantFixtures,
  startTestServer,
  type MultiTenantFixture,
} from "../fixtures/multi-tenant.fixture.js";

describe("Phase 5.8 — Customer End-to-End Integration, RBAC & Tenant Isolation", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;

  let orgACustomerId: string;
  let orgBCustomerId: string;
  let orgBAddressId: string;
  let orgBContactId: string;
  let orgBActivityId: string;
  let suspendedOrgId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    // Create Org A customer via API (ownerA)
    const createARes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        customerType: "BUSINESS",
        businessName: "OrgA Lifecycle Corp",
        email: "lifecycle@orga.test",
        taxId: "ORGA-TAX-1",
      }),
    });
    assert.equal(createARes.status, 201);
    orgACustomerId = ((await createARes.json()) as { data: { id: string } })
      .data.id;

    // Create Org B customer with address, contact, and activity via API (ownerB)
    const createBRes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${fixtures.actors.ownerB.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        customerType: "BUSINESS",
        businessName: "OrgB Isolated Corp",
        email: "isolated@orgb.test",
        taxId: "ORGB-TAX-9",
        addresses: [
          {
            addressType: "BILLING",
            addressLine1: "1 OrgB Plaza",
            city: "Bengaluru",
            country: "India",
            isDefault: true,
          },
        ],
        contacts: [
          {
            firstName: "Priya",
            lastName: "Menon",
            email: "priya@orgb.test",
            isPrimary: true,
          },
        ],
      }),
    });
    assert.equal(createBRes.status, 201);
    const orgBData = (
      (await createBRes.json()) as {
        data: {
          id: string;
          addresses: Array<{ id: string }>;
          contacts: Array<{ id: string }>;
        };
      }
    ).data;
    orgBCustomerId = orgBData.id;
    orgBAddressId = orgBData.addresses[0].id;
    orgBContactId = orgBData.contacts[0].id;

    const orgBAct = await prisma.customerActivity.findFirstOrThrow({
      where: { customerId: orgBCustomerId, organizationId: fixtures.orgB.id },
      select: { id: true },
    });
    orgBActivityId = orgBAct.id;

    // Create a suspended organization where ownerA has an ACTIVE membership
    const suspendedOrg = await prisma.organization.create({
      data: {
        name: `Suspended Org ${fixtures.runId}`,
        slug: `suspended-org-${fixtures.runId}`,
        status: "SUSPENDED",
      },
    });
    suspendedOrgId = suspendedOrg.id;
    await prisma.organizationMembership.create({
      data: {
        userId: fixtures.actors.ownerA.userId,
        organizationId: suspendedOrgId,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id, suspendedOrgId].filter(
      Boolean,
    );
    await prisma.customerActivity.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customerContact.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customerAddress.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await prisma.customer.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    if (suspendedOrgId) {
      await prisma.organizationMembership.deleteMany({
        where: { organizationId: suspendedOrgId },
      });
      await prisma.organization.deleteMany({
        where: { id: suspendedOrgId },
      });
    }
    await fixtures.cleanup();
  });

  it("blocks all cross-organization access from Org A to Org B across every customer endpoint", async () => {
    const orgAHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    // 1. Listing in Org A never includes Org B customers
    const listA = await fetch(`${apiBase}/customers`, { headers: orgAHeaders });
    assert.equal(listA.status, 200);
    const listABody = (await listA.json()) as { data: Array<{ id: string }> };
    assert.equal(
      listABody.data.some((c) => c.id === orgBCustomerId),
      false,
    );

    // 2-9. Direct URL parameter targeting Org B resources returns 404
    const crossReads = [
      `${apiBase}/customers/${orgBCustomerId}`,
      `${apiBase}/customers/${orgBCustomerId}/addresses`,
      `${apiBase}/customers/${orgBCustomerId}/contacts`,
      `${apiBase}/customers/${orgBCustomerId}/activities`,
      `${apiBase}/customers/${orgBCustomerId}/activities/${orgBActivityId}`,
    ];
    for (const url of crossReads) {
      const res = await fetch(url, { headers: orgAHeaders });
      assert.equal(res.status, 404, `Expected 404 for GET ${url}`);
    }

    const crossMutations: Array<{ method: string; url: string; body?: unknown }> =
      [
        {
          method: "PATCH",
          url: `${apiBase}/customers/${orgBCustomerId}`,
          body: { businessName: "Hijacked" },
        },
        {
          method: "PATCH",
          url: `${apiBase}/customers/${orgBCustomerId}/status`,
          body: { status: "INACTIVE" },
        },
        {
          method: "DELETE",
          url: `${apiBase}/customers/${orgBCustomerId}`,
        },
        {
          method: "POST",
          url: `${apiBase}/customers/${orgBCustomerId}/addresses`,
          body: {
            addressType: "BILLING",
            addressLine1: "Hijack",
            city: "Mumbai",
            country: "India",
          },
        },
        {
          method: "PATCH",
          url: `${apiBase}/customers/${orgBCustomerId}/addresses/${orgBAddressId}`,
          body: { city: "Hijack" },
        },
        {
          method: "DELETE",
          url: `${apiBase}/customers/${orgBCustomerId}/addresses/${orgBAddressId}`,
        },
        {
          method: "POST",
          url: `${apiBase}/customers/${orgBCustomerId}/contacts`,
          body: { firstName: "Hijack", lastName: "User" },
        },
        {
          method: "PATCH",
          url: `${apiBase}/customers/${orgBCustomerId}/contacts/${orgBContactId}`,
          body: { firstName: "Hijack" },
        },
        {
          method: "DELETE",
          url: `${apiBase}/customers/${orgBCustomerId}/contacts/${orgBContactId}`,
        },
      ];

    for (const req of crossMutations) {
      const res = await fetch(req.url, {
        method: req.method,
        headers: orgAHeaders,
        body: req.body ? JSON.stringify(req.body) : undefined,
      });
      assert.equal(
        res.status,
        404,
        `Expected 404 for ${req.method} ${req.url}`,
      );
    }

    // 11. Spoofing organizationId in body cannot bypass tenant checks
    const spoofRes = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: orgAHeaders,
      body: JSON.stringify({
        customerType: "INDIVIDUAL",
        firstName: "Spoof",
        lastName: "Attempt",
        organizationId: fixtures.orgB.id,
      }),
    });
    assert.equal(spoofRes.status, 400);
  });

  it("enforces role-based permissions when a dual-org user switches active organizations", async () => {
    const token = fixtures.actors.dualOrgUser.accessToken;

    // In Org A, dualOrgUser is ADMIN (can read, create, update; cannot delete)
    const createInA = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
      body: JSON.stringify({
        customerType: "INDIVIDUAL",
        firstName: "Dual",
        lastName: "OrgA",
      }),
    });
    assert.equal(createInA.status, 201);

    // In Org B, dualOrgUser is VIEWER (can read Org B, cannot create/update)
    const listInB = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${token}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
    });
    assert.equal(listInB.status, 200);
    const listBBody = (await listInB.json()) as { data: Array<{ id: string }> };
    assert.equal(
      listBBody.data.some((c) => c.id === orgBCustomerId),
      true,
    );
    assert.equal(
      listBBody.data.some((c) => c.id === orgACustomerId),
      false,
    );

    const createInB = await fetch(`${apiBase}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgB.id,
      },
      body: JSON.stringify({
        customerType: "INDIVIDUAL",
        firstName: "Blocked",
        lastName: "InOrgB",
      }),
    });
    assert.equal(createInB.status, 403);
  });

  it("rejects suspended memberships, removed memberships, suspended organizations, and client-spoofed permissions", async () => {
    const suspendedMemRes = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.inactiveMembershipUser.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
        "X-Roles": "OWNER",
        "X-Permissions": "customers.read,customers.create",
      },
    });
    assert.equal(suspendedMemRes.status, 403);

    const removedMemRes = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.revokedMembershipUser.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });
    assert.equal(removedMemRes.status, 403);

    const suspendedOrgRes = await fetch(`${apiBase}/customers`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.ownerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: suspendedOrgId,
      },
    });
    assert.equal(suspendedOrgRes.status, 403);
  });
});
