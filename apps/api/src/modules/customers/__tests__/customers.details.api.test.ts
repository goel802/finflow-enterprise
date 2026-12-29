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
import { getCustomerById } from "../customers.service.js";

describe("Phase 5.4 — Customer Details API Tests", () => {
  let fixtures: MultiTenantFixture;
  let apiBase: string;
  let closeServer: () => Promise<void>;
  let noReadUserId: string;
  let noReadToken: string;

  let richCustomerId: string;
  let minimalCustomerId: string;
  let archivedCustomerId: string;
  let orgBCustomerId: string;

  before(async () => {
    fixtures = await createMultiTenantFixtures();
    const server = await startTestServer(app);
    apiBase = server.apiBase;
    closeServer = server.close;

    const noReadRole = await prisma.role.create({
      data: {
        organizationId: fixtures.orgA.id,
        name: `NO_READ_DETAIL_${fixtures.runId}`,
        description: "Role without customers.read",
      },
    });
    const noReadUser = await prisma.user.create({
      data: {
        firstName: "NoReadDetail",
        lastName: "Tester",
        email: `noread-detail-${fixtures.runId}@finflow.test`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
      },
    });
    noReadUserId = noReadUser.id;
    noReadToken = await signAccessToken(noReadUser.id);
    const membership = await prisma.organizationMembership.create({
      data: {
        userId: noReadUser.id,
        organizationId: fixtures.orgA.id,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.membershipRole.create({
      data: {
        membershipId: membership.id,
        roleId: noReadRole.id,
        organizationId: fixtures.orgA.id,
      },
    });

    // 1. Rich customer with multiple addresses, multiple contacts, and 12 activities
    const richCustomer = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000101",
        customerType: "BUSINESS",
        businessName: "Rich Detail Corp",
        email: "rich@detail.test",
        phone: "+919811111111",
        taxId: "SENSITIVE-TAX-ID-999",
        notes: "Key enterprise account",
        status: "ACTIVE",
        createdBy: fixtures.actors.ownerA.userId,
        updatedBy: fixtures.actors.adminA.userId,
      },
    });
    richCustomerId = richCustomer.id;

    await prisma.customerAddress.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerId: richCustomer.id,
          addressType: "SHIPPING",
          addressLine1: "Warehouse 2",
          city: "Pune",
          country: "India",
          isDefault: false,
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: richCustomer.id,
          addressType: "BILLING",
          addressLine1: "HQ Tower 1",
          city: "Mumbai",
          country: "India",
          isDefault: true,
          createdAt: new Date("2026-12-02T10:00:00.000Z"),
        },
      ],
    });

    await prisma.customerContact.createMany({
      data: [
        {
          organizationId: fixtures.orgA.id,
          customerId: richCustomer.id,
          firstName: "Secondary",
          lastName: "Contact",
          isPrimary: false,
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
        },
        {
          organizationId: fixtures.orgA.id,
          customerId: richCustomer.id,
          firstName: "Primary",
          lastName: "Contact",
          email: "primary@detail.test",
          isPrimary: true,
          createdAt: new Date("2026-12-02T10:00:00.000Z"),
        },
      ],
    });

    // Create 12 activities to verify limit=10 and newest-first ordering
    await prisma.customerActivity.createMany({
      data: Array.from({ length: 12 }, (_, idx) => ({
        organizationId: fixtures.orgA.id,
        customerId: richCustomer.id,
        actorUserId: fixtures.actors.ownerA.userId,
        activityType: "CUSTOMER_UPDATED" as const,
        description: `Activity #${idx + 1}`,
        metadata: { secretToken: "must-not-leak" },
        createdAt: new Date(Date.UTC(2026, 11, idx + 1, 10, 0, 0)),
      })),
    });

    // 2. Minimal customer with no addresses, contacts, or activities
    const minimalCustomer = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000102",
        customerType: "INDIVIDUAL",
        firstName: "Minimal",
        lastName: "User",
        status: "ACTIVE",
      },
    });
    minimalCustomerId = minimalCustomer.id;

    // 3. Archived customer
    const archivedCustomer = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgA.id,
        customerCode: "CUS-000103",
        customerType: "BUSINESS",
        businessName: "Archived Detail Corp",
        status: "ARCHIVED",
        deletedAt: new Date("2026-12-10T10:00:00.000Z"),
      },
    });
    archivedCustomerId = archivedCustomer.id;

    // 4. Org B customer
    const orgBCustomer = await prisma.customer.create({
      data: {
        organizationId: fixtures.orgB.id,
        customerCode: "CUS-000101",
        customerType: "BUSINESS",
        businessName: "Org B Confidential",
        status: "ACTIVE",
      },
    });
    orgBCustomerId = orgBCustomer.id;
  });

  after(async () => {
    await closeServer();
    const orgIds = [fixtures.orgA.id, fixtures.orgB.id];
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
    await fixtures.cleanup();
    if (noReadUserId) {
      await prisma.user.deleteMany({ where: { id: noReadUserId } });
    }
  });

  it("retrieves customer details with ordered addresses, contacts, bounded recent activities, and excludes sensitive fields", async () => {
    const res = await fetch(`${apiBase}/customers/${richCustomerId}`, {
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
        customerCode: string;
        notes: string;
        createdBy: { id: string; firstName: string; lastName: string } | null;
        updatedBy: { id: string; firstName: string; lastName: string } | null;
        addresses: Array<{ addressType: string; isDefault: boolean }>;
        contacts: Array<{ firstName: string; isPrimary: boolean }>;
        recentActivities: Array<Record<string, unknown> & {
          description: string;
          actor: { id: string; firstName: string; lastName: string } | null;
        }>;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Customer fetched successfully");
    assert.equal(body.data.id, richCustomerId);
    assert.equal(body.data.customerCode, "CUS-000101");
    assert.equal(body.data.notes, "Key enterprise account");
    assert.equal(body.data.createdBy?.id, fixtures.actors.ownerA.userId);
    assert.equal(body.data.updatedBy?.id, fixtures.actors.adminA.userId);

    // Addresses ordered with isDefault first
    assert.equal(body.data.addresses.length, 2);
    assert.equal(body.data.addresses[0].isDefault, true);
    assert.equal(body.data.addresses[0].addressType, "BILLING");

    // Contacts ordered with isPrimary first
    assert.equal(body.data.contacts.length, 2);
    assert.equal(body.data.contacts[0].isPrimary, true);
    assert.equal(body.data.contacts[0].firstName, "Primary");

    // Recent activities limited to 10, newest first, without metadata
    assert.equal(body.data.recentActivities.length, 10);
    assert.equal(body.data.recentActivities[0].description, "Activity #12");
    assert.equal(body.data.recentActivities[9].description, "Activity #3");
    assert.equal("metadata" in body.data.recentActivities[0], false);
    assert.equal(
      body.data.recentActivities[0].actor?.id,
      fixtures.actors.ownerA.userId,
    );

    // Sensitive/internal fields must be excluded
    assert.equal("taxId" in body.data, false);
    assert.equal("deletedAt" in body.data, false);
    assert.equal("organizationId" in body.data, false);
    assert.equal("email" in (body.data.createdBy ?? {}), false);
  });

  it("retrieves customer without optional related records cleanly", async () => {
    const res = await fetch(`${apiBase}/customers/${minimalCustomerId}`, {
      headers: {
        Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        addresses: unknown[];
        contacts: unknown[];
        recentActivities: unknown[];
        createdBy: unknown;
      };
    };
    assert.deepEqual(body.data.addresses, []);
    assert.deepEqual(body.data.contacts, []);
    assert.deepEqual(body.data.recentActivities, []);
    assert.equal(body.data.createdBy, null);
  });

  it("returns 400 for invalid customerId and 404 for non-existent, archived, or cross-organization customers", async () => {
    const headers = {
      Authorization: `Bearer ${fixtures.actors.viewerA.accessToken}`,
      [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
    };

    const invalidRes = await fetch(`${apiBase}/customers/not-a-uuid`, {
      headers,
    });
    assert.equal(invalidRes.status, 400);

    const missingRes = await fetch(`${apiBase}/customers/${randomUUID()}`, {
      headers,
    });
    assert.equal(missingRes.status, 404);
    const missingBody = (await missingRes.json()) as { message: string };

    const archivedRes = await fetch(
      `${apiBase}/customers/${archivedCustomerId}`,
      { headers },
    );
    assert.equal(archivedRes.status, 404);

    // Cross-org access returns identical 404 without leaking existence
    const crossOrgRes = await fetch(`${apiBase}/customers/${orgBCustomerId}`, {
      headers,
    });
    assert.equal(crossOrgRes.status, 404);
    const crossOrgBody = (await crossOrgRes.json()) as { message: string };
    assert.equal(crossOrgBody.message, missingBody.message);
  });

  it("enforces authentication (401) and customers.read permission (403)", async () => {
    const unauth = await fetch(`${apiBase}/customers/${richCustomerId}`, {
      headers: { [ORGANIZATION_ID_HEADER]: fixtures.orgA.id },
    });
    assert.equal(unauth.status, 401);

    const noPerm = await fetch(`${apiBase}/customers/${richCustomerId}`, {
      headers: {
        Authorization: `Bearer ${noReadToken}`,
        [ORGANIZATION_ID_HEADER]: fixtures.orgA.id,
      },
    });
    assert.equal(noPerm.status, 403);
  });

  it("handles database errors without leaking internals or stack traces", async () => {
    const ctx = {
      userId: fixtures.actors.ownerA.userId,
      organizationId: fixtures.orgA.id,
      membershipId: fixtures.actors.ownerA.membershipId ?? "",
      organizationStatus: "ACTIVE" as const,
      membershipStatus: "ACTIVE" as const,
    };

    await assert.rejects(
      () =>
        getCustomerById(ctx, richCustomerId, {
          findCustomer: async () => {
            throw new Error("ECONNREFUSED postgresql://internal:5433");
          },
        }),
      (err: Error) => err.message.includes("ECONNREFUSED"),
    );

    // Verify centralized errorHandler returns standardized 500 without internal details
    const miniApp = express();
    miniApp.get("/boom", async (_req, _res, next) => {
      try {
        await getCustomerById(ctx, richCustomerId, {
          findCustomer: async () => {
            throw new Error("SELECT * FROM customers internal failure");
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
